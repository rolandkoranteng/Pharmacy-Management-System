import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import argon2 from "argon2";
import { z } from "zod";
import { ensureDatabaseInitialized } from "../database/initialize";
import { ensureDirectory, getAppDataRoot, getPrisma } from "../database/prisma";
import { recordAudit, requireRole, requireSession, ServiceError, type SessionUser, type UserRole } from "./context";

const SetupAdminSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required"),
  username: z.string().trim().min(3, "Username must be at least 3 characters").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  pharmacyName: z.string().trim().min(2).optional(),
  rememberMe: z.boolean().optional().default(true),
});

const LoginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().optional().default(false),
});

const CreateUserSchema = z.object({
  fullName: z.string().trim().min(2),
  username: z.string().trim().min(3).toLowerCase(),
  password: z.string().min(8),
  role: z.enum(["ADMIN", "PHARMACIST", "CASHIER"]),
});

const RequestResetSchema = z.object({
  username: z.string().trim().min(1, "Username is required").toLowerCase(),
  recoveryKey: z.string().trim().min(4, "Recovery key is required").toUpperCase(),
});

const ResetPasswordSchema = z.object({
  username: z.string().trim().min(1, "Username is required").toLowerCase(),
  token: z.string().trim().min(10, "Reset token is invalid"),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

/** Failed attempts allowed per account inside the lockout window before sign-in is refused. */
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_MINUTES = 15;

/**
 * desktop: true (default) when called from the Electron main process — the session becomes the app-wide
 * desktop session and "remember me" persists it to disk. Web/HTTP callers must pass false so a browser
 * login never changes who is signed in to the desktop app.
 */
export type AuthCallOptions = { desktop?: boolean };

/**
 * Counts recent failures of `action` for a user since the later of their last successful sign-in and the
 * lockout window start. Uses the audit log, so it is shared by every process using the database.
 */
async function recentFailures(
  prisma: Awaited<ReturnType<typeof getPrisma>>,
  userId: string,
  action: string,
  lastSuccessAt: Date | null
): Promise<{ count: number; oldest: Date | null }> {
  const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MINUTES * 60 * 1000);
  // A completed password reset (via the offline recovery key) also clears the lockout.
  const lastReset = await prisma.auditLog.findFirst({
    where: { entityId: userId, action: "RESET_PASSWORD" },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  let since = windowStart;
  for (const candidate of [lastSuccessAt, lastReset?.createdAt ?? null]) {
    if (candidate && candidate > since) since = candidate;
  }
  const rows = await prisma.auditLog.findMany({
    where: { entityId: userId, action, createdAt: { gt: since } },
    select: { createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return { count: rows.length, oldest: rows[0]?.createdAt ?? null };
}

function lockoutError(oldest: Date | null): ServiceError {
  const unlockAt = (oldest?.getTime() ?? Date.now()) + LOCKOUT_WINDOW_MINUTES * 60 * 1000;
  const minutes = Math.max(1, Math.ceil((unlockAt - Date.now()) / 60000));
  return new ServiceError(
    "ACCOUNT_LOCKED",
    `Too many failed attempts. For security, try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or ask an administrator.`
  );
}

let currentSession: SessionUser | null = null;
let currentSessionToken: string | null = null;

function generateRecoveryKey(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(12);
  let raw = "";
  for (let i = 0; i < 12; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `PC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function getSessionTokenFile(): string {
  return path.join(getAppDataRoot(), "session.token");
}

function writeDesktopSessionFile(token: string | null): void {
  try {
    const file = getSessionTokenFile();
    if (!token) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      return;
    }
    ensureDirectory(path.dirname(file));
    fs.writeFileSync(file, token, "utf8");
  } catch {
    // Non-fatal in restricted environments
  }
}

function readDesktopSessionFile(): string | null {
  try {
    const file = getSessionTokenFile();
    if (!fs.existsSync(file)) return null;
    const token = fs.readFileSync(file, "utf8").trim();
    return token || null;
  } catch {
    return null;
  }
}

export class AuthenticationService {
  static getSession(): SessionUser | null {
    return currentSession;
  }

  static setSession(user: SessionUser | null): void {
    currentSession = user;
  }

  static async getSetupStatus(): Promise<{ needsSetup: boolean; userCount: number }> {
    await ensureDatabaseInitialized();
    const prisma = await getPrisma();
    const userCount = await prisma.user.count();
    return { needsSetup: userCount === 0, userCount };
  }

  private static async issueSession(userId: string, rememberMe: boolean): Promise<string> {
    const prisma = await getPrisma();
    const token = crypto.randomBytes(32).toString("hex");
    const ttlMs = (rememberMe ? 30 * 24 : 12) * 60 * 60 * 1000;
    await prisma.authSession.create({
      data: {
        userId,
        tokenHash: sha256(token),
        rememberMe,
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });
    return token;
  }

  static async getSessionByToken(token: string): Promise<SessionUser | null> {
    if (!token) return null;
    const prisma = await getPrisma();
    const row = await prisma.authSession.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!row || row.expiresAt <= new Date() || !row.user.isActive) {
      if (row) {
        await prisma.authSession.delete({ where: { id: row.id } }).catch(() => {});
      }
      return null;
    }
    return {
      id: row.user.id,
      fullName: row.user.fullName,
      username: row.user.username,
      role: row.user.role as UserRole,
      isActive: row.user.isActive,
    };
  }

  static async restorePersistedSession(): Promise<SessionUser | null> {
    const token = readDesktopSessionFile();
    if (!token) return null;
    const user = await this.getSessionByToken(token);
    if (!user) {
      writeDesktopSessionFile(null);
      currentSession = null;
      currentSessionToken = null;
      return null;
    }
    currentSession = user;
    currentSessionToken = token;
    return user;
  }

  static async setupInitialAdmin(
    rawInput: unknown,
    opts: AuthCallOptions = {}
  ): Promise<SessionUser & { recoveryKey: string; sessionToken: string }> {
    const desktop = opts.desktop ?? true;
    const input = SetupAdminSchema.parse(rawInput);
    const prisma = await getPrisma();
    const existingCount = await prisma.user.count();
    if (existingCount > 0) {
      throw new ServiceError("ALREADY_INITIALIZED", "An administrator account already exists.");
    }

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const recoveryKey = generateRecoveryKey();
    const recoveryCodeHash = await argon2.hash(recoveryKey, { type: argon2.argon2id });

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: input.fullName,
          username: input.username,
          passwordHash,
          recoveryCodeHash,
          role: "ADMIN",
          isActive: true,
          lastLoginAt: new Date(),
        },
      });
      if (input.pharmacyName) {
        await tx.pharmacySettings.update({
          where: { id: "default" },
          data: { pharmacyName: input.pharmacyName },
        });
      }
      await recordAudit(tx, {
        userId: user.id,
        actorName: user.fullName,
        action: "SETUP_ADMIN",
        entity: "User",
        entityId: user.id,
        details: `Created initial administrator account (${user.username})`,
      });
      return user;
    });

    const sessionToken = await this.issueSession(created.id, input.rememberMe);
    const session: SessionUser = {
      id: created.id,
      fullName: created.fullName,
      username: created.username,
      role: created.role as UserRole,
      isActive: created.isActive,
    };
    if (desktop) {
      currentSession = session;
      currentSessionToken = sessionToken;
      writeDesktopSessionFile(input.rememberMe ? sessionToken : null);
    }

    return { ...session, recoveryKey, sessionToken };
  }

  static async login(rawInput: unknown, opts: AuthCallOptions = {}): Promise<SessionUser & { sessionToken: string }> {
    const desktop = opts.desktop ?? true;
    const input = LoginSchema.parse(rawInput);
    const prisma = await getPrisma();
    const user = await prisma.user.findUnique({ where: { username: input.username } });
    if (!user || !user.isActive) {
      await recordAudit(prisma, {
        actorName: input.username,
        action: "LOGIN_FAILED",
        entity: "User",
        details: `Failed sign-in attempt for unknown or disabled user '${input.username}'`,
      });
      throw new ServiceError("INVALID_CREDENTIALS", "Invalid username or password.");
    }

    const failures = await recentFailures(prisma, user.id, "LOGIN_FAILED", user.lastLoginAt);
    if (failures.count >= MAX_FAILED_ATTEMPTS) {
      throw lockoutError(failures.oldest);
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      await recordAudit(prisma, {
        userId: user.id,
        actorName: user.fullName,
        action: "LOGIN_FAILED",
        entity: "User",
        entityId: user.id,
        details: `Invalid password entered for '${user.username}'`,
      });
      throw new ServiceError("INVALID_CREDENTIALS", "Invalid username or password.");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const sessionToken = await this.issueSession(user.id, input.rememberMe);
    const session: SessionUser = {
      id: user.id,
      fullName: user.fullName,
      username: user.username,
      role: user.role as UserRole,
      isActive: user.isActive,
    };
    if (desktop) {
      currentSession = session;
      currentSessionToken = sessionToken;
      writeDesktopSessionFile(input.rememberMe ? sessionToken : null);
    }

    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.fullName,
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
      details: `Signed in as ${user.role}`,
    });

    return { ...session, sessionToken };
  }

  static async logout(explicitToken?: string): Promise<{ ok: true }> {
    const prisma = await getPrisma();
    const tokenToDelete = explicitToken || currentSessionToken;
    // Audit the user who owns the token being revoked (not whoever the desktop session happens to be).
    const actor = explicitToken ? await this.getSessionByToken(explicitToken) : currentSession;
    if (tokenToDelete) {
      await prisma.authSession.deleteMany({ where: { tokenHash: sha256(tokenToDelete) } });
    }
    if (actor) {
      await recordAudit(prisma, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "LOGOUT",
        entity: "User",
        entityId: actor.id,
        details: "Signed out",
      });
    }
    if (!explicitToken || explicitToken === currentSessionToken) {
      currentSession = null;
      currentSessionToken = null;
      writeDesktopSessionFile(null);
    }
    return { ok: true };
  }

  static async requestPasswordReset(rawInput: unknown): Promise<{ resetToken: string; username: string }> {
    const input = RequestResetSchema.parse(rawInput);
    const prisma = await getPrisma();
    const user = await prisma.user.findUnique({ where: { username: input.username } });
    if (!user || !user.isActive || !user.recoveryCodeHash) {
      throw new ServiceError("INVALID_RECOVERY", "Invalid username or offline recovery key.");
    }

    const resetFailures = await recentFailures(prisma, user.id, "PASSWORD_RESET_DENIED", null);
    if (resetFailures.count >= MAX_FAILED_ATTEMPTS) {
      throw lockoutError(resetFailures.oldest);
    }

    const validKey = await argon2.verify(user.recoveryCodeHash, input.recoveryKey);
    if (!validKey) {
      await recordAudit(prisma, {
        userId: user.id,
        actorName: user.fullName,
        action: "PASSWORD_RESET_DENIED",
        entity: "User",
        entityId: user.id,
        details: "Invalid offline recovery key supplied",
      });
      throw new ServiceError("INVALID_RECOVERY", "Invalid username or offline recovery key.");
    }

    const resetToken = crypto.randomBytes(24).toString("hex");
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(resetToken),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await recordAudit(prisma, {
      userId: user.id,
      actorName: user.fullName,
      action: "PASSWORD_RESET_REQUESTED",
      entity: "User",
      entityId: user.id,
      details: "Offline recovery key verified; reset token issued",
    });

    return { resetToken, username: user.username };
  }

  static async resetPasswordWithToken(rawInput: unknown): Promise<{ ok: true }> {
    const input = ResetPasswordSchema.parse(rawInput);
    const prisma = await getPrisma();
    const user = await prisma.user.findUnique({ where: { username: input.username } });
    if (!user || !user.isActive) {
      throw new ServiceError("INVALID_TOKEN", "Password reset token is invalid or expired.");
    }

    const tokenRow = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(input.token) },
    });
    if (!tokenRow || tokenRow.userId !== user.id || tokenRow.usedAt !== null || tokenRow.expiresAt <= new Date()) {
      throw new ServiceError("INVALID_TOKEN", "Password reset token is invalid or expired.");
    }

    const nextHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });

    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash: nextHash } });
      await tx.passwordResetToken.update({ where: { id: tokenRow.id }, data: { usedAt: new Date() } });
      await tx.authSession.deleteMany({ where: { userId: user.id } });
      await recordAudit(tx, {
        userId: user.id,
        actorName: user.fullName,
        action: "RESET_PASSWORD",
        entity: "User",
        entityId: user.id,
        details: "Password reset completed via verified recovery token",
      });
    });

    return { ok: true };
  }

  static async regenerateRecoveryKey(actorOverride?: SessionUser): Promise<{ recoveryKey: string }> {
    const actor = requireSession(actorOverride ?? currentSession);
    const prisma = await getPrisma();
    const recoveryKey = generateRecoveryKey();
    const recoveryCodeHash = await argon2.hash(recoveryKey, { type: argon2.argon2id });

    await prisma.user.update({
      where: { id: actor.id },
      data: { recoveryCodeHash },
    });

    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "REGENERATE_RECOVERY_KEY",
      entity: "User",
      entityId: actor.id,
      details: "Generated new offline recovery key",
    });

    return { recoveryKey };
  }

  static async listUsers(
    actorOverride?: SessionUser
  ): Promise<Array<SessionUser & { createdAt: string; lastLoginAt: string | null }>> {
    requireRole(actorOverride ?? currentSession, ["ADMIN"]);
    const prisma = await getPrisma();
    const rows = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
    return rows.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      username: u.username,
      role: u.role as UserRole,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    }));
  }

  static async createUser(
    rawInput: unknown,
    actorOverride?: SessionUser
  ): Promise<SessionUser & { recoveryKey: string }> {
    const actor = requireRole(actorOverride ?? currentSession, ["ADMIN"]);
    const input = CreateUserSchema.parse(rawInput);
    const prisma = await getPrisma();

    const exists = await prisma.user.findUnique({ where: { username: input.username } });
    if (exists) {
      throw new ServiceError("DUPLICATE_USERNAME", "A user with this username already exists.");
    }

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const recoveryKey = generateRecoveryKey();
    const recoveryCodeHash = await argon2.hash(recoveryKey, { type: argon2.argon2id });

    const created = await prisma.user.create({
      data: {
        fullName: input.fullName,
        username: input.username,
        passwordHash,
        recoveryCodeHash,
        role: input.role,
        isActive: true,
      },
    });

    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "CREATE_USER",
      entity: "User",
      entityId: created.id,
      details: `Created ${created.role} account ${created.username}`,
    });

    return {
      id: created.id,
      fullName: created.fullName,
      username: created.username,
      role: created.role as UserRole,
      isActive: created.isActive,
      recoveryKey,
    };
  }

  static async toggleUserActive(userId: string, actorOverride?: SessionUser): Promise<SessionUser> {
    const actor = requireRole(actorOverride ?? currentSession, ["ADMIN"]);
    if (actor.id === userId) {
      throw new ServiceError("INVALID_ACTION", "You cannot deactivate your own active administrator account.");
    }
    const prisma = await getPrisma();
    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new ServiceError("NOT_FOUND", "User not found.");
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isActive: !target.isActive },
    });
    if (!updated.isActive) {
      await prisma.authSession.deleteMany({ where: { userId } });
    }
    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "TOGGLE_USER_ACTIVE",
      entity: "User",
      entityId: updated.id,
      details: `${updated.isActive ? "Activated" : "Disabled"} account ${updated.username}`,
    });
    return {
      id: updated.id,
      fullName: updated.fullName,
      username: updated.username,
      role: updated.role as UserRole,
      isActive: updated.isActive,
    };
  }

  static async changePassword(rawInput: unknown, actorOverride?: SessionUser): Promise<{ ok: true }> {
    const actor = requireSession(actorOverride ?? currentSession);
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8),
    });
    const input = schema.parse(rawInput);
    const prisma = await getPrisma();
    const user = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!user) throw new ServiceError("NOT_FOUND", "User not found.");

    const ok = await argon2.verify(user.passwordHash, input.currentPassword);
    if (!ok) throw new ServiceError("INVALID_CREDENTIALS", "Current password is incorrect.");

    const nextHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });
    await prisma.user.update({ where: { id: actor.id }, data: { passwordHash: nextHash } });
    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "CHANGE_PASSWORD",
      entity: "User",
      entityId: actor.id,
      details: "Updated account password",
    });
    return { ok: true };
  }
}
