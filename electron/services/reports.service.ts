import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { daysUntilExpiry, expiryToIso, fromPesewas, parseReturnedBaseQuantities, requireSession, type SessionUser } from "./context";
import { InventoryService } from "./inventory.service";
import { ExpenseService, isNonOperatingCategory, NON_OPERATING_CATEGORIES } from "./expenses.service";

const DashboardOverviewQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(366).optional(),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  all: z.boolean().optional().default(false),
});

const SalesReportQuerySchema = z.object({
  search: z.string().optional().default(""),
  status: z.enum(["All", "Completed", "Partial", "Returned"]).optional().default("All"),
  paymentMethod: z.string().optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
});

const InventoryReportQuerySchema = z.object({
  search: z.string().optional().default(""),
  category: z.string().optional().default("All"),
  stockStatus: z.enum(["all", "in-stock", "low-stock", "out-of-stock", "expiring"]).optional().default("all"),
  sortBy: z
    .enum(["retail-desc", "cost-desc", "qty-asc", "name-asc", "turnover-desc"])
    .optional()
    .default("retail-desc"),
});

const PurchasesReportQuerySchema = z.object({
  search: z.string().optional().default(""),
  supplierId: z.string().optional().default("All"),
  deliveryStatus: z.enum(["All", "Ordered", "Partial", "Received"]).optional().default("All"),
  paymentStatus: z.enum(["All", "Paid", "Partial", "Pending"]).optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
});

const ExpiryReportQuerySchema = z.object({
  search: z.string().optional().default(""),
  status: z.enum(["all", "all-flagged", "expired", "expiring", "healthy"]).optional().default("all-flagged"),
  category: z.string().optional().default("All"),
});

