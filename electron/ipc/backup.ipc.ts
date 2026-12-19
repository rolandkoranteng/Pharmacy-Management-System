import { BrowserWindow, dialog } from "electron";
import { registerIpc } from "./helper";
import { BackupService } from "../services/backup.service";
import { resolveDatabasePath, resolveDefaultBackupDir } from "../database/prisma";
import { AuthenticationService } from "../services/auth.service";
import { requireRole, requireSession } from "../services/context";

export function registerBackupIpc(getMainWindow: () => BrowserWindow | null): void {
  registerIpc("backup:getPaths", () => {
    requireSession(AuthenticationService.getSession());
    return {
      databasePath: resolveDatabasePath(),
      defaultBackupDir: resolveDefaultBackupDir(),
    };
  });

  registerIpc("backup:create", (targetDir?: string) => BackupService.createBackup(targetDir, false));
  registerIpc("backup:list", (targetDir?: string) => BackupService.listBackups(targetDir));
  registerIpc("backup:validate", (filePath: string) => BackupService.validateBackup(filePath));
  registerIpc("backup:restore", (filePath: string) => BackupService.restoreBackup(filePath));

  registerIpc("backup:chooseDirectory", async () => {
    requireRole(AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: "Select Backup Destination Folder (e.g. USB Drive)",
      properties: ["openDirectory", "createDirectory"],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  registerIpc("backup:chooseFile", async () => {
    requireRole(AuthenticationService.getSession(), ["ADMIN"]);
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: "Select PharmaCare Backup File (.db)",
      filters: [{ name: "SQLite Backup", extensions: ["db"] }],
      properties: ["openFile"],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });
}
