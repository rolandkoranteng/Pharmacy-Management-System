import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  disconnectPrisma,
  ensureDirectory,
  getPrisma,
  resolveDatabasePath,
  resolveDefaultBackupDir,
  toSqliteUrl,
} from "../database/prisma";
import { initializeDatabase } from "../database/initialize";
import { AuthenticationService } from "./auth.service";
import { recordAudit, requireRole, requireSession, ServiceError, type SessionUser } from "./context";

let autoBackupTimer: NodeJS.Timeout | null = null;

/** Automatic backups kept per folder; older ones are deleted. Manual backups are never pruned. */
export const AUTO_BACKUP_KEEP = 48;
/** Pre-restore safety snapshots kept. */
export const SAFETY_BACKUP_KEEP = 10;

/** Deletes all but the newest `keep` files in `dir` whose name starts with `prefix`. Never throws. */
function pruneBackups(dir: string, prefix: string, keep: number): void {
  try {
    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.startsWith(prefix) && d.name.endsWith(".db"))
      .map((d) => d.name)
      .sort() // names embed an ISO timestamp, so lexical order is chronological
      .reverse();
    for (const name of files.slice(keep)) {
      try {
        fs.unlinkSync(path.join(dir, name));
      } catch {
        // Ignore a file we cannot delete (e.g. locked); try again next time.
      }
    }
  } catch {
    // Folder unreadable: nothing to prune.
  }
}

function sanitizeSqlitePathLiteral(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/'/g, "''");
}

export class BackupService {
  static async createBackup(targetDirectory?: string, isAuto = false, actorOverride?: SessionUser) {
    const actor = isAuto
      ? null
      : requireRole(actorOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);

    const prisma = await getPrisma();
    const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    const dir = path.resolve(targetDirectory || settings?.backupDirectory || resolveDefaultBackupDir());
    ensureDirectory(dir);

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const prefix = isAuto ? "pharmacare-auto" : "pharmacare-backup";
    const destPath = path.join(dir, `${prefix}-${stamp}.db`);

    // Checkpoint WAL and run VACUUM INTO for a transactionally consistent single-file snapshot
    await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
    await prisma.$executeRawUnsafe(`VACUUM INTO '${sanitizeSqlitePathLiteral(destPath)}';`);

    const stat = fs.statSync(destPath);
    if (isAuto) {
      pruneBackups(dir, prefix, dir === path.resolve(path.join(resolveDefaultBackupDir(), "safety")) ? SAFETY_BACKUP_KEEP : AUTO_BACKUP_KEEP);
    }
    if (actor) {
      await recordAudit(prisma, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_BACKUP",
        entity: "Backup",
        entityId: path.basename(destPath),
        details: `Created database backup at ${destPath}`,
      });
    }

