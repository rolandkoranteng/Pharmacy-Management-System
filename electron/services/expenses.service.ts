import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { addDays, computeCashDays, type CashDay } from "./cash-drawer";
import {
  fromPesewas,
  parseReturnedBaseQuantities,
  recordAudit,
  requireRole,
  requireSession,
  ServiceError,
  toPesewas,
  type SessionUser,
} from "./context";

const CreateEntrySchema = z.object({
  type: z.enum(["income", "expense"]).optional().default("expense"),
  title: z.string().trim().min(1),
  category: z.string().trim().min(1),
  amount: z.number().positive("Amount must be greater than zero"),
  description: z.string().optional().default(""),
  paymentMethod: z.string().optional().default("Cash"),
  status: z.enum(["Paid", "Outstanding"]).default("Paid"),
});

const AccountingOverviewQuerySchema = z.object({
  search: z.string().optional().default(""),
  type: z.enum(["all", "income", "expense"]).optional().default("all"),
  status: z.enum(["all", "Paid", "Outstanding"]).optional().default("all"),
  category: z.string().optional().default("All"),
  paymentMethod: z.string().optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
});

function isInDateRange(isoDate: string, dateFrom: string, dateTo: string): boolean {
  if (dateFrom && isoDate < dateFrom) return false;
  if (dateTo && isoDate > dateTo) return false;
  return true;
}

function buildCreatedAtRange(dateFrom: string, dateTo: string) {
  if (!dateFrom && !dateTo) return undefined;
  const createdAt: { gte?: Date; lte?: Date } = {};
  if (dateFrom) createdAt.gte = new Date(`${dateFrom}T00:00:00.000Z`);
  if (dateTo) createdAt.lte = new Date(`${dateTo}T23:59:59.999Z`);
  return { createdAt };
}

const SettleEntryOptionsSchema = z.object({
  paymentMethod: z.string().trim().min(1).optional(),
  amount: z.number().positive("Payment amount must be greater than zero").optional(),
  reference: z.string().trim().max(200).optional(),
});

export type SettleEntryOptions = z.infer<typeof SettleEntryOptionsSchema>;

const OPENING_BALANCE_CATEGORY = "Opening Balance";
/** The account whose drawer can start each day at zero. */
const CASH_METHOD = "Cash";

const CloseCashDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the day to close."),
  /** Cash actually counted (cedis); leave out to accept the expected amount. */
  counted: z.number().nonnegative("Counted cash cannot be negative.").nullable().optional(),
  /** Cash left in the drawer for the next day (cedis). */
  floatLeft: z.number().nonnegative("The float cannot be negative.").default(0),
  note: z.string().trim().max(300).optional().default(""),
});

const CashDrawerSettingsSchema = z.object({
  enabled: z.boolean(),
  defaultFloat: z.number().nonnegative("The float cannot be negative.").default(0),
});

function cashDayOut(d: CashDay) {
  return {
    date: d.date,
    start: fromPesewas(d.start),
    cashIn: fromPesewas(d.cashIn),
    cashOut: fromPesewas(d.cashOut),
    expected: fromPesewas(d.expected),
    expectedNow: fromPesewas(d.expectedNow),
    afterClose: fromPesewas(d.afterClose),
    closed: d.closed,
    closedByHand: d.closedByHand,
    counted: d.counted === null ? null : fromPesewas(d.counted),
    floatLeft: fromPesewas(d.floatLeft),
    takenOut: fromPesewas(d.takenOut),
    shortage: fromPesewas(d.shortage),
    note: d.note,
    end: fromPesewas(d.end),
  };
}
const ACCOUNT_TRANSFER_CATEGORY = "Account Transfer";
const OWNER_DEPOSIT_CATEGORY = "Owner Deposit";
const OWNER_WITHDRAWAL_CATEGORY = "Owner Withdrawal";
const BALANCE_CORRECTION_CATEGORY = "Balance Correction";
const BANK_CHARGES_CATEGORY = "Bank & MoMo Charges";
const INTEREST_INCOME_CATEGORY = "Interest Income";

/** Money moved, not earned or spent: changes account balances but never Profit & Loss or cash-flow totals. */
export const NON_OPERATING_CATEGORIES = [
  OPENING_BALANCE_CATEGORY,
  ACCOUNT_TRANSFER_CATEGORY,
  OWNER_DEPOSIT_CATEGORY,
  OWNER_WITHDRAWAL_CATEGORY,
  BALANCE_CORRECTION_CATEGORY,
];

const AdjustBalanceSchema = z.object({
  paymentMethod: z.string().trim().min(1, "Choose the account."),
  /** The real balance, e.g. from the bank statement or MoMo app (cedis). */
  actualBalance: z.number({ message: "Enter the actual balance." }).finite(),
  reason: z.enum(["owner-deposit", "owner-withdrawal", "charges", "interest", "correction"]),
  note: z.string().trim().max(300).optional().default(""),
});

export function isNonOperatingCategory(category: string): boolean {
  return NON_OPERATING_CATEGORIES.includes(category);
}

const SetOpeningBalancesSchema = z.object({
  balances: z
    .array(
      z.object({
        paymentMethod: z.string().trim().min(1),
        amount: z.number().nonnegative("Opening balance cannot be negative"),
      })
    )
    .min(1),
  note: z.string().trim().max(200).optional(),
});

