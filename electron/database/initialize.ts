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

/** Snapshots taken before migrations that are kept; older ones are deleted. */
const MIGRATION_BACKUP_KEEP = 5;

/** Saves a copy of the database before an update changes its structure. Throws if the copy cannot be made. */
async function backupBeforeMigrations(prisma: Awaited<ReturnType<typeof getPrisma>>): Promise<void> {
  const dir = path.join(resolveDefaultBackupDir(), "safety");
  const prefix = "pharmacare-before-update-";
  try {
    ensureDirectory(dir);
    const dest = path.join(dir, `${prefix}${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    await prisma.$executeRawUnsafe(`VACUUM INTO '${dest.replace(/\\/g, "/").replace(/'/g, "''")}';`);
  } catch (err) {
    throw new Error(
      `PharmaCare could not back up your data before updating the database, so nothing was changed. ` +
        `Check that the disk has free space, then open PharmaCare again. (${err instanceof Error ? err.message : String(err)})`
    );
  }
  const old = fs.readdirSync(dir).filter((f) => f.startsWith(prefix)).sort().reverse().slice(MIGRATION_BACKUP_KEEP);
  for (const name of old) {
    try {
      fs.unlinkSync(path.join(dir, name));
    } catch {
      // Locked file: try again next time.
    }
  }
}

let initializedDbPath: string | null = null;
let initInFlight: Promise<{ dbPath: string; appliedMigrations: string[] }> | null = null;

export async function ensureDatabaseInitialized(): Promise<void> {
  const dbPath = resolveDatabasePath();
  if (initializedDbPath === dbPath) return;
  if (!initInFlight) {
    initInFlight = initializeDatabase()
      .then((res) => {
        initializedDbPath = res.dbPath;
        return res;
      })
      .finally(() => {
        initInFlight = null;
      });
  }
  await initInFlight;
}

export async function initializeDatabase(): Promise<{ dbPath: string; appliedMigrations: string[] }> {
  const dbPath = resolveDatabasePath();
  initializedDbPath = dbPath;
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

  const hasPending = migrationFolders.some(
    (folder) => !appliedSet.has(folder) && fs.existsSync(path.join(migrationsDir, folder, "migration.sql"))
  );
  // A new install has no applied migrations and nothing to protect.
  if (hasPending && appliedSet.size > 0) {
    await backupBeforeMigrations(prisma);
  }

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
        // New installs: Cash starts each day at zero from day one.
        cashDrawerResetSince: new Date().toISOString().slice(0, 10),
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
        { name: "Medical Supplies", description: "Bandages, syringes, diagnostics, and consumables" },
      ],
    });
  }

  const masterCount = await prisma.masterOption.count();
  if (masterCount === 0) {
    await prisma.masterOption.createMany({
      data: [
        { kind: "dosageForm", name: "Tablet", description: "Oral compressed tablets" },
        { kind: "dosageForm", name: "Capsule", description: "Hard or soft gelatin capsules" },
        { kind: "dosageForm", name: "Syrup", description: "Oral liquid syrups" },
        { kind: "dosageForm", name: "Suspension", description: "Reconstitutable or liquid oral suspensions" },
        { kind: "dosageForm", name: "Injection", description: "Sterile injectable vials and ampoules" },
        { kind: "dosageForm", name: "Cream", description: "Topical medicated creams" },
        { kind: "dosageForm", name: "Ointment", description: "Oil-based topical ointments" },
        { kind: "dosageForm", name: "Gel", description: "Topical medicated gels" },
        { kind: "dosageForm", name: "Lotion", description: "Liquid topical emulsions and washes" },
        { kind: "dosageForm", name: "Eye Drops", description: "Ophthalmic dropper preparations" },
        { kind: "dosageForm", name: "Ear Drops", description: "Otic dropper preparations" },
        { kind: "dosageForm", name: "Nasal Spray", description: "Metered nasal spray preparations" },
        { kind: "dosageForm", name: "Inhaler (MDI / DPI)", description: "Metered-dose and dry-powder inhalers" },
        { kind: "dosageForm", name: "Spray", description: "Topical or throat spray preparations" },
        { kind: "dosageForm", name: "Suppository", description: "Rectal suppositories" },
        { kind: "dosageForm", name: "Pessary", description: "Vaginal pessaries" },
        { kind: "dosageForm", name: "Oral Powder", description: "Oral rehydration salts and soluble powders" },
        { kind: "dosageForm", name: "Solution", description: "Oral, antiseptic, or nebulizer solutions" },
        { kind: "dosageForm", name: "Lozenge", description: "Medicated throat lozenges" },
        { kind: "dosageForm", name: "Effervescent", description: "Dissolvable oral tablets" },
        { kind: "dosageForm", name: "Patch", description: "Transdermal medicated patches" },
        { kind: "dosageForm", name: "N/A (Non-Drug)", description: "Medical devices, consumables, and sundries" },
        { kind: "unit", name: "Piece", description: "Individual single item, device, or dose" },
        { kind: "unit", name: "Tablet", description: "Individual loose tablet" },
        { kind: "unit", name: "Capsule", description: "Individual loose capsule" },
        { kind: "unit", name: "Strip", description: "Blister strip of tablets or capsules" },
        { kind: "unit", name: "Strip (10s)", description: "Standard blister strip of 10 units" },
        { kind: "unit", name: "Pack", description: "Retail treatment pack or multi-pack" },
        { kind: "unit", name: "Box", description: "Retail or bulk dispensing box" },
        { kind: "unit", name: "Bottle", description: "Oral liquid, syrup, or tablet bottle" },
        { kind: "unit", name: "Dropper Bottle", description: "Eye, ear, or nasal dropper bottle" },
        { kind: "unit", name: "Tube", description: "Topical cream, gel, or ointment tube" },
        { kind: "unit", name: "Jar", description: "Ointment or bulk tablet jar" },
        { kind: "unit", name: "Sachet", description: "Single-dose powder or oral granules sachet" },
        { kind: "unit", name: "Vial", description: "Sterile injectable or multi-dose vial" },
        { kind: "unit", name: "Ampoule", description: "Single-dose glass injectable ampoule" },
        { kind: "unit", name: "Canister", description: "Metered-dose inhaler canister" },
        { kind: "unit", name: "Syringe", description: "Pre-filled or disposable syringe" },
        { kind: "unit", name: "Pair", description: "Paired item (e.g. examination gloves)" },
        { kind: "unit", name: "Roll", description: "Bandage, gauze, or adhesive plaster roll" },
        { kind: "unit", name: "Kit", description: "Complete diagnostic or treatment kit" },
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
