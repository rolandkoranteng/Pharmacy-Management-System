import type { Prisma, PrismaClient } from "@prisma/client";

export type UserRole = "ADMIN" | "PHARMACIST" | "CASHIER";

export type SessionUser = {
  id: string;
  fullName: string;
  username: string;
  role: UserRole;
  isActive: boolean;
};

export class ServiceError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "ServiceError";
  }
}

export function requireSession(user: SessionUser | null): SessionUser {
  if (!user || !user.isActive) {
    throw new ServiceError("UNAUTHORIZED", "Authentication required. Please sign in.");
  }
  return user;
}

export function requireRole(user: SessionUser | null, allowed: UserRole[]): SessionUser {
  const active = requireSession(user);
  if (!allowed.includes(active.role)) {
    throw new ServiceError(
      "FORBIDDEN",
      `Role '${active.role}' is not permitted to perform this action. Required: ${allowed.join(", ")}.`
    );
  }
  return active;
}

/**
 * Converts an error that is not a ServiceError/ZodError into a safe { code, message } for the UI.
 * Internal details (Prisma messages, file paths, stack traces) are logged, never returned.
 */
export function toSafeInternalError(err: unknown, context = "backend"): { code: string; message: string } {
  if (isUniqueConstraintError(err)) {
    return { code: "DUPLICATE_RECORD", message: "A record with the same unique value already exists." };
  }
  const e = err as { code?: string } | null;
  if (e?.code === "P2003") {
    return { code: "IN_USE", message: "This record is linked to other records and cannot be changed this way." };
  }
  if (e?.code === "P2025") {
    return { code: "NOT_FOUND", message: "The requested record no longer exists." };
  }
  console.error(`[PharmaCare ${context}] Unexpected error:`, err);
  return { code: "INTERNAL_ERROR", message: "An unexpected error occurred. Please try again; if it keeps happening, restart PharmaCare." };
}

/** True when `err` is a Prisma unique-constraint violation (P2002), optionally on a given field. */
export function isUniqueConstraintError(err: unknown, field?: string): boolean {
  const e = err as { code?: string; meta?: { target?: unknown } } | null;
  if (!e || e.code !== "P2002") return false;
  if (!field) return true;
  const target = e.meta?.target;
  if (Array.isArray(target)) return target.some((t) => String(t).includes(field));
  if (typeof target === "string") return target.includes(field);
  return true;
}

/** Parses a YYYY-MM-DD (or ISO) date string; throws a VALIDATION_ERROR ServiceError when invalid. */
export function parseDateInput(value: string, label = "Date"): Date {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) {
    throw new ServiceError("VALIDATION_ERROR", `${label} '${value}' is not a valid date.`);
  }
  return d;
}

/**
 * Builds the next free document number like PO-2026-0007. Starts from count+1 and skips numbers that
 * are already taken (e.g. after deletions or a concurrent insert), so it never collides with a unique key.
 */
export async function nextDocumentNumber(
  prefix: string,
  count: () => Promise<number>,
  exists: (candidate: string) => Promise<boolean>
): Promise<string> {
  const year = new Date().getFullYear();
  let n = (await count()) + 1;
  for (let attempts = 0; attempts < 1000; attempts++, n++) {
    const candidate = `${prefix}-${year}-${String(n).padStart(4, "0")}`;
    if (!(await exists(candidate))) return candidate;
  }
  return `${prefix}-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export function toPesewas(cedis: number): number {
  if (!Number.isFinite(cedis)) return 0;
  return Math.round(cedis * 100);
}

export function fromPesewas(pesewas: number): number {
  return Number((pesewas / 100).toFixed(2));
}

export function buildCreatedAtRange(
  dateFrom?: string,
  dateTo?: string
): { gte?: Date; lte?: Date } | undefined {
  const from = dateFrom?.trim() ?? "";
  const to = dateTo?.trim() ?? "";
  if (!from && !to) return undefined;
  const createdAt: { gte?: Date; lte?: Date } = {};
  if (from) createdAt.gte = new Date(`${from}T00:00:00.000Z`);
  if (to) createdAt.lte = new Date(`${to}T23:59:59.999Z`);
  return createdAt;
}

export async function recordAudit(
  tx: PrismaClient | Prisma.TransactionClient,
  params: {
    userId?: string | null;
    actorName?: string;
    action: string;
    entity: string;
    entityId?: string;
    details?: string;
  }
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: params.userId ?? null,
      actorName: params.actorName ?? "System",
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? "",
      details: params.details ?? "",
    },
  });
}
