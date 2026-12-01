import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

let prismaInstance: PrismaClient | null = null;
let activeDbPath: string | null = null;

export function getAppDataRoot(): string {
  if (process.env.PHARMACARE_APPDATA_DIR) {
    return process.env.PHARMACARE_APPDATA_DIR;
  }
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    return path.join(appData, "PharmaCare");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "PharmaCare");
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "PharmaCare");
}

export function resolveDatabasePath(): string {
  if (process.env.PHARMACARE_DB_PATH) {
    return path.resolve(process.env.PHARMACARE_DB_PATH);
  }
  return path.join(getAppDataRoot(), "database", "pharmacare.db");
}

export function resolveDefaultBackupDir(): string {
  return path.join(getAppDataRoot(), "backups");
}

export function ensureDirectory(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function toSqliteUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  return `file:${normalized}`;
}

export async function getPrisma(): Promise<PrismaClient> {
  const dbPath = resolveDatabasePath();
  if (prismaInstance && activeDbPath === dbPath) {
    return prismaInstance;
  }

  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }

  ensureDirectory(path.dirname(dbPath));
  const url = toSqliteUrl(dbPath);
  process.env.DATABASE_URL = url;

  const client = new PrismaClient({
    datasources: {
      db: { url },
    },
  });

  await client.$connect();
  await client.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
  await client.$queryRawUnsafe("PRAGMA synchronous = NORMAL;");
  await client.$queryRawUnsafe("PRAGMA foreign_keys = ON;");
  await client.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");

  prismaInstance = client;
  activeDbPath = dbPath;
  return client;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
    activeDbPath = null;
  }
}
