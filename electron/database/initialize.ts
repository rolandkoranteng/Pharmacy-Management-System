import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { disconnectPrisma, getPrisma, resolveDefaultBackupDir, ensureDirectory, resolveDatabasePath } from "./prisma";

function findMigrationsDir(): string {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    path.join(process.cwd(), "prisma", "migrations"),
    path.join(__dirname, "..", "..", "prisma", "migrations"),
    ...(resourcesPath ? [path.join(resourcesPath, "prisma", "migrations")] : []),
  ];
  for (const dir of candidates) {
    if (dir && fs.existsSync(dir)) {
      return dir;
    }
  }
  throw new Error(`Could not locate prisma/migrations directory. Checked: ${candidates.join(", ")}`);
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingleQuote = false;
  let inDoubleQuote = false;

  const lines = sql.split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!inSingleQuote && !inDoubleQuote && trimmed.startsWith("--")) {
      continue;
    }
    const line = rawLine + "\n";
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1];
      if (ch === "'" && !inDoubleQuote) {
        if (inSingleQuote && next === "'") {
          current += "''";
          i++;
          continue;
        }
        inSingleQuote = !inSingleQuote;
      } else if (ch === '"' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
      } else if (ch === ";" && !inSingleQuote && !inDoubleQuote) {
        const stmt = current.trim();
        if (stmt.length > 0) statements.push(stmt);
        current = "";
        continue;
      }
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail.length > 0) statements.push(tail);
  return statements;
}

