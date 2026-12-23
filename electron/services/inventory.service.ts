import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { buildCreatedAtRange, daysUntilExpiry, expiryToIso, fromPesewas, hasExpiry, recordAudit, requireRole, requireSession, ServiceError, type SessionUser } from "./context";
import { MedicineService } from "./medicines.service";
import { createStockBatch } from "./stock-batches";

const AdjustStockSchema = z
  .object({
    medicineId: z.string().min(1),
    /** The batch to adjust. Leave out and give `newBatch` to add stock as a new batch. */
    batchId: z.string().optional(),
    newBatch: z
      .object({
        /** Blank: a batch number is generated. */
        batchNumber: z.string().trim().optional().default(""),
        /** Required unless the medicine is marked noExpiry. */
        expiryDate: z.string().trim().optional().default(""),
      })
      .optional(),
    delta: z.number().int().refine((n) => n !== 0, "Adjustment quantity must be non-zero"),
    reason: z.string().trim().min(2, "Adjustment reason is required"),
  })
  .refine((v) => !!v.batchId || !!v.newBatch, { message: "Choose a batch, or add the stock as a new batch." })
  .refine((v) => !v.newBatch || v.delta > 0, { message: "A new batch can only be added with an increase (+)." });

const StockOverviewQuerySchema = z.object({
  search: z.string().optional().default(""),
  category: z.string().optional().default("All"),
  status: z.enum(["all", "in-stock", "low-stock", "out-of-stock"]).optional().default("all"),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

const BatchesQuerySchema = z.object({
  search: z.string().optional().default(""),
  status: z.enum(["all", "healthy", "expiring", "expired", "depleted"]).optional().default("all"),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

const AdjustmentsQuerySchema = z.object({
  search: z.string().optional().default(""),
  direction: z.enum(["all", "increase", "decrease"]).optional().default("all"),
});

const LowStockQuerySchema = z.object({
  search: z.string().optional().default(""),
  category: z.string().optional().default("All"),
  severity: z.enum(["all", "out-of-stock", "low-only"]).optional().default("all"),
});

const ExpiringQuerySchema = z.object({
  search: z.string().optional().default(""),
  status: z.enum(["all", "expired", "expiring"]).optional().default("all"),
  days: z.number().int().min(1).max(365).optional(),
});

const MovementsQuerySchema = z.object({
  search: z.string().optional().default(""),
  type: z.enum(["all", "sale", "dispense", "purchase", "adjustment", "return"]).optional().default("all"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

export class InventoryService {
  private static async computeTabCounts(
    prisma: Awaited<ReturnType<typeof getPrisma>>,
    now: Date,
    expiryAlertDays: number
  ) {
    const expiryCutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);
    const [medicines, batchesCount, expiredCount, movementsCount] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        select: { reorderLevel: true, batches: { select: { quantity: true } } },
      }),
      prisma.medicineBatch.count(),
      prisma.medicineBatch.count({
        where: { quantity: { gt: 0 }, expiryDate: { lte: expiryCutoff } },
      }),
      prisma.stockMovement.count(),
    ]);

    const lowStockCount = medicines.filter((m) => {
      const onHand = m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
      return onHand <= m.reorderLevel;
    }).length;

    return {
      overviewCount: medicines.length,
      batchesCount,
      lowStockCount,
      expiredCount,
      movementsCount,
    };
  }

  static async getStockOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = StockOverviewQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const [medicines, categories, settings, totalBatchesCount, totalMovementsCount, imageMap] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        include: { category: true, batches: { orderBy: { expiryDate: "asc" } } },
        orderBy: { name: "asc" },
      }),
      prisma.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
      prisma.medicineBatch.count(),
      prisma.stockMovement.count(),
      MedicineService.readImageMap(prisma),
    ]);

    const expiryAlertDays = settings?.expiryAlertDays ?? 45;
    const expiryCutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);
    const expiringBatchesCount = await prisma.medicineBatch.count({
      where: {
        quantity: { gt: 0 },
        expiryDate: { lte: expiryCutoff },
      },
    });

    const mapped = medicines.map((m) => {
      let onHand = 0;
      let sellableStock = 0;
      let costPesewas = 0;
      let retailPesewas = 0;
      let activeBatchCount = 0;
      let nextExpiryDate: string | null = null;

      for (const b of m.batches) {
        const qty = Math.max(0, b.quantity);
        if (qty <= 0) continue;
        activeBatchCount += 1;
        onHand += qty;
        costPesewas += qty * b.costPrice;
        if (b.expiryDate > now) {
          sellableStock += qty;
          // Retail value = what the sellable stock would sell for today (current price, as on the Medicines page).
          retailPesewas += qty * m.sellingPrice;
          if (!nextExpiryDate && hasExpiry(b.expiryDate)) {
            nextExpiryDate = expiryToIso(b.expiryDate);
          }
        }
      }

      const expiredStock = Math.max(0, onHand - sellableStock);
      const stockStatus: "out-of-stock" | "low-stock" | "in-stock" =
        onHand <= 0 ? "out-of-stock" : onHand <= m.reorderLevel ? "low-stock" : "in-stock";

      return {
        id: m.id,
        name: m.name,
        genericName: m.genericName,
        sku: m.sku,
        category: m.category.name,
        unit: m.unit,
        imageUrl: imageMap.get(m.id) ?? "",
        reorderLevel: m.reorderLevel,
        costPrice: fromPesewas(m.costPrice),
        sellingPrice: fromPesewas(m.sellingPrice),
        onHand,
        sellableStock,
        expiredStock,
        activeBatchCount,
        nextExpiryDate,
        stockStatus,
        stockCostValue: fromPesewas(costPesewas),
        stockRetailValue: fromPesewas(retailPesewas),
      };
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((item) => {
      const catOk = q.category === "All" || item.category === q.category;
      const statusOk =
        q.status === "all" ||
        (q.status === "in-stock" && item.stockStatus === "in-stock") ||
        (q.status === "low-stock" && (item.stockStatus === "low-stock" || item.stockStatus === "out-of-stock")) ||
        (q.status === "out-of-stock" && item.stockStatus === "out-of-stock");
      const termOk =
        !term ||
        item.name.toLowerCase().includes(term) ||
        item.genericName.toLowerCase().includes(term) ||
        item.sku.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term);
      return catOk && statusOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const items = filtered.slice(start, start + q.pageSize);

    const outOfStockCount = mapped.filter((i) => i.stockStatus === "out-of-stock").length;
    const lowStockCount = mapped.filter((i) => i.onHand <= i.reorderLevel).length;
    const inStockCount = mapped.filter((i) => i.stockStatus === "in-stock").length;
    const totalUnits = mapped.reduce((sum, i) => sum + i.onHand, 0);
    const totalCostValuation = Number(mapped.reduce((sum, i) => sum + i.stockCostValue, 0).toFixed(2));
    const totalRetailValuation = Number(mapped.reduce((sum, i) => sum + i.stockRetailValue, 0).toFixed(2));

    return {
      items,
      categories: categories.map((c) => c.name),
      summary: {
        totalSkus: mapped.length,
        totalUnits,
        inStockCount,
        lowStockCount,
        outOfStockCount,
        expiringBatchesCount,
        totalCostValuation,
        totalRetailValuation,
      },
      tabCounts: {
        overviewCount: mapped.length,
        batchesCount: totalBatchesCount,
        lowStockCount,
        expiredCount: expiringBatchesCount,
        movementsCount: totalMovementsCount,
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

  static async getBatchesCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = BatchesQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const [rows, settings] = await Promise.all([
      prisma.medicineBatch.findMany({
        include: {
          medicine: { include: { category: true } },
          supplier: true,
        },
        orderBy: { expiryDate: "asc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const expiryAlertDays = settings?.expiryAlertDays ?? 45;
    const cutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);
    const tabCounts = await this.computeTabCounts(prisma, now, expiryAlertDays);

    const mapped = rows.map((b) => {
      const daysLeft = daysUntilExpiry(b.expiryDate, now);
      const status: "depleted" | "expired" | "expiring" | "healthy" =
        b.quantity <= 0
          ? "depleted"
          : b.expiryDate <= now
            ? "expired"
            : b.expiryDate <= cutoff
              ? "expiring"
              : "healthy";

      return {
        id: b.id,
        medicineId: b.medicineId,
        medicineName: b.medicine.name,
        sku: b.medicine.sku,
        unit: b.medicine.unit,
        category: b.medicine.category.name,
        batchNumber: b.batchNumber,
        quantity: b.quantity,
        expiryDate: expiryToIso(b.expiryDate),
        receivedDate: b.receivedDate.toISOString().slice(0, 10),
        daysUntilExpiry: daysLeft,
        costPrice: fromPesewas(b.costPrice),
        sellingPrice: fromPesewas(b.sellingPrice),
        totalCostValue: fromPesewas(Math.max(0, b.quantity) * b.costPrice),
        supplierId: b.supplierId ?? "",
        supplierName: b.supplier?.name ?? "Direct / Opening Stock",
        status,
      };
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((b) => {
      const statusOk = q.status === "all" || b.status === q.status;
      const termOk =
        !term ||
        b.batchNumber.toLowerCase().includes(term) ||
        b.medicineName.toLowerCase().includes(term) ||
        b.sku.toLowerCase().includes(term) ||
        b.supplierName.toLowerCase().includes(term) ||
        b.category.toLowerCase().includes(term);
      return statusOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const batches = filtered.slice(start, start + q.pageSize);

    const healthyBatches = mapped.filter((b) => b.status === "healthy").length;
    const expiringSoonBatches = mapped.filter((b) => b.status === "expiring").length;
    const expiredBatches = mapped.filter((b) => b.status === "expired").length;
    const depletedBatches = mapped.filter((b) => b.status === "depleted").length;
    const totalUnits = mapped.reduce((sum, b) => sum + Math.max(0, b.quantity), 0);
    const totalCostValuation = Number(mapped.reduce((sum, b) => sum + b.totalCostValue, 0).toFixed(2));

    return {
      batches,
      summary: {
        totalBatches: mapped.length,
        healthyBatches,
        expiringSoonBatches,
        expiredBatches,
        depletedBatches,
        totalUnits,
        totalCostValuation,
      },
      tabCounts,
      pagination: {
        page,
        pageSize: q.pageSize,
        totalFiltered,
        totalPages,
      },
      expiryAlertDays,
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getBatches(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.medicineBatch.findMany({
      include: { medicine: true },
      orderBy: { expiryDate: "asc" },
    });
    return rows.map((b) => ({
      id: b.id,
      medicineId: b.medicineId,
      medicineName: b.medicine.name,
      batchNumber: b.batchNumber,
      quantity: b.quantity,
      expiryDate: expiryToIso(b.expiryDate),
      costPrice: fromPesewas(b.costPrice),
      sellingPrice: fromPesewas(b.sellingPrice),
      receivedDate: b.receivedDate.toISOString().slice(0, 10),
      supplierId: b.supplierId ?? "",
    }));
  }

  static async getLowStock(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const meds = await prisma.medicine.findMany({
      where: { isActive: true },
      include: { batches: true, category: true },
    });
    return meds
      .map((m) => ({
        id: m.id,
        name: m.name,
        sku: m.sku,
        category: m.category.name,
        unit: m.unit,
        reorderLevel: m.reorderLevel,
        currentStock: m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0),
      }))
      .filter((m) => m.currentStock <= m.reorderLevel);
  }

  static async getExpiringOrExpired(thresholdDays?: number, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    const days = thresholdDays ?? settings?.expiryAlertDays ?? 45;
    const now = new Date();
    const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const rows = await prisma.medicineBatch.findMany({
      where: {
        quantity: { gt: 0 },
        expiryDate: { lte: cutoff },
      },
      include: { medicine: true },
      orderBy: { expiryDate: "asc" },
    });

    return rows.map((b) => ({
      id: b.id,
      medicineId: b.medicineId,
      medicineName: b.medicine.name,
      batchNumber: b.batchNumber,
      quantity: b.quantity,
      expiryDate: expiryToIso(b.expiryDate),
      status: b.expiryDate <= now ? ("expired" as const) : ("expiring" as const),
    }));
  }

  static async getLowStockOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = LowStockQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const [meds, categories, settings] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        include: { batches: true, category: true },
        orderBy: { name: "asc" },
      }),
      prisma.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const tabCounts = await this.computeTabCounts(prisma, now, settings?.expiryAlertDays ?? 45);

    const allLow = meds
      .map((m) => {
        const currentStock = m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
        const sellableStock = m.batches
          .filter((b) => b.quantity > 0 && b.expiryDate > now)
          .reduce((s, b) => s + b.quantity, 0);
        const deficit = Math.max(0, m.reorderLevel - currentStock);
        const suggestedOrderQty = Math.max(deficit, m.reorderLevel);
        return {
          id: m.id,
          name: m.name,
          genericName: m.genericName,
          sku: m.sku,
          category: m.category.name,
          unit: m.unit,
          reorderLevel: m.reorderLevel,
          currentStock,
          sellableStock,
          deficit,
          costPrice: fromPesewas(m.costPrice),
          estimatedRestockCost: Number((suggestedOrderQty * fromPesewas(m.costPrice)).toFixed(2)),
        };
      })
      .filter((m) => m.currentStock <= m.reorderLevel)
      .sort((a, b) => a.currentStock - b.currentStock);

    const term = q.search.trim().toLowerCase();
    const items = allLow.filter((m) => {
      const catOk = q.category === "All" || m.category === q.category;
      const sevOk =
        q.severity === "all" ||
        (q.severity === "out-of-stock" && m.currentStock === 0) ||
        (q.severity === "low-only" && m.currentStock > 0);
      const termOk =
        !term ||
        m.name.toLowerCase().includes(term) ||
        m.genericName.toLowerCase().includes(term) ||
        m.sku.toLowerCase().includes(term) ||
        m.category.toLowerCase().includes(term);
      return catOk && sevOk && termOk;
    });

    const outOfStockCount = allLow.filter((m) => m.currentStock === 0).length;
    const totalDeficitUnits = allLow.reduce((s, m) => s + m.deficit, 0);
    const estimatedRestockBudget = Number(
      allLow.reduce((s, m) => s + m.estimatedRestockCost, 0).toFixed(2)
    );

    return {
      items,
      categories: categories.map((c) => c.name),
      summary: {
        totalLowStock: allLow.length,
        outOfStockCount,
        lowOnlyCount: allLow.length - outOfStockCount,
        totalDeficitUnits,
        estimatedRestockBudget,
      },
      tabCounts,
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getExpiringOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = ExpiringQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    const expiryAlertDays = q.days ?? settings?.expiryAlertDays ?? 45;
    const now = new Date();
    const cutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);

    const [rows, tabCounts] = await Promise.all([
      prisma.medicineBatch.findMany({
        where: {
          quantity: { gt: 0 },
          expiryDate: { lte: cutoff },
        },
        include: {
          medicine: { include: { category: true } },
          supplier: true,
        },
        orderBy: { expiryDate: "asc" },
      }),
      this.computeTabCounts(prisma, now, expiryAlertDays),
    ]);

    const allFlagged = rows.map((b) => {
      const daysRemaining = Math.ceil((b.expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      const status = b.expiryDate <= now ? ("expired" as const) : ("expiring" as const);
      return {
        id: b.id,
        medicineId: b.medicineId,
        medicineName: b.medicine.name,
        sku: b.medicine.sku,
        category: b.medicine.category.name,
        unit: b.medicine.unit,
        batchNumber: b.batchNumber,
        quantity: b.quantity,
        expiryDate: expiryToIso(b.expiryDate),
        daysRemaining,
        status,
        costValueAtRisk: fromPesewas(b.quantity * b.costPrice),
        supplierName: b.supplier?.name ?? "Direct / Opening Stock",
      };
    });

    const term = q.search.trim().toLowerCase();
    const items = allFlagged.filter((b) => {
      const statusOk = q.status === "all" || b.status === q.status;
      const termOk =
        !term ||
        b.medicineName.toLowerCase().includes(term) ||
        b.sku.toLowerCase().includes(term) ||
        b.batchNumber.toLowerCase().includes(term) ||
        b.supplierName.toLowerCase().includes(term);
      return statusOk && termOk;
    });

    const expiredBatches = allFlagged.filter((b) => b.status === "expired");
    const expiringBatches = allFlagged.filter((b) => b.status === "expiring");
    const unitsAtRisk = allFlagged.reduce((s, b) => s + b.quantity, 0);
    const costValueAtRisk = Number(allFlagged.reduce((s, b) => s + b.costValueAtRisk, 0).toFixed(2));

    return {
      items,
      expiryAlertDays,
      summary: {
        totalFlagged: allFlagged.length,
        expiredCount: expiredBatches.length,
        expiringCount: expiringBatches.length,
        unitsAtRisk,
        costValueAtRisk,
      },
      tabCounts,
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getMovementsCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = MovementsQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [rows, settings] = await Promise.all([
      prisma.stockMovement.findMany({
        where: createdAtRange ? { createdAt: createdAtRange } : undefined,
        include: {
          medicine: true,
          batch: true,
          user: { select: { fullName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const tabCounts = await this.computeTabCounts(prisma, now, settings?.expiryAlertDays ?? 45);

    const mapped = rows.map((m) => ({
      id: m.id,
      medicineId: m.medicineId,
      medicineName: m.medicine.name,
      sku: m.medicine.sku,
      unit: m.medicine.unit,
      batchNumber: m.batch?.batchNumber ?? "—",
      type: m.movementType.toLowerCase() as "sale" | "dispense" | "purchase" | "adjustment" | "return",
      quantityChange: m.quantity,
      previousQuantity: m.previousQuantity,
      newQuantity: m.newQuantity,
      reference: m.reference,
      reason: m.reason || m.reference,
      actorName: m.user?.fullName ?? "System",
      date: m.createdAt.toISOString(),
    }));

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((m) => {
      const typeOk = q.type === "all" || m.type === q.type;
      const termOk =
        !term ||
        m.medicineName.toLowerCase().includes(term) ||
        m.sku.toLowerCase().includes(term) ||
        m.batchNumber.toLowerCase().includes(term) ||
        m.reason.toLowerCase().includes(term) ||
        m.reference.toLowerCase().includes(term) ||
        m.actorName.toLowerCase().includes(term);
      return typeOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const movements = filtered.slice(start, start + q.pageSize);

    const inflowUnits = mapped.filter((m) => m.quantityChange > 0).reduce((s, m) => s + m.quantityChange, 0);
    const outflowUnits = mapped.filter((m) => m.quantityChange < 0).reduce((s, m) => s + Math.abs(m.quantityChange), 0);
    const adjustmentsCount = mapped.filter((m) => m.type === "adjustment").length;

    return {
      movements,
      summary: {
        totalMovements: tabCounts.movementsCount,
        inflowUnits,
        outflowUnits,
        adjustmentsCount,
      },
      tabCounts,
      pagination: {
        page,
        pageSize: q.pageSize,
        totalFiltered,
        totalPages,
      },
    };
  }

  static async getAdjustmentsData(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = AdjustmentsQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const now = new Date();

    const [medicinesRows, movementRows, settings] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        include: {
          batches: { orderBy: { expiryDate: "asc" } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.stockMovement.findMany({
        where: { movementType: "ADJUSTMENT" },
        include: {
          medicine: true,
          batch: true,
          user: { select: { fullName: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const tabCounts = await this.computeTabCounts(prisma, now, settings?.expiryAlertDays ?? 45);

    const medicines = medicinesRows
      .map((m) => ({
        id: m.id,
        name: m.name,
        sku: m.sku,
        unit: m.unit,
        noExpiry: m.noExpiry,
        batches: m.batches.map((b) => ({
          id: b.id,
          batchNumber: b.batchNumber,
          quantity: b.quantity,
          expiryDate: expiryToIso(b.expiryDate),
        })),
      }));

    const allAdjustments = movementRows.map((m) => ({
      id: m.id,
      medicineId: m.medicineId,
      medicineName: m.medicine.name,
      sku: m.medicine.sku,
      unit: m.medicine.unit,
      batchId: m.batchId ?? "",
      batchNumber: m.batch?.batchNumber ?? "—",
      quantityChange: m.quantity,
      previousQuantity: m.previousQuantity,
      newQuantity: m.newQuantity,
      reference: m.reference,
      reason: m.reason || m.reference,
      actorName: m.user?.fullName ?? "System",
      date: m.createdAt.toISOString(),
    }));

    const term = q.search.trim().toLowerCase();
    const adjustments = allAdjustments.filter((adj) => {
      const dirOk =
        q.direction === "all" ||
        (q.direction === "increase" && adj.quantityChange > 0) ||
        (q.direction === "decrease" && adj.quantityChange < 0);
      const termOk =
        !term ||
        adj.medicineName.toLowerCase().includes(term) ||
        adj.sku.toLowerCase().includes(term) ||
        adj.batchNumber.toLowerCase().includes(term) ||
        adj.reason.toLowerCase().includes(term) ||
        adj.reference.toLowerCase().includes(term) ||
        adj.actorName.toLowerCase().includes(term);
      return dirOk && termOk;
    });

    const unitsAdded = allAdjustments
      .filter((a) => a.quantityChange > 0)
      .reduce((sum, a) => sum + a.quantityChange, 0);
    const unitsDeducted = allAdjustments
      .filter((a) => a.quantityChange < 0)
      .reduce((sum, a) => sum + Math.abs(a.quantityChange), 0);

    return {
      medicines,
      adjustments,
      summary: {
        totalAdjustments: allAdjustments.length,
        unitsAdded,
        unitsDeducted,
        netDelta: unitsAdded - unitsDeducted,
      },
      tabCounts,
    };
  }

  static async adjustStock(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = AdjustStockSchema.parse(rawInput);
    const prisma = await getPrisma();

    if (!input.batchId && input.newBatch) {
      const newBatch = input.newBatch;
      return prisma.$transaction(async (tx) => {
        const med = await tx.medicine.findUnique({ where: { id: input.medicineId } });
        if (!med) throw new ServiceError("NOT_FOUND", "Medicine not found.");
        const batch = await createStockBatch(tx, {
          medicineId: med.id,
          batchNumber: newBatch.batchNumber,
          expiryDate: newBatch.expiryDate,
          noExpiry: med.noExpiry,
          quantity: input.delta,
          costPrice: med.costPrice,
          sellingPrice: med.sellingPrice,
          movementType: "ADJUSTMENT",
          reference: `ADJ-${Date.now().toString().slice(-5)}`,
          reason: input.reason,
          userId: actor.id,
        });
        await recordAudit(tx, {
          userId: actor.id,
          actorName: actor.fullName,
          action: "STOCK_ADJUSTMENT",
          entity: "MedicineBatch",
          entityId: batch.id,
          details: `${med.name} (${batch.batchNumber}): new batch 0 -> ${batch.quantity} (${input.reason})`,
        });
        return batch;
      });
    }

    return prisma.$transaction(async (tx) => {
      const batch = await tx.medicineBatch.findUnique({
        where: { id: input.batchId },
        include: { medicine: true },
      });
      if (!batch || batch.medicineId !== input.medicineId) {
        throw new ServiceError("NOT_FOUND", "Stock batch not found for medicine.");
      }

      const nextQty = batch.quantity + input.delta;
      if (nextQty < 0) {
        throw new ServiceError("INSUFFICIENT_STOCK", `Cannot deduct ${Math.abs(input.delta)} from batch of ${batch.quantity}.`);
      }

      // Atomic guarded update: a concurrent sale cannot push the batch below zero.
      const guard = await tx.medicineBatch.updateMany({
        where: { id: batch.id, quantity: input.delta < 0 ? { gte: -input.delta } : { gte: 0 } },
        data: { quantity: { increment: input.delta } },
      });
      if (guard.count !== 1) {
        throw new ServiceError("STOCK_CHANGED", "Stock for this batch changed while adjusting. Please refresh and try again.");
      }
      const updated = await tx.medicineBatch.findUniqueOrThrow({ where: { id: batch.id } });

      await tx.stockMovement.create({
        data: {
          medicineId: batch.medicineId,
          batchId: batch.id,
          movementType: "ADJUSTMENT",
          quantity: input.delta,
          previousQuantity: updated.quantity - input.delta,
          newQuantity: updated.quantity,
          reference: `ADJ-${Date.now().toString().slice(-5)}`,
          reason: input.reason,
          userId: actor.id,
        },
      });

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "STOCK_ADJUSTMENT",
        entity: "MedicineBatch",
        entityId: batch.id,
        details: `${batch.medicine.name} (${batch.batchNumber}): ${updated.quantity - input.delta} -> ${updated.quantity} (${input.reason})`,
      });

      return updated;
    });
  }

  static async getMovements(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.stockMovement.findMany({
      include: { medicine: true, batch: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return rows.map((m) => ({
      id: m.id,
      medicineId: m.medicineId,
      medicineName: m.medicine.name,
      batchNumber: m.batch?.batchNumber ?? "—",
      type: m.movementType.toLowerCase(),
      quantityChange: m.quantity,
      previousQuantity: m.previousQuantity,
      newQuantity: m.newQuantity,
      reference: m.reference,
      reason: m.reason || m.reference,
      date: m.createdAt.toISOString(),
    }));
  }
}
