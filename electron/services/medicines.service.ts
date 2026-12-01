import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { fromPesewas, recordAudit, requireRole, requireSession, ServiceError, toPesewas, type SessionUser } from "./context";

const MedicineCreateSchema = z.object({
  name: z.string().trim().min(1),
  genericName: z.string().trim().min(1),
  brandName: z.string().trim().optional().default(""),
  sku: z.string().trim().min(1).optional(),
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
  manufacturer: z.string().optional().default(""),
  initialBatch: z
    .object({
      batchNumber: z.string().trim().min(1),
      quantity: z.number().int().nonnegative(),
      expiryDate: z.string().min(4),
      supplierId: z.string().optional(),
    })
    .optional(),
});

const MedicineUpdateSchema = MedicineCreateSchema.partial().omit({ initialBatch: true });

const MedicinesCatalogQuerySchema = z.object({
  search: z.string().optional().default(""),
  category: z.string().optional().default("All"),
  stockStatus: z.enum(["all", "in-stock", "low-stock", "out-of-stock"]).optional().default("all"),
  prescription: z.enum(["all", "rx", "otc"]).optional().default("all"),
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
    manufacturer: string;
    description: string;
    batches: Array<{ quantity: number; expiryDate: Date }>;
  },
  now: Date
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
    manufacturer: m.manufacturer,
    description: m.description,
    totalStock,
    sellableStock,
    expiredStock,
    batchCount: m.batches.filter((b) => b.quantity > 0).length,
    nextExpiryDate: sellableBatches[0]?.expiryDate.toISOString().slice(0, 10) ?? null,
  };
}

export class MedicineService {
  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const now = new Date();
    const rows = await prisma.medicine.findMany({
      where: { isActive: true },
      include: { category: true, batches: { orderBy: { expiryDate: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((m) => mapCatalogMedicine(m, now));
  }

  static async getCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = MedicinesCatalogQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const [rows, categories, settings] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        include: { category: true, batches: { orderBy: { expiryDate: "asc" } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.category.findMany({ orderBy: { name: "asc" } }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const allMedicines = rows.map((m) => mapCatalogMedicine(m, now));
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

    const lowStockCount = allMedicines.filter((m) => m.totalStock <= m.reorderLevel).length;
    const outOfStockCount = allMedicines.filter((m) => m.totalStock === 0).length;
    const rxCount = allMedicines.filter((m) => m.requiresPrescription).length;
    const totalUnits = allMedicines.reduce((sum, m) => sum + m.totalStock, 0);
    const retailStockValue = Number(
      allMedicines.reduce((sum, m) => sum + m.sellableStock * m.sellingPrice, 0).toFixed(2)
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
        totalMedicines: allMedicines.length,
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
    const m = await prisma.medicine.findUnique({
      where: { id },
      include: { category: true, batches: { orderBy: { expiryDate: "asc" } } },
    });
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
      manufacturer: m.manufacturer,
      description: m.description,
      batches: m.batches.map((b) => ({
        id: b.id,
        medicineId: b.medicineId,
        batchNumber: b.batchNumber,
        expiryDate: b.expiryDate.toISOString().slice(0, 10),
        quantity: b.quantity,
        costPrice: fromPesewas(b.costPrice),
        sellingPrice: fromPesewas(b.sellingPrice),
        receivedDate: b.receivedDate.toISOString().slice(0, 10),
        supplierId: b.supplierId ?? "",
      })),
    };
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = MedicineCreateSchema.parse(rawInput);
    const prisma = await getPrisma();

    let categoryId = input.categoryId;
    if (!categoryId && input.categoryName) {
      const cat = await prisma.category.findUnique({ where: { name: input.categoryName } });
      if (cat) categoryId = cat.id;
    }
    if (!categoryId) {
      const firstCat = await prisma.category.findFirst();
      if (!firstCat) throw new ServiceError("MISSING_CATEGORY", "Create a medicine category first.");
      categoryId = firstCat.id;
    }

    const sku = input.sku || `MED-${Date.now().toString().slice(-6)}`;
    const costPesewas = toPesewas(input.costPrice);
    const sellPesewas = toPesewas(input.sellingPrice);

    const created = await prisma.$transaction(async (tx) => {
      const med = await tx.medicine.create({
        data: {
          name: input.name,
          genericName: input.genericName,
          brandName: input.brandName,
          sku,
          categoryId,
          description: input.description,
          dosageForm: input.dosageForm,
          unit: input.unit,
          strength: input.strength,
          barcode: input.barcode || null,
          costPrice: costPesewas,
          sellingPrice: sellPesewas,
          reorderLevel: input.reorderLevel,
          requiresPrescription: input.requiresPrescription,
          manufacturer: input.manufacturer,
        },
      });

      if (input.initialBatch && input.initialBatch.quantity > 0) {
        const batch = await tx.medicineBatch.create({
          data: {
            medicineId: med.id,
            batchNumber: input.initialBatch.batchNumber,
            expiryDate: new Date(input.initialBatch.expiryDate),
            quantity: input.initialBatch.quantity,
            costPrice: costPesewas,
            sellingPrice: sellPesewas,
            supplierId: input.initialBatch.supplierId || null,
          },
        });
        await tx.stockMovement.create({
          data: {
            medicineId: med.id,
            batchId: batch.id,
            movementType: "PURCHASE",
            quantity: input.initialBatch.quantity,
            previousQuantity: 0,
            newQuantity: input.initialBatch.quantity,
            reference: med.sku,
            reason: "Initial opening stock",
            userId: actor.id,
          },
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
    const input = MedicineUpdateSchema.parse(rawInput);
    const prisma = await getPrisma();

    let categoryId = input.categoryId;
    if (!categoryId && input.categoryName) {
      const cat = await prisma.category.findUnique({ where: { name: input.categoryName } });
      if (cat) categoryId = cat.id;
    }

    const updated = await prisma.medicine.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.genericName !== undefined && { genericName: input.genericName }),
        ...(input.brandName !== undefined && { brandName: input.brandName }),
        ...(input.sku !== undefined && { sku: input.sku }),
        ...(categoryId !== undefined && { categoryId }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.dosageForm !== undefined && { dosageForm: input.dosageForm }),
        ...(input.unit !== undefined && { unit: input.unit }),
        ...(input.strength !== undefined && { strength: input.strength }),
        ...(input.barcode !== undefined && { barcode: input.barcode || null }),
        ...(input.costPrice !== undefined && { costPrice: toPesewas(input.costPrice) }),
        ...(input.sellingPrice !== undefined && { sellingPrice: toPesewas(input.sellingPrice) }),
        ...(input.reorderLevel !== undefined && { reorderLevel: input.reorderLevel }),
        ...(input.requiresPrescription !== undefined && { requiresPrescription: input.requiresPrescription }),
        ...(input.manufacturer !== undefined && { manufacturer: input.manufacturer }),
      },
    });

    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "UPDATE_MEDICINE",
      entity: "Medicine",
      entityId: updated.id,
      details: `Updated ${updated.name}`,
    });

    return this.getById(updated.id, actor);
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
              batches: { select: { quantity: true } },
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

    const allCategories = rows.map((c) => {
      let totalUnits = 0;
      let retailPesewas = 0;
      for (const m of c.medicines) {
        const medUnits = m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
        totalUnits += medUnits;
        retailPesewas += medUnits * m.sellingPrice;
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
      const grouped = await prisma.medicine.groupBy({ by: ["unit"], _count: { _all: true } });
      for (const g of grouped) usage.set(g.unit, g._count._all);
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
