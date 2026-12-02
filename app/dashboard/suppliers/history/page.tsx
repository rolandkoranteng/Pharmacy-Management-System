"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  RefreshCw,
  ShoppingBag,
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

type SupplierHistoryRow = {
  id: string;
  poNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string;
  paymentTerms: string;
  status: "Ordered" | "Partial" | "Received";
  paymentStatus: "Paid" | "Pending" | "Partial";
  itemCount: number;
  orderedUnits: number;
  receivedUnits: number;
  paidAmount: number;
  totalCost: number;
  balanceDue: number;
};

type SupplierHistoryPayload = {
  records: SupplierHistoryRow[];
  suppliers: Array<{ id: string; name: string }>;
  summary: {
    totalOrders: number;
    totalProcurementValue: number;
    totalPaidAmount: number;
    outstandingPayables: number;
    suppliersCount: number;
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

export default function SupplierPurchaseHistoryPage() {
  const { db, currentUser, hydrated } = usePharma();
  const [payload, setPayload] = useState<SupplierHistoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("All");
  const [deliveryStatus, setDeliveryStatus] = useState<"All" | "Ordered" | "Partial" | "Received">("All");
  const [paymentStatus, setPaymentStatus] = useState<"All" | "Paid" | "Partial" | "Pending">("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search,
        supplierId,
        deliveryStatus,
        paymentStatus,
        dateFrom,
        dateTo,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.suppliers.getPurchaseHistory(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          supplierId: filters.supplierId,
          deliveryStatus: filters.deliveryStatus,
          paymentStatus: filters.paymentStatus,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/suppliers/history?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load supplier purchase history from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load supplier purchase history.");
    } finally {
      setLoading(false);
    }
  }, [search, supplierId, deliveryStatus, paymentStatus, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadHistory();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadHistory]);

  const records = payload?.records ?? [];
  const suppliers = payload?.suppliers ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Building2 className="h-5 w-5" />}
        title="Supplier Purchase History"
        description="Chronological SQLite wholesale procurement and settlement history across all suppliers."
        actions={
          <button type="button" onClick={() => void loadHistory()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <TabLinks
        activeHref="/dashboard/suppliers/history"
        items={[
          { label: "All Suppliers", href: "/dashboard/suppliers", count: summary?.suppliersCount ?? 0 },
          { label: "Purchase History", href: "/dashboard/suppliers/history", count: summary?.totalOrders ?? 0 },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Supplier Procurement KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<ShoppingBag className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Orders"
          value={(summary?.totalOrders ?? 0).toLocaleString()}
          sub={`Across ${summary?.suppliersCount ?? 0} suppliers`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Total Order Value"
          value={formatMoney(summary?.totalProcurementValue ?? 0, cur)}
          sub="Gross wholesale spend"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Amount Settled"
          value={formatMoney(summary?.totalPaidAmount ?? 0, cur)}
          sub="Recorded payments"
        />
        <StatCard
          icon={<AlertCircle className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Outstanding Payables"
          value={formatMoney(summary?.outstandingPayables ?? 0, cur)}
          sub="Remaining supplier balance"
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
              placeholder="Search PO number, supplier, or medicine..."
              className="lg:w-72"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={supplierId}
                onChange={(e) => {
                  setSupplierId(e.target.value);
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={deliveryStatus}
                onChange={(e) => {
                  setDeliveryStatus(e.target.value as "All" | "Ordered" | "Partial" | "Received");
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All Delivery Statuses</option>
                <option value="Ordered">Ordered</option>
                <option value="Partial">Partial</option>
                <option value="Received">Received</option>
              </select>
              <select
                value={paymentStatus}
                onChange={(e) => {
                  setPaymentStatus(e.target.value as "All" | "Paid" | "Partial" | "Pending");
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All Payment Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">PO Number</th>
                <th className="p-3.5">Supplier</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Paid</th>
                <th className="p-3.5 pr-5 text-right">Order Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    Loading supplier purchase history from SQLite...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    No supplier purchase records match the active filters.
                  </td>
                </tr>
              ) : (
                records.map((po) => (
                  <tr key={po.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      <Link href={`/dashboard/purchases/${po.id}`} className="hover:underline">
                        {po.poNumber}
                      </Link>
                    </td>
                    <td className="p-3.5">
                      <Link
                        href={`/dashboard/suppliers/${po.supplierId}`}
                        className="font-medium text-gray-900 dark:text-slate-100 hover:underline"
                      >
                        {po.supplierName}
                      </Link>
                      <p className="text-xs text-gray-400">
                        {po.itemCount} item(s) · {po.receivedUnits}/{po.orderedUnits} units received
                      </p>
                    </td>
                    <td className="p-3.5 text-xs text-gray-500">{formatDateShort(po.date)}</td>
                    <td className="p-3.5">
                      <StatusBadge
                        label={po.status}
                        tone={po.status === "Received" ? "success" : po.status === "Partial" ? "warning" : "info"}
                      />
                    </td>
                    <td className="p-3.5">
                      <p className="text-xs text-gray-600 dark:text-slate-300 tabular-nums">
                        {formatMoney(po.paidAmount, cur)}
                      </p>
                      <p className="text-[11px] text-gray-400">{po.paymentStatus}</p>
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      <p className="font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(po.totalCost, cur)}
                      </p>
                      {po.balanceDue > 0 && (
                        <p className="text-[11px] text-rose-500 tabular-nums">
                          Due: {formatMoney(po.balanceDue, cur)}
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
