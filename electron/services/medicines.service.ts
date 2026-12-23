import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ensureDatabaseInitialized } from "../database/initialize";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { expiryToIso, fromPesewas, hasExpiry, recordAudit, requireRole, requireSession, ServiceError, toPesewas, type SessionUser } from "./context";
import { assertBatchNumberFree, createStockBatch, generateBatchNumber, resolveBatchExpiry } from "./stock-batches";

const SellUnitInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Pack name is required"),
  baseQuantity: z.number().int().min(2, "A pack must contain at least 2 base units"),
  sellingPrice: z.number().nonnegative(),
});

const MedicineCreateSchema = z.object({
  name: z.string().trim().min(1),
  genericName: z.string().trim().min(1),
  brandName: z.string().trim().optional().default(""),
  sku: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  categoryName: z.string().trim().optional(),
  description: z.string().optional().default(""),
  dosageForm: z.string().trim().min(1),
  unit: z.string().trim().optional().default("Strip (10s)"),
  strength: z.string().optional().default(""),
  barcode: z.string().trim().optional().nullable(),
  costPrice: z.number().nonnegative(),
  sellingPrice: z.number().nonnegative(),
  reorderLevel: z.number().int().nonnegative().default(20),
  requiresPrescription: z.boolean().default(false),
  /** The product does not expire (e.g. supplies); otherwise every batch needs an expiry date. */
  noExpiry: z.boolean().default(false),
  manufacturer: z.string().optional().default(""),
  /** Larger packs this medicine is also sold in. Stock and prices above are per `unit` (the base unit). */
  sellUnits: z.array(SellUnitInputSchema).max(10).optional(),
  imageUrl: z
    .string()
    .trim()
    .max(2_000_000, "Medicine image is too large (max ~1.5 MB).")
    .optional()
    .refine((val) => !val || val.startsWith("data:image/"), {
      message: "Medicine image must be a valid image file.",
    }),
  initialBatch: z
    .object({
      /** Blank: a batch number is generated. */
      batchNumber: z.string().trim().optional().default(""),
      quantity: z.number().int().nonnegative(),
      /** Required unless the medicine is marked noExpiry. */
      expiryDate: z.string().trim().optional().default(""),
      supplierId: z.string().optional(),
    })
    .optional(),
});

/** One stock batch as edited on the medicine form. No id: a new batch. */
const BatchEditSchema = z.object({
  id: z.string().optional(),
  /** Blank: keep the current number, or generate one for a new batch. */
  batchNumber: z.string().trim().optional().default(""),
  /** Required unless the medicine is marked noExpiry (then ignored). */
  expiryDate: z.string().trim().optional().default(""),
  quantity: z.number().int().nonnegative("Batch quantity cannot be negative."),
  /** The quantity the form was opened with, so a sale made meanwhile is not silently overwritten. */
  originalQuantity: z.number().int().optional(),
});

const MedicineUpdateSchema = MedicineCreateSchema.partial()
  .omit({ initialBatch: true })
  .extend({
    batches: z.array(BatchEditSchema).max(200).optional(),
    stockReason: z.string().trim().optional(),
  });

const ChangeBaseUnitSchema = z.object({
  newUnit: z.string().trim().min(1, "Enter the smaller unit, e.g. Tablet"),
  perCurrentUnit: z.number().int().min(2, "Enter how many smaller units are in one current unit (at least 2)").max(10000),
  newSellingPrice: z.number().nonnegative(),
});

type SellUnitRow = { id: string; name: string; baseQuantity: number; sellingPrice: number };

function mapSellUnits(units: SellUnitRow[] | undefined) {
  return [...(units ?? [])]
    .sort((a, b) => a.baseQuantity - b.baseQuantity)
    .map((u) => ({ id: u.id, name: u.name, baseQuantity: u.baseQuantity, sellingPrice: fromPesewas(u.sellingPrice) }));
}