const TransferFundsSchema = z
  .object({
    fromMethod: z.string().trim().min(1, "Select source account"),
    toMethod: z.string().trim().min(1, "Select destination account"),
    amount: z.number().positive("Transfer amount must be greater than zero"),
    note: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.fromMethod !== v.toMethod, {
    message: "Source and destination accounts must be different.",
  });

function isSessionUserArg(val: unknown): val is SessionUser {
  return (
    typeof val === "object" &&
    val !== null &&
    "id" in val &&
    "role" in val &&
    typeof (val as SessionUser).id === "string" &&
    typeof (val as SessionUser).role === "string"
  );
}

function resolveSettlePesewas(balancePesewas: number, requestedAmount: number | undefined, label: string): number {
  if (balancePesewas <= 0) {
    throw new ServiceError("ALREADY_SETTLED", `This ${label} has already been fully settled.`);
  }
  const settlePesewas = requestedAmount !== undefined ? toPesewas(requestedAmount) : balancePesewas;
  if (settlePesewas <= 0 || settlePesewas > balancePesewas) {
    throw new ServiceError(
      "INVALID_PAYMENT_AMOUNT",
      `Payment amount (${fromPesewas(settlePesewas)}) must be between 0.01 and ${fromPesewas(balancePesewas)}.`
    );
  }
  return settlePesewas;
}

type LedgerRow = {
  id: string;
  rawId: string;
  date: string;
  createdAtMs: number;
  type: "income" | "expense";
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  referenceId?: string;
  status: "Paid" | "Outstanding";
};

function parseManualPaymentReference(ref: string): { category: string; description: string } {
  const match = /^\[([^\]]+)\]\s*(.*)$/.exec(ref.trim());
  if (match) {
    return {
      category: match[1].trim() || "Other Income",
      description: match[2].trim() || match[1].trim(),
    };
  }
  return {
    category: "Other Income",
    description: ref.trim() || "Manual Income",
  };
}