const CustomersReportQuerySchema = z.object({
  search: z.string().optional().default(""),
  segment: z.enum(["all", "repeat", "credit-due", "with-allergies"]).optional().default("all"),
  sortBy: z
    .enum(["spend-desc", "orders-desc", "balance-desc", "recent-desc", "name-asc"])
    .optional()
    .default("spend-desc"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
});

const ActivityLogsQuerySchema = z.object({
  search: z.string().optional().default(""),
  category: z.enum(["all", "sales", "inventory", "financial", "system"]).optional().default("all"),
  actor: z.string().optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
});

function classifyAuditCategory(entity: string): "sales" | "inventory" | "financial" | "system" {
  if (entity === "Sale" || entity === "SaleReturn" || entity === "Customer") return "sales";
  if (
    entity === "Medicine" ||
    entity === "MedicineBatch" ||
    entity === "Purchase" ||
    entity === "Prescription" ||
    entity === "Supplier" ||
    entity === "Category"
  ) {
    return "inventory";
  }
  if (entity === "Expense" || entity === "Accounting" || entity === "Payment") return "financial";
  return "system";
}

function resolveAuditHref(entity: string, entityId: string, action: string): string | undefined {
  if (!entityId || action.startsWith("DELETE_") || action.startsWith("ARCHIVE_")) return undefined;
  if (entity === "Sale") return `/dashboard/sales/${entityId}`;
  if (entity === "Purchase") return `/dashboard/purchases/${entityId}`;
  if (entity === "Medicine") return `/dashboard/medicines/${entityId}`;
  if (entity === "Customer") return `/dashboard/customers/${entityId}`;
  if (entity === "Supplier") return `/dashboard/suppliers/${entityId}`;
  if (entity === "Prescription") return `/dashboard/prescriptions/${entityId}`;
  if (entity === "Expense" || entity === "Accounting" || entity === "Payment") return "/dashboard/accounting";
  return undefined;
}

function buildDateRange(dateFrom: string, dateTo: string) {
  if (!dateFrom && !dateTo) return undefined;
  const createdAt: { gte?: Date; lte?: Date } = {};
  if (dateFrom) createdAt.gte = new Date(`${dateFrom}T00:00:00.000Z`);
  if (dateTo) createdAt.lte = new Date(`${dateTo}T23:59:59.999Z`);
  return createdAt;
}

export type DashboardOverview = {
  days: number;
  period: {
    dateFrom: string;
    dateTo: string;
    isAllTime: boolean;
    granularity: "hourly" | "daily" | "monthly";
  };
  pharmacy: {
    pharmacyName: string;
    branchName: string;
    currency: string;
    expiryAlertDays: number;
  };
  kpis: {
    totalSales: number;
    periodSales: number;
    salesGrowthPct: number;
    receiptCount: number;
    periodReceiptCount: number;
    totalStockUnits: number;
    skuCount: number;
    inventoryRetailValue: number;
    lowStockCount: number;
    expiryAlertCount: number;
    cashflowBalance: number;
    pendingPrescriptions: number;
    customerCount: number;
    supplierCount: number;
    openPurchases: number;
  };
  dailySeries: Array<{
    date: string;
    label: string;
    total: number;
    count: number;
  }>;
  expiryAlerts: Array<{
    id: string;
    medicineId: string;
    medicineName: string;
    batchNumber: string;
    quantity: number;
    expiryDate: string;
    status: "expired" | "expiring";
  }>;
  lowStockItems: Array<{
    id: string;
    name: string;
    sku: string;
    category: string;
    unit: string;
    reorderLevel: number;
    currentStock: number;
  }>;
  recentTransactions: Array<{
    id: string;
    receiptNo: string;
    date: string;
    customerName: string;
    paymentMethod: string;
    status: "Completed" | "Partial" | "Returned";
    total: number;
  }>;
};

export class ReportService {
  static async getDashboardStats(userOverride?: SessionUser) {
    const overview = await this.getDashboardOverview(7, userOverride);
    return overview.kpis;
  }

  static async getDashboardOverview(
    rawQuery: unknown = 7,
    userOverride?: SessionUser
  ): Promise<DashboardOverview> {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const normalizedInput =
      typeof rawQuery === "number"
        ? { days: rawQuery === 30 ? 30 : 7 }
        : rawQuery && typeof rawQuery === "object"
          ? rawQuery
          : { days: 7 };
    const q = DashboardOverviewQuerySchema.parse(normalizedInput);

    const prisma = await getPrisma();
    const now = new Date();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const todayYmd = now.toISOString().slice(0, 10);
    const startOfTodayUtc = new Date(`${todayYmd}T00:00:00.000Z`);
    const endOfTodayUtc = new Date(`${todayYmd}T23:59:59.999Z`);

    const hasExplicitRange = Boolean(q.dateFrom?.trim() || q.dateTo?.trim());
    const isAllTime = q.all && !hasExplicitRange;

    let periodStart: Date;
    let periodEnd: Date;
    let prevPeriodStart: Date;
    let prevPeriodEnd: Date;
    let days: number;
    let resolvedDateFrom: string;
    let resolvedDateTo: string;

    if (isAllTime) {
      days = 30;
      periodStart = new Date(0);
      periodEnd = endOfTodayUtc;
      prevPeriodStart = new Date(0);
      prevPeriodEnd = new Date(0);
      resolvedDateFrom = "";
      resolvedDateTo = "";
    } else if (hasExplicitRange) {
      resolvedDateFrom = q.dateFrom?.trim() || q.dateTo!.trim();
      resolvedDateTo = q.dateTo?.trim() || resolvedDateFrom;
      periodStart = new Date(`${resolvedDateFrom}T00:00:00.000Z`);
      periodEnd = new Date(`${resolvedDateTo}T23:59:59.999Z`);
      if (periodStart > periodEnd) {
        const swap = periodStart;
        periodStart = new Date(`${resolvedDateTo}T00:00:00.000Z`);
        periodEnd = new Date(`${resolvedDateFrom}T23:59:59.999Z`);
        const tmp = resolvedDateFrom;
        resolvedDateFrom = resolvedDateTo;
        resolvedDateTo = tmp;
      }
      days = Math.max(1, Math.min(366, Math.round((periodEnd.getTime() - periodStart.getTime()) / DAY_MS)));
      prevPeriodStart = new Date(periodStart.getTime() - days * DAY_MS);
      prevPeriodEnd = new Date(periodStart.getTime() - 1);
    } else {
      days = q.days === 30 ? 30 : 7;
      periodStart = new Date(startOfTodayUtc.getTime() - (days - 1) * DAY_MS);
      periodEnd = endOfTodayUtc;
      prevPeriodStart = new Date(periodStart.getTime() - days * DAY_MS);
      prevPeriodEnd = new Date(periodStart.getTime() - 1);
      resolvedDateFrom = periodStart.toISOString().slice(0, 10);
      resolvedDateTo = todayYmd;
    }

    const [
      settingsRow,
      allSales,
      batches,
      skuCount,
      expenses,
      payments,
      customerCount,
      supplierCount,
      openPurchases,
      pendingPrescriptions,
    ] = await Promise.all([
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
      prisma.sale.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.medicineBatch.findMany({ include: { medicine: { select: { isActive: true, sellingPrice: true } } } }),
      prisma.medicine.count({ where: { isActive: true } }),
      prisma.expense.findMany(),
      prisma.payment.findMany(),
      prisma.customer.count(),
      prisma.supplier.count(),
      prisma.purchase.count({ where: { deliveryStatus: { not: "Received" } } }),
      prisma.prescription.count({ where: { status: { not: "Dispensed" } } }),
    ]);

    const expiryAlertDays = settingsRow?.expiryAlertDays ?? 45;
    const [lowStockItems, expiryAlerts] = await Promise.all([
      InventoryService.getLowStock(userOverride),
      InventoryService.getExpiringOrExpired(expiryAlertDays, userOverride),
    ]);

    const granularity: "hourly" | "daily" | "monthly" =
      !isAllTime && days === 1
        ? "hourly"
        : isAllTime || days > 90
          ? "monthly"
          : "daily";

    const seriesMap = new Map<string, { label: string; totalPesewas: number; count: number }>();
    if (granularity === "hourly") {
      for (let h = 0; h < 24; h++) {
        const key = String(h).padStart(2, "0");
        const suffix = h < 12 ? "am" : "pm";
        const hr12 = h % 12 === 0 ? 12 : h % 12;
        seriesMap.set(key, { label: `${hr12}${suffix}`, totalPesewas: 0, count: 0 });
      }
    } else if (granularity === "monthly") {
      const monthStartDate = isAllTime
        ? new Date(
            Date.UTC(
              (allSales[allSales.length - 1]?.createdAt ?? now).getUTCFullYear(),
              (allSales[allSales.length - 1]?.createdAt ?? now).getUTCMonth(),
              1
            )
          )
        : new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth(), 1));
      const monthEndDate = isAllTime ? now : periodEnd;
      let curMonth = new Date(monthStartDate.getTime());
      while (curMonth <= monthEndDate) {
        const key = curMonth.toISOString().slice(0, 7);
        const label = curMonth.toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
          timeZone: "UTC",
        });
        seriesMap.set(key, { label, totalPesewas: 0, count: 0 });
        curMonth = new Date(Date.UTC(curMonth.getUTCFullYear(), curMonth.getUTCMonth() + 1, 1));
      }
    } else {
      for (let i = 0; i < days; i++) {
        const d = new Date(periodStart.getTime() + i * DAY_MS);
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
        seriesMap.set(key, { label, totalPesewas: 0, count: 0 });
      }
    }

    let allSalesPesewas = 0;
    let periodSalesPesewas = 0;
    let periodReceiptCount = 0;
    let prevPeriodSalesPesewas = 0;
    const recentSales: typeof allSales = [];

    for (const sale of allSales) {
      allSalesPesewas += sale.total;
      const inPeriod = isAllTime || (sale.createdAt >= periodStart && sale.createdAt <= periodEnd);
      if (inPeriod) {
        periodSalesPesewas += sale.total;
        periodReceiptCount += 1;
        if (recentSales.length < 6) {
          recentSales.push(sale);
        }
        const key =
          granularity === "hourly"
            ? String(sale.createdAt.getUTCHours()).padStart(2, "0")
            : granularity === "monthly"
              ? sale.createdAt.toISOString().slice(0, 7)
              : sale.createdAt.toISOString().slice(0, 10);
        const bucket = seriesMap.get(key);
        if (bucket) {
          bucket.totalPesewas += sale.total;
          bucket.count += 1;
        }
      } else if (!isAllTime && sale.createdAt >= prevPeriodStart && sale.createdAt <= prevPeriodEnd) {
        prevPeriodSalesPesewas += sale.total;
      }
    }

    const dailySeries = Array.from(seriesMap.entries()).map(([date, info]) => ({
      date,
      label: info.label,
      total: fromPesewas(info.totalPesewas),
      count: info.count,
    }));

    const salesGrowthPct = isAllTime
      ? 0
      : prevPeriodSalesPesewas > 0
        ? Math.round(((periodSalesPesewas - prevPeriodSalesPesewas) / prevPeriodSalesPesewas) * 100)
        : periodSalesPesewas > 0
          ? 100
          : 0;

    const totalStockUnits = batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
    // Sellable (non-expired) stock of active medicines at today's selling price, as on the Medicines page.
    const stockRetailPesewas = batches
      .filter((b) => b.medicine.isActive && b.expiryDate > now)
      .reduce((s, b) => s + Math.max(0, b.quantity) * b.medicine.sellingPrice, 0);
    // Cash actually received minus cash actually paid out in the period. Opening balances and transfers
    // between accounts are not income or spending; unpaid (Outstanding) entries have not moved cash yet.
    const inPeriod = (d: Date) => isAllTime || (d >= periodStart && d <= periodEnd);
    const isNonOperatingRef = (ref: string) => NON_OPERATING_CATEGORIES.some((c) => ref.startsWith(`[${c}]`));
    const incomePesewas = payments
      .filter(
        (p) =>
          p.purchaseId === null &&
          p.status === "Paid" &&
          inPeriod(p.createdAt) &&
          (p.saleId !== null || !isNonOperatingRef(p.reference))
      )
      .reduce((s, p) => s + p.amount, 0);
    const expensePesewas =
      payments
        .filter((p) => p.purchaseId !== null && p.status === "Paid" && inPeriod(p.createdAt))
        .reduce((s, p) => s + p.amount, 0) +
      expenses
        .filter((e) => e.status === "Paid" && !isNonOperatingCategory(e.category) && inPeriod(e.createdAt))
        .reduce((s, e) => s + e.amount, 0);

    return {
      days,
      period: {
        dateFrom: resolvedDateFrom,
        dateTo: resolvedDateTo,
        isAllTime,
        granularity,
      },
      pharmacy: {
        pharmacyName: settingsRow?.pharmacyName ?? "PharmaCare Pharmacy",
        branchName: settingsRow?.branchName ?? "Main Branch",
        currency: settingsRow?.currency ?? "GH₵",
        expiryAlertDays,
      },
      kpis: {
        totalSales: fromPesewas(allSalesPesewas),
        periodSales: fromPesewas(periodSalesPesewas),
        salesGrowthPct,
        receiptCount: allSales.length,
        periodReceiptCount,
        totalStockUnits,
        skuCount,
        inventoryRetailValue: fromPesewas(stockRetailPesewas),
        lowStockCount: lowStockItems.length,
        expiryAlertCount: expiryAlerts.length,
        cashflowBalance: fromPesewas(incomePesewas - expensePesewas),
        pendingPrescriptions,
        customerCount,
        supplierCount,
        openPurchases,
      },
      dailySeries,
      expiryAlerts,
      lowStockItems,
      recentTransactions: recentSales.map((s) => ({
        id: s.id,
        receiptNo: s.receiptNumber,
        date: s.createdAt.toISOString(),
        customerName: s.customerName,
        paymentMethod: s.paymentMethod,
        status: s.status as "Completed" | "Partial" | "Returned",
        total: fromPesewas(s.total),
      })),
    };
  }

  static async getAuditLogs(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 250,
    });
    return rows.map((l) => ({
      id: l.id,
      category: classifyAuditCategory(l.entity),
      title: `${l.action} · ${l.entity}`,
      detail: l.details,
      timestamp: l.createdAt.toISOString().slice(0, 16).replace("T", " "),
      actor: l.actorName,
    }));
  }

  static async getActivityLogsOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = ActivityLogsQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildDateRange(q.dateFrom, q.dateTo);
    const where = createdAtRange ? { createdAt: createdAtRange } : undefined;

    const allRows = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    const mapped = allRows.map((l) => ({
      id: l.id,
      category: classifyAuditCategory(l.entity),
      action: l.action,
      entity: l.entity,
      entityId: l.entityId,
      title: `${l.action} · ${l.entity}`,
      detail: l.details,
      timestamp: l.createdAt.toISOString().slice(0, 16).replace("T", " "),
      createdAt: l.createdAt.toISOString(),
      actor: l.actorName,
      userId: l.userId ?? null,
      href: resolveAuditHref(l.entity, l.entityId, l.action),
    }));

    const actors = Array.from(new Set(mapped.map((m) => m.actor).filter(Boolean))).sort();
    const salesCount = mapped.filter((m) => m.category === "sales").length;
    const inventoryCount = mapped.filter((m) => m.category === "inventory").length;
    const financialCount = mapped.filter((m) => m.category === "financial").length;
    const systemCount = mapped.filter((m) => m.category === "system").length;

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((l) => {
      const catOk = q.category === "all" || l.category === q.category;
      const actorOk = q.actor === "All" || l.actor === q.actor;
      const termOk =
        !term ||
        l.title.toLowerCase().includes(term) ||
        l.detail.toLowerCase().includes(term) ||
        l.actor.toLowerCase().includes(term) ||
        l.action.toLowerCase().includes(term) ||
        l.entity.toLowerCase().includes(term);
      return catOk && actorOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const logs = filtered.slice(start, start + q.pageSize);

    return {
      logs,
      actors,
      summary: {
        totalLogs: mapped.length,
        salesCount,
        inventoryCount,
        financialCount,
        systemCount,
        actorsCount: actors.length,
      },
      pagination: {
        page,
        pageSize: q.pageSize,
        totalFiltered,
        totalPages,
      },
    };
  }

  static async getSalesReport(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = SalesReportQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const where: Record<string, unknown> = {};
    if (q.status !== "All") where.status = q.status;
    if (q.paymentMethod && q.paymentMethod !== "All") where.paymentMethod = q.paymentMethod;
    if (q.dateFrom || q.dateTo) {
      const createdAt: { gte?: Date; lte?: Date } = {};
      if (q.dateFrom) createdAt.gte = new Date(`${q.dateFrom}T00:00:00.000Z`);
      if (q.dateTo) createdAt.lte = new Date(`${q.dateTo}T23:59:59.999Z`);
      where.createdAt = createdAt;
    }
    const term = q.search.trim();
    if (term) {
      where.OR = [
        { receiptNumber: { contains: term } },
        { customerName: { contains: term } },
        { paymentMethod: { contains: term } },
        { user: { fullName: { contains: term } } },
        { items: { some: { medicine: { name: { contains: term } } } } },
      ];
    }

    const [matchingSales, allPaymentOptions, distinctMethods, settingsRow] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: {
          user: { select: { fullName: true } },
          items: { include: { medicine: { include: { category: true } } } },
          returns: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.masterOption.findMany({
        where: { kind: "paymentMethod", active: true },
        orderBy: { name: "asc" },
      }),
      prisma.sale.findMany({
        select: { paymentMethod: true },
        distinct: ["paymentMethod"],
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    let completedCount = 0;
    let partialCount = 0;
    let returnedCount = 0;
    let grossSalesPesewas = 0;
    let discountsPesewas = 0;
    let taxPesewas = 0;
    let totalBilledPesewas = 0;
    let totalCollectedPesewas = 0;
    let totalRefundedPesewas = 0;
    let rawCogsPesewas = 0;
    let restockedCogsPesewas = 0;
    let totalUnitsSold = 0;

    const paymentMap = new Map<string, { count: number; totalPesewas: number; collectedPesewas: number }>();
    const dailyMap = new Map<
      string,
      { receipts: number; revenuePesewas: number; discountsPesewas: number; units: number }
    >();
    const medicineMap = new Map<
      string,
      { medicineId: string; name: string; sku: string; category: string; quantitySold: number; revenuePesewas: number; cogsPesewas: number }
    >();
    const cashierMap = new Map<string, { receiptCount: number; totalPesewas: number; unitsSold: number }>();

    const records = matchingSales.map((s) => {
      if (s.status === "Completed") completedCount += 1;
      else if (s.status === "Partial") partialCount += 1;
      else if (s.status === "Returned") returnedCount += 1;

      const collectedPesewas = Math.min(s.amountPaid, s.total);
      const saleRefundPesewas = s.returns.reduce((sum, r) => sum + r.totalRefund, 0);
      const saleUnits = s.items.reduce((sum, it) => sum + it.quantity, 0);
      const cashierName = s.user?.fullName ?? "Pharmacist";

      grossSalesPesewas += s.subtotal;
      discountsPesewas += s.discount;
      taxPesewas += s.tax;
      totalBilledPesewas += s.total;
      totalCollectedPesewas += collectedPesewas;
      totalRefundedPesewas += saleRefundPesewas;
      totalUnitsSold += saleUnits;

      // Payment channel tally
      const pm = paymentMap.get(s.paymentMethod) ?? { count: 0, totalPesewas: 0, collectedPesewas: 0 };
      pm.count += 1;
      pm.totalPesewas += s.total;
      pm.collectedPesewas += collectedPesewas;
      paymentMap.set(s.paymentMethod, pm);

      // Daily tally
      const dateKey = s.createdAt.toISOString().slice(0, 10);
      const day = dailyMap.get(dateKey) ?? { receipts: 0, revenuePesewas: 0, discountsPesewas: 0, units: 0 };
      day.receipts += 1;
      day.revenuePesewas += s.total;
      day.discountsPesewas += s.discount;
      day.units += saleUnits;
      dailyMap.set(dateKey, day);

      // Cashier tally
      const ca = cashierMap.get(cashierName) ?? { receiptCount: 0, totalPesewas: 0, unitsSold: 0 };
      ca.receiptCount += 1;
      ca.totalPesewas += s.total;
      ca.unitsSold += saleUnits;
      cashierMap.set(cashierName, ca);

      // Medicine & COGS tally
      const medCostMap = new Map<string, { cost: number; qty: number }>();
      for (const it of s.items) {
        const lineCogs = it.quantity * it.unitCost;
        rawCogsPesewas += lineCogs;

        const mc = medCostMap.get(it.medicineId) ?? { cost: 0, qty: 0 };
        mc.cost += lineCogs;
        mc.qty += it.quantity;
        medCostMap.set(it.medicineId, mc);

        const existingMed = medicineMap.get(it.medicineId) ?? {
          medicineId: it.medicineId,
          name: it.medicine.name,
          sku: it.medicine.sku,
          category: it.medicine.category?.name ?? "General",
          quantitySold: 0,
          revenuePesewas: 0,
          cogsPesewas: 0,
        };
        existingMed.quantitySold += it.quantity;
        existingMed.revenuePesewas += it.subtotal;
        existingMed.cogsPesewas += lineCogs;
        medicineMap.set(it.medicineId, existingMed);
      }

      for (const ret of s.returns) {
        if (!ret.restocked) continue;
        for (const ri of parseReturnedBaseQuantities(ret.itemsJson)) {
          const info = medCostMap.get(ri.medicineId);
          if (info && info.qty > 0 && ri.baseQuantity > 0) {
            restockedCogsPesewas += Math.round((info.cost / info.qty) * ri.baseQuantity);
          }
        }
      }

      return {
        id: s.id,
        receiptNo: s.receiptNumber,
        date: s.createdAt.toISOString(),
        customerName: s.customerName,
        cashierName,
        itemCount: s.items.length,
        unitsCount: saleUnits,
        subtotal: fromPesewas(s.subtotal),
        discount: fromPesewas(s.discount),
        tax: fromPesewas(s.tax),
        total: fromPesewas(s.total),
        amountPaid: fromPesewas(collectedPesewas),
        refundedAmount: fromPesewas(saleRefundPesewas),
        paymentMethod: s.paymentMethod,
        status: s.status as "Completed" | "Partial" | "Returned",
      };
    });

    const netSalesPesewas = totalBilledPesewas - totalRefundedPesewas;
    const netCogsPesewas = Math.max(0, rawCogsPesewas - restockedCogsPesewas);
    const grossProfitPesewas = netSalesPesewas - netCogsPesewas;
    const receiptCount = matchingSales.length;

    const netSalesRevenue = fromPesewas(netSalesPesewas);
    const grossProfit = fromPesewas(grossProfitPesewas);
    const grossMarginPct =
      netSalesPesewas > 0 ? Number(((grossProfitPesewas / netSalesPesewas) * 100).toFixed(1)) : 0;

    const paymentBreakdown = Array.from(paymentMap.entries())
      .map(([method, info]) => ({
        method,
        count: info.count,
        total: fromPesewas(info.totalPesewas),
        collected: fromPesewas(info.collectedPesewas),
        sharePct: totalBilledPesewas > 0 ? Number(((info.totalPesewas / totalBilledPesewas) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, info]) => {
        const d = new Date(`${date}T00:00:00Z`);
        return {
          date,
          label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
          receipts: info.receipts,
          revenue: fromPesewas(info.revenuePesewas),
          discounts: fromPesewas(info.discountsPesewas),
          units: info.units,
        };
      });

    const topMedicines = Array.from(medicineMap.values())
      .map((m) => {
        const revenue = fromPesewas(m.revenuePesewas);
        const cogs = fromPesewas(m.cogsPesewas);
        const profit = Number((revenue - cogs).toFixed(2));
        return {
          medicineId: m.medicineId,
          name: m.name,
          sku: m.sku,
          category: m.category,
          quantitySold: m.quantitySold,
          revenue,
          cogs,
          profit,
          marginPct: revenue > 0 ? Number(((profit / revenue) * 100).toFixed(1)) : 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15);

    const cashierBreakdown = Array.from(cashierMap.entries())
      .map(([cashierName, info]) => ({
        cashierName,
        receiptCount: info.receiptCount,
        totalBilled: fromPesewas(info.totalPesewas),
        unitsSold: info.unitsSold,
        averageTicket: info.receiptCount > 0 ? fromPesewas(Math.round(info.totalPesewas / info.receiptCount)) : 0,
      }))
      .sort((a, b) => b.totalBilled - a.totalBilled);

    const paymentMethods = Array.from(
      new Set([...allPaymentOptions.map((o) => o.name), ...distinctMethods.map((m) => m.paymentMethod)])
    ).sort();

    return {
      filters: q,
      pharmacy: {
        pharmacyName: settingsRow?.pharmacyName ?? "PharmaCare Pharmacy",
        branchName: settingsRow?.branchName ?? "Main Branch",
        currency: settingsRow?.currency ?? "GH₵",
      },
      summary: {
        receiptCount,
        completedCount,
        partialCount,
        returnedCount,
        grossSales: fromPesewas(grossSalesPesewas),
        totalDiscounts: fromPesewas(discountsPesewas),
        totalTax: fromPesewas(taxPesewas),
        totalBilled: fromPesewas(totalBilledPesewas),
        totalCollected: fromPesewas(totalCollectedPesewas),
        totalRefunded: fromPesewas(totalRefundedPesewas),
        netSalesRevenue,
        totalCogs: fromPesewas(netCogsPesewas),
        grossProfit,
        grossMarginPct,
        averageOrderValue: receiptCount > 0 ? fromPesewas(Math.round(totalBilledPesewas / receiptCount)) : 0,
        totalUnitsSold,
      },
      paymentBreakdown,
      dailySeries,
      topMedicines,
      cashierBreakdown,
      paymentMethods,
      records,
    };
  }

  static async getInventoryReport(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = InventoryReportQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [medicines, recentSaleItems, settingsRow] = await Promise.all([
      prisma.medicine.findMany({
        where: { isActive: true },
        include: { category: true, batches: { orderBy: { expiryDate: "asc" } } },
        orderBy: { name: "asc" },
      }),
      prisma.saleItem.findMany({
        where: {
          sale: {
            createdAt: { gte: thirtyDaysAgo },
            status: { not: "Returned" },
          },
        },
        select: { medicineId: true, quantity: true },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const expiryAlertDays = settingsRow?.expiryAlertDays ?? 45;
    const expiryCutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);

    const sold30dMap = new Map<string, number>();
    for (const si of recentSaleItems) {
      sold30dMap.set(si.medicineId, (sold30dMap.get(si.medicineId) ?? 0) + si.quantity);
    }

    let totalUnitsOnHand = 0;
    let sellableUnits = 0;
    let expiredUnits = 0;
    let expiringSoonUnits = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let expiringSkuCount = 0;
    let totalCostPesewas = 0;
    let totalRetailPesewas = 0;
    let totalUnitsSold30d = 0;

    const categoryMap = new Map<
      string,
      { category: string; skuCount: number; totalUnits: number; costPesewas: number; retailPesewas: number }
    >();

    const allItems = medicines.map((m) => {
      const categoryName = m.category?.name ?? "General";
      let onHand = 0;
      let sellable = 0;
      let expired = 0;
      let expiringSoon = 0;
      let costPesewas = 0;
      let activeBatchCount = 0;
      let nextExpiryDate: string | null = null;

      for (const b of m.batches) {
        const qty = Math.max(0, b.quantity);
        if (qty === 0) continue;
        onHand += qty;
        costPesewas += qty * b.costPrice;
        if (b.expiryDate <= now) {
          expired += qty;
        } else {
          sellable += qty;
          activeBatchCount += 1;
          const iso = expiryToIso(b.expiryDate);
          if (iso && (!nextExpiryDate || iso < nextExpiryDate)) nextExpiryDate = iso;
          if (b.expiryDate <= expiryCutoff) {
            expiringSoon += qty;
          }
        }
      }

      // Expired stock cannot be sold, so only sellable stock has a retail value.
      const retailPesewas = sellable * m.sellingPrice;
      const stockStatus: "out-of-stock" | "low-stock" | "in-stock" =
        sellable === 0 ? "out-of-stock" : sellable <= m.reorderLevel ? "low-stock" : "in-stock";
      const unitsSold30d = sold30dMap.get(m.id) ?? 0;
      const estimatedDaysCover = unitsSold30d > 0 ? Math.round(sellable / (unitsSold30d / 30)) : null;

      totalUnitsOnHand += onHand;
      sellableUnits += sellable;
      expiredUnits += expired;
      expiringSoonUnits += expiringSoon;
      totalCostPesewas += costPesewas;
      totalRetailPesewas += retailPesewas;
      totalUnitsSold30d += unitsSold30d;

      if (stockStatus === "out-of-stock") outOfStockCount += 1;
      else if (stockStatus === "low-stock") lowStockCount += 1;
      else inStockCount += 1;
      if (expiringSoon > 0) expiringSkuCount += 1;

      const catEntry = categoryMap.get(categoryName) ?? {
        category: categoryName,
        skuCount: 0,
        totalUnits: 0,
        costPesewas: 0,
        retailPesewas: 0,
      };
      catEntry.skuCount += 1;
      catEntry.totalUnits += onHand;
      catEntry.costPesewas += costPesewas;
      catEntry.retailPesewas += retailPesewas;
      categoryMap.set(categoryName, catEntry);

      const costValue = fromPesewas(costPesewas);
      const retailValue = fromPesewas(retailPesewas);
      const potentialProfit = Number((retailValue - costValue).toFixed(2));
      const marginPct = retailValue > 0 ? Number(((potentialProfit / retailValue) * 100).toFixed(1)) : 0;

      return {
        id: m.id,
        name: m.name,
        genericName: m.genericName,
        sku: m.sku,
        category: categoryName,
        unit: m.unit,
        reorderLevel: m.reorderLevel,
        costPrice: fromPesewas(m.costPrice),
        sellingPrice: fromPesewas(m.sellingPrice),
        onHand,
        sellableStock: sellable,
        expiredStock: expired,
        expiringSoonStock: expiringSoon,
        activeBatchCount,
        nextExpiryDate,
        stockStatus,
        costValue,
        retailValue,
        potentialProfit,
        marginPct,
        unitsSold30d,
        estimatedDaysCover,
      };
    });

    const term = q.search.trim().toLowerCase();
    const filteredItems = allItems
      .filter((item) => {
        const catOk = q.category === "All" || item.category === q.category;
        const statusOk =
          q.stockStatus === "all"
            ? true
            : q.stockStatus === "expiring"
              ? item.expiringSoonStock > 0
              : item.stockStatus === q.stockStatus;
        const termOk =
          !term ||
          item.name.toLowerCase().includes(term) ||
          item.genericName.toLowerCase().includes(term) ||
          item.sku.toLowerCase().includes(term) ||
          item.category.toLowerCase().includes(term);
        return catOk && statusOk && termOk;
      })
      .sort((a, b) => {
        if (q.sortBy === "cost-desc") return b.costValue - a.costValue;
        if (q.sortBy === "qty-asc") return a.sellableStock - b.sellableStock;
        if (q.sortBy === "name-asc") return a.name.localeCompare(b.name);
        if (q.sortBy === "turnover-desc") return b.unitsSold30d - a.unitsSold30d;
        return b.retailValue - a.retailValue;
      });

    const totalCostValuation = fromPesewas(totalCostPesewas);
    const totalRetailValuation = fromPesewas(totalRetailPesewas);
    const potentialProfit = Number((totalRetailValuation - totalCostValuation).toFixed(2));
    const potentialMarginPct =
      totalRetailValuation > 0 ? Number(((potentialProfit / totalRetailValuation) * 100).toFixed(1)) : 0;

    const categoryBreakdown = Array.from(categoryMap.values())
      .map((c) => {
        const retailValue = fromPesewas(c.retailPesewas);
        return {
          category: c.category,
          skuCount: c.skuCount,
          totalUnits: c.totalUnits,
          costValue: fromPesewas(c.costPesewas),
          retailValue,
          sharePct:
            totalRetailPesewas > 0 ? Number(((c.retailPesewas / totalRetailPesewas) * 100).toFixed(1)) : 0,
        };
      })
      .sort((a, b) => b.retailValue - a.retailValue);

    const categories = Array.from(categoryMap.keys()).sort();

    return {
      filters: q,
      pharmacy: {
        pharmacyName: settingsRow?.pharmacyName ?? "PharmaCare Pharmacy",
        branchName: settingsRow?.branchName ?? "Main Branch",
        currency: settingsRow?.currency ?? "GH₵",
        expiryAlertDays,
      },
      summary: {
        totalSkus: allItems.length,
        totalUnitsOnHand,
        sellableUnits,
        expiredUnits,
        expiringSoonUnits,
        inStockCount,
        lowStockCount,
        outOfStockCount,
        expiringSkuCount,
        totalCostValuation,
        totalRetailValuation,
        potentialProfit,
        potentialMarginPct,
        unitsSold30d: totalUnitsSold30d,
      },
      categoryBreakdown,
      categories,
      items: filteredItems,
    };
  }

  static async getFinancialReport(rawQuery: unknown = {}, userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const overview = await ExpenseService.getAccountingOverview(rawQuery, actor);

    const dailyMap = new Map<string, { inflow: number; outflow: number; count: number }>();
    for (const entry of overview.entries) {
      // Opening balances, transfers and owner money moved are not cash flow of the business.
      if (isNonOperatingCategory(entry.category)) continue;
      const bucket = dailyMap.get(entry.date) ?? { inflow: 0, outflow: 0, count: 0 };
      if (entry.type === "income") {
        bucket.inflow = Number((bucket.inflow + entry.amount).toFixed(2));
      } else {
        bucket.outflow = Number((bucket.outflow + entry.amount).toFixed(2));
      }
      bucket.count += 1;
      dailyMap.set(entry.date, bucket);
    }

    const dailyCashflowSeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, info]) => {
        const d = new Date(`${date}T00:00:00Z`);
        return {
          date,
          label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
          inflow: info.inflow,
          outflow: info.outflow,
          net: Number((info.inflow - info.outflow).toFixed(2)),
          count: info.count,
        };
      });

    const netSettledCashflow = Number((overview.summary.paidIncome - overview.summary.paidExpenses).toFixed(2));
    const collectionRatePct =
      overview.summary.totalIncome > 0
        ? Number(((overview.summary.paidIncome / overview.summary.totalIncome) * 100).toFixed(1))
        : 0;
    const expenseRatioPct =
      overview.profitLoss.totalOperatingRevenue > 0
        ? Number(
            ((overview.profitLoss.totalOperatingExpenses / overview.profitLoss.totalOperatingRevenue) * 100).toFixed(1)
          )
        : 0;

    return {
      ...overview,
      dailyCashflowSeries,
      ratios: {
        netSettledCashflow,
        collectionRatePct,
        expenseRatioPct,
      },
    };
  }

  static async getPurchasesReport(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = PurchasesReportQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const where: Record<string, unknown> = {};
    if (q.supplierId && q.supplierId !== "All") where.supplierId = q.supplierId;
    if (q.deliveryStatus !== "All") where.deliveryStatus = q.deliveryStatus;
    if (q.paymentStatus !== "All") where.paymentStatus = q.paymentStatus;
    const createdAtRange = buildDateRange(q.dateFrom, q.dateTo);
    if (createdAtRange) where.createdAt = createdAtRange;
    const term = q.search.trim();
    if (term) {
      where.OR = [
        { invoiceNumber: { contains: term } },
        { supplier: { name: { contains: term } } },
        { items: { some: { medicine: { name: { contains: term } } } } },
      ];
    }

    const [purchases, suppliers, settingsRow] = await Promise.all([
      prisma.purchase.findMany({
        where,
        include: { supplier: true, items: { include: { medicine: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    let totalCostPesewas = 0;
    let totalPaidPesewas = 0;
    let orderedUnits = 0;
    let receivedUnits = 0;
    let receivedCount = 0;
    let partialCount = 0;
    let orderedCount = 0;

    const supplierMap = new Map<
      string,
      {
        supplierId: string;
        supplierName: string;
        poCount: number;
        totalCostPesewas: number;
        totalPaidPesewas: number;
        orderedUnits: number;
        receivedUnits: number;
      }
    >();
    const medMap = new Map<
      string,
      { medicineId: string; name: string; sku: string; orderedQty: number; receivedQty: number; costPesewas: number }
    >();

    const records = purchases.map((po) => {
      totalCostPesewas += po.totalCost;
      totalPaidPesewas += po.paidAmount;
      if (po.deliveryStatus === "Received") receivedCount += 1;
      else if (po.deliveryStatus === "Partial") partialCount += 1;
      else orderedCount += 1;

      // Lines may be ordered in packs (e.g. boxes); count everything in each medicine's base unit.
      const poOrdered = po.items.reduce((s, i) => s + i.quantity * Math.max(1, i.unitSize || 1), 0);
      const poReceived = po.items.reduce((s, i) => s + i.receivedQty * Math.max(1, i.unitSize || 1), 0);
      orderedUnits += poOrdered;
      receivedUnits += poReceived;

      const sup = supplierMap.get(po.supplierId) ?? {
        supplierId: po.supplierId,
        supplierName: po.supplier.name,
        poCount: 0,
        totalCostPesewas: 0,
        totalPaidPesewas: 0,
        orderedUnits: 0,
        receivedUnits: 0,
      };
      sup.poCount += 1;
      sup.totalCostPesewas += po.totalCost;
      sup.totalPaidPesewas += po.paidAmount;
      sup.orderedUnits += poOrdered;
      sup.receivedUnits += poReceived;
      supplierMap.set(po.supplierId, sup);

      for (const it of po.items) {
        const curMed = medMap.get(it.medicineId) ?? {
          medicineId: it.medicineId,
          name: it.medicine.name,
          sku: it.medicine.sku,
          orderedQty: 0,
          receivedQty: 0,
          costPesewas: 0,
        };
        curMed.orderedQty += it.quantity * Math.max(1, it.unitSize || 1);
        curMed.receivedQty += it.receivedQty * Math.max(1, it.unitSize || 1);
        curMed.costPesewas += it.quantity * it.costPrice;
        medMap.set(it.medicineId, curMed);
      }

      const balancePesewas = Math.max(0, po.totalCost - po.paidAmount);
      return {
        id: po.id,
        poNumber: po.invoiceNumber,
        date: po.createdAt.toISOString(),
        supplierId: po.supplierId,
        supplierName: po.supplier.name,
        itemCount: po.items.length,
        orderedUnits: poOrdered,
        receivedUnits: poReceived,
        totalCost: fromPesewas(po.totalCost),
        paidAmount: fromPesewas(po.paidAmount),
        balanceDue: fromPesewas(balancePesewas),
        deliveryStatus: po.deliveryStatus as "Ordered" | "Partial" | "Received",
        paymentStatus: po.paymentStatus as "Paid" | "Pending" | "Partial",
      };
    });

    const outstandingPesewas = Math.max(0, totalCostPesewas - totalPaidPesewas);
    const fulfillmentRatePct = orderedUnits > 0 ? Number(((receivedUnits / orderedUnits) * 100).toFixed(1)) : 0;

    const supplierBreakdown = Array.from(supplierMap.values())
      .map((s) => ({
        supplierId: s.supplierId,
        supplierName: s.supplierName,
        poCount: s.poCount,
        totalCost: fromPesewas(s.totalCostPesewas),
        totalPaid: fromPesewas(s.totalPaidPesewas),
        balanceDue: fromPesewas(Math.max(0, s.totalCostPesewas - s.totalPaidPesewas)),
        fulfillmentPct: s.orderedUnits > 0 ? Number(((s.receivedUnits / s.orderedUnits) * 100).toFixed(1)) : 0,
        sharePct: totalCostPesewas > 0 ? Number(((s.totalCostPesewas / totalCostPesewas) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.totalCost - a.totalCost);

    const topPurchasedMedicines = Array.from(medMap.values())
      .map((m) => ({
        medicineId: m.medicineId,
        name: m.name,
        sku: m.sku,
        orderedQty: m.orderedQty,
        receivedQty: m.receivedQty,
        totalCost: fromPesewas(m.costPesewas),
      }))
      .sort((a, b) => b.totalCost - a.totalCost)
      .slice(0, 15);

    return {
      filters: q,
      pharmacy: {
        pharmacyName: settingsRow?.pharmacyName ?? "PharmaCare Pharmacy",
        branchName: settingsRow?.branchName ?? "Main Branch",
        currency: settingsRow?.currency ?? "GH₵",
      },
      summary: {
        poCount: records.length,
        totalProcurementCost: fromPesewas(totalCostPesewas),
        totalPaid: fromPesewas(totalPaidPesewas),
        outstandingPayables: fromPesewas(outstandingPesewas),
        orderedUnits,
        receivedUnits,
        fulfillmentRatePct,
        receivedCount,
        partialCount,
        orderedCount,
      },
      supplierBreakdown,
      topPurchasedMedicines,
      suppliers,
      records,
    };
  }

  static async getExpiryReport(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = ExpiryReportQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const [rawBatches, settingsRow] = await Promise.all([
      prisma.medicineBatch.findMany({
        where: { quantity: { gt: 0 }, medicine: { isActive: true } },
        include: { medicine: { include: { category: true } } },
        orderBy: { expiryDate: "asc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const expiryAlertDays = settingsRow?.expiryAlertDays ?? 45;
    const now = new Date();

    let expiredBatchCount = 0;
    let expiringSoonBatchCount = 0;
    let healthyBatchCount = 0;
    let expiredUnits = 0;
    let expiringSoonUnits = 0;
    let expiredCostPesewas = 0;
    let expiringCostPesewas = 0;
    let atRiskRetailPesewas = 0;

    const categoryRiskMap = new Map<
      string,
      { category: string; batchCount: number; units: number; costPesewas: number }
    >();
    const allCategories = new Set<string>();

    const allBatches = rawBatches.map((b) => {
      const categoryName = b.medicine.category?.name ?? "General";
      allCategories.add(categoryName);
      const daysRemaining = daysUntilExpiry(b.expiryDate, now);
      const status: "expired" | "expiring" | "healthy" =
        daysRemaining === null ? "healthy" : daysRemaining <= 0 ? "expired" : daysRemaining <= expiryAlertDays ? "expiring" : "healthy";
      const costPesewas = b.quantity * b.costPrice;
      const retailPesewas = b.quantity * b.medicine.sellingPrice;

      if (status === "expired") {
        expiredBatchCount += 1;
        expiredUnits += b.quantity;
        expiredCostPesewas += costPesewas;
        atRiskRetailPesewas += retailPesewas;
      } else if (status === "expiring") {
        expiringSoonBatchCount += 1;
        expiringSoonUnits += b.quantity;
        expiringCostPesewas += costPesewas;
        atRiskRetailPesewas += retailPesewas;
      } else {
        healthyBatchCount += 1;
      }

      if (status !== "healthy") {
        const curCat = categoryRiskMap.get(categoryName) ?? {
          category: categoryName,
          batchCount: 0,
          units: 0,
          costPesewas: 0,
        };
        curCat.batchCount += 1;
        curCat.units += b.quantity;
        curCat.costPesewas += costPesewas;
        categoryRiskMap.set(categoryName, curCat);
      }

      return {
        id: b.id,
        medicineId: b.medicineId,
        medicineName: b.medicine.name,
        sku: b.medicine.sku,
        category: categoryName,
        unit: b.medicine.unit,
        batchNumber: b.batchNumber,
        quantity: b.quantity,
        expiryDate: expiryToIso(b.expiryDate),
        daysRemaining,
        status,
        costValue: fromPesewas(costPesewas),
        retailValue: fromPesewas(retailPesewas),
      };
    });

    const term = q.search.trim().toLowerCase();
    const batches = allBatches.filter((b) => {
      const catOk = q.category === "All" || b.category === q.category;
      const statusOk =
        q.status === "all"
          ? true
          : q.status === "all-flagged"
            ? b.status !== "healthy"
            : b.status === q.status;
      const termOk =
        !term ||
        b.medicineName.toLowerCase().includes(term) ||
        b.sku.toLowerCase().includes(term) ||
        b.batchNumber.toLowerCase().includes(term) ||
        b.category.toLowerCase().includes(term);
      return catOk && statusOk && termOk;
    });

    const categoryBreakdown = Array.from(categoryRiskMap.values())
      .map((c) => ({
        category: c.category,
        batchCount: c.batchCount,
        units: c.units,
        costExposure: fromPesewas(c.costPesewas),
      }))
      .sort((a, b) => b.costExposure - a.costExposure);

    return {
      filters: q,
      pharmacy: {
        pharmacyName: settingsRow?.pharmacyName ?? "PharmaCare Pharmacy",
        branchName: settingsRow?.branchName ?? "Main Branch",
        currency: settingsRow?.currency ?? "GH₵",
        expiryAlertDays,
      },
      summary: {
        expiryAlertDays,
        totalActiveBatches: allBatches.length,
        flaggedBatchCount: expiredBatchCount + expiringSoonBatchCount,
        expiredBatchCount,
        expiringSoonBatchCount,
        healthyBatchCount,
        expiredUnits,
        expiringSoonUnits,
        atRiskUnits: expiredUnits + expiringSoonUnits,
        expiredCostValue: fromPesewas(expiredCostPesewas),
        expiringCostValue: fromPesewas(expiringCostPesewas),
        atRiskCostValue: fromPesewas(expiredCostPesewas + expiringCostPesewas),
        atRiskRetailValue: fromPesewas(atRiskRetailPesewas),
      },
      categoryBreakdown,
      categories: Array.from(allCategories).sort(),
      batches,
    };
  }

  static async getCustomersReport(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = CustomersReportQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildDateRange(q.dateFrom, q.dateTo);
    const saleWhere = createdAtRange ? { createdAt: createdAtRange } : undefined;

    const [customers, sales, settingsRow] = await Promise.all([
      prisma.customer.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.sale.findMany({
        where: saleWhere,
        include: { returns: { select: { totalRefund: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    let walkInSpendPesewas = 0;
    let walkInOrdersCount = 0;
    let registeredSpendPesewas = 0;
    let registeredOrdersCount = 0;

    const statsByCustomer = new Map<
      string,
      {
        orderCount: number;
        completedCount: number;
        partialCount: number;
        totalSpendPesewas: number;
        totalPaidPesewas: number;
        outstandingPesewas: number;
        lastPurchaseDate: string | null;
      }
    >();

    for (const s of sales) {
      const effectivePaid = Math.min(s.amountPaid, s.total);
      const balancePesewas = s.status === "Returned" ? 0 : Math.max(0, s.total - effectivePaid - s.creditedAmount);
      // Same basis as the Customers page: what was charged, less any refunds.
      const refundedPesewas = s.returns.reduce((sum, r) => sum + r.totalRefund, 0);
      const netSaleValue = s.status === "Returned" ? 0 : Math.max(0, s.total - refundedPesewas);

      if (!s.customerId) {
        walkInOrdersCount += 1;
        walkInSpendPesewas += netSaleValue;
        continue;
      }

      registeredOrdersCount += 1;
      registeredSpendPesewas += netSaleValue;

      const cur = statsByCustomer.get(s.customerId) ?? {
        orderCount: 0,
        completedCount: 0,
        partialCount: 0,
        totalSpendPesewas: 0,
        totalPaidPesewas: 0,
        outstandingPesewas: 0,
        lastPurchaseDate: null,
      };
      cur.orderCount += 1;
      if (s.status === "Completed") cur.completedCount += 1;
      else if (s.status === "Partial") cur.partialCount += 1;
      cur.totalSpendPesewas += netSaleValue;
      cur.totalPaidPesewas += effectivePaid;
      cur.outstandingPesewas += balancePesewas;
      const isoDate = s.createdAt.toISOString();
      if (!cur.lastPurchaseDate || isoDate > cur.lastPurchaseDate) {
        cur.lastPurchaseDate = isoDate;
      }
      statsByCustomer.set(s.customerId, cur);
    }

    let activeBuyersCount = 0;
    let repeatBuyersCount = 0;
    let allergyFlaggedCount = 0;
    let outstandingReceivablesPesewas = 0;

    const mapped = customers.map((c) => {
      const st = statsByCustomer.get(c.id);
      const orderCount = st?.orderCount ?? 0;
      const totalSpend = fromPesewas(st?.totalSpendPesewas ?? 0);
      const totalPaid = fromPesewas(st?.totalPaidPesewas ?? 0);
      const outstandingBalance = fromPesewas(st?.outstandingPesewas ?? 0);
      const hasAllergies = Boolean(c.allergies && c.allergies.trim() && c.allergies.toLowerCase() !== "none known");

      if (orderCount > 0) activeBuyersCount += 1;
      if (orderCount >= 2) repeatBuyersCount += 1;
      if (hasAllergies) allergyFlaggedCount += 1;
      outstandingReceivablesPesewas += st?.outstandingPesewas ?? 0;

      return {
        id: c.id,
        name: c.fullName,
        phone: c.phone,
        email: c.email,
        allergies: c.allergies || "None known",
        hasAllergies,
        orderCount,
        completedCount: st?.completedCount ?? 0,
        partialCount: st?.partialCount ?? 0,
        totalSpend,
        totalPaid,
        outstandingBalance,
        lastPurchaseDate: st?.lastPurchaseDate ?? null,
        averageOrderValue: orderCount > 0 ? Number((totalSpend / orderCount).toFixed(2)) : 0,
      };
    });

    const term = q.search.trim().toLowerCase();
    const records = mapped
      .filter((c) => {
        const segOk =
          q.segment === "all"
            ? true
            : q.segment === "repeat"
              ? c.orderCount >= 2
              : q.segment === "credit-due"
                ? c.outstandingBalance > 0
                : c.hasAllergies;
        const termOk =
          !term ||
          c.name.toLowerCase().includes(term) ||
          c.phone.toLowerCase().includes(term) ||
          c.email.toLowerCase().includes(term) ||
          c.allergies.toLowerCase().includes(term);
        return segOk && termOk;
      })
      .sort((a, b) => {
        if (q.sortBy === "orders-desc") return b.orderCount - a.orderCount;
        if (q.sortBy === "balance-desc") return b.outstandingBalance - a.outstandingBalance;
        if (q.sortBy === "recent-desc") return (b.lastPurchaseDate ?? "").localeCompare(a.lastPurchaseDate ?? "");
        if (q.sortBy === "name-asc") return a.name.localeCompare(b.name);
        return b.totalSpend - a.totalSpend;
      });

    return {
      filters: q,
      pharmacy: {
        pharmacyName: settingsRow?.pharmacyName ?? "PharmaCare Pharmacy",
        branchName: settingsRow?.branchName ?? "Main Branch",
        currency: settingsRow?.currency ?? "GH₵",
      },
      summary: {
        totalCustomers: customers.length,
        activeBuyersCount,
        repeatBuyersCount,
        allergyFlaggedCount,
        registeredSpend: fromPesewas(registeredSpendPesewas),
        registeredOrdersCount,
        walkInSpend: fromPesewas(walkInSpendPesewas),
        walkInOrdersCount,
        outstandingReceivables: fromPesewas(outstandingReceivablesPesewas),
        averageCustomerSpend:
          activeBuyersCount > 0 ? fromPesewas(Math.round(registeredSpendPesewas / activeBuyersCount)) : 0,
      },
      records,
    };
  }
}
