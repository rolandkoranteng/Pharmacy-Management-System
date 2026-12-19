"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { DateRangeFilter } from "@/components/pharma/date-range-filter";
import {
  NumberInput,
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  TabLinks,
  formatDateShort,
  formatMoney,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type AccountingMode = "overview" | "income" | "expenses" | "payments" | "profit-loss";

type AccountingRow = {
  id: string;
  rawId: string;
  date: string;
  type: "income" | "expense";
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  referenceId?: string;
  status: "Paid" | "Outstanding";
};

type PaymentBreakdownRow = {
  method: string;
  openingBalance?: number;
  collectedInflow: number;
  settledOutflow: number;
  outstandingAmount: number;
  netSettled: number;
  transactionCount: number;
};

type ProfitLossData = {
  dateFrom: string;
  dateTo: string;
  salesCount: number;
  returnsCount: number;
  grossSales: number;
  salesDiscounts: number;
  salesReturns: number;
  taxCollected: number;
  netSalesRevenue: number;
  otherIncome: number;
  totalOperatingRevenue: number;
  grossCogs: number;
  restockedCogsCredit: number;
  cogs: number;
  grossProfit: number;
  grossMarginPct: number;
  totalOperatingExpenses: number;
  netOperatingProfit: number;
  netMarginPct: number;
  stockPurchasesTotal: number;
  expenseBreakdown: Array<{ category: string; amount: number; count: number; sharePct: number }>;
  otherIncomeBreakdown: Array<{ category: string; amount: number; count: number }>;
};

type AccountingPayload = {
  entries: AccountingRow[];
  allCount: number;
  categories?: string[];
  paymentMethods: string[];
  filterPaymentMethods?: string[];
  paymentBreakdown?: PaymentBreakdownRow[];
  summary: {
    totalIncome: number;
    incomeCount: number;
    totalExpenses: number;
    expenseCount: number;
    netProfit: number;
    outstandingTotal: number;
    outstandingCount: number;
    payableOutstanding?: number;
    receivableOutstanding?: number;
    settledCount?: number;
    paidIncome: number;
    paidExpenses: number;
    totalAccountBalance?: number;
  };
  profitLoss?: ProfitLossData;
  pharmacyName: string;
  branchName?: string;
  currency: string;
};

export function AccountingView({ mode }: { mode: AccountingMode }) {
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canManage = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";
  const isAdmin = currentUser?.role === "ADMIN";

  const [payload, setPayload] = useState<AccountingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [doneMsg, setDoneMsg] = useState("");

  const [category, setCategory] = useState(mode === "expenses" ? "Utilities & Cold Chain" : "Insurance / Other Income");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [status, setStatus] = useState<"Paid" | "Outstanding">("Paid");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [methodFilter, setMethodFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "outstanding" | "paid">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "Paid" | "Outstanding">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [settleTarget, setSettleTarget] = useState<AccountingRow | null>(null);
  const [settleMethod, setSettleMethod] = useState("Cash");
  const [settleAmount, setSettleAmount] = useState(0);
  const [settleRef, setSettleRef] = useState("");

  const [showOpeningModal, setShowOpeningModal] = useState(false);
  const [openingInputs, setOpeningInputs] = useState<Record<string, string>>({});
  const [openingNote, setOpeningNote] = useState("Starting cash & bank balance");
  const [savingOpening, setSavingOpening] = useState(false);

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState("Cash");
  const [transferTo, setTransferTo] = useState("Bank Transfer");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [savingTransfer, setSavingTransfer] = useState(false);

  const queryType: "all" | "income" | "expense" =
    mode === "income" ? "income" : mode === "expenses" ? "expense" : typeFilter;
  const queryStatus: "all" | "Paid" | "Outstanding" =
    mode === "payments"
      ? paymentFilter === "outstanding"
        ? "Outstanding"
        : paymentFilter === "paid"
          ? "Paid"
          : "all"
      : statusFilter;

  const loadAccounting = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search,
        type: queryType,
        status: queryStatus,
        category: categoryFilter,
        paymentMethod: methodFilter,
        dateFrom,
        dateTo,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      let nextData: AccountingPayload | null = null;
      if (api) {
        const res = await api.accounting.getOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        nextData = res.data;
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/accounting?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load accounting ledger from SQLite.");
          return;
        }
        nextData = json.data;
      }

      if (nextData) {
        setPayload(nextData);
        if (nextData.paymentMethods.length > 0) {
          setPaymentMethod((prev) =>
            nextData!.paymentMethods.includes(prev) ? prev : nextData!.paymentMethods[0]
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load financial overview.");
    } finally {
      setLoading(false);
    }
  }, [search, queryType, queryStatus, categoryFilter, methodFilter, dateFrom, dateTo]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadAccounting();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadAccounting]);

  async function handleAdd(e: React.FormEvent, type: "income" | "expense") {
    e.preventDefault();
    if (!canManage || !description.trim() || amount <= 0 || submitting) return;
    setErrorMsg("");
    setDoneMsg("");
    setSubmitting(true);
    try {
      const body = {
        type,
        title: category.trim(),
        category: category.trim(),
        amount: Number(amount),
        description: description.trim(),
        paymentMethod,
        status,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.accounting.createExpense(body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/accounting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to save accounting entry.");
      }
      setDoneMsg(`Recorded ${type} entry "${body.category}" (${formatMoney(body.amount, cur)}) in SQLite.`);
      setDescription("");
      setAmount(0);
      await Promise.all([loadAccounting(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to record accounting entry.");
    } finally {
      setSubmitting(false);
    }
  }

  function openSettleModal(entry: AccountingRow) {
    setErrorMsg("");
    setDoneMsg("");
    const preferredMethod =
      paymentMethods.includes(entry.paymentMethod)
        ? entry.paymentMethod
        : entry.id.startsWith("bal:") && paymentMethods.includes("Bank Transfer")
          ? "Bank Transfer"
          : paymentMethods[0] || "Cash";
    setSettleTarget(entry);
    setSettleMethod(preferredMethod);
    setSettleAmount(entry.amount);
    setSettleRef("");
  }

  async function handleConfirmSettle(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !settleTarget || settlingId) return;
    const supportsPartial = settleTarget.id.startsWith("bal:") || settleTarget.id.startsWith("rec:");
    const requestedAmount = supportsPartial ? Number(settleAmount) : undefined;
    if (supportsPartial && (!requestedAmount || requestedAmount <= 0 || requestedAmount > settleTarget.amount)) {
      setErrorMsg(`Enter a payment amount between 0.01 and ${formatMoney(settleTarget.amount, cur)}.`);
      return;
    }

    setErrorMsg("");
    setDoneMsg("");
    setSettlingId(settleTarget.id);
    try {
      const options = {
        paymentMethod: settleMethod,
        ...(requestedAmount !== undefined ? { amount: requestedAmount } : {}),
        ...(settleRef.trim() ? { reference: settleRef.trim() } : {}),
      };
      let result: { settledAmount?: number; remainingBalance?: number; status?: string } | undefined;
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.accounting.settleEntry(settleTarget.id, options);
        if (!res.ok) throw new Error(res.error);
        result = res.data;
      } else {
        const res = await fetch("/api/accounting", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ compositeId: settleTarget.id, ...options }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to settle entry.");
        result = json.data;
      }

      const settledDisplay = formatMoney(result?.settledAmount ?? settleTarget.amount, cur);
      if (result?.status === "Partial" && (result.remainingBalance ?? 0) > 0) {
        setDoneMsg(
          `Recorded partial payment of ${settledDisplay} via ${settleMethod} (${formatMoney(result.remainingBalance ?? 0, cur)} remaining) in SQLite.`
        );
      } else {
        setDoneMsg(`Settled ${settledDisplay} via ${settleMethod} in SQLite.`);
      }
      setSettleTarget(null);
      await Promise.all([loadAccounting(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to settle entry.");
    } finally {
      setSettlingId(null);
    }
  }

  async function handleDeleteExpense(entryId: string) {
    if (!isAdmin || deletingId) return;
    setErrorMsg("");
    setDoneMsg("");
    setDeletingId(entryId);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.accounting.deleteExpense(entryId);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/accounting?id=${encodeURIComponent(entryId)}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete expense.");
      }
      setDoneMsg("Operating expense deleted from SQLite.");
      await Promise.all([loadAccounting(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete expense.");
    } finally {
      setDeletingId(null);
    }
  }

  function openOpeningBalancesModal() {
    setErrorMsg("");
    setDoneMsg("");
    const map: Record<string, string> = {};
    for (const m of paymentMethods) {
      const ch = paymentBreakdown.find((c) => c.method === m);
      map[m] = String(ch?.openingBalance ?? 0);
    }
    setOpeningInputs(map);
    setOpeningNote("Starting cash & bank balance");
    setShowOpeningModal(true);
  }

  async function handleSaveOpeningBalances(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || savingOpening) return;
    setErrorMsg("");
    setDoneMsg("");
    setSavingOpening(true);
    try {
      const balances = paymentMethods.map((m) => ({
        paymentMethod: m,
        amount: Math.max(0, Number(openingInputs[m]) || 0),
      }));
      const body = { balances, note: openingNote.trim() || "Initial account balance" };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.accounting.setOpeningBalances(body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/accounting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "opening-balances", ...body }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to save opening balances.");
      }
      setShowOpeningModal(false);
      setDoneMsg("Opening account balances saved (excluded from Profit & Loss revenue).");
      await Promise.all([loadAccounting(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save opening balances.");
    } finally {
      setSavingOpening(false);
    }
  }

  function openTransferModal() {
    setErrorMsg("");
    setDoneMsg("");
    const first = paymentMethods[0] || "Cash";
    const second = paymentMethods.find((m) => m !== first) || first;
    setTransferFrom(first);
    setTransferTo(second);
    setTransferAmount("");
    setTransferNote("");
    setShowTransferModal(true);
  }

  async function handleTransferFunds(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || savingTransfer) return;
    const amt = Number(transferAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg("Enter a valid transfer amount greater than zero.");
      return;
    }
    if (transferFrom === transferTo) {
      setErrorMsg("Select two different accounts to transfer between.");
      return;
    }
    setErrorMsg("");
    setDoneMsg("");
    setSavingTransfer(true);
    try {
      const body = {
        fromMethod: transferFrom,
        toMethod: transferTo,
        amount: amt,
        note: transferNote.trim(),
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.accounting.transferFunds(body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/accounting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "transfer", ...body }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to transfer funds.");
      }
      setShowTransferModal(false);
      setDoneMsg(`Transferred ${formatMoney(amt, cur)} from ${transferFrom} to ${transferTo}.`);
      await Promise.all([loadAccounting(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to transfer funds.");
    } finally {
      setSavingTransfer(false);
    }
  }

  const summary = payload?.summary;
  const pl = payload?.profitLoss;
  const visibleEntries = payload?.entries ?? [];
  const categoriesList = payload?.categories ?? [];
  const paymentMethods = payload?.paymentMethods ?? ["Cash", "Mobile Money", "Card", "Bank Transfer"];
  const filterPaymentMethods = payload?.filterPaymentMethods ?? paymentMethods;
  const paymentBreakdown = payload?.paymentBreakdown ?? [];
  const cur = payload?.currency ?? db.settings.currency;
  const pharmacyName = payload?.pharmacyName ?? db.settings.pharmacyName;
  const branchName = payload?.branchName ?? db.settings.branchName;

  const totalIncome = summary?.totalIncome ?? 0;
  const totalExpenses = summary?.totalExpenses ?? 0;
  const netProfit = summary?.netProfit ?? 0;
  const outstandingTotal = summary?.outstandingTotal ?? 0;
  const paidIncome = summary?.paidIncome ?? 0;
  const paidExpenses = summary?.paidExpenses ?? 0;
  const netSettledCashflow = Number((paidIncome - paidExpenses).toFixed(2));

  const handleDateRangeChange = (from: string, to: string) => {
    setDateFrom(from);
    setDateTo(to);
  };

  function handleExportProfitLossCsv() {
    if (!pl) return;
    const rows: Array<[string, string | number]> = [
      ["Statement", `Profit & Loss (${pharmacyName} - ${branchName})`],
      ["Period", dateFrom || dateTo ? `${dateFrom || "Start"} to ${dateTo || "Present"}` : "All Time"],
      ["Currency", cur],
      ["Gross POS & Prescription Sales", pl.grossSales.toFixed(2)],
      ["Less Sales Discounts", (-pl.salesDiscounts).toFixed(2)],
      ["Less Sales Returns & Refunds", (-pl.salesReturns).toFixed(2)],
      ["Net Sales Revenue", pl.netSalesRevenue.toFixed(2)],
      ["Other Operating Income", pl.otherIncome.toFixed(2)],
      ["Total Operating Revenue", pl.totalOperatingRevenue.toFixed(2)],
      ["Gross Cost of Goods Sold (COGS)", (-pl.grossCogs).toFixed(2)],
      ["Restocked Return Cost Credit", pl.restockedCogsCredit.toFixed(2)],
      ["Net Cost of Goods Sold (COGS)", (-pl.cogs).toFixed(2)],
      ["Gross Profit", pl.grossProfit.toFixed(2)],
      ["Gross Margin %", `${pl.grossMarginPct}%`],
      ...pl.expenseBreakdown.map((ex): [string, string] => [`Operating Expense: ${ex.category}`, (-ex.amount).toFixed(2)]),
      ["Total Operating Expenses", (-pl.totalOperatingExpenses).toFixed(2)],
      ["Net Operating Profit / (Loss)", pl.netOperatingProfit.toFixed(2)],
      ["Net Margin %", `${pl.netMarginPct}%`],
      ["Tax Collected (Pass-through)", pl.taxCollected.toFixed(2)],
      ["Stock Purchases Total", pl.stockPurchasesTotal.toFixed(2)],
      ["Collected Cash Inflows", paidIncome.toFixed(2)],
      ["Paid Cash Outflows", paidExpenses.toFixed(2)],
    ];
    const csv = rows
      .map(([k, v]) => `"${String(k).replace(/"/g, '""')}","${String(v).replace(/"/g, '""')}"`)
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `profit-loss-${dateFrom || "all"}-${dateTo || "present"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs = (
    <TabLinks
      activeHref={mode === "overview" ? "/dashboard/accounting" : `/dashboard/accounting/${mode}`}
      items={[
        { label: "Financial Overview", href: "/dashboard/accounting", count: payload?.allCount ?? 0 },
        { label: "Income", href: "/dashboard/accounting/income", count: summary?.incomeCount ?? 0 },
        { label: "Expenses", href: "/dashboard/accounting/expenses", count: summary?.expenseCount ?? 0 },
        { label: "Payments", href: "/dashboard/accounting/payments", count: summary?.outstandingCount ?? 0 },
        { label: "Profit & Loss", href: "/dashboard/accounting/profit-loss" },
      ]}
    />
  );

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Wallet className="h-5 w-5" />}
        title={
          mode === "overview"
            ? "Financial Overview"
            : mode === "income"
              ? "Income Ledger"
              : mode === "expenses"
                ? "Expenses Ledger"
                : mode === "payments"
                  ? "Payments & Outstanding Balances"
                  : "Profit and Loss Statement"
        }
        description={
          mode === "payments"
            ? "Reconcile SQLite payment channels, collect customer receivables, and settle supplier payables."
            : mode === "profit-loss"
              ? "Live accrual income statement comparing net revenue, COGS from dispensed batches, operating expenses, and cashflow."
              : "Track SQLite branch revenue, operating costs, supplier payables, and net profit."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {mode === "profit-loss" && pl && (
              <>
                <button type="button" onClick={handleExportProfitLossCsv} className={secondaryBtnClass}>
                  <Download className="h-4 w-4" />
                  Export CSV
                </button>
                <button type="button" onClick={() => window.print()} className={secondaryBtnClass}>
                  <Printer className="h-4 w-4" />
                  Print
                </button>
              </>
            )}
            <button type="button" onClick={() => void loadAccounting()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        }
      />

      {tabs}

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {doneMsg && (
        <div className="mb-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <p className="text-sm font-medium text-gray-800 dark:text-slate-200">{doneMsg}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {mode === "payments" ? (
          <>
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Collected Inflows"
              value={formatMoney(paidIncome, cur)}
              sub={`${summary?.settledCount ?? 0} settled entries total`}
            />
            <StatCard
              icon={<TrendingDown className="h-5 w-5 text-red-500" />}
              iconBg="bg-red-50 dark:bg-red-500/10"
              label="Settled Outflows"
              value={formatMoney(paidExpenses, cur)}
              sub="Paid supplier bills & expenses"
              positive={false}
            />
            <StatCard
              icon={<CheckCircle2 className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Outstanding Balances"
              value={formatMoney(outstandingTotal, cur)}
              sub={`${summary?.outstandingCount ?? 0} pending (${formatMoney(summary?.payableOutstanding ?? 0, cur)} payables)`}
              positive={false}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Total Accounts Balance"
              value={formatMoney(summary?.totalAccountBalance ?? netSettledCashflow, cur)}
              sub="Opening + inflows minus payouts"
              positive={(summary?.totalAccountBalance ?? netSettledCashflow) >= 0}
            />
          </>
        ) : mode === "profit-loss" ? (
          <>
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Net Operating Revenue"
              value={formatMoney(pl?.totalOperatingRevenue ?? totalIncome, cur)}
              sub={`${pl?.salesCount ?? 0} sales (${pl?.returnsCount ?? 0} return(s))`}
            />
            <StatCard
              icon={<TrendingDown className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Cost of Goods Sold"
              value={formatMoney(pl?.cogs ?? 0, cur)}
              sub={`Gross profit ${formatMoney(pl?.grossProfit ?? 0, cur)} (${pl?.grossMarginPct ?? 0}%)`}
              positive={false}
            />
            <StatCard
              icon={<TrendingDown className="h-5 w-5 text-red-500" />}
              iconBg="bg-red-50 dark:bg-red-500/10"
              label="Operating Expenses"
              value={formatMoney(pl?.totalOperatingExpenses ?? 0, cur)}
              sub={`${pl?.expenseBreakdown.length ?? 0} active expense categories`}
              positive={false}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Net Operating Profit"
              value={formatMoney(pl?.netOperatingProfit ?? netProfit, cur)}
              sub={`Net margin ${pl?.netMarginPct ?? 0}%`}
              positive={(pl?.netOperatingProfit ?? netProfit) >= 0}
            />
          </>
        ) : (
          <>
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Total Income"
              value={formatMoney(totalIncome, cur)}
              sub={`${summary?.incomeCount ?? 0} income entries`}
            />
            <StatCard
              icon={<TrendingDown className="h-5 w-5 text-red-500" />}
              iconBg="bg-red-50 dark:bg-red-500/10"
              label="Total Expenses"
              value={formatMoney(totalExpenses, cur)}
              sub={`${summary?.expenseCount ?? 0} expense entries`}
              positive={false}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Net Position"
              value={formatMoney(netProfit, cur)}
              sub="Income minus expenses"
              positive={netProfit >= 0}
            />
            <StatCard
              icon={<CheckCircle2 className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Outstanding Balances"
              value={formatMoney(outstandingTotal, cur)}
              sub={`${summary?.outstandingCount ?? 0} pending item(s)`}
              positive={false}
            />
          </>
        )}
      </div>

      {mode === "payments" && paymentBreakdown.length > 0 && (
        <div className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Account Balances &amp; Channel Reconciliation (SQLite)
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={openOpeningBalancesModal}
                    className={secondaryBtnClass}
                  >
                    <Landmark className="h-3.5 w-3.5" /> Set Opening Balances
                  </button>
                  {paymentMethods.length >= 2 && (
                    <button
                      type="button"
                      onClick={openTransferModal}
                      className={secondaryBtnClass}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer Funds
                    </button>
                  )}
                </>
              )}
              {methodFilter !== "All" && (
                <button
                  type="button"
                  onClick={() => setMethodFilter("All")}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline px-2"
                >
                  Show all channels
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {paymentBreakdown.map((ch) => {
              const isSelected = methodFilter === ch.method;
              const openBal = ch.openingBalance ?? 0;
              return (
                <button
                  key={ch.method}
                  type="button"
                  onClick={() => setMethodFilter(isSelected ? "All" : ch.method)}
                  className={`${panelClass} p-3.5 text-left transition cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-indigo-500 border-indigo-400/50"
                      : "hover:border-indigo-300/60 dark:hover:border-indigo-500/30"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-800 dark:text-slate-200">{ch.method}</span>
                    <span className="text-[11px] text-gray-400">{ch.transactionCount} txn(s)</span>
                  </div>
                  <p
                    className={`text-base font-bold tabular-nums ${
                      ch.netSettled >= 0 ? "text-gray-900 dark:text-slate-100" : "text-red-500"
                    }`}
                  >
                    {formatMoney(ch.netSettled, cur)}
                  </p>
                  {openBal > 0 && (
                    <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums">
                      Opening: {formatMoney(openBal, cur)}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500 dark:text-slate-400 tabular-nums">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      + {formatMoney(ch.collectedInflow, cur)}
                    </span>
                    <span className="text-red-500">- {formatMoney(ch.settledOutflow, cur)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === "profit-loss" ? (
        <div className="flex flex-col gap-6">
          <div className={`${panelClass} p-4`}>
            <DateRangeFilter dateFrom={dateFrom} dateTo={dateTo} onChange={handleDateRangeChange} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className={`${panelClass} p-6 lg:col-span-2`}>
              <div className="flex items-start justify-between mb-5 pb-3 border-b-[0.5px] border-black/5 dark:border-white/5">
                <div>
                  <h2 className="font-bold text-gray-900 dark:text-slate-100 text-lg">
                    Income Statement — {pharmacyName}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                    {branchName} • {dateFrom || dateTo ? `${dateFrom || "Beginning"} to ${dateTo || "Present"}` : "All Recorded Periods"} (SQLite)
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  Accrual Basis
                </span>
              </div>

              {loading && !pl ? (
                <p className="text-sm text-gray-400 py-8 text-center">Calculating Profit & Loss statement from SQLite...</p>
              ) : (
                <div className="flex flex-col gap-2 text-sm">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-1">Revenue</p>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-600 dark:text-slate-300">
                      Gross POS & Prescription Sales ({pl?.salesCount ?? 0} receipts)
                    </span>
                    <span className="font-medium tabular-nums text-gray-900 dark:text-slate-100">
                      {formatMoney(pl?.grossSales ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500 dark:text-slate-400">Less: Sales Discounts</span>
                    <span className="tabular-nums text-red-500">
                      - {formatMoney(pl?.salesDiscounts ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500 dark:text-slate-400">
                      Less: Sales Returns & Refunds ({pl?.returnsCount ?? 0} return(s))
                    </span>
                    <span className="tabular-nums text-red-500">
                      - {formatMoney(pl?.salesReturns ?? 0, cur)}
                    </span>
                  </div>
                  {(pl?.otherIncomeBreakdown ?? []).map((inc) => (
                    <div key={inc.category} className="flex justify-between py-1.5">
                      <span className="text-gray-600 dark:text-slate-300">
                        Other Income: {inc.category} ({inc.count})
                      </span>
                      <span className="tabular-nums text-emerald-600">
                        + {formatMoney(inc.amount, cur)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between py-2 border-y-[0.5px] border-black/5 dark:border-white/5 font-semibold text-gray-900 dark:text-slate-100">
                    <span>Total Operating Revenue</span>
                    <span className="tabular-nums text-emerald-600">
                      {formatMoney(pl?.totalOperatingRevenue ?? 0, cur)}
                    </span>
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-3">
                    Cost of Goods Sold (COGS)
                  </p>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-600 dark:text-slate-300">Batch Unit Cost of Sold Medicines</span>
                    <span className="tabular-nums text-red-500">- {formatMoney(pl?.grossCogs ?? 0, cur)}</span>
                  </div>
                  {(pl?.restockedCogsCredit ?? 0) > 0 && (
                    <div className="flex justify-between py-1.5">
                      <span className="text-gray-500 dark:text-slate-400">
                        Less: Restocked Return Inventory Cost Credit
                      </span>
                      <span className="tabular-nums text-emerald-600">
                        + {formatMoney(pl?.restockedCogsCredit ?? 0, cur)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between py-2.5 border-y-[0.5px] border-black/5 dark:border-white/5 font-bold text-gray-900 dark:text-slate-100">
                    <span>Gross Profit ({pl?.grossMarginPct ?? 0}% margin)</span>
                    <span className={`tabular-nums ${(pl?.grossProfit ?? 0) >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                      {formatMoney(pl?.grossProfit ?? 0, cur)}
                    </span>
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mt-3">
                    Operating Expenses
                  </p>
                  {(pl?.expenseBreakdown ?? []).length === 0 ? (
                    <div className="flex justify-between py-1.5 text-gray-400">
                      <span>No operating expenses recorded in this period</span>
                      <span>{formatMoney(0, cur)}</span>
                    </div>
                  ) : (
                    (pl?.expenseBreakdown ?? []).map((ex) => (
                      <div key={ex.category} className="flex justify-between py-1.5">
                        <span className="text-gray-600 dark:text-slate-300">
                          {ex.category} ({ex.count} {ex.count === 1 ? "entry" : "entries"})
                        </span>
                        <span className="tabular-nums text-red-500">- {formatMoney(ex.amount, cur)}</span>
                      </div>
                    ))
                  )}
                  <div className="flex justify-between py-2 border-y-[0.5px] border-black/5 dark:border-white/5 font-semibold text-gray-800 dark:text-slate-200">
                    <span>Total Operating Expenses</span>
                    <span className="tabular-nums text-red-500">
                      - {formatMoney(pl?.totalOperatingExpenses ?? 0, cur)}
                    </span>
                  </div>

                  <div className="flex justify-between py-3.5 mt-1 text-base font-bold text-gray-900 dark:text-slate-100">
                    <span>Net Operating Profit / (Loss) ({pl?.netMarginPct ?? 0}% margin)</span>
                    <span
                      className={`tabular-nums ${
                        (pl?.netOperatingProfit ?? 0) >= 0 ? "text-emerald-600" : "text-red-500"
                      }`}
                    >
                      {formatMoney(pl?.netOperatingProfit ?? 0, cur)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-6">
              <div className={`${panelClass} p-5`}>
                <h3 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">
                  Operating Expense Mix
                </h3>
                {(pl?.expenseBreakdown ?? []).length === 0 ? (
                  <p className="text-xs text-gray-400">No operating expense categories for this period.</p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {(pl?.expenseBreakdown ?? []).map((ex) => (
                      <div key={ex.category}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-gray-700 dark:text-slate-300">{ex.category}</span>
                          <span className="text-gray-500 dark:text-slate-400 tabular-nums">
                            {formatMoney(ex.amount, cur)} ({ex.sharePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-[#1e293b] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-red-500/80"
                            style={{ width: `${Math.min(100, Math.max(2, ex.sharePct))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={`${panelClass} p-5`}>
                <h3 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">
                  Cashflow & Stock Reconciliation
                </h3>
                <div className="flex flex-col gap-2.5 text-xs">
                  <div className="flex justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Collected Cash Inflows</span>
                    <span className="font-semibold text-emerald-600 tabular-nums">{formatMoney(paidIncome, cur)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Paid Cash Outflows</span>
                    <span className="font-semibold text-red-500 tabular-nums">- {formatMoney(paidExpenses, cur)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Net Settled Cashflow</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        netSettledCashflow >= 0 ? "text-gray-900 dark:text-slate-100" : "text-red-500"
                      }`}
                    >
                      {formatMoney(netSettledCashflow, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Inventory Stock Purchases</span>
                    <span className="font-medium text-gray-700 dark:text-slate-300 tabular-nums">
                      {formatMoney(pl?.stockPurchasesTotal ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Tax Collected on Sales</span>
                    <span className="font-medium text-gray-700 dark:text-slate-300 tabular-nums">
                      {formatMoney(pl?.taxCollected ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500 dark:text-slate-400">Unsettled Payables & Receivables</span>
                    <span className="font-semibold text-amber-600 tabular-nums">
                      {formatMoney(outstandingTotal, cur)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {(mode === "income" || mode === "expenses") && (
            <form
              onSubmit={(e) => void handleAdd(e, mode === "income" ? "income" : "expense")}
              className={`${panelClass} p-5 flex flex-col gap-3.5 h-fit`}
            >
              <h2 className="font-bold text-gray-900 dark:text-slate-100">
                Record {mode === "income" ? "Income" : "Expense"}
              </h2>
              {!canManage && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  View-only mode: Pharmacist or Admin access is required to record entries.
                </p>
              )}
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Category</label>
                <input
                  list={`acct-cat-${mode}`}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  required
                  disabled={!canManage}
                  className={inputClass}
                />
                <datalist id={`acct-cat-${mode}`}>
                  {(mode === "expenses"
                    ? ["Utilities & Cold Chain", "Rent & Facilities", "Staff & Payroll", "Supplies & Packaging", "Logistics & Delivery"]
                    : ["Insurance / Other Income", "Clinical Services", "POS Sales", "NHIS Reimbursement"]
                  ).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  disabled={!canManage}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Amount ({cur})</label>
                <NumberInput
                  min={0.01}
                  value={amount}
                  blankWhenZero
                  onValueChange={setAmount}
                  placeholder="0.00"
                  required
                  disabled={!canManage}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={!canManage}
                    className={`${selectClass} w-full`}
                  >
                    {paymentMethods.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "Paid" | "Outstanding")}
                    disabled={!canManage}
                    className={`${selectClass} w-full`}
                  >
                    <option value="Paid">Paid</option>
                    <option value="Outstanding">Outstanding</option>
                  </select>
                </div>
              </div>
              <button type="submit" disabled={!canManage || submitting} className={primaryBtnClass}>
                <Plus className="h-4 w-4" /> {submitting ? "Saving..." : "Add Entry"}
              </button>
            </form>
          )}

          <div
            className={`${panelClass} ${
              mode === "income" || mode === "expenses" ? "lg:col-span-2" : "lg:col-span-3"
            } overflow-hidden`}
          >
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col gap-3">
              <DateRangeFilter
                dateFrom={dateFrom}
                dateTo={dateTo}
                onChange={handleDateRangeChange}
                compact
              />
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
                <SearchField
                  value={search}
                  onChange={setSearch}
                  placeholder="Search category, description, or method..."
                  className="lg:w-72"
                />
              <div className="flex flex-wrap items-center gap-2.5">
                {(mode === "overview" || mode === "payments") && (
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as "all" | "income" | "expense")}
                    className={selectClass}
                  >
                    <option value="all">{mode === "payments" ? "All Flows" : "All Types"}</option>
                    <option value="income">{mode === "payments" ? "Receipts (Inflow)" : "Income Only"}</option>
                    <option value="expense">{mode === "payments" ? "Payouts (Outflow)" : "Expenses Only"}</option>
                  </select>
                )}
                {mode !== "payments" && categoriesList.length > 0 && (
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className={selectClass}
                  >
                    <option value="All">All Categories</option>
                    {categoriesList.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
                {mode !== "payments" && (
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as "all" | "Paid" | "Outstanding")}
                    className={selectClass}
                  >
                    <option value="all">All Statuses</option>
                    <option value="Paid">Paid</option>
                    <option value="Outstanding">Outstanding</option>
                  </select>
                )}
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="All">All Methods</option>
                  {filterPaymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                {mode === "payments" && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentFilter("all")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        paymentFilter === "all"
                          ? "bg-indigo-600 text-white"
                          : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentFilter("outstanding")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        paymentFilter === "outstanding"
                          ? "bg-indigo-600 text-white"
                          : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                      }`}
                    >
                      Outstanding ({summary?.outstandingCount ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentFilter("paid")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        paymentFilter === "paid"
                          ? "bg-indigo-600 text-white"
                          : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                      }`}
                    >
                      Settled ({summary?.settledCount ?? 0})
                    </button>
                  </div>
                )}
              </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Date</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Description</th>
                    <th className="p-3.5">Method</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Amount</th>
                    <th className="p-3.5 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
                  {loading && !payload ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-sm text-gray-400">
                        Loading financial ledger from SQLite...
                      </td>
                    </tr>
                  ) : visibleEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-sm text-gray-400">
                        No accounting entries match the active filters.
                      </td>
                    </tr>
                  ) : (
                    visibleEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 text-xs text-gray-500">{formatDateShort(entry.date)}</td>
                        <td className="p-3.5 text-xs font-semibold text-gray-700 dark:text-slate-300">{entry.category}</td>
                        <td className="p-3.5 text-xs text-gray-600 dark:text-slate-400">
                          {entry.referenceId &&
                          (entry.category === "POS Sales" || entry.category === "Customer Receivable") ? (
                            <Link
                              href={`/dashboard/sales/${entry.referenceId}`}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                            >
                              {entry.description}
                            </Link>
                          ) : entry.referenceId && (entry.category === "Stock Purchases" || entry.category === "Supplier Payable") ? (
                            <Link
                              href={`/dashboard/purchases/${entry.referenceId}`}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                            >
                              {entry.description}
                            </Link>
                          ) : (
                            entry.description
                          )}
                        </td>
                        <td className="p-3.5 text-xs text-gray-500">{entry.paymentMethod}</td>
                        <td className="p-3.5">
                          <StatusBadge
                            label={entry.status}
                            tone={entry.status === "Paid" ? "success" : "warning"}
                          />
                        </td>
                        <td
                          className={`p-3.5 text-right font-semibold tabular-nums ${
                            entry.type === "income" ? "text-emerald-600" : "text-red-500"
                          }`}
                        >
                          {entry.type === "income" ? "+" : "-"} {formatMoney(entry.amount, cur)}
                        </td>
                        <td className="p-3.5 pr-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {entry.status === "Outstanding" && canManage && (
                              <button
                                type="button"
                                disabled={settlingId === entry.id}
                                onClick={() => openSettleModal(entry)}
                                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-40"
                              >
                                {settlingId === entry.id
                                  ? "Settling..."
                                  : entry.id.startsWith("bal:") || entry.id.startsWith("rec:")
                                    ? "Settle Payment"
                                    : "Mark Paid"}
                              </button>
                            )}
                            {isAdmin && entry.id.startsWith("exp:") && entry.category !== "Sales Refunds" && (
                              <button
                                type="button"
                                disabled={deletingId === entry.id}
                                onClick={() => void handleDeleteExpense(entry.id)}
                                className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                                title="Delete manual expense"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!(entry.status === "Outstanding" && canManage) &&
                              !(isAdmin && entry.id.startsWith("exp:") && entry.category !== "Sales Refunds") && (
                                <span className="text-xs text-gray-400">—</span>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {settleTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmSettle(e)}
            className={`${panelClass} w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-slate-100">
                  {settleTarget.id.startsWith("bal:")
                    ? "Settle Supplier Payable"
                    : settleTarget.id.startsWith("rec:")
                      ? "Collect Customer Receivable"
                      : "Record Payment Settlement"}
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                  {settleTarget.category} • {settleTarget.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-gray-50 dark:bg-[#0b1120] border-[0.5px] border-black/5 dark:border-white/5 p-3.5 flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 dark:text-slate-400">Remaining Balance</span>
              <span className="text-sm font-bold text-gray-900 dark:text-slate-100 tabular-nums">
                {formatMoney(settleTarget.amount, cur)}
              </span>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Payment Method
              </label>
              <select
                value={settleMethod}
                onChange={(e) => setSettleMethod(e.target.value)}
                className={`${selectClass} w-full`}
              >
                {paymentMethods.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Settlement Amount ({cur})
              </label>
              <NumberInput
                min={0.01}
                max={settleTarget.amount}
                value={settleAmount}
                blankWhenZero
                onValueChange={setSettleAmount}
                placeholder="0.00"
                disabled={!(settleTarget.id.startsWith("bal:") || settleTarget.id.startsWith("rec:"))}
                required
                className={inputClass}
              />
              {(settleTarget.id.startsWith("bal:") || settleTarget.id.startsWith("rec:")) && (
                <p className="text-[11px] text-gray-400 mt-1">
                  Enter a partial payment or leave full balance ({formatMoney(settleTarget.amount, cur)}).
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Reference / Receipt Note (Optional)
              </label>
              <input
                value={settleRef}
                onChange={(e) => setSettleRef(e.target.value)}
                placeholder="e.g. MoMo TXN-8841 or Cheque #204"
                className={inputClass}
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button type="button" onClick={() => setSettleTarget(null)} className={secondaryBtnClass}>
                Cancel
              </button>
              <button type="submit" disabled={Boolean(settlingId)} className={primaryBtnClass}>
                {settlingId ? "Saving..." : "Confirm Payment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showOpeningModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveOpeningBalances(e)}
            className={`${panelClass} w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-slate-100">
                  Set Opening Account Balances
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                  Enter existing cash drawer, MoMo, or bank balances. These adjust account totals without affecting Profit &amp; Loss.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOpeningModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
              {paymentMethods.map((method) => (
                <div key={method} className="flex items-center justify-between gap-3">
                  <label className="text-xs font-semibold text-gray-700 dark:text-slate-300 flex-1">
                    {method} ({cur})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    onWheel={(e) => e.currentTarget.blur()}
                    value={openingInputs[method] ?? "0"}
                    onChange={(e) =>
                      setOpeningInputs((prev) => ({ ...prev, [method]: e.target.value }))
                    }
                    className={`${inputClass} w-36 text-right`}
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Note (Optional)
              </label>
              <input
                value={openingNote}
                onChange={(e) => setOpeningNote(e.target.value)}
                placeholder="e.g. Opening float before system launch"
                className={inputClass}
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowOpeningModal(false)}
                className={secondaryBtnClass}
              >
                Cancel
              </button>
              <button type="submit" disabled={savingOpening} className={primaryBtnClass}>
                {savingOpening ? "Saving..." : "Save Opening Balances"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showTransferModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleTransferFunds(e)}
            className={`${panelClass} w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-slate-100">
                  Transfer Between Accounts
                </h3>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                  Record cash-to-bank deposits or MoMo transfers without counting as revenue or expense.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                  From Account
                </label>
                <select
                  value={transferFrom}
                  onChange={(e) => setTransferFrom(e.target.value)}
                  className={`${selectClass} w-full`}
                >
                  {paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                  To Account
                </label>
                <select
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  className={`${selectClass} w-full`}
                >
                  {paymentMethods.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Transfer Amount ({cur})
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                onWheel={(e) => e.currentTarget.blur()}
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="e.g. 500.00"
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Reference / Note (Optional)
              </label>
              <input
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="e.g. Daily cash deposit to GCB Bank"
                className={inputClass}
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className={secondaryBtnClass}
              >
                Cancel
              </button>
              <button type="submit" disabled={savingTransfer} className={primaryBtnClass}>
                {savingTransfer ? "Transferring..." : "Confirm Transfer"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