const MedicinesCatalogQuerySchema = z.object({
  search: z.string().optional().default(""),
  category: z.string().optional().default("All"),
  stockStatus: z.enum(["all", "in-stock", "low-stock", "out-of-stock"]).optional().default("all"),
  prescription: z.enum(["all", "rx", "otc"]).optional().default("all"),
  status: z.enum(["active", "archived", "all"]).optional().default("active"),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

function mapCatalogMedicine(
  m: {
    id: string;
    name: string;
    genericName: string;
    brandName: string;
    sku: string;
    barcode: string | null;
    categoryId: string;
    category: { name: string };
    dosageForm: string;
    unit: string;
    strength: string;
    costPrice: number;
    sellingPrice: number;
    reorderLevel: number;
    requiresPrescription: boolean;
    noExpiry: boolean;
    manufacturer: string;
    description: string;
    isActive: boolean;
    batches: Array<{ quantity: number; expiryDate: Date }>;
    sellUnits?: SellUnitRow[];
  },
  now: Date,
  imageUrl = ""
) {
  const totalStock = m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
  const sellableBatches = m.batches.filter((b) => b.quantity > 0 && b.expiryDate > now);
  const sellableStock = sellableBatches.reduce((s, b) => s + b.quantity, 0);
  const expiredStock = Math.max(0, totalStock - sellableStock);
  return {
    id: m.id,
    name: m.name,
    genericName: m.genericName,
    brandName: m.brandName,
    sku: m.sku,
    barcode: m.barcode ?? "",
    categoryId: m.categoryId,
    category: m.category.name,
    dosageForm: m.dosageForm,
    unit: m.unit,
    strength: m.strength,
    costPrice: fromPesewas(m.costPrice),
    sellingPrice: fromPesewas(m.sellingPrice),
    reorderLevel: m.reorderLevel,
    requiresPrescription: m.requiresPrescription,
    noExpiry: m.noExpiry,
    manufacturer: m.manufacturer,
    description: m.description,
    imageUrl,
    isActive: m.isActive,
    sellUnits: mapSellUnits(m.sellUnits),
    totalStock,
    sellableStock,
    expiredStock,
    batchCount: m.batches.filter((b) => b.quantity > 0).length,
    nextExpiryDate: (sellableBatches[0] && expiryToIso(sellableBatches[0].expiryDate)) || null,
  };
}

export class MedicineService {
  private static imageColumnEnsured = false;

  static async ensureImageColumn(
    prisma: Pick<Awaited<ReturnType<typeof getPrisma>>, "$queryRawUnsafe" | "$executeRawUnsafe">
  ): Promise<void> {
    if (this.imageColumnEnsured) return;
    try {
      const cols = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
        `PRAGMA table_info("Medicine")`
      );
      if (!cols.some((c) => c.name === "imageUrl")) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE "Medicine" ADD COLUMN "imageUrl" TEXT NOT NULL DEFAULT ''`
        );
      }
      this.imageColumnEnsured = true;
    } catch {
      // Ignore if table doesn't exist yet; initializeDatabase handles creation
    }
  }

  static async readImageMap(
    prisma: Pick<Awaited<ReturnType<typeof getPrisma>>, "$queryRawUnsafe" | "$executeRawUnsafe">,
    medicineId?: string
  ): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    try {
      await this.ensureImageColumn(prisma);
      const rows = medicineId
        ? await prisma.$queryRawUnsafe<Array<{ id: string; imageUrl: string | null }>>(
            `SELECT "id", "imageUrl" FROM "Medicine" WHERE "id" = ?`,
            medicineId
          )
        : await prisma.$queryRawUnsafe<Array<{ id: string; imageUrl: string | null }>>(
            `SELECT "id", "imageUrl" FROM "Medicine" WHERE COALESCE("imageUrl", '') <> ''`
          );
      for (const r of rows) {
        if (r.imageUrl) map.set(r.id, r.imageUrl);
      }
    } catch {
      // Ignore if database isn't initialized yet
    }
    return map;
  }

  private static async writeImageUrl(
    tx: Pick<Awaited<ReturnType<typeof getPrisma>>, "$queryRawUnsafe" | "$executeRawUnsafe">,
    medicineId: string,
    imageUrl: string
  ): Promise<void> {
    await this.ensureImageColumn(tx);
    await tx.$executeRawUnsafe(
      `UPDATE "Medicine" SET "imageUrl" = ? WHERE "id" = ?`,
      imageUrl,
      medicineId
    );
  }

  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const now = new Date();
    const [rows, imageMap] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        include: { category: true, sellUnits: true, batches: { orderBy: { expiryDate: "asc" } } },
        orderBy: { createdAt: "desc" },
      }),
      this.readImageMap(prisma),
    ]);
    return rows.map((m) => mapCatalogMedicine(m, now, imageMap.get(m.id) ?? ""));
  }

  static async getCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = MedicinesCatalogQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const statusWhere =
      q.status === "all" ? {} : { isActive: q.status === "active" };

    const [rows, activeRows, archivedMedicines, categories, settings, imageMap] = await Promise.all([
      prisma.medicine.findMany({
        where: statusWhere,
        include: { category: true, sellUnits: true, batches: { orderBy: { expiryDate: "asc" } } },
        orderBy: { createdAt: "desc" },
      }),
      q.status === "active"
        ? Promise.resolve(null)
        : prisma.medicine.findMany({
            where: { isActive: true },
            include: { category: true, sellUnits: true, batches: { orderBy: { expiryDate: "asc" } } },
          }),
      prisma.medicine.count({ where: { isActive: false } }),
      prisma.category.findMany({ orderBy: { name: "asc" } }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
      this.readImageMap(prisma),
    ]);

    const allMedicines = rows.map((m) => mapCatalogMedicine(m, now, imageMap.get(m.id) ?? ""));
    const activeSummarySource = activeRows
      ? activeRows.map((m) => mapCatalogMedicine(m, now, imageMap.get(m.id) ?? ""))
      : allMedicines;
    const term = q.search.trim().toLowerCase();

    const filtered = allMedicines.filter((m) => {
      const catOk = q.category === "All" || m.category === q.category;
      const rxOk =
        q.prescription === "all" ||
        (q.prescription === "rx" && m.requiresPrescription) ||
        (q.prescription === "otc" && !m.requiresPrescription);
      const stockOk =
        q.stockStatus === "all" ||
        (q.stockStatus === "in-stock" && m.totalStock > m.reorderLevel) ||
        (q.stockStatus === "low-stock" && m.totalStock <= m.reorderLevel) ||
        (q.stockStatus === "out-of-stock" && m.totalStock === 0);
      const termOk =
        !term ||
        m.name.toLowerCase().includes(term) ||
        m.genericName.toLowerCase().includes(term) ||
        m.brandName.toLowerCase().includes(term) ||
        m.sku.toLowerCase().includes(term) ||
        m.barcode.toLowerCase().includes(term);
      return catOk && rxOk && stockOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const medicines = filtered.slice(start, start + q.pageSize);

    const lowStockCount = activeSummarySource.filter((m) => m.totalStock <= m.reorderLevel).length;
    const outOfStockCount = activeSummarySource.filter((m) => m.totalStock === 0).length;
    const rxCount = activeSummarySource.filter((m) => m.requiresPrescription).length;
    const totalUnits = activeSummarySource.reduce((sum, m) => sum + m.totalStock, 0);
    const retailStockValue = Number(
      activeSummarySource.reduce((sum, m) => sum + m.sellableStock * m.sellingPrice, 0).toFixed(2)
    );

    return {
      medicines,
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        active: c.active,
      })),
      summary: {
        totalMedicines: activeSummarySource.length,
        archivedMedicines,
        categoriesCount: categories.length,
        lowStockCount,
        outOfStockCount,
        rxCount,
        totalUnits,
        retailStockValue,
      },
      pagination: {
        page,
        pageSize: q.pageSize,
        totalFiltered,
        totalPages,
      },
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getById(id: string, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const [m, imageMap] = await Promise.all([
      prisma.medicine.findUnique({
        where: { id },
        include: { category: true, sellUnits: true, batches: { orderBy: { expiryDate: "asc" } } },
      }),
      this.readImageMap(prisma, id),
    ]);
    if (!m) throw new ServiceError("NOT_FOUND", "Medicine not found.");
    return {
      id: m.id,
      name: m.name,
      genericName: m.genericName,
      brandName: m.brandName,
      sku: m.sku,
      barcode: m.barcode ?? "",
      categoryId: m.categoryId,
      category: m.category.name,
      dosageForm: m.dosageForm,
      unit: m.unit,
      strength: m.strength,
      costPrice: fromPesewas(m.costPrice),
      sellingPrice: fromPesewas(m.sellingPrice),
      reorderLevel: m.reorderLevel,
      requiresPrescription: m.requiresPrescription,
      noExpiry: m.noExpiry,
      manufacturer: m.manufacturer,
      description: m.description,
      imageUrl: imageMap.get(m.id) ?? "",
      sellUnits: mapSellUnits(m.sellUnits),
      batches: m.batches.map((b) => ({
        id: b.id,
        medicineId: b.medicineId,
        batchNumber: b.batchNumber,
        expiryDate: expiryToIso(b.expiryDate),
        quantity: b.quantity,
        costPrice: fromPesewas(b.costPrice),
        sellingPrice: fromPesewas(b.sellingPrice),
        receivedDate: b.receivedDate.toISOString().slice(0, 10),
        supplierId: b.supplierId ?? "",
      })),
    };
  }

  private static async resolveOrCreateCategoryId(
    tx: Pick<Awaited<ReturnType<typeof getPrisma>>, "category">,
    categoryId?: string,
    categoryName?: string
  ): Promise<string | undefined> {
    if (categoryId) return categoryId;
    const trimmed = categoryName?.trim();
    if (trimmed) {
      const existingCats = await tx.category.findMany();
      const matched = existingCats.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
      if (matched) return matched.id;
      const created = await tx.category.create({
        data: { name: trimmed, description: "", active: true },
      });
      return created.id;
    }
    return undefined;
  }

  private static async ensureMasterOptionName(
    tx: Pick<Awaited<ReturnType<typeof getPrisma>>, "masterOption">,
    kind: "dosageForm" | "unit",
    rawName: string
  ): Promise<string> {
    const trimmed = rawName.trim();
    if (!trimmed) return rawName;
    const existing = await tx.masterOption.findMany({ where: { kind } });
    const matched = existing.find((o) => o.name.toLowerCase() === trimmed.toLowerCase());
    if (matched) return matched.name;
    const created = await tx.masterOption.create({
      data: { kind, name: trimmed, description: "", active: true },
    });
    return created.name;
  }

  private static async generateUniqueSku(
    tx: Pick<Awaited<ReturnType<typeof getPrisma>>, "medicine">
  ): Promise<string> {
    const total = await tx.medicine.count();
    let seq = 2001 + total;
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = `MED-${seq + attempt}`;
      const exists = await tx.medicine.findUnique({ where: { sku: candidate }, select: { id: true } });
      if (!exists) return candidate;
    }
    while (true) {
      const candidate = `MED-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const exists = await tx.medicine.findUnique({ where: { sku: candidate }, select: { id: true } });
      if (!exists) return candidate;
    }
  }

  private static async assertUniqueMedicineIdentifiers(
    tx: Pick<Awaited<ReturnType<typeof getPrisma>>, "medicine">,
    sku?: string,
    barcode?: string | null,
    excludeId?: string
  ): Promise<void> {
    if (sku) {
      const existingSku = await tx.medicine.findUnique({
        where: { sku },
        select: { id: true, name: true, isActive: true },
      });
      if (existingSku && existingSku.id !== excludeId) {
        if (existingSku.isActive) {
          throw new ServiceError(
            "DUPLICATE_SKU",
            `SKU "${sku}" is already assigned to medicine "${existingSku.name}". Enter a different SKU or leave it blank to auto-generate.`
          );
        }
        throw new ServiceError(
          "DUPLICATE_SKU",
          `SKU "${sku}" belongs to archived medicine "${existingSku.name}". Switch the Medicines filter to Archived to restore or permanently delete it, or leave SKU blank to auto-generate.`
        );
      }
    }
    if (barcode) {
      const existingBarcode = await tx.medicine.findUnique({
        where: { barcode },
        select: { id: true, name: true, isActive: true },
      });
      if (existingBarcode && existingBarcode.id !== excludeId) {
        const statusHint = existingBarcode.isActive ? "" : " (archived)";
        throw new ServiceError(
          "DUPLICATE_BARCODE",
          `Barcode "${barcode}" is already assigned to${statusHint} medicine "${existingBarcode.name}".`
        );
      }
    }
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = MedicineCreateSchema.parse(rawInput);
    const prisma = await getPrisma();

    const requestedSku = input.sku?.trim() || "";
    const normalizedBarcode = input.barcode?.trim() || null;
    const costPesewas = toPesewas(input.costPrice);
    const sellPesewas = toPesewas(input.sellingPrice);

    const created = await prisma.$transaction(async (tx) => {
      await this.assertUniqueMedicineIdentifiers(tx, requestedSku || undefined, normalizedBarcode);
      const sku = requestedSku || (await this.generateUniqueSku(tx));

      let categoryId = await this.resolveOrCreateCategoryId(tx, input.categoryId, input.categoryName);
      if (!categoryId) {
        const firstCat = await tx.category.findFirst();
        if (!firstCat) throw new ServiceError("MISSING_CATEGORY", "Create a medicine category first.");
        categoryId = firstCat.id;
      }
      const dosageForm = await this.ensureMasterOptionName(tx, "dosageForm", input.dosageForm);
      const unit = await this.ensureMasterOptionName(tx, "unit", input.unit);

      const med = await tx.medicine.create({
        data: {
          name: input.name,
          genericName: input.genericName,
          brandName: input.brandName,
          sku,
          categoryId,
          description: input.description,
          dosageForm,
          unit,
          strength: input.strength,
          barcode: normalizedBarcode,
          costPrice: costPesewas,
          sellingPrice: sellPesewas,
          reorderLevel: input.reorderLevel,
          requiresPrescription: input.requiresPrescription,
          noExpiry: input.noExpiry,
          manufacturer: input.manufacturer,
        },
      });

      if (input.imageUrl) {
        await this.writeImageUrl(tx, med.id, input.imageUrl);
      }

      if (input.sellUnits) {
        await this.replaceSellUnits(tx, med.id, med.unit, input.sellUnits);
      }

      if (input.initialBatch && input.initialBatch.quantity > 0) {
        await createStockBatch(tx, {
          medicineId: med.id,
          batchNumber: input.initialBatch.batchNumber,
          expiryDate: input.initialBatch.expiryDate,
          noExpiry: med.noExpiry,
          quantity: input.initialBatch.quantity,
          costPrice: costPesewas,
          sellingPrice: sellPesewas,
          supplierId: input.initialBatch.supplierId,
          movementType: "PURCHASE",
          reference: med.sku,
          reason: "Initial opening stock",
          userId: actor.id,
        });
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_MEDICINE",
        entity: "Medicine",
        entityId: med.id,
        details: `Created ${med.name} (${med.sku})`,
      });
      return med;
    });

    return this.getById(created.id, actor);
  }

  static async update(id: string, rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    // Zod fills `.default()` values even for omitted keys of a partial schema, which would reset fields the
    // caller did not send (unit, reorder level, brand name...). Keep only the keys actually provided.
    const parsed = MedicineUpdateSchema.parse(rawInput);
    const provided = new Set(Object.keys(rawInput && typeof rawInput === "object" ? rawInput : {}));
    const input = Object.fromEntries(
      Object.entries(parsed).filter(([key]) => provided.has(key))
    ) as Partial<typeof parsed>;
    const prisma = await getPrisma();

    const nextSku = input.sku?.trim() || undefined;
    const nextBarcode = input.barcode !== undefined ? (input.barcode?.trim() || null) : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      await this.assertUniqueMedicineIdentifiers(tx, nextSku, nextBarcode, id);

      const categoryId = await this.resolveOrCreateCategoryId(tx, input.categoryId, input.categoryName);
      const dosageForm =
        input.dosageForm !== undefined ? await this.ensureMasterOptionName(tx, "dosageForm", input.dosageForm) : undefined;
      const unit =
        input.unit !== undefined ? await this.ensureMasterOptionName(tx, "unit", input.unit) : undefined;

      // Changing the base unit only relabels numbers: 10 Strips would silently become 10 Tablets. Once a
      // medicine has stock or history, the unit must be converted with changeBaseUnit ("Sell in smaller pieces").
      if (unit !== undefined) {
        const current = await tx.medicine.findUnique({
          where: { id },
          select: { unit: true, _count: { select: { batches: true, saleItems: true, purchaseItems: true, prescriptionItems: true } } },
        });
        if (!current) throw new ServiceError("NOT_FOUND", "Medicine not found.");
        const c = current._count;
        if (unit !== current.unit && c.batches + c.saleItems + c.purchaseItems + c.prescriptionItems > 0) {
          throw new ServiceError(
            "UNIT_LOCKED",
            `The stock unit cannot be changed from "${current.unit}" to "${unit}" because this medicine already has stock or ` +
              `history counted in ${current.unit}. To sell it in smaller pieces, use "Sell ${current.unit} in smaller pieces" on the edit page.`
          );
        }
      }

      const med = await tx.medicine.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.genericName !== undefined && { genericName: input.genericName }),
          ...(input.brandName !== undefined && { brandName: input.brandName }),
          ...(nextSku !== undefined && { sku: nextSku }),
          ...(categoryId !== undefined && { categoryId }),
          ...(input.description !== undefined && { description: input.description }),
          ...(dosageForm !== undefined && { dosageForm }),
          ...(unit !== undefined && { unit }),
          ...(input.strength !== undefined && { strength: input.strength }),
          ...(nextBarcode !== undefined && { barcode: nextBarcode }),
          ...(input.costPrice !== undefined && { costPrice: toPesewas(input.costPrice) }),
          ...(input.sellingPrice !== undefined && { sellingPrice: toPesewas(input.sellingPrice) }),
          ...(input.reorderLevel !== undefined && { reorderLevel: input.reorderLevel }),
          ...(input.requiresPrescription !== undefined && { requiresPrescription: input.requiresPrescription }),
          ...(input.noExpiry !== undefined && { noExpiry: input.noExpiry }),
          ...(input.manufacturer !== undefined && { manufacturer: input.manufacturer }),
        },
      });

      if (input.imageUrl !== undefined) {
        await this.writeImageUrl(tx, id, input.imageUrl);
      }

      if (input.sellUnits !== undefined) {
        await this.replaceSellUnits(tx, id, med.unit, input.sellUnits);
      } else if (unit !== undefined) {
        const clash = await tx.medicineSellUnit.findFirst({ where: { medicineId: id, name: med.unit } });
        if (clash) {
          throw new ServiceError("INVALID_SELL_UNIT", `"${med.unit}" is already one of this medicine's packs. Choose a different base unit.`);
        }
      }

      if (input.batches?.length) {
        await this.applyBatchEdits(tx, med, input.batches, input.stockReason?.trim() || "Edited on medicine form", actor);
      }

      // Unmarking "does not expire": stock on hand must get real expiry dates, or it would never be flagged.
      if (input.noExpiry === false) {
        const undated = (await tx.medicineBatch.findMany({ where: { medicineId: id, quantity: { gt: 0 } } })).filter(
          (b) => !hasExpiry(b.expiryDate)
        );
        if (undated.length > 0) {
          throw new ServiceError(
            "EXPIRY_REQUIRED",
            `Enter expiry dates for batch(es) ${undated.map((b) => b.batchNumber).join(", ")} before marking ${med.name} as expiring.`
          );
        }
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_MEDICINE",
        entity: "Medicine",
        entityId: med.id,
        details: `Updated ${med.name}`,
      });
      return med;
    });

    return this.getById(updated.id, actor);
  }

  /**
   * Applies batch edits from the medicine form: renames batches, changes expiry dates, and sets quantities.
   * A quantity change is recorded as an ADJUSTMENT stock movement with `reason`. Batches without an id are
   * created. Batches not listed are left as they are (never deleted, so sales history keeps its batch).
   */
  private static async applyBatchEdits(
    tx: Prisma.TransactionClient,
    med: { id: string; name: string; sku: string; costPrice: number; sellingPrice: number; noExpiry: boolean },
    edits: Array<z.infer<typeof BatchEditSchema>>,
    reason: string,
    actor: SessionUser
  ): Promise<void> {
    const reference = `ADJ-${Date.now().toString().slice(-5)}`;
    const existing = await tx.medicineBatch.findMany({ where: { medicineId: med.id } });
    const byId = new Map(existing.map((b) => [b.id, b]));

    for (const edit of edits.filter((e) => e.id)) {
      const batch = byId.get(edit.id!);
      if (!batch) throw new ServiceError("NOT_FOUND", "One of the stock batches no longer exists. Reload the page and try again.");

      const batchNumber = edit.batchNumber || batch.batchNumber;
      const expiryDate = resolveBatchExpiry(edit.expiryDate, med.noExpiry, `batch ${batchNumber}`);
      if (batchNumber !== batch.batchNumber) await assertBatchNumberFree(tx, med.id, batchNumber, batch.id);

      const delta = edit.quantity - batch.quantity;
      if (delta !== 0 && edit.originalQuantity !== undefined && edit.originalQuantity !== batch.quantity) {
        throw new ServiceError(
          "STOCK_CHANGED",
          `Stock of batch ${batch.batchNumber} changed to ${batch.quantity} while you were editing (for example, a sale). Reload the page and enter the quantity again.`
        );
      }
      const renamed = batchNumber !== batch.batchNumber;
      const redated = expiryDate.getTime() !== batch.expiryDate.getTime();
      if (!renamed && !redated && delta === 0) continue;

      if (delta !== 0) {
        // Guarded update: only applies if no sale changed the batch since it was read above.
        const guard = await tx.medicineBatch.updateMany({
          where: { id: batch.id, quantity: batch.quantity },
          data: { quantity: edit.quantity, batchNumber, expiryDate },
        });
        if (guard.count !== 1) {
          throw new ServiceError("STOCK_CHANGED", `Stock of batch ${batch.batchNumber} changed while saving. Reload the page and try again.`);
        }
        await tx.stockMovement.create({
          data: {
            medicineId: med.id,
            batchId: batch.id,
            movementType: "ADJUSTMENT",
            quantity: delta,
            previousQuantity: batch.quantity,
            newQuantity: edit.quantity,
            reference,
            reason,
            userId: actor.id,
          },
        });
      } else {
        await tx.medicineBatch.update({ where: { id: batch.id }, data: { batchNumber, expiryDate } });
      }

      const changes: string[] = [];
      if (renamed) changes.push(`batch no. ${batch.batchNumber} -> ${batchNumber}`);
      if (redated) changes.push(`expiry ${expiryToIso(batch.expiryDate) || "none"} -> ${expiryToIso(expiryDate) || "none"}`);
      if (delta !== 0) changes.push(`qty ${batch.quantity} -> ${edit.quantity} (${reason})`);
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_BATCH",
        entity: "MedicineBatch",
        entityId: batch.id,
        details: `${med.name} (${batchNumber}): ${changes.join(", ")}`,
      });
    }

    for (const edit of edits.filter((e) => !e.id && e.quantity > 0)) {
      const batch = await createStockBatch(tx, {
        medicineId: med.id,
        batchNumber: edit.batchNumber || (await generateBatchNumber(tx, med.id)),
        expiryDate: edit.expiryDate,
        noExpiry: med.noExpiry,
        quantity: edit.quantity,
        costPrice: med.costPrice,
        sellingPrice: med.sellingPrice,
        movementType: "ADJUSTMENT",
        reference,
        reason,
        userId: actor.id,
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_BATCH",
        entity: "MedicineBatch",
        entityId: batch.id,
        details: `${med.name} (${batch.batchNumber}): new batch of ${edit.quantity}, exp ${expiryToIso(batch.expiryDate) || "none"} (${reason})`,
      });
    }
  }

  /**
   * Makes the medicine's pack list exactly `units`: updates listed packs (matched by id), creates new ones,
   * and deletes the rest. Past sales keep their own copy of the unit name and size, so deleting is safe.
   */
  private static async replaceSellUnits(
    tx: Pick<Awaited<ReturnType<typeof getPrisma>>, "medicineSellUnit" | "masterOption">,
    medicineId: string,
    baseUnit: string,
    units: Array<z.infer<typeof SellUnitInputSchema>>
  ): Promise<void> {
    const seen = new Set<string>([baseUnit.trim().toLowerCase()]);
    const resolved: Array<{ id?: string; name: string; baseQuantity: number; sellingPrice: number }> = [];
    for (const u of units) {
      const name = await this.ensureMasterOptionName(tx, "unit", u.name);
      const key = name.toLowerCase();
      if (key === baseUnit.trim().toLowerCase()) {
        throw new ServiceError("INVALID_SELL_UNIT", `A pack cannot have the same name as the base unit "${baseUnit}".`);
      }
      if (seen.has(key)) {
        throw new ServiceError("INVALID_SELL_UNIT", `Pack "${name}" is listed more than once.`);
      }
      seen.add(key);
      resolved.push({ id: u.id, name, baseQuantity: u.baseQuantity, sellingPrice: toPesewas(u.sellingPrice) });
    }

    const existing = await tx.medicineSellUnit.findMany({ where: { medicineId } });
    const keepIds = new Set(resolved.map((u) => u.id).filter((id): id is string => !!id && existing.some((e) => e.id === id)));
    await tx.medicineSellUnit.deleteMany({ where: { medicineId, id: { notIn: Array.from(keepIds) } } });
    for (const u of resolved) {
      const data = { name: u.name, baseQuantity: u.baseQuantity, sellingPrice: u.sellingPrice };
      if (u.id && keepIds.has(u.id)) {
        await tx.medicineSellUnit.update({ where: { id: u.id }, data });
      } else {
        await tx.medicineSellUnit.create({ data: { medicineId, ...data } });
      }
    }
  }

  /**
   * Splits a medicine's base unit into a smaller one so it can be sold loose, e.g. a medicine stocked by the
   * "Strip" becomes stocked by the "Tablet", with "Strip" (= perCurrentUnit tablets) kept as a pack.
   * Rescales every stored quantity of this medicine (batches, past sales, returns, purchases, prescriptions,
   * stock movements, reorder level) so history and stock stay consistent. Money totals do not change;
   * per-base-unit costs are divided and rounded to the nearest pesewa.
   */
  static async changeBaseUnit(id: string, rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = ChangeBaseUnitSchema.parse(rawInput);
    const prisma = await getPrisma();
    const n = input.perCurrentUnit;
    const divide = (pesewas: number) => Math.round(pesewas / n);

    await prisma.$transaction(async (tx) => {
      const med = await tx.medicine.findUnique({ where: { id }, include: { sellUnits: true, batches: true } });
      if (!med) throw new ServiceError("NOT_FOUND", "Medicine not found.");
      const oldUnit = med.unit;
      const newUnit = await this.ensureMasterOptionName(tx, "unit", input.newUnit);
      if (newUnit.toLowerCase() === oldUnit.toLowerCase()) {
        throw new ServiceError("INVALID_SELL_UNIT", `The smaller unit must be different from "${oldUnit}".`);
      }
      if (med.sellUnits.some((u) => u.name.toLowerCase() === newUnit.toLowerCase())) {
        throw new ServiceError("INVALID_SELL_UNIT", `"${newUnit}" is already one of this medicine's packs.`);
      }

      await tx.medicine.update({
        where: { id },
        data: {
          unit: newUnit,
          costPrice: divide(med.costPrice),
          sellingPrice: toPesewas(input.newSellingPrice),
          reorderLevel: med.reorderLevel * n,
        },
      });
      await tx.medicineSellUnit.updateMany({ where: { medicineId: id }, data: { baseQuantity: { multiply: n } } });
      await tx.medicineSellUnit.create({
        data: { medicineId: id, name: oldUnit, baseQuantity: n, sellingPrice: med.sellingPrice },
      });

      for (const b of med.batches) {
        await tx.medicineBatch.update({
          where: { id: b.id },
          data: { quantity: b.quantity * n, costPrice: divide(b.costPrice), sellingPrice: divide(b.sellingPrice) },
        });
      }

      await tx.$executeRawUnsafe(
        `UPDATE "SaleItem" SET "quantity" = "quantity" * ?, "unitSize" = "unitSize" * ?,
           "unitCost" = CAST(ROUND("unitCost" * 1.0 / ?) AS INTEGER),
           "unitName" = CASE WHEN "unitName" = '' THEN ? ELSE "unitName" END
         WHERE "medicineId" = ?`,
        n, n, n, oldUnit, id
      );
      await tx.$executeRawUnsafe(
        `UPDATE "PurchaseItem" SET "unitSize" = "unitSize" * ?,
           "unitName" = CASE WHEN "unitName" = '' THEN ? ELSE "unitName" END
         WHERE "medicineId" = ?`,
        n, oldUnit, id
      );
      await tx.$executeRawUnsafe(
        `UPDATE "StockMovement" SET "quantity" = "quantity" * ?, "previousQuantity" = "previousQuantity" * ?,
           "newQuantity" = "newQuantity" * ? WHERE "medicineId" = ?`,
        n, n, n, id
      );
      await tx.$executeRawUnsafe(`UPDATE "PrescriptionItem" SET "quantity" = "quantity" * ? WHERE "medicineId" = ?`, n, id);

      // Returns store their lines as JSON; lines in the old base unit become packs of n.
      const returns = await tx.saleReturn.findMany({ where: { sale: { items: { some: { medicineId: id } } } } });
      for (const r of returns) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(r.itemsJson);
        } catch {
          continue;
        }
        if (!Array.isArray(parsed)) continue;
        let changed = false;
        const next = parsed.map((it: Record<string, unknown>) => {
          if (it?.medicineId !== id) return it;
          changed = true;
          return { ...it, unitName: (it.unitName as string) || oldUnit, unitSize: (Number(it.unitSize) || 1) * n };
        });
        if (changed) await tx.saleReturn.update({ where: { id: r.id }, data: { itemsJson: JSON.stringify(next) } });
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CHANGE_BASE_UNIT",
        entity: "Medicine",
        entityId: id,
        details: `${med.name}: stock unit changed from ${oldUnit} to ${newUnit} (1 ${oldUnit} = ${n} ${newUnit})`,
      });
    });

    return this.getById(id, actor);
  }

  static async archive(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();
    const existing = await prisma.medicine.findUnique({ where: { id } });
    if (!existing || !existing.isActive) {
      throw new ServiceError("NOT_FOUND", "Medicine not found.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.medicine.update({
        where: { id },
        data: { isActive: false },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "ARCHIVE_MEDICINE",
        entity: "Medicine",
        entityId: id,
        details: `Archived ${existing.name} (${existing.sku})`,
      });
    });

    return { ok: true as const, id };
  }

  static async restore(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();
    const existing = await prisma.medicine.findUnique({ where: { id } });
    if (!existing || existing.isActive) {
      throw new ServiceError("NOT_FOUND", "Archived medicine not found.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.medicine.update({
        where: { id },
        data: { isActive: true },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "RESTORE_MEDICINE",
        entity: "Medicine",
        entityId: id,
        details: `Restored ${existing.name} (${existing.sku})`,
      });
    });

    return { ok: true as const, id };
  }

  static async deletePermanent(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();
    const existing = await prisma.medicine.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            saleItems: true,
            purchaseItems: true,
            prescriptionItems: true,
          },
        },
      },
    });
    if (!existing) {
      throw new ServiceError("NOT_FOUND", "Medicine not found.");
    }

    const { saleItems, purchaseItems, prescriptionItems } = existing._count;
    if (saleItems > 0 || purchaseItems > 0 || prescriptionItems > 0) {
      const reasons: string[] = [];
      if (saleItems > 0) reasons.push(`${saleItems} sale(s)`);
      if (purchaseItems > 0) reasons.push(`${purchaseItems} purchase(s)`);
      if (prescriptionItems > 0) reasons.push(`${prescriptionItems} prescription(s)`);
      throw new ServiceError(
        "MEDICINE_IN_USE",
        `Cannot permanently delete "${existing.name}" because it is linked to ${reasons.join(", ")}. Archive it instead to preserve transaction history.`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.medicine.delete({ where: { id } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DELETE_MEDICINE_PERMANENT",
        entity: "Medicine",
        entityId: id,
        details: `Permanently deleted ${existing.name} (${existing.sku})`,
      });
    });

    return { ok: true as const, id };
  }

  static async getCategories(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.category.findMany({
      include: {
        _count: {
          select: { medicines: { where: { isActive: true } } },
        },
      },
      orderBy: { name: "asc" },
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      active: c.active,
      medicineCount: c._count.medicines,
    }));
  }

  static async getCategoriesOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = z
      .object({
        search: z.string().optional().default(""),
        status: z.enum(["all", "active", "inactive"]).optional().default("all"),
        sortBy: z.enum(["name-asc", "medicines-desc", "value-desc"]).optional().default("name-asc"),
      })
      .parse(rawQuery ?? {});

    const prisma = await getPrisma();
    const [rows, activeMedicinesCount, masterOptionRows, settings] = await Promise.all([
      prisma.category.findMany({
        include: {
          _count: {
            select: { medicines: true },
          },
          medicines: {
            where: { isActive: true },
            select: {
              id: true,
              sellingPrice: true,
              batches: { select: { quantity: true, expiryDate: true } },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.medicine.count({ where: { isActive: true } }),
      prisma.masterOption.groupBy({
        by: ["kind"],
        _count: { _all: true },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const masterCountsMap = new Map<string, number>();
    for (const g of masterOptionRows) {
      masterCountsMap.set(g.kind, g._count._all);
    }

    const now = new Date();
    const allCategories = rows.map((c) => {
      let totalUnits = 0;
      let retailPesewas = 0;
      for (const m of c.medicines) {
        const medUnits = m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
        totalUnits += medUnits;
        // Only sellable (non-expired) stock has a retail value, as on the Medicines and Inventory pages.
        const sellableUnits = m.batches.filter((b) => b.expiryDate > now).reduce((s, b) => s + Math.max(0, b.quantity), 0);
        retailPesewas += sellableUnits * m.sellingPrice;
      }
      return {
        id: c.id,
        name: c.name,
        description: c.description,
        active: c.active,
        medicineCount: c.medicines.length,
        totalMedicinesCount: c._count.medicines,
        totalUnits,
        retailStockValue: fromPesewas(retailPesewas),
      };
    });

    const term = q.search.trim().toLowerCase();
    const categories = allCategories
      .filter((c) => {
        const statusOk =
          q.status === "all" ||
          (q.status === "active" && c.active) ||
          (q.status === "inactive" && !c.active);
        const termOk =
          !term ||
          c.name.toLowerCase().includes(term) ||
          c.description.toLowerCase().includes(term);
        return statusOk && termOk;
      })
      .sort((a, b) => {
        if (q.sortBy === "medicines-desc") return b.medicineCount - a.medicineCount || a.name.localeCompare(b.name);
        if (q.sortBy === "value-desc") return b.retailStockValue - a.retailStockValue || a.name.localeCompare(b.name);
        return a.name.localeCompare(b.name);
      });

    const activeCategories = allCategories.filter((c) => c.active).length;

    return {
      categories,
      medicinesCount: activeMedicinesCount,
      masterCounts: {
        categories: allCategories.length,
        units: masterCountsMap.get("unit") ?? 0,
        dosageForms: masterCountsMap.get("dosageForm") ?? 0,
        paymentMethods: masterCountsMap.get("paymentMethod") ?? 0,
      },
      summary: {
        totalCategories: allCategories.length,
        activeCategories,
        inactiveCategories: allCategories.length - activeCategories,
        assignedMedicines: activeMedicinesCount,
      },
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async createCategory(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = z
      .object({
        name: z.string().trim().min(1, "Category name is required"),
        description: z.string().trim().optional().default(""),
      })
      .parse(rawInput);
    const prisma = await getPrisma();

    const existing = await prisma.category.findMany({ select: { name: true } });
    if (existing.some((c) => c.name.toLowerCase() === input.name.toLowerCase())) {
      throw new ServiceError("DUPLICATE_CATEGORY", `Category "${input.name}" already exists.`);
    }

    const created = await prisma.$transaction(async (tx) => {
      const cat = await tx.category.create({
        data: { name: input.name, description: input.description, active: true },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_CATEGORY",
        entity: "Category",
        entityId: cat.id,
        details: `Created category ${cat.name}`,
      });
      return cat;
    });

    return { ...created, medicineCount: 0, totalMedicinesCount: 0 };
  }

  static async updateCategory(id: string, rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = z
      .object({
        name: z.string().trim().min(1, "Category name is required").optional(),
        description: z.string().trim().optional(),
        active: z.boolean().optional(),
      })
      .parse(rawInput);
    const prisma = await getPrisma();

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) throw new ServiceError("NOT_FOUND", "Category not found.");

    if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
      const all = await prisma.category.findMany({ select: { id: true, name: true } });
      if (all.some((c) => c.id !== id && c.name.toLowerCase() === input.name!.toLowerCase())) {
        throw new ServiceError("DUPLICATE_CATEGORY", `Category "${input.name}" already exists.`);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const cat = await tx.category.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.active !== undefined && { active: input.active }),
        },
        include: {
          medicines: { where: { isActive: true }, select: { id: true } },
          _count: { select: { medicines: true } },
        },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_CATEGORY",
        entity: "Category",
        entityId: cat.id,
        details: `Updated category ${cat.name}`,
      });
      return cat;
    });

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      active: updated.active,
      medicineCount: updated.medicines.length,
      totalMedicinesCount: updated._count.medicines,
    };
  }

  static async toggleCategory(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();
    const c = await prisma.category.findUnique({ where: { id } });
    if (!c) throw new ServiceError("NOT_FOUND", "Category not found.");

    return prisma.$transaction(async (tx) => {
      const updated = await tx.category.update({ where: { id }, data: { active: !c.active } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "TOGGLE_CATEGORY",
        entity: "Category",
        entityId: id,
        details: `${updated.active ? "Activated" : "Deactivated"} category ${updated.name}`,
      });
      return updated;
    });
  }

  static async deleteCategory(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN"]);
    const prisma = await getPrisma();
    const existing = await prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { medicines: true } } },
    });
    if (!existing) throw new ServiceError("NOT_FOUND", "Category not found.");
    if (existing._count.medicines > 0) {
      throw new ServiceError(
        "CATEGORY_IN_USE",
        `Cannot delete "${existing.name}" because ${existing._count.medicines} medicine(s) are assigned to it.`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DELETE_CATEGORY",
        entity: "Category",
        entityId: id,
        details: `Deleted category ${existing.name}`,
      });
    });

    return { ok: true as const, id };
  }

  static async getMasterOptions(kind?: string, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    await ensureDatabaseInitialized();
    const prisma = await getPrisma();
    return prisma.masterOption.findMany({
      where: kind ? { kind } : undefined,
      orderBy: { name: "asc" },
    });
  }

  private static async getMasterUsageMap(
    prisma: Awaited<ReturnType<typeof getPrisma>>,
    kind: "dosageForm" | "unit" | "paymentMethod"
  ): Promise<Map<string, number>> {
    const usage = new Map<string, number>();
    if (kind === "unit") {
      // A unit is in use as a medicine's base unit or as one of its packs.
      const [grouped, packs] = await Promise.all([
        prisma.medicine.groupBy({ by: ["unit"], _count: { _all: true } }),
        prisma.medicineSellUnit.groupBy({ by: ["name"], _count: { _all: true } }),
      ]);
      for (const g of grouped) usage.set(g.unit, g._count._all);
      for (const g of packs) usage.set(g.name, (usage.get(g.name) ?? 0) + g._count._all);
      return usage;
    }
    if (kind === "dosageForm") {
      const grouped = await prisma.medicine.groupBy({ by: ["dosageForm"], _count: { _all: true } });
      for (const g of grouped) usage.set(g.dosageForm, g._count._all);
      return usage;
    }
    const [salesG, payG, expG] = await Promise.all([
      prisma.sale.groupBy({ by: ["paymentMethod"], _count: { _all: true } }),
      prisma.payment.groupBy({ by: ["paymentMethod"], _count: { _all: true } }),
      prisma.expense.groupBy({ by: ["paymentMethod"], _count: { _all: true } }),
    ]);
    for (const row of [...salesG, ...payG, ...expG]) {
      usage.set(row.paymentMethod, (usage.get(row.paymentMethod) ?? 0) + row._count._all);
    }
    return usage;
  }

  static async getMasterOptionsOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = z
      .object({
        kind: z.enum(["dosageForm", "unit", "paymentMethod"]),
        search: z.string().optional().default(""),
        status: z.enum(["all", "active", "inactive"]).optional().default("all"),
      })
      .parse(rawQuery);

    const prisma = await getPrisma();
    const [rows, usageMap, groupCounts, categoriesCount] = await Promise.all([
      prisma.masterOption.findMany({
        where: { kind: q.kind },
        orderBy: { name: "asc" },
      }),
      this.getMasterUsageMap(prisma, q.kind),
      prisma.masterOption.groupBy({
        by: ["kind"],
        _count: { _all: true },
      }),
      prisma.category.count(),
    ]);

    const masterCountsMap = new Map<string, number>();
    for (const g of groupCounts) masterCountsMap.set(g.kind, g._count._all);

    const allOptions = rows.map((r) => ({
      id: r.id,
      kind: r.kind as "dosageForm" | "unit" | "paymentMethod",
      name: r.name,
      description: r.description,
      active: r.active,
      usageCount: usageMap.get(r.name) ?? 0,
    }));

    const term = q.search.trim().toLowerCase();
    const options = allOptions.filter((o) => {
      const statusOk =
        q.status === "all" ||
        (q.status === "active" && o.active) ||
        (q.status === "inactive" && !o.active);
      const termOk =
        !term || o.name.toLowerCase().includes(term) || o.description.toLowerCase().includes(term);
      return statusOk && termOk;
    });

    const activeOptions = allOptions.filter((o) => o.active).length;
    const inUseOptions = allOptions.filter((o) => o.usageCount > 0).length;

    return {
      kind: q.kind,
      options,
      masterCounts: {
        categories: categoriesCount,
        units: masterCountsMap.get("unit") ?? 0,
        dosageForms: masterCountsMap.get("dosageForm") ?? 0,
        paymentMethods: masterCountsMap.get("paymentMethod") ?? 0,
      },
      summary: {
        totalOptions: allOptions.length,
        activeOptions,
        inactiveOptions: allOptions.length - activeOptions,
        inUseOptions,
      },
    };
  }

  static async createMasterOption(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = z
      .object({
        kind: z.enum(["dosageForm", "unit", "paymentMethod"]),
        name: z.string().trim().min(1, "Name is required"),
        description: z.string().trim().optional().default(""),
        active: z.boolean().optional().default(true),
      })
      .parse(rawInput);

    const prisma = await getPrisma();
    const existing = await prisma.masterOption.findMany({
      where: { kind: input.kind },
      select: { name: true },
    });
    if (existing.some((e) => e.name.toLowerCase() === input.name.toLowerCase())) {
      throw new ServiceError("DUPLICATE_MASTER_OPTION", `"${input.name}" already exists.`);
    }

    const created = await prisma.$transaction(async (tx) => {
      const opt = await tx.masterOption.create({
        data: {
          kind: input.kind,
          name: input.name,
          description: input.description || "Standard entry",
          active: input.active,
        },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_MASTER_OPTION",
        entity: "MasterOption",
        entityId: opt.id,
        details: `Created ${input.kind}: ${opt.name}`,
      });
      return opt;
    });

    return { ...created, usageCount: 0 };
  }

  static async updateMasterOption(id: string, rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = z
      .object({
        name: z.string().trim().min(1, "Name is required").optional(),
        description: z.string().trim().optional(),
        active: z.boolean().optional(),
      })
      .parse(rawInput);

    const prisma = await getPrisma();
    const current = await prisma.masterOption.findUnique({ where: { id } });
    if (!current) throw new ServiceError("NOT_FOUND", "Master option not found.");

    if (input.name && input.name.toLowerCase() !== current.name.toLowerCase()) {
      const siblings = await prisma.masterOption.findMany({
        where: { kind: current.kind, id: { not: id } },
        select: { name: true },
      });
      if (siblings.some((s) => s.name.toLowerCase() === input.name!.toLowerCase())) {
        throw new ServiceError("DUPLICATE_MASTER_OPTION", `"${input.name}" already exists.`);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.masterOption.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.active !== undefined && { active: input.active }),
        },
      });

      if (input.name && input.name !== current.name) {
        if (current.kind === "unit") {
          await tx.medicine.updateMany({ where: { unit: current.name }, data: { unit: input.name } });
          await tx.medicineSellUnit.updateMany({ where: { name: current.name }, data: { name: input.name } });
        } else if (current.kind === "dosageForm") {
          await tx.medicine.updateMany({
            where: { dosageForm: current.name },
            data: { dosageForm: input.name },
          });
        } else if (current.kind === "paymentMethod") {
          await Promise.all([
            tx.sale.updateMany({
              where: { paymentMethod: current.name },
              data: { paymentMethod: input.name },
            }),
            tx.payment.updateMany({
              where: { paymentMethod: current.name },
              data: { paymentMethod: input.name },
            }),
            tx.expense.updateMany({
              where: { paymentMethod: current.name },
              data: { paymentMethod: input.name },
            }),
          ]);
        }
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_MASTER_OPTION",
        entity: "MasterOption",
        entityId: row.id,
        details: `Updated ${row.kind}: ${row.name}`,
      });
      return row;
    });

    const usageMap = await this.getMasterUsageMap(
      prisma,
      updated.kind as "dosageForm" | "unit" | "paymentMethod"
    );
    return { ...updated, usageCount: usageMap.get(updated.name) ?? 0 };
  }

  static async toggleMasterOption(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();
    const row = await prisma.masterOption.findUnique({ where: { id } });
    if (!row) throw new ServiceError("NOT_FOUND", "Option not found.");

    return prisma.$transaction(async (tx) => {
      const updated = await tx.masterOption.update({ where: { id }, data: { active: !row.active } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "TOGGLE_MASTER_OPTION",
        entity: "MasterOption",
        entityId: id,
        details: `${updated.active ? "Activated" : "Deactivated"} ${row.kind}: ${updated.name}`,
      });
      return updated;
    });
  }

  static async deleteMasterOption(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN"]);
    const prisma = await getPrisma();
    const row = await prisma.masterOption.findUnique({ where: { id } });
    if (!row) throw new ServiceError("NOT_FOUND", "Option not found.");

    const usageMap = await this.getMasterUsageMap(
      prisma,
      row.kind as "dosageForm" | "unit" | "paymentMethod"
    );
    const usageCount = usageMap.get(row.name) ?? 0;
    if (usageCount > 0) {
      throw new ServiceError(
        "MASTER_OPTION_IN_USE",
        `Cannot delete "${row.name}" because it is referenced by ${usageCount} existing record(s). Deactivate it instead.`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.masterOption.delete({ where: { id } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DELETE_MASTER_OPTION",
        entity: "MasterOption",
        entityId: id,
        details: `Deleted ${row.kind}: ${row.name}`,
      });
    });

    return { ok: true as const, id };
  }
}