    return {
      filePath: destPath,
      fileName: path.basename(destPath),
      sizeBytes: stat.size,
      createdAt: new Date().toISOString(),
    };
  }

  static async validateBackup(
    backupFilePath: string,
    actorOverride?: SessionUser,
    options: { skipAuth?: boolean } = {}
  ): Promise<{ valid: boolean; reason?: string }> {
    if (!options.skipAuth) requireRole(actorOverride ?? AuthenticationService.getSession(), ["ADMIN"]);
    const resolved = path.resolve(backupFilePath);
    if (!fs.existsSync(resolved)) {
      return { valid: false, reason: "Backup file does not exist." };
    }
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || stat.size < 4096) {
      return { valid: false, reason: "File is empty or not a valid SQLite database." };
    }

    // Verify SQLite header magic bytes ("SQLite format 3\0")
    const fd = fs.openSync(resolved, "r");
    const headerBuf = Buffer.alloc(16);
    fs.readSync(fd, headerBuf, 0, 16, 0);
    fs.closeSync(fd);
    if (headerBuf.toString("utf8", 0, 15) !== "SQLite format 3") {
      return { valid: false, reason: "File header is not a valid SQLite 3 database." };
    }

    const tempClient = new PrismaClient({
      datasources: { db: { url: toSqliteUrl(resolved) } },
    });
    try {
      await tempClient.$connect();
      const integrity = await tempClient.$queryRawUnsafe<{ integrity_check: string }[]>("PRAGMA integrity_check;");
      if (!integrity[0] || integrity[0].integrity_check.toLowerCase() !== "ok") {
        return { valid: false, reason: "SQLite integrity_check failed." };
      }

      const tables = await tempClient.$queryRawUnsafe<{ name: string }[]>(
        "SELECT name FROM sqlite_master WHERE type='table';"
      );
      const tableNames = new Set(tables.map((t) => t.name));
      for (const required of ["User", "Medicine", "Sale", "PharmacySettings"]) {
        if (!tableNames.has(required)) {
          return { valid: false, reason: `Missing required PharmaCare table: ${required}` };
        }
      }
      return { valid: true };
    } catch (err) {
      return { valid: false, reason: err instanceof Error ? err.message : "Failed to inspect backup." };
    } finally {
      await tempClient.$disconnect();
    }
  }

  static async restoreBackup(backupFilePath: string, actorOverride?: SessionUser) {
    const actor = requireRole(actorOverride ?? AuthenticationService.getSession(), ["ADMIN"]);
    const resolved = path.resolve(backupFilePath);

    const validation = await this.validateBackup(resolved, actor, { skipAuth: true });
    if (!validation.valid) {
      throw new ServiceError("INVALID_BACKUP", validation.reason || "Invalid backup file.");
    }

    // Mandatory safety backup of current database BEFORE overwriting
    const safetyDir = path.join(resolveDefaultBackupDir(), "safety");
    const safetyBackup = await this.createBackup(safetyDir, true);

    const activeDb = resolveDatabasePath();

    // Stage the backup next to the live database first. If this copy fails, nothing has been touched.
    const stagedPath = `${activeDb}.restore-${Date.now()}.tmp`;
    fs.copyFileSync(resolved, stagedPath);

    await disconnectPrisma();
    try {
      // The safety backup above was taken with a WAL checkpoint, so the sidecars hold nothing we need.
      for (const suffix of ["-wal", "-shm"]) {
        const target = `${activeDb}${suffix}`;
        if (fs.existsSync(target)) fs.unlinkSync(target);
      }
      // Atomic replace: the live file is swapped in one step and is never missing.
      fs.renameSync(stagedPath, activeDb);
    } catch (err) {
      try {
        if (fs.existsSync(stagedPath)) fs.unlinkSync(stagedPath);
      } catch {
        // ignore
      }
      await getPrisma(); // reconnect to the untouched live database
      throw new ServiceError(
        "RESTORE_FAILED",
        `Could not replace the database file (it may be in use by another PharmaCare window or process). ` +
          `Your current data is unchanged. Close other PharmaCare windows and try again. (${err instanceof Error ? err.message : String(err)})`
      );
    }

    // Reconnect and ensure any newer migrations apply safely
    await initializeDatabase();
    const prisma = await getPrisma();
    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "RESTORE_BACKUP",
      entity: "Backup",
      entityId: path.basename(resolved),
      details: `Restored from ${resolved} (safety snapshot: ${safetyBackup.fileName})`,
    });

    return {
      restoredFrom: resolved,
      safetyBackupPath: safetyBackup.filePath,
    };
  }

  static async listBackups(targetDirectory?: string, actorOverride?: SessionUser) {
    requireSession(actorOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    const dir = path.resolve(targetDirectory || settings?.backupDirectory || resolveDefaultBackupDir());
    if (!fs.existsSync(dir)) return [];

    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(".db"))
      .map((d) => {
        const full = path.join(dir, d.name);
        const st = fs.statSync(full);
        return {
          fileName: d.name,
          filePath: full,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Starts the auto-backup ticker. It re-reads settings every minute, so turning auto-backup on/off or
   * changing its interval or folder takes effect without restarting the app, whichever process saved them.
   */
  static async startAutoBackupScheduler() {
    this.stopAutoBackupScheduler();
    let lastAutoBackupAt = Date.now();
    let running = false;
    autoBackupTimer = setInterval(() => {
      if (running) return;
      running = true;
      void (async () => {
        const prisma = await getPrisma();
        const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
        if (!settings?.autoBackupEnabled) return;
        const intervalMs = Math.max(5, settings.autoBackupIntervalMinutes || 60) * 60 * 1000;
        if (Date.now() - lastAutoBackupAt < intervalMs) return;
        lastAutoBackupAt = Date.now();
        // No directory passed: createBackup uses the current backup folder from settings.
        await this.createBackup(undefined, true);
      })()
        .catch(() => {
          // Non-fatal background backup tick
        })
        .finally(() => {
          running = false;
        });
    }, 60 * 1000);
    autoBackupTimer.unref?.();
  }

  static stopAutoBackupScheduler() {
    if (autoBackupTimer) {
      clearInterval(autoBackupTimer);
      autoBackupTimer = null;
    }
  }
}
