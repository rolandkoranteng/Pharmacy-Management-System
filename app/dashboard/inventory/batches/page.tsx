"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { InventoryTabs, type InventoryTabCounts } from "@/components/pharma/inventory-tabs";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  formatDateShort,
  formatExpiry,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type BatchRow = {
  id: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  unit: string;
  category: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
  receivedDate: string;
  /** null when the item does not expire. */
  daysUntilExpiry: number | null;
  costPrice: number;
  sellingPrice: number;
  totalCostValue: number;
  supplierId: string;
  supplierName: string;
  status: "healthy" | "expiring" | "expired" | "depleted";
};

type BatchesPayload = {
  batches: BatchRow[];
  summary: {
    totalBatches: number;
    healthyBatches: number;
    expiringSoonBatches: number;
    expiredBatches: number;
    depletedBatches: number;
    totalUnits: number;
    totalCostValuation: number;
  };
  tabCounts: InventoryTabCounts;
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
  expiryAlertDays: number;
  currency: string;
};

const PAGE_SIZE = 25;

export default function InventoryBatchesPage() {
  const { db, currentUser, hydrated } = usePharma();
  const canAdjust = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<BatchesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "healthy" | "expiring" | "expired" | "depleted">("all");
  const [page, setPage] = useState(1);

  const loadBatches = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, status: statusFilter, page, pageSize: PAGE_SIZE };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.inventory.getBatchesCatalog(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          status: filters.status,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/inventory/batches?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load stock batches from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load stock batches.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadBatches();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadBatches]);

  const batches = payload?.batches ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Boxes className="h-5 w-5" />}
        title="Stock Batches"
        description="Track SQLite lot numbers, expiry dates, and supplier batches in FEFO order."
        actions={
          <>
            <button type="button" onClick={() => void loadBatches()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canAdjust && (
              <Link href="/dashboard/inventory/adjustments" className={primaryBtnClass}>
                <Plus className="h-4 w-4" /> Adjust Stock
              </Link>
            )}
          </>
        }
      />

      <InventoryTabs activeHref="/dashboard/inventory/batches" counts={payload?.tabCounts} />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Batch KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Boxes className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Stock Batches"
          value={(summary?.totalBatches ?? 0).toLocaleString()}
          sub={`${(summary?.totalUnits ?? 0).toLocaleString()} units across lots`}
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Healthy Batches"
          value={(summary?.healthyBatches ?? 0).toLocaleString()}
          sub={`${summary?.depletedBatches ?? 0} depleted lots`}
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Expiring & Expired"
          value={((summary?.expiringSoonBatches ?? 0) + (summary?.expiredBatches ?? 0)).toLocaleString()}
          sub={`${summary?.expiredBatches ?? 0} expired · ${summary?.expiringSoonBatches ?? 0} expiring`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Batch Cost Valuation"
          value={formatMoney(summary?.totalCostValuation ?? 0, cur)}
          sub={`Alert window: ${payload?.expiryAlertDays ?? 45} days`}
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row gap-3 justify-between">
          <SearchField
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search batch number, medicine, SKU, or supplier..."
            className="sm:w-80"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "healthy" | "expiring" | "expired" | "depleted");
              setPage(1);
            }}
            className={selectClass}
          >
            <option value="all">All Batches</option>
            <option value="healthy">Healthy Lots</option>
            <option value="expiring">Expiring Soon</option>
            <option value="expired">Expired</option>
            <option value="depleted">Depleted (0 left)</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Batch No</th>
                <th className="p-3.5">Medicine & Supplier</th>
                <th className="p-3.5">Received</th>
                <th className="p-3.5">Expiry Date</th>
                <th className="p-3.5">Qty Remaining</th>
                <th className="p-3.5">Unit Cost</th>
                <th className="p-3.5 pr-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    Loading stock batches from SQLite...
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    No batches match the active filters.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {b.batchNumber}
                    </td>
                    <td className="p-3.5">
                      <Link
                        href={`/dashboard/medicines/${b.medicineId}`}
                        className="font-medium text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                      >
                        {b.medicineName}
                      </Link>
                      <p className="text-xs text-gray-400">
                        <span className="font-mono">{b.sku}</span> · {b.supplierName}
                      </p>
                    </td>
                    <td className="p-3.5 text-xs text-gray-500">{formatDateShort(b.receivedDate)}</td>
                    <td className="p-3.5">
                      <p className="text-xs font-medium text-gray-700 dark:text-slate-300">
                        {formatExpiry(b.expiryDate)}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        {b.daysUntilExpiry === null
                          ? "Does not expire"
                          : b.daysUntilExpiry <= 0
                            ? `Expired ${Math.abs(b.daysUntilExpiry)}d ago`
                            : `${b.daysUntilExpiry}d left`}
                      </p>
                    </td>
                    <td className="p-3.5 font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                      {b.quantity} {b.unit}
                    </td>
                    <td className="p-3.5">
                      <p className="text-xs text-gray-700 dark:text-slate-300 tabular-nums">
                        {formatMoney(b.costPrice, cur)}
                      </p>
                      <p className="text-[11px] text-gray-400 tabular-nums">
                        Total: {formatMoney(b.totalCostValue, cur)}
                      </p>
                    </td>
                    <td className="p-3.5 pr-5">
                      <StatusBadge
                        label={
                          b.status === "depleted"
                            ? "Depleted"
                            : b.status === "expired"
                              ? "Expired"
                              : b.status === "expiring"
                                ? "Expiring Soon"
                                : "Healthy"
                        }
                        tone={
                          b.status === "depleted"
                            ? "neutral"
                            : b.status === "expired"
                              ? "danger"
                              : b.status === "expiring"
                                ? "warning"
                                : "success"
                        }
                      />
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
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> batches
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
