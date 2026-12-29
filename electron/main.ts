import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { app, BrowserWindow, dialog, utilityProcess } from "electron";
import { disconnectPrisma, ensureDirectory, getAppDataRoot } from "./database/prisma";
import { initializeDatabase } from "./database/initialize";
import { registerAuthIpc } from "./ipc/auth.ipc";
import { registerBackupIpc } from "./ipc/backup.ipc";
import { registerInventoryIpc } from "./ipc/inventory.ipc";
import { registerMedicinesIpc } from "./ipc/medicines.ipc";
import { registerOperationsIpc } from "./ipc/operations.ipc";
import { registerPurchasesIpc } from "./ipc/purchases.ipc";
import { registerSalesIpc } from "./ipc/sales.ipc";
import { BackupService } from "./services/backup.service";
import { AuthenticationService } from "./services/auth.service";
import { startUpdater } from "./updater";

let mainWindow: BrowserWindow | null = null;
let nextServerProc: Electron.UtilityProcess | null = null;
let resolvedBaseUrl = "http://127.0.0.1:3000";

function logStartup(message: string): void {
  try {
    const logDir = path.join(getAppDataRoot(), "logs");
    ensureDirectory(logDir);
    fs.appendFileSync(path.join(logDir, "startup.log"), `[${new Date().toISOString()}] ${message}\n`);
  } catch {
    // Ignore logging error
  }
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      if (!address || typeof address === "string") {
        srv.close(() => reject(new Error("Failed to allocate local port.")));
        return;
      }
      const { port } = address;
      srv.close(() => resolve(port));
    });
  });
}

// The first start after an install or update can be slow while Windows scans the new files.
function waitForHttpReady(url: string, timeoutMs = 90000): Promise<void> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
        } else {
          retry();
        }
      });
      req.on("error", retry);
      // destroy(err) emits "error", which retries once. Retrying here too would double the requests each time.
      req.setTimeout(5000, () => {
        req.destroy(new Error("Timed out"));
      });
    };

    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`Local PharmaCare frontend server did not start within ${timeoutMs}ms.`));
        return;
      }
      setTimeout(probe, 200);
    };

    probe();
  });
}

async function startBundledFrontendServer(): Promise<string> {
  if (process.env.ELECTRON_DEV_URL) {
    return process.env.ELECTRON_DEV_URL;
  }

  const standaloneDir = app.isPackaged
    ? path.join(process.resourcesPath, "standalone")
    : path.join(__dirname, "..", ".next", "standalone");

  const serverEntry = path.join(standaloneDir, "server.js");
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Bundled Next.js standalone server not found at ${serverEntry}`);
  }

  const port = await getFreePort();
  logStartup(`Starting Next.js standalone server on 127.0.0.1:${port} from ${serverEntry}`);
  nextServerProc = utilityProcess.fork(serverEntry, [], {
    cwd: standaloneDir,
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
    },
    stdio: "pipe",
  });
  nextServerProc.stdout?.on("data", (d) => logStartup(`[next] ${String(d).trim()}`));
  nextServerProc.stderr?.on("data", (d) => logStartup(`[next:err] ${String(d).trim()}`));

  const url = `http://127.0.0.1:${port}`;
  await waitForHttpReady(`${url}/auth/login`);
  return url;
}

function resolveAppIcon(): string | undefined {
  const candidates = [
    path.join(process.resourcesPath || "", "build", "icon.ico"),
    path.join(__dirname, "..", "build", "icon.ico"),
    path.join(process.cwd(), "build", "icon.ico"),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

async function createMainWindow() {
  const icon = resolveAppIcon();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: "PharmaCare — Pharmacy Management System",
    backgroundColor: "#0b1120",
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Block any external window creation or navigation outside localhost
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const allowedOrigin = new URL(resolvedBaseUrl).origin;
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    // Compare full origins: a prefix check would also accept e.g. http://127.0.0.1:30001 for port 3000.
    let targetOrigin = "";
    try {
      targetOrigin = new URL(targetUrl).origin;
    } catch {
      // unparseable URL: block
    }
    if (targetOrigin !== allowedOrigin) {
      event.preventDefault();
    }
  });

  await mainWindow.loadURL(`${resolvedBaseUrl}/auth/login`);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady()
    .then(async () => {
      logStartup("Electron ready. Initializing database...");
      await initializeDatabase();
      await AuthenticationService.restorePersistedSession();
      logStartup("Database initialized. Starting backup scheduler...");
      await BackupService.startAutoBackupScheduler();

      registerAuthIpc();
      registerMedicinesIpc();
      registerInventoryIpc();
      registerSalesIpc();
      registerPurchasesIpc();
      registerOperationsIpc();
      registerBackupIpc(() => mainWindow);
      startUpdater(() => mainWindow, logStartup);

      resolvedBaseUrl = await startBundledFrontendServer();
      logStartup(`Frontend server ready at ${resolvedBaseUrl}. Creating BrowserWindow...`);
      await createMainWindow();
      logStartup("BrowserWindow loaded.");
    })
    .catch((err) => {
      const msg = err instanceof Error ? `${err.message}\n${err.stack}` : String(err);
      logStartup(`FATAL STARTUP ERROR: ${msg}`);
      dialog.showErrorBox("PharmaCare Startup Error", msg);
      app.quit();
    });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  // Electron does not await async quit handlers, so hold the quit until the database is closed cleanly.
  let cleanedUp = false;
  app.on("before-quit", (event) => {
    if (cleanedUp) return;
    event.preventDefault();
    BackupService.stopAutoBackupScheduler();
    if (nextServerProc) {
      nextServerProc.kill();
      nextServerProc = null;
    }
    disconnectPrisma()
      .catch((err) => logStartup(`Error closing database on quit: ${String(err)}`))
      .finally(() => {
        cleanedUp = true;
        app.quit();
      });
  });
}
