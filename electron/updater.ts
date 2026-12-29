import { app, type BrowserWindow } from "electron";
import { autoUpdater } from "electron-updater";
import { registerIpc } from "./ipc/helper";
import { ServiceError } from "./services/context";

export type UpdateStatus = { currentVersion: string; readyVersion: string | null };

const FIRST_CHECK_DELAY_MS = 30_000;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

let readyVersion: string | null = null;

function getStatus(): UpdateStatus {
  return { currentVersion: app.getVersion(), readyVersion };
}

/**
 * Downloads new versions in the background. A downloaded update installs when the user clicks
 * "Restart to update", or when they next close the app. Being offline is normal, so failed
 * checks are only logged.
 */
export function startUpdater(getMainWindow: () => BrowserWindow | null, log: (message: string) => void): void {
  registerIpc("updates:getStatus", () => getStatus());
  registerIpc("updates:install", () => {
    if (!readyVersion) throw new ServiceError("NO_UPDATE", "No update is ready to install.");
    log(`[update] Restarting to install ${readyVersion}`);
    // Let the reply reach the window before the app closes. Silent install, then reopen the app.
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return { ok: true as const };
  });

  if (!app.isPackaged) return;

  autoUpdater.logger = null;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on("update-available", (info) => log(`[update] Downloading ${info.version}`));
  autoUpdater.on("update-downloaded", (info) => {
    readyVersion = info.version;
    log(`[update] ${info.version} is ready to install`);
    getMainWindow()?.webContents.send("updates:ready", getStatus());
  });
  autoUpdater.on("error", (err) => log(`[update] ${err.message.split("\n")[0]}`));

  const check = () => {
    // Failures are also reported through the "error" event above.
    autoUpdater.checkForUpdates().catch(() => undefined);
  };
  setTimeout(check, FIRST_CHECK_DELAY_MS);
  setInterval(check, CHECK_INTERVAL_MS);
}
