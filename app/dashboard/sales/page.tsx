"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingCart,
  Plus,
  RotateCcw,
  Receipt,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Wallet,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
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

type SaleRow = {
  id: string;
  receiptNo: string;
  date: string;
  customerName: string;
  cashierName?: string;
  paymentMethod: string;
  status: "Completed" | "Partial" | "Returned";
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountPaid: number;
  change: number;
  items: Array<{ medicineName: string; quantity: number }>;
};

type SalesHistoryPayload = {
  sales: SaleRow[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
  summary: {
    totalCount: number;
    completedCount: number;
    partialCount: number;
    returnedCount: number;
    grossRevenue: number;
    netRevenue: number;
  };
  returnsCount: number;
  currency: string;
  paymentMethods: string[];
};

export default function SalesHistoryPage() {
  const { db, currentUser, hydrated } = usePharma();

  const [data, setData] = useState<SalesHistoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Completed" | "Partial" | "Returned">("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search: query,
        status: statusFilter,
        paymentMethod: paymentFilter,
        dateFrom,
        dateTo,
        page,
        pageSize: 15,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.sales.getHistory(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setData(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          status: filters.status,
          paymentMethod: filters.paymentMethod,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/sales?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load sales history.");
          return;
        }
        setData(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load sales history.");
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, paymentFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const timer = setTimeout(() => {
      void loadHistory();
    }, 150);
    return () => clearTimeout(timer);
  }, [hydrated, currentUser, loadHistory]);

  const sales = data?.sales ?? [];
  const summary = data?.summary;
  const pagination = data?.pagination;
  const cur = data?.currency ?? db.settings.currency;
  const returnsCount = data?.returnsCount ?? 0;
  const paymentMethods = data?.paymentMethods ?? [];

  function exportCsv() {
    const header = "Receipt No,Date,Customer,Cashier,Payment Method,Status,Subtotal,Discount,Tax,Total\n";
    const rows = sales
      .map((s) =>
        [
          s.receiptNo,
          s.date,
          `"${s.customerName.replace(/"/g, '""')}"`,
          `"${(s.cashierName ?? "").replace(/"/g, '""')}"`,
          s.paymentMethod,
          s.status,
          s.subtotal.toFixed(2),
          s.discount.toFixed(2),
          s.tax.toFixed(2),
          s.total.toFixed(2),
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmacare-sales-history-p${pagination?.page ?? 1}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<ShoppingCart className="h-5 w-5" />}
        title="Sales History"
        description="Search, filter, and audit counter receipts directly from the local SQLite database."
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadHistory()}
              className={secondaryBtnClass}
              title="Refresh sales history"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={sales.length === 0}
              className={secondaryBtnClass}
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <Link href="/dashboard/sales/pos" className={primaryBtnClass}>
              <Plus className="h-4 w-4" /> New Sale (POS)
            </Link>
          </>
        }
      />

      <TabLinks
        activeHref="/dashboard/sales"
        items={[
          { label: "New Sale (POS)", href: "/dashboard/sales/pos" },
          { label: "Sales History", href: "/dashboard/sales", count: summary?.totalCount ?? sales.length },
          { label: "Returns & Refunds", href: "/dashboard/sales/returns", count: returnsCount },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Receipt className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Matching Receipts"
          value={(summary?.totalCount ?? 0).toLocaleString()}
          sub={`${summary?.partialCount ?? 0} partial payment(s)`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Net Collected Revenue"
          value={formatMoney(summary?.netRevenue ?? 0, cur)}
          sub={`Gross: ${formatMoney(summary?.grossRevenue ?? 0, cur)}`}
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50 dark:bg-blue-500/10"
          label="Completed Sales"
          value={(summary?.completedCount ?? 0).toLocaleString()}
          sub="Paid in full"
        />
        <StatCard
          icon={<RotateCcw className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Returned Sales"
          value={(summary?.returnedCount ?? 0).toLocaleString()}
          sub={`${returnsCount} total refund log(s)`}
          positive={false}
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        {/* Filter bar */}
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <SearchField
            value={query}
            onChange={(val) => {
              setQuery(val);
              setPage(1);
            }}
            placeholder="Search receipt no, customer, or medicine..."
            className="lg:col-span-4"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            className={`${selectClass} lg:col-span-2`}
          >
            <option value="All">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Partial">Partial</option>
            <option value="Returned">Returned</option>
          </select>
          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className={`${selectClass} lg:col-span-2`}
          >
            <option value="All">All Payments</option>
            {paymentMethods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className={`${inputClass} lg:col-span-2`}
            title="From date"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className={`${inputClass} lg:col-span-2`}
            title="To date"
          />
        </div>

        <div className="overflow-x-auto">
          {loading && sales.length === 0 ? (
            <p className="p-8 text-center text-xs text-gray-400">Loading sales history from SQLite...</p>
          ) : sales.length === 0 ? (
            <p className="p-8 text-center text-xs text-gray-400">No sales match your current filters.</p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                  <th className="p-3.5 pl-5">Receipt No</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Customer</th>
                  <th className="p-3.5">Cashier</th>
                  <th className="p-3.5">Items</th>
                  <th className="p-3.5">Payment</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Total</th>
                  <th className="p-3.5 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      <Link href={`/dashboard/sales/${sale.id}`} className="hover:underline">
                        {sale.receiptNo}
                      </Link>
                    </td>
                    <td className="p-3.5 text-gray-500 dark:text-slate-400 text-xs">{formatDateShort(sale.date)}</td>
                    <td className="p-3.5 font-medium text-gray-900 dark:text-slate-100">{sale.customerName}</td>
                    <td className="p-3.5 text-xs text-gray-500 dark:text-slate-400">{sale.cashierName ?? "—"}</td>
                    <td className="p-3.5 text-xs text-gray-500 dark:text-slate-400">
                      {sale.items.reduce((s, i) => s + i.quantity, 0)} unit(s)
                    </td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">{sale.paymentMethod}</td>
                    <td className="p-3.5">
                      <StatusBadge
                        label={sale.status}
                        tone={sale.status === "Completed" ? "success" : sale.status === "Partial" ? "warning" : "danger"}
                      />
                    </td>
                    <td className="p-3.5 text-right font-semibold text-gray-900 dark:text-slate-100">
                      {formatMoney(sale.total, cur)}
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      <div className="inline-flex items-center gap-2.5">
                        <Link
                          href={`/dashboard/sales/${sale.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <Receipt className="h-3.5 w-3.5" /> Receipt
                        </Link>
                        {sale.status !== "Returned" && (
                          <Link
                            href={`/dashboard/sales/returns?saleId=${sale.id}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800 dark:hover:text-slate-200"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Return
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="px-5 py-3.5 border-t-[0.5px] border-black/5 dark:border-white/5 flex items-center justify-between text-xs text-gray-500 dark:text-slate-400">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} total receipts)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