export class ExpenseService {
  private static async buildLedgerEntries(prisma: Awaited<ReturnType<typeof getPrisma>>) {
    const [payments, expenses, unpaidPurchases, unpaidSales] = await Promise.all([
      prisma.payment.findMany({
        include: {
          sale: { select: { receiptNumber: true, customerName: true } },
          purchase: { select: { invoiceNumber: true, supplier: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.expense.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.purchase.findMany({
        where: { paymentStatus: { not: "Paid" } },
        include: { supplier: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sale.findMany({
        where: { status: "Partial" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const entries: LedgerRow[] = [];

    for (const p of payments) {
      if (p.amount <= 0) continue;
      if (p.saleId) {
        entries.push({
          id: `pay:${p.id}`,
          rawId: p.id,
          date: p.createdAt.toISOString().slice(0, 10),
          createdAtMs: p.createdAt.getTime(),
          type: "income",
          category: "POS Sales",
          description: p.sale
            ? `${p.sale.receiptNumber} — ${p.sale.customerName}`
            : p.reference || "Sale Payment",
          amount: fromPesewas(p.amount),
          paymentMethod: p.paymentMethod,
          referenceId: p.saleId,
          status: p.status as "Paid" | "Outstanding",
        });
      } else if (p.purchaseId) {
        entries.push({
          id: `pay:${p.id}`,
          rawId: p.id,
          date: p.createdAt.toISOString().slice(0, 10),
          createdAtMs: p.createdAt.getTime(),
          type: "expense",
          category: "Stock Purchases",
          description: p.purchase
            ? `${p.purchase.invoiceNumber} — ${p.purchase.supplier.name}`
            : p.reference || "Supplier Payment",
          amount: fromPesewas(p.amount),
          paymentMethod: p.paymentMethod,
          referenceId: p.purchaseId,
          status: p.status as "Paid" | "Outstanding",
        });
      } else {
        const parsed = parseManualPaymentReference(p.reference);
        entries.push({
          id: `pay:${p.id}`,
          rawId: p.id,
          date: p.createdAt.toISOString().slice(0, 10),
          createdAtMs: p.createdAt.getTime(),
          type: "income",
          category: parsed.category,
          description: parsed.description,
          amount: fromPesewas(p.amount),
          paymentMethod: p.paymentMethod,
          status: p.status as "Paid" | "Outstanding",
        });
      }
    }

    for (const e of expenses) {
      entries.push({
        id: `exp:${e.id}`,
        rawId: e.id,
        date: e.createdAt.toISOString().slice(0, 10),
        createdAtMs: e.createdAt.getTime(),
        type: "expense",
        category: e.category,
        description: `${e.title}${e.description ? ` — ${e.description}` : ""}`,
        amount: fromPesewas(e.amount),
        paymentMethod: e.paymentMethod,
        status: e.status as "Paid" | "Outstanding",
      });
    }

    for (const po of unpaidPurchases) {
      const balancePesewas = Math.max(0, po.totalCost - po.paidAmount);
      if (balancePesewas <= 0) continue;
      entries.push({
        id: `bal:${po.id}`,
        rawId: po.id,
        date: po.createdAt.toISOString().slice(0, 10),
        createdAtMs: po.createdAt.getTime(),
        type: "expense",
        category: "Supplier Payable",
        description: `${po.invoiceNumber} balance — ${po.supplier.name}`,
        amount: fromPesewas(balancePesewas),
        paymentMethod: "Payable",
        referenceId: po.id,
        status: "Outstanding",
      });
    }

    for (const s of unpaidSales) {
      const balancePesewas = Math.max(0, s.total - s.amountPaid - s.creditedAmount);
      if (balancePesewas <= 0) continue;
      entries.push({
        id: `rec:${s.id}`,
        rawId: s.id,
        date: s.createdAt.toISOString().slice(0, 10),
        createdAtMs: s.createdAt.getTime(),
        type: "income",
        category: "Customer Receivable",
        description: `${s.receiptNumber} balance — ${s.customerName}`,
        amount: fromPesewas(balancePesewas),
        paymentMethod: "Receivable",
        referenceId: s.id,
        status: "Outstanding",
      });
    }

    entries.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return entries;
  }

  static async getAccountingLedger(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const entries = await this.buildLedgerEntries(prisma);
    return entries.map(({ createdAtMs: _ignored, ...rest }) => rest);
  }

  static async getAccountingOverview(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = AccountingOverviewQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();
    const dateWhere = buildCreatedAtRange(q.dateFrom, q.dateTo);

    const [allEntries, paymentOptions, settings, periodSales, periodReturns, periodPurchases, cashClosings] = await Promise.all([
      this.buildLedgerEntries(prisma),
      prisma.masterOption.findMany({
        where: { kind: "paymentMethod", active: true },
        orderBy: { name: "asc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
      prisma.sale.findMany({
        where: dateWhere,
        include: { items: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.saleReturn.findMany({
        where: dateWhere,
        include: { sale: { include: { items: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.purchase.findMany({
        where: dateWhere,
        select: { id: true, totalCost: true, paidAmount: true },
      }),
      prisma.cashClosing.findMany(),
    ]);

    const cleanEntries = allEntries.map(({ createdAtMs: _ignored, ...rest }) => rest);
    const periodEntries = cleanEntries.filter((e) => isInDateRange(e.date, q.dateFrom, q.dateTo));
    const term = q.search.trim().toLowerCase();

    const filteredEntries = periodEntries.filter((e) => {
      const typeOk = q.type === "all" || e.type === q.type;
      const statusOk = q.status === "all" || e.status === q.status;
      const catOk = q.category === "All" || e.category === q.category;
      const methodOk = q.paymentMethod === "All" || e.paymentMethod === q.paymentMethod;
      const termOk =
        !term ||
        e.category.toLowerCase().includes(term) ||
        e.description.toLowerCase().includes(term) ||
        e.paymentMethod.toLowerCase().includes(term) ||
        e.date.includes(term);
      return typeOk && statusOk && catOk && methodOk && termOk;
    });

    const categories = Array.from(
      new Set(
        periodEntries
          .filter((e) => q.type === "all" || e.type === q.type)
          .map((e) => e.category)
      )
    ).sort();

    const operatingPeriodEntries = periodEntries.filter((e) => !isNonOperatingCategory(e.category));
    const incomeEntries = operatingPeriodEntries.filter((e) => e.type === "income");
    const expenseEntries = operatingPeriodEntries.filter((e) => e.type === "expense");
    const outstandingEntries = periodEntries.filter((e) => e.status === "Outstanding");

    const totalIncome = Number(incomeEntries.reduce((s, e) => s + e.amount, 0).toFixed(2));
    const totalExpenses = Number(expenseEntries.reduce((s, e) => s + e.amount, 0).toFixed(2));
    const netProfit = Number((totalIncome - totalExpenses).toFixed(2));
    const outstandingTotal = Number(outstandingEntries.reduce((s, e) => s + e.amount, 0).toFixed(2));

    const paidIncome = Number(
      incomeEntries.filter((e) => e.status === "Paid").reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const paidExpenses = Number(
      expenseEntries.filter((e) => e.status === "Paid").reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const payableOutstanding = Number(
      outstandingEntries.filter((e) => e.id.startsWith("bal:")).reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const receivableOutstanding = Number(
      outstandingEntries.filter((e) => e.id.startsWith("rec:")).reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const settledCount = operatingPeriodEntries.filter((e) => e.status === "Paid").length;

    const basePaymentMethods = Array.from(
      new Set([
        ...(paymentOptions.length > 0
          ? paymentOptions.map((m) => m.name)
          : ["Cash", "Mobile Money", "Card", "Bank Transfer"]),
        ...cleanEntries
          .map((e) => e.paymentMethod)
          .filter((m) => m !== "Payable" && m !== "Receivable"),
      ])
    ).sort();

    const filterPaymentMethods = Array.from(
      new Set([
        ...basePaymentMethods,
        ...(q.type !== "income" && periodEntries.some((e) => e.paymentMethod === "Payable") ? ["Payable"] : []),
        ...(q.type !== "expense" && periodEntries.some((e) => e.paymentMethod === "Receivable")
          ? ["Receivable"]
          : []),
      ])
    ).sort();

    // Account balances follow the date filter: the balance shown is the closing balance at the end of the
    // period (everything up to dateTo, since a balance is cumulative); money in, money out and the
    // transaction count cover only the selected period; startBalance is the balance before dateFrom.
    // Search / type / category / status only filter the ledger list: a "balance" of one category means nothing.
    const today = new Date().toISOString().slice(0, 10);
    const paidNet = (rows: typeof cleanEntries) =>
      rows
        .filter((e) => e.status === "Paid")
        .reduce((s, e) => s + (e.type === "income" ? e.amount : -e.amount), 0);

    const paymentBreakdown = basePaymentMethods.map((method) => {
      const methodRows = cleanEntries.filter((e) => e.paymentMethod === method);
      const beforeRows = q.dateFrom ? methodRows.filter((e) => e.date < q.dateFrom) : [];
      const periodRows = methodRows.filter((e) => isInDateRange(e.date, q.dateFrom, q.dateTo));
      const startBalance = Number(paidNet(beforeRows).toFixed(2));
      const openingBalance = Number(
        periodRows
          .filter((e) => e.type === "income" && e.status === "Paid" && e.category === OPENING_BALANCE_CATEGORY)
          .reduce((s, e) => s + e.amount, 0)
          .toFixed(2)
      );
      const collectedInflow = Number(
        periodRows
          .filter((e) => e.type === "income" && e.status === "Paid" && e.category !== OPENING_BALANCE_CATEGORY)
          .reduce((s, e) => s + e.amount, 0)
          .toFixed(2)
      );
      const settledOutflow = Number(
        periodRows
          .filter((e) => e.type === "expense" && e.status === "Paid")
          .reduce((s, e) => s + e.amount, 0)
          .toFixed(2)
      );
      const outstandingAmount = Number(
        periodRows
          .filter((e) => e.status === "Outstanding")
          .reduce((s, e) => s + e.amount, 0)
          .toFixed(2)
      );
      return {
        method,
        /** The balance today, whatever the date filter: what "Adjust Balance" compares with. */
        currentBalance: Number(paidNet(methodRows.filter((e) => e.date <= today)).toFixed(2)),
        /** Balance before the period starts (0 with no start date). */
        startBalance,
        /** Opening balances entered during the period. */
        openingBalance,
        collectedInflow,
        settledOutflow,
        outstandingAmount,
        /** Closing balance at the end of the period. */
        netSettled: Number((startBalance + openingBalance + collectedInflow - settledOutflow).toFixed(2)),
        transactionCount: periodRows.length,
      };
    });

    // Daily cash drawer: Cash starts each day at the float (zero by default); leftover cash counts as taken out.
    const drawerSince = settings?.cashDrawerResetSince ?? null;
    const defaultFloatPesewas = settings?.cashDrawerFloat ?? 0;
    let cashDrawer: {
      enabled: boolean;
      since: string | null;
      defaultFloat: number;
      today: ReturnType<typeof cashDayOut> | null;
      recentDays: Array<ReturnType<typeof cashDayOut>>;
    } = { enabled: false, since: null, defaultFloat: fromPesewas(defaultFloatPesewas), today: null, recentDays: [] };

    if (drawerSince) {
      const cashRows = cleanEntries.filter((e) => e.paymentMethod === CASH_METHOD);
      const { days, carryIn } = computeCashDays({
        movements: allEntries
          .filter((e) => e.paymentMethod === CASH_METHOD)
          .map((e) => ({ date: e.date, type: e.type, status: e.status, amountPesewas: toPesewas(e.amount), atMs: e.createdAtMs })),
        closings: cashClosings.map((c) => ({ ...c, closedAtMs: c.updatedAt.getTime() })),
        since: drawerSince,
        until: today,
        today,
        defaultFloat: defaultFloatPesewas,
      });
      const dayMap = new Map(days.map((d) => [d.date, d]));
      const runningUpTo = (lastDay: string) =>
        cashRows
          .filter((e) => e.status === "Paid" && e.date <= lastDay)
          .reduce((s, e) => s + (e.type === "income" ? toPesewas(e.amount) : -toPesewas(e.amount)), 0);
      // The running balance from before the reset was cleared at the close of the day before it began.
      const switchDay = addDays(drawerSince, -1);
      // Drawer balance at the end of a day (before the reset began: the old running balance).
      const endOf = (day: string) => {
        if (day === switchDay) return 0;
        if (day < drawerSince) return runningUpTo(day);
        const d = dayMap.get(day < today ? day : today);
        return d ? d.end : 0;
      };
      const endDay = q.dateTo || today;
      const periodDays = days.filter((d) => isInDateRange(d.date, q.dateFrom, q.dateTo));

      const cashCard = paymentBreakdown.find((c) => c.method === CASH_METHOD);
      if (cashCard) {
        const startBalance = q.dateFrom ? fromPesewas(endOf(addDays(q.dateFrom, -1))) : 0;
        Object.assign(cashCard, {
          drawerMode: true,
          startBalance,
          takenOut: fromPesewas(
            periodDays.reduce((s, d) => s + d.takenOut, 0) +
              (isInDateRange(switchDay, q.dateFrom, q.dateTo) && endDay >= switchDay ? carryIn : 0)
          ),
          shortage: fromPesewas(periodDays.reduce((s, d) => s + d.shortage, 0)),
          netSettled: fromPesewas(endOf(endDay)),
          currentBalance: fromPesewas(endOf(today)),
        });
      }
      cashDrawer = {
        enabled: true,
        since: drawerSince,
        defaultFloat: fromPesewas(defaultFloatPesewas),
        today: dayMap.get(today) ? cashDayOut(dayMap.get(today)!) : null,
        recentDays: days.slice(-14).reverse().map(cashDayOut),
      };
    }

    const totalAccountBalance = Number(
      paymentBreakdown.reduce((s, ch) => s + ch.netSettled, 0).toFixed(2)
    );

    // Accrual Profit & Loss Statement metrics from SQLite
    const grossSalesPesewas = periodSales.reduce((s, x) => s + x.subtotal, 0);
    const salesDiscountsPesewas = periodSales.reduce((s, x) => s + x.discount, 0);
    const taxCollectedPesewas = periodSales.reduce((s, x) => s + x.tax, 0);
    // Refunds are worth the tax-inclusive amount charged; revenue here is net of discount and excludes tax,
    // so take the tax out of each refund before subtracting it.
    const salesReturnsPesewas = periodReturns.reduce((s, r) => {
      const ex = r.sale.total > 0 ? Math.round((r.totalRefund * (r.sale.subtotal - r.sale.discount)) / r.sale.total) : 0;
      return s + ex;
    }, 0);

    const rawCogsPesewas = periodSales.reduce(
      (s, sale) => s + sale.items.reduce((is, it) => is + it.quantity * it.unitCost, 0),
      0
    );
    let restockedCostPesewas = 0;
    for (const ret of periodReturns) {
      if (!ret.restocked) continue;
      const medTotals = new Map<string, { cost: number; qty: number }>();
      for (const si of ret.sale.items) {
        const curr = medTotals.get(si.medicineId) ?? { cost: 0, qty: 0 };
        curr.cost += si.quantity * si.unitCost;
        curr.qty += si.quantity;
        medTotals.set(si.medicineId, curr);
      }
      for (const ri of parseReturnedBaseQuantities(ret.itemsJson)) {
        const info = medTotals.get(ri.medicineId);
        if (info && info.qty > 0 && ri.baseQuantity > 0) {
          restockedCostPesewas += Math.round((info.cost / info.qty) * ri.baseQuantity);
        }
      }
    }
    const netCogsPesewas = Math.max(0, rawCogsPesewas - restockedCostPesewas);

    const grossSales = fromPesewas(grossSalesPesewas);
    const salesDiscounts = fromPesewas(salesDiscountsPesewas);
    const taxCollected = fromPesewas(taxCollectedPesewas);
    const salesReturns = fromPesewas(salesReturnsPesewas);
    const grossCogs = fromPesewas(rawCogsPesewas);
    const restockedCogsCredit = fromPesewas(restockedCostPesewas);
    const cogs = fromPesewas(netCogsPesewas);

    const otherIncomeEntries = periodEntries.filter(
      (e) =>
        e.type === "income" &&
        e.id.startsWith("pay:") &&
        e.category !== "POS Sales" &&
        !isNonOperatingCategory(e.category)
    );
    const otherIncome = Number(otherIncomeEntries.reduce((s, e) => s + e.amount, 0).toFixed(2));
    const netSalesRevenue = Number((grossSales - salesDiscounts - salesReturns).toFixed(2));
    const totalOperatingRevenue = Number((netSalesRevenue + otherIncome).toFixed(2));
    const grossProfit = Number((totalOperatingRevenue - cogs).toFixed(2));
    const grossMarginPct =
      totalOperatingRevenue > 0 ? Number(((grossProfit / totalOperatingRevenue) * 100).toFixed(1)) : 0;

    const opExMap = new Map<string, { amount: number; count: number }>();
    for (const e of periodEntries) {
      if (e.id.startsWith("exp:") && e.category !== "Sales Refunds" && !isNonOperatingCategory(e.category)) {
        const curr = opExMap.get(e.category) ?? { amount: 0, count: 0 };
        curr.amount = Number((curr.amount + e.amount).toFixed(2));
        curr.count += 1;
        opExMap.set(e.category, curr);
      }
    }
    const totalOperatingExpenses = Number(
      Array.from(opExMap.values())
        .reduce((s, v) => s + v.amount, 0)
        .toFixed(2)
    );
    const expenseBreakdown = Array.from(opExMap.entries())
      .map(([category, info]) => ({
        category,
        amount: info.amount,
        count: info.count,
        sharePct: totalOperatingExpenses > 0 ? Number(((info.amount / totalOperatingExpenses) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const otherIncomeMap = new Map<string, { amount: number; count: number }>();
    for (const e of otherIncomeEntries) {
      const curr = otherIncomeMap.get(e.category) ?? { amount: 0, count: 0 };
      curr.amount = Number((curr.amount + e.amount).toFixed(2));
      curr.count += 1;
      otherIncomeMap.set(e.category, curr);
    }
    const otherIncomeBreakdown = Array.from(otherIncomeMap.entries())
      .map(([category, info]) => ({
        category,
        amount: info.amount,
        count: info.count,
      }))
      .sort((a, b) => b.amount - a.amount);

    const netOperatingProfit = Number((grossProfit - totalOperatingExpenses).toFixed(2));
    const netMarginPct =
      totalOperatingRevenue > 0 ? Number(((netOperatingProfit / totalOperatingRevenue) * 100).toFixed(1)) : 0;
    const stockPurchasesTotal = fromPesewas(periodPurchases.reduce((s, p) => s + p.totalCost, 0));

    return {
      entries: filteredEntries,
      allCount: periodEntries.length,
      categories,
      paymentMethods: basePaymentMethods,
      filterPaymentMethods,
      paymentBreakdown,
      cashDrawer,
      summary: {
        totalIncome,
        incomeCount: incomeEntries.length,
        totalExpenses,
        expenseCount: expenseEntries.length,
        netProfit,
        outstandingTotal,
        outstandingCount: outstandingEntries.length,
        payableOutstanding,
        receivableOutstanding,
        settledCount,
        paidIncome,
        paidExpenses,
        totalAccountBalance,
      },
      profitLoss: {
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
        salesCount: periodSales.length,
        returnsCount: periodReturns.length,
        grossSales,
        salesDiscounts,
        salesReturns,
        taxCollected,
        netSalesRevenue,
        otherIncome,
        totalOperatingRevenue,
        grossCogs,
        restockedCogsCredit,
        cogs,
        grossProfit,
        grossMarginPct,
        totalOperatingExpenses,
        netOperatingProfit,
        netMarginPct,
        stockPurchasesTotal,
        expenseBreakdown,
        otherIncomeBreakdown,
      },
      pharmacyName: settings?.pharmacyName ?? "PharmaCare",
      branchName: settings?.branchName ?? "Main Branch",
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = CreateEntrySchema.parse(rawInput);
    const prisma = await getPrisma();

    if (input.type === "income") {
      const refText = input.description.trim()
        ? `[${input.category}] ${input.description.trim()}`
        : `[${input.category}] ${input.title}`;
      const created = await prisma.$transaction(async (tx) => {
        const pay = await tx.payment.create({
          data: {
            amount: toPesewas(input.amount),
            paymentMethod: input.paymentMethod,
            reference: refText,
            status: input.status,
          },
        });
        await recordAudit(tx, {
          userId: actor.id,
          actorName: actor.fullName,
          action: "CREATE_INCOME",
          entity: "Payment",
          entityId: pay.id,
          details: `${refText} (${input.amount})`,
        });
        return pay;
      });
      return created;
    }

    const created = await prisma.$transaction(async (tx) => {
      const exp = await tx.expense.create({
        data: {
          title: input.title,
          category: input.category,
          amount: toPesewas(input.amount),
          description: input.description,
          paymentMethod: input.paymentMethod,
          status: input.status,
        },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_EXPENSE",
        entity: "Expense",
        entityId: exp.id,
        details: `${exp.title} (${input.amount})`,
      });
      return exp;
    });
    return created;
  }

  static async settleEntry(
    compositeId: string,
    rawOptionsOrUser?: SettleEntryOptions | SessionUser,
    userOverride?: SessionUser
  ) {
    const resolvedUser = isSessionUserArg(rawOptionsOrUser) ? rawOptionsOrUser : userOverride;
    const rawOptions = isSessionUserArg(rawOptionsOrUser) ? undefined : rawOptionsOrUser;
    const actor = requireRole(resolvedUser ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const options = SettleEntryOptionsSchema.parse(rawOptions ?? {});
    const prisma = await getPrisma();

    const result = await prisma.$transaction(async (tx) => {
      let settledPesewas = 0;
      let remainingPesewas = 0;
      let finalStatus: "Paid" | "Partial" = "Paid";
      let methodUsed = options.paymentMethod ?? "";

      if (compositeId.startsWith("pay:")) {
        const id = compositeId.slice(4);
        const existing = await tx.payment.findUnique({ where: { id } });
        if (!existing) throw new ServiceError("NOT_FOUND", "Payment entry not found.");
        settledPesewas = existing.amount;
        methodUsed = options.paymentMethod || existing.paymentMethod;
        await tx.payment.update({
          where: { id },
          data: {
            status: "Paid",
            paymentMethod: methodUsed,
            ...(options.reference ? { reference: options.reference } : {}),
          },
        });
      } else if (compositeId.startsWith("exp:")) {
        const id = compositeId.slice(4);
        const existing = await tx.expense.findUnique({ where: { id } });
        if (!existing) throw new ServiceError("NOT_FOUND", "Expense entry not found.");
        settledPesewas = existing.amount;
        methodUsed = options.paymentMethod || existing.paymentMethod;
        await tx.expense.update({
          where: { id },
          data: {
            status: "Paid",
            paymentMethod: methodUsed,
          },
        });
      } else if (compositeId.startsWith("bal:")) {
        const purchaseId = compositeId.slice(4);
        const po = await tx.purchase.findUnique({ where: { id: purchaseId } });
        if (!po) throw new ServiceError("NOT_FOUND", "Purchase balance not found.");
        const balancePesewas = Math.max(0, po.totalCost - po.paidAmount);
        settledPesewas = resolveSettlePesewas(balancePesewas, options.amount, "supplier payable");
        const newPaidAmount = po.paidAmount + settledPesewas;
        remainingPesewas = Math.max(0, po.totalCost - newPaidAmount);
        finalStatus = remainingPesewas === 0 ? "Paid" : "Partial";
        methodUsed = options.paymentMethod || "Bank Transfer";

        await tx.payment.create({
          data: {
            purchaseId: po.id,
            amount: settledPesewas,
            paymentMethod: methodUsed,
            reference:
              options.reference ||
              `${po.invoiceNumber} ${finalStatus === "Paid" ? "Settlement" : "Partial Payment"}`,
            status: "Paid",
          },
        });
        if (finalStatus === "Paid") {
          await tx.payment.updateMany({
            where: { purchaseId: po.id, status: "Outstanding" },
            data: { status: "Paid" },
          });
        }
        await tx.purchase.update({
          where: { id: po.id },
          data: { paidAmount: newPaidAmount, paymentStatus: finalStatus },
        });
      } else if (compositeId.startsWith("rec:")) {
        const saleId = compositeId.slice(4);
        const sale = await tx.sale.findUnique({ where: { id: saleId } });
        if (!sale) throw new ServiceError("NOT_FOUND", "Customer receivable not found.");
        const balancePesewas = Math.max(0, sale.total - sale.amountPaid - sale.creditedAmount);
        settledPesewas = resolveSettlePesewas(balancePesewas, options.amount, "customer receivable");
        const newAmountPaid = sale.amountPaid + settledPesewas;
        remainingPesewas = Math.max(0, sale.total - newAmountPaid - sale.creditedAmount);
        finalStatus = remainingPesewas === 0 ? "Paid" : "Partial";
        methodUsed = options.paymentMethod || sale.paymentMethod || "Cash";

        await tx.payment.create({
          data: {
            saleId: sale.id,
            amount: settledPesewas,
            paymentMethod: methodUsed,
            reference:
              options.reference ||
              `${sale.receiptNumber} ${finalStatus === "Paid" ? "Settlement" : "Partial Payment"}`,
            status: "Paid",
          },
        });
        if (finalStatus === "Paid") {
          await tx.payment.updateMany({
            where: { saleId: sale.id, status: "Outstanding" },
            data: { status: "Paid" },
          });
        }
        await tx.sale.update({
          where: { id: sale.id },
          data: {
            amountPaid: newAmountPaid,
            status: remainingPesewas === 0 ? "Completed" : "Partial",
          },
        });
      } else {
        throw new ServiceError("NOT_FOUND", "Accounting entry not found.");
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "SETTLE_PAYMENT",
        entity: "Accounting",
        entityId: compositeId,
        details: `Settled ${fromPesewas(settledPesewas)} via ${methodUsed || "default"} on ${compositeId} (${finalStatus})`,
      });

      return {
        ok: true as const,
        settledAmount: fromPesewas(settledPesewas),
        remainingBalance: fromPesewas(remainingPesewas),
        status: finalStatus,
      };
    });

    return result;
  }

  static async deleteExpense(compositeId: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN"]);
    if (!compositeId.startsWith("exp:")) {
      throw new ServiceError(
        "IMMUTABLE_ENTRY",
        "Only manual operating expense entries can be deleted; sale/purchase ledger records are immutable."
      );
    }

    const id = compositeId.slice(4);
    const prisma = await getPrisma();
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) throw new ServiceError("NOT_FOUND", "Expense entry not found.");
    if (existing.category === "Sales Refunds") {
      throw new ServiceError(
        "IMMUTABLE_ENTRY",
        "Sales refund ledger records are linked to processed returns and cannot be deleted."
      );
    }
    if (existing.category === ACCOUNT_TRANSFER_CATEGORY) {
      throw new ServiceError(
        "IMMUTABLE_ENTRY",
        "Account transfer entries are paired movements across accounts and cannot be partially deleted."
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.expense.delete({ where: { id } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DELETE_EXPENSE",
        entity: "Expense",
        entityId: id,
        details: `Deleted expense ${existing.title} (${fromPesewas(existing.amount)})`,
      });
    });

    return { ok: true as const, id: compositeId };
  }

  static async setOpeningBalances(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = SetOpeningBalancesSchema.parse(rawInput);
    const prisma = await getPrisma();
    const noteSuffix = input.note?.trim() || "Initial account balance";

    await prisma.$transaction(async (tx) => {
      const existingOpeningRows = await tx.payment.findMany({
        where: {
          saleId: null,
          purchaseId: null,
          reference: { startsWith: `[${OPENING_BALANCE_CATEGORY}]` },
        },
      });

      const summaryParts: string[] = [];

      for (const item of input.balances) {
        const amountPesewas = toPesewas(item.amount);
        const refText = `[${OPENING_BALANCE_CATEGORY}] ${noteSuffix}`;
        const matching = existingOpeningRows.filter((r) => r.paymentMethod === item.paymentMethod);

        if (amountPesewas <= 0) {
          if (matching.length > 0) {
            await tx.payment.deleteMany({
              where: { id: { in: matching.map((m) => m.id) } },
            });
            summaryParts.push(`${item.paymentMethod}: 0`);
          }
          continue;
        }

        if (matching.length > 0) {
          const [primary, ...extras] = matching;
          await tx.payment.update({
            where: { id: primary.id },
            data: { amount: amountPesewas, reference: refText, status: "Paid" },
          });
          if (extras.length > 0) {
            await tx.payment.deleteMany({
              where: { id: { in: extras.map((e) => e.id) } },
            });
          }
        } else {
          await tx.payment.create({
            data: {
              amount: amountPesewas,
              paymentMethod: item.paymentMethod,
              reference: refText,
              status: "Paid",
            },
          });
        }
        summaryParts.push(`${item.paymentMethod}: ${fromPesewas(amountPesewas)}`);
      }

      if (summaryParts.length > 0) {
        await recordAudit(tx, {
          userId: actor.id,
          actorName: actor.fullName,
          action: "SET_OPENING_BALANCE",
          entity: "Accounting",
          entityId: "opening-balances",
          details: `Updated opening balances (${summaryParts.join(", ")})`,
        });
      }
    });

    return { ok: true as const };
  }

  static async transferFunds(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = TransferFundsSchema.parse(rawInput);
    const prisma = await getPrisma();
    const amountPesewas = toPesewas(input.amount);
    const desc = input.note?.trim()
      ? `Transfer from ${input.fromMethod} to ${input.toMethod} — ${input.note.trim()}`
      : `Transfer from ${input.fromMethod} to ${input.toMethod}`;

    const created = await prisma.$transaction(async (tx) => {
      const outflow = await tx.expense.create({
        data: {
          title: `Transfer to ${input.toMethod}`,
          category: ACCOUNT_TRANSFER_CATEGORY,
          amount: amountPesewas,
          description: desc,
          paymentMethod: input.fromMethod,
          status: "Paid",
        },
      });
      const inflow = await tx.payment.create({
        data: {
          amount: amountPesewas,
          paymentMethod: input.toMethod,
          reference: `[${ACCOUNT_TRANSFER_CATEGORY}] ${desc}`,
          status: "Paid",
        },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "ACCOUNT_TRANSFER",
        entity: "Accounting",
        entityId: inflow.id,
        details: `${desc} (${fromPesewas(amountPesewas)})`,
      });
      return { outflowId: outflow.id, inflowId: inflow.id };
    });

    return { ok: true as const, ...created };
  }

  /**
   * Closes a day of the cash drawer by hand: records the cash counted (optional) and the float left for the
   * next day. Closing a day again replaces the earlier closing.
   */
  static async closeCashDay(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST", "CASHIER"]);
    const input = CloseCashDaySchema.parse(rawInput);
    const prisma = await getPrisma();
    const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    const since = settings?.cashDrawerResetSince;
    if (!since) {
      throw new ServiceError("CASH_DRAWER_OFF", 'Turn on "Cash starts at zero each day" before closing days.');
    }
    const today = new Date().toISOString().slice(0, 10);
    if (input.date > today) throw new ServiceError("VALIDATION_ERROR", "You cannot close a day in the future.");
    if (input.date < since) {
      throw new ServiceError("VALIDATION_ERROR", `The daily cash drawer started on ${since}; days before that cannot be closed.`);
    }
    const counted = input.counted === null || input.counted === undefined ? null : toPesewas(input.counted);
    const floatLeft = toPesewas(input.floatLeft);

    const row = await prisma.$transaction(async (tx) => {
      const saved = await tx.cashClosing.upsert({
        where: { date: input.date },
        create: { date: input.date, counted, floatLeft, note: input.note, userId: actor.id },
        update: { counted, floatLeft, note: input.note, userId: actor.id },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CLOSE_CASH_DAY",
        entity: "CashClosing",
        entityId: saved.id,
        details:
          `Closed cash drawer for ${input.date}: ` +
          `${counted === null ? "not counted" : `counted ${fromPesewas(counted)}`}, float left ${fromPesewas(floatLeft)}` +
          (input.note ? ` (${input.note})` : ""),
      });
      return saved;
    });
    return { date: row.date, counted: row.counted === null ? null : fromPesewas(row.counted), floatLeft: fromPesewas(row.floatLeft) };
  }

  /** Turns the daily cash drawer on (from today) or off, and sets the default float left at each close. */
  static async updateCashDrawerSettings(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = CashDrawerSettingsSchema.parse(rawInput);
    const prisma = await getPrisma();
    const current = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    const today = new Date().toISOString().slice(0, 10);
    // Keep the original start day while it stays on, so past days are not reinterpreted.
    const since = input.enabled ? current?.cashDrawerResetSince ?? today : null;

    await prisma.$transaction(async (tx) => {
      await tx.pharmacySettings.update({
        where: { id: "default" },
        data: { cashDrawerResetSince: since, cashDrawerFloat: toPesewas(input.defaultFloat) },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_CASH_DRAWER_SETTINGS",
        entity: "PharmacySettings",
        entityId: "default",
        details: input.enabled
          ? `Cash starts at zero each day (since ${since}); default float ${input.defaultFloat}`
          : "Cash keeps a running balance (daily reset off)",
      });
    });
    return { enabled: input.enabled, since, defaultFloat: input.defaultFloat };
  }

  /**
   * Brings an account in line with its real balance (bank statement, MoMo app, counted cash) by recording the
   * difference with a reason. Owner deposits/withdrawals and corrections change the balance only; bank charges
   * and interest are an expense / income in Profit & Loss. The difference is worked out here, never sent.
   */
  static async adjustBalance(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = AdjustBalanceSchema.parse(rawInput);
    const overview = await this.getAccountingOverview({}, actor);
    const card = overview.paymentBreakdown.find((c) => c.method === input.paymentMethod);
    if (!card) throw new ServiceError("NOT_FOUND", `Account "${input.paymentMethod}" not found.`);

    const diffPesewas = toPesewas(input.actualBalance) - toPesewas(card.currentBalance);
    if (diffPesewas === 0) {
      throw new ServiceError("NO_DIFFERENCE", `${input.paymentMethod} already shows ${card.currentBalance}. Nothing to adjust.`);
    }
    const up = diffPesewas > 0;
    // Each reason fits one direction; a correction fits either.
    const direction: Record<typeof input.reason, { up: boolean; name: string } | null> = {
      "owner-deposit": { up: true, name: "an owner deposit" },
      interest: { up: true, name: "interest" },
      "owner-withdrawal": { up: false, name: "an owner withdrawal" },
      charges: { up: false, name: "bank or MoMo charges" },
      correction: null,
    };
    const rule = direction[input.reason];
    if (rule && rule.up !== up) {
      throw new ServiceError(
        "REASON_MISMATCH",
        `The actual balance is ${up ? "higher" : "lower"} than the system balance, so the difference cannot be ${rule.name}.`
      );
    }
    const amount = Math.abs(diffPesewas);
    const category = {
      "owner-deposit": OWNER_DEPOSIT_CATEGORY,
      "owner-withdrawal": OWNER_WITHDRAWAL_CATEGORY,
      charges: BANK_CHARGES_CATEGORY,
      interest: INTEREST_INCOME_CATEGORY,
      correction: BALANCE_CORRECTION_CATEGORY,
    }[input.reason];
    const label =
      input.reason === "correction"
        ? `Balance correction (needs review): ${input.paymentMethod} set to ${input.actualBalance}`
        : `${category}: ${input.paymentMethod} set to ${input.actualBalance}`;
    const description = input.note ? `${label} — ${input.note}` : label;
    const prisma = await getPrisma();

    const id = await prisma.$transaction(async (tx) => {
      const row = up
        ? await tx.payment.create({
            data: { amount, paymentMethod: input.paymentMethod, reference: `[${category}] ${description}`, status: "Paid" },
          })
        : await tx.expense.create({
            data: {
              title: input.reason === "correction" ? "Balance correction (needs review)" : category,
              category,
              amount,
              description: `${input.paymentMethod} set to ${input.actualBalance}${input.note ? ` — ${input.note}` : ""}`,
              paymentMethod: input.paymentMethod,
              status: "Paid",
            },
          });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "ADJUST_BALANCE",
        entity: "Accounting",
        entityId: row.id,
        details:
          `${input.paymentMethod}: ${card.currentBalance} -> ${input.actualBalance} ` +
          `(${up ? "+" : "-"}${fromPesewas(amount)}, ${category})${input.note ? ` ${input.note}` : ""}`,
      });
      return row.id;
    });

    return {
      id,
      paymentMethod: input.paymentMethod,
      previousBalance: card.currentBalance,
      newBalance: input.actualBalance,
      difference: fromPesewas(diffPesewas),
      category,
    };
  }
}
