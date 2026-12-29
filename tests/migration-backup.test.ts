import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { disconnectPrisma, getPrisma, resolveDefaultBackupDir, toSqliteUrl } from "../electron/database/prisma";
import { initializeDatabase } from "../electron/database/initialize";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pharmacare-migration-"));
const safetyDir = () => path.join(resolveDefaultBackupDir(), "safety");
const snapshots = () => (fs.existsSync(safetyDir()) ? fs.readdirSync(safetyDir()) : []);

beforeAll(() => {
  process.env.PHARMACARE_APPDATA_DIR = path.join(tempRoot, "data");
  delete process.env.PHARMACARE_DB_PATH;
});

afterAll(async () => {
  vi.restoreAllMocks();
  await disconnectPrisma();
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

it("backs up existing data before an update changes the database, and only then", async () => {
  await initializeDatabase();
  await initializeDatabase();
  expect(snapshots()).toEqual([]); // new install, then nothing pending

  await (await getPrisma()).category.create({ data: { name: "Kept in backup" } });

  // The next release ships one more migration.
  const release = path.join(tempRoot, "release");
  const migrations = path.join(release, "prisma", "migrations");
  fs.cpSync(path.join(process.cwd(), "prisma", "migrations"), migrations, { recursive: true });
  fs.mkdirSync(path.join(migrations, "99990101000000_next"));
  fs.writeFileSync(path.join(migrations, "99990101000000_next", "migration.sql"), 'CREATE TABLE "NextRelease" ("id" TEXT);');
  vi.spyOn(process, "cwd").mockReturnValue(release);

  expect((await initializeDatabase()).appliedMigrations).toEqual(["99990101000000_next"]);
  const files = snapshots();
  expect(files).toHaveLength(1);

  const backup = new PrismaClient({ datasources: { db: { url: toSqliteUrl(path.join(safetyDir(), files[0])) } } });
  try {
    expect(await backup.category.count({ where: { name: "Kept in backup" } })).toBe(1);
    const added = await backup.$queryRawUnsafe<unknown[]>(`SELECT name FROM sqlite_master WHERE name='NextRelease'`);
    expect(added).toHaveLength(0);
  } finally {
    await backup.$disconnect();
  }
});
