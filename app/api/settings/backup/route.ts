import { NextResponse } from "next/server";
import { resolveDatabasePath, resolveDefaultBackupDir } from "@/electron/database/prisma";
import { BackupService } from "@/electron/services/backup.service";
import { ServiceError } from "@/electron/services/context";
import { SettingsService } from "@/electron/services/settings.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const settings = await SettingsService.get(user);
    const dir = settings.backupDirectory || resolveDefaultBackupDir();
    const backups = await BackupService.listBackups(dir, user);
    return NextResponse.json({
      ok: true,
      data: {
        paths: {
          databasePath: resolveDatabasePath(),
          defaultBackupDir: dir,
        },
        backups,
      },
    });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const body = await req.json().catch(() => ({}));
    if (body?.action === "restore") {
      const filePath = typeof body?.filePath === "string" ? body.filePath : "";
      if (!filePath) throw new ServiceError("INVALID_INPUT", "Backup file path is required.");
      const data = await BackupService.restoreBackup(filePath, user);
      return NextResponse.json({ ok: true, data });
    }
    const targetDir = typeof body?.targetDir === "string" && body.targetDir.trim() ? body.targetDir.trim() : undefined;
    const data = await BackupService.createBackup(targetDir, false, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