export async function initializeDatabase(): Promise<{ dbPath: string; appliedMigrations: string[] }> {
  const dbPath = resolveDatabasePath();
  ensureDirectory(path.dirname(dbPath));
  ensureDirectory(resolveDefaultBackupDir());

  let prisma = await getPrisma();

  // If a pre-Prisma legacy database (_PharmaMigrations) exists with 0 users & 0 medicines,
  // archive it safely so Prisma's schema migrations initialize cleanly.
  const legacyCheck = await prisma.$queryRawUnsafe<{ name: string }[]>(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='_PharmaMigrations'`
  );
  if (legacyCheck.length > 0) {
    const prismaMigCheck = await prisma.$queryRawUnsafe<{ name: string }[]>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='_prisma_migrations'`
    );
    const hasPrismaRows =
      prismaMigCheck.length > 0
        ? (await prisma.$queryRawUnsafe<{ c: bigint | number }[]>(`SELECT COUNT(*) as c FROM "_prisma_migrations"`))[0]?.c ?? 0
        : 0;
    if (Number(hasPrismaRows) === 0) {
      const userCount = Number(
        (await prisma.$queryRawUnsafe<{ c: bigint | number }[]>(`SELECT COUNT(*) as c FROM "User"`))[0]?.c ?? 0
      );
      const medCount = Number(
        (await prisma.$queryRawUnsafe<{ c: bigint | number }[]>(`SELECT COUNT(*) as c FROM "Medicine"`))[0]?.c ?? 0
      );
      if (userCount === 0 && medCount === 0) {
        await disconnectPrisma();
        const archivePath = path.join(resolveDefaultBackupDir(), `legacy-empty-${Date.now()}.db`);
        for (const suffix of ["", "-wal", "-shm"]) {
          const f = `${dbPath}${suffix}`;
          if (fs.existsSync(f)) {
            if (suffix === "") fs.renameSync(f, archivePath);
            else fs.unlinkSync(f);
          }
        }
        prisma = await getPrisma();
      }
    }
  }

  // Ensure standard Prisma migrations tracking table exists
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    );
  `);

  const appliedRows = await prisma.$queryRawUnsafe<{ migration_name: string }[]>(
    `SELECT migration_name FROM "_prisma_migrations" WHERE rolled_back_at IS NULL`
  );
  const appliedSet = new Set(appliedRows.map((r) => r.migration_name));

  const migrationsDir = findMigrationsDir();
  const migrationFolders = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const newlyApplied: string[] = [];

  for (const folder of migrationFolders) {
    if (appliedSet.has(folder)) continue;
    const sqlPath = path.join(migrationsDir, folder, "migration.sql");
    if (!fs.existsSync(sqlPath)) continue;

    const sql = fs.readFileSync(sqlPath, "utf8");
    const checksum = crypto.createHash("sha256").update(sql).digest("hex");
    const statements = splitSqlStatements(sql);

    await prisma.$transaction(async (tx) => {
      for (const stmt of statements) {
        await tx.$executeRawUnsafe(stmt);
      }
      const id = crypto.randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count) VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?)`,
        id,
        checksum,
        folder,
        statements.length
      );
    });

    newlyApplied.push(folder);
  }

  // Seed default PharmacySettings and baseline master options ONLY if missing (never overwrite existing data)
  const existingSettings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
  if (!existingSettings) {
    await prisma.pharmacySettings.create({
      data: {
        id: "default",
        backupDirectory: resolveDefaultBackupDir(),
      },
    });
  }

  const categoryCount = await prisma.category.count();
  if (categoryCount === 0) {
    await prisma.category.createMany({
      data: [
        { name: "Antibiotics", description: "Prescription antibacterial agents" },
        { name: "Analgesics", description: "Pain relief and antipyretics" },
        { name: "Antimalarials", description: "ACTs and malaria prophylaxis" },
        { name: "Cardiovascular", description: "Antihypertensives and heart care" },
        { name: "Antidiabetics", description: "Oral hypoglycemics and insulin" },
        { name: "Gastrointestinal", description: "PPIs, antacids, and digestive health" },
        { name: "Antihistamines", description: "Allergy and sinus relief" },
        { name: "Respiratory", description: "Cough syrups and bronchodilators" },
        { name: "Vitamins & Supplements", description: "Multivitamins and immune boosters" },
      ],
    });
  }

  const masterCount = await prisma.masterOption.count();
  if (masterCount === 0) {
    await prisma.masterOption.createMany({
      data: [
        { kind: "dosageForm", name: "Tablet", description: "Oral compressed tablets" },
        { kind: "dosageForm", name: "Capsule", description: "Hard or soft gelatin capsules" },
        { kind: "dosageForm", name: "Syrup", description: "Liquid oral suspensions and syrups" },
        { kind: "dosageForm", name: "Injection", description: "Sterile vials and ampoules" },
        { kind: "dosageForm", name: "Cream / Ointment", description: "Topical dermatological preparations" },
        { kind: "dosageForm", name: "Effervescent", description: "Dissolvable oral tablets" },
        { kind: "unit", name: "Strip (10s)", description: "Blister strip of 10 units" },
        { kind: "unit", name: "Strip (14s)", description: "Blister strip of 14 units" },
        { kind: "unit", name: "Strip (30s)", description: "Monthly blister pack of 30 units" },
        { kind: "unit", name: "Box (20s)", description: "Retail box of 20 units" },
        { kind: "unit", name: "Pack (6s)", description: "Treatment course pack of 6" },
        { kind: "unit", name: "Pack (3s)", description: "3-day pack" },
        { kind: "unit", name: "Bottle (100ml)", description: "100ml amber glass or PET bottle" },
        { kind: "unit", name: "Tube (20s)", description: "Effervescent tube of 20 tablets" },
        { kind: "paymentMethod", name: "Cash", description: "Physical cash at POS counter" },
        { kind: "paymentMethod", name: "Mobile Money", description: "MTN MoMo, Telecel Cash, AT Money" },
        { kind: "paymentMethod", name: "Card", description: "Visa / Mastercard POS terminal" },
        { kind: "paymentMethod", name: "Insurance", description: "NHIS & Private Health Insurance" },
        { kind: "paymentMethod", name: "Bank Transfer", description: "Direct bank settlement for wholesale/credit" },
      ],
    });
  }

  return { dbPath, appliedMigrations: newlyApplied };
}
