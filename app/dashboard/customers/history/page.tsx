"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Receipt,
  RefreshCw,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { DateRangeFilter } from "@/components/pharma/date-range-filter";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  TabLinks,
  formatDateShort,
  formatMoney,
  panelClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type PurchaseHistoryRow = {
  id: string;
  receiptNo: string;
  date: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  isRegistered: boolean;
  paymentMethod: string;
  status: "Completed" | "Partial" | "Returned";
  prescriptionId: string | null;
  itemCount: number;
  unitsCount: number;
  grossTotal: number;
  refundedAmount: number;
  netTotal: number;
};

type PurchaseHistoryPayload = {
  records: PurchaseHistoryRow[];
  paymentMethods: string[];
  summary: {
    totalTransactions: number;
    registeredCustomerOrders: number;
    walkInOrders: number;
    netRevenue: number;
    customersCount: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
  currency: string;
};

const PAGE_SIZE = 25;

export default function CustomerPurchaseHistoryPage() {
  const { db, currentUser, hydrated } = usePharma();
  const [payload, setPayload] = useState<PurchaseHistoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [customerType, setCustomerType] = useState<"all" | "registered" | "walk-in">("all");
  const [statusFilter, setStatusFilter] = useState<"All" | "Completed" | "Partial" | "Returned">("All");
  const [paymentMethod, setPaymentMethod] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search,
        customerType,
        status: statusFilter,
        paymentMethod,
        dateFrom,
        dateTo,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.customers.getPurchaseHistory(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          customerType: filters.customerType,
          status: filters.status,
          paymentMethod: filters.paymentMethod,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/customers/history?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load customer purchase history from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load purchase history.");
    } finally {
      setLoading(false);
    }
  }, [search, customerType, statusFilter, paymentMethod, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadHistory();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadHistory]);

  const records = payload?.records ?? [];
  const paymentMethods = payload?.paymentMethods ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Users className="h-5 w-5" />}
        title="Customer Purchase History"
        description="Complete SQLite customer buying timeline across prescriptions and counter sales."
        actions={
          <button type="button" onClick={() => void loadHistory()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <TabLinks
        activeHref="/dashboard/customers/history"
        items={[
          { label: "All Customers", href: "/dashboard/customers", count: summary?.customersCount ?? 0 },
          { label: "Purchase History", href: "/dashboard/customers/history", count: summary?.totalTransactions ?? 0 },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* History KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Receipt className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Purchases"
          value={(summary?.totalTransactions ?? 0).toLocaleString()}
          sub="Counter & prescription receipts"
        />
        <StatCard
          icon={<UserCheck className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Registered Customers"
          value={(summary?.registeredCustomerOrders ?? 0).toLocaleString()}
          sub="Linked to patient profiles"
        />
        <StatCard
          icon={<Users className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Walk-in Sales"
          value={(summary?.walkInOrders ?? 0).toLocaleString()}
          sub="Unregistered counter orders"
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Net Purchase Revenue"
          value={formatMoney(summary?.netRevenue ?? 0, cur)}
          sub="After processed refunds"
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col gap-3">
          <DateRangeFilter
            dateFrom={dateFrom}
            dateTo={dateTo}
            onChange={(from, to) => {
              setDateFrom(from);
              setDateTo(to);
              setPage(1);
            }}
          />
          <div className="flex flex-col lg:flex-row gap-3 justify-between pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
            <SearchField
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search customer, phone, receipt, or medicine..."
              className="lg:w-80"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={customerType}
                onChange={(e) => {
                  setCustomerType(e.target.value as "all" | "registered" | "walk-in");
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="all">All Customers</option>
                <option value="registered">Registered Only</option>
                <option value="walk-in">Walk-in Only</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "All" | "Completed" | "Partial" | "Returned");
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All Statuses</option>
                <option value="Completed">Completed</option>
                <option value="Partial">Partial</option>
                <option value="Returned">Returned</option>
              </select>
              <select
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All Payment Methods</option>
                {paymentMethods.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Customer</th>
                <th className="p-3.5">Receipt</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Payment</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 pr-5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    Loading customer purchase history from SQLite...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    No customer purchases match the active filters.
                  </td>
                </tr>
              ) : (
                records.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5">
                      <div className="flex items-center gap-2">
                        {s.isRegistered && s.customerId !== "walk-in" ? (
                          <Link
                            href={`/dashboard/customers/${s.customerId}`}
                            className="font-medium text-gray-900 dark:text-slate-100 hover:text-indigo-600 hover:underline"
                          >
                            {s.customerName}
                          </Link>
                        ) : (
                          <span className="font-medium text-gray-900 dark:text-slate-100">{s.customerName}</span>
                        )}
                        {s.prescriptionId && (
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                            Rx
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400">
                        {s.customerPhone ? `${s.customerPhone} · ` : ""}
                        {s.itemCount} item(s) · {s.unitsCount} unit(s)
                      </p>
                    </td>
                    <td className="p-3.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      <Link href={`/dashboard/sales/${s.id}`} className="hover:underline">
                        {s.receiptNo}
                      </Link>
                    </td>
                    <td className="p-3.5 text-xs text-gray-500">{formatDateShort(s.date)}</td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">{s.paymentMethod}</td>
                    <td className="p-3.5">
                      <StatusBadge
                        label={s.status}
                        tone={s.status === "Completed" ? "success" : s.status === "Returned" ? "danger" : "warning"}
                      />
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      <p className="font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(s.netTotal, cur)}
                      </p>
                      {s.refundedAmount > 0 && (
                        <p className="text-[11px] text-rose-500 tabular-nums">
                          -{formatMoney(s.refundedAmount, cur)} refunded
                        </p>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.totalFiltered > 0 && (
          <div className="px-5 py-3.5 border-t-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-gray-900 dark:text-slate-100">{showingFrom}</strong>–
              <strong className="text-gray-900 dark:text-slate-100">{showingTo}</strong> of{" "}
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> orders
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Previous
              </button>
              <span className="px-2">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
