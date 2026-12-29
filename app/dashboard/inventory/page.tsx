"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Boxes,
  CalendarClock,
  Package,
  Pill,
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
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type StockOverviewItem = {
  id: string;
  name: string;
  genericName: string;
  sku: string;
  category: string;
  unit: string;
  imageUrl?: string;
  reorderLevel: number;
  costPrice: number;
  sellingPrice: number;
  onHand: number;
  sellableStock: number;
  expiredStock: number;
  activeBatchCount: number;
  nextExpiryDate: string | null;
  stockStatus: "out-of-stock" | "low-stock" | "in-stock";
  stockCostValue: number;
  stockRetailValue: number;
};

type StockOverviewPayload = {
  items: StockOverviewItem[];
  categories: string[];
  summary: {
    totalSkus: number;
    totalUnits: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiringBatchesCount: number;
    totalCostValuation: number;
    totalRetailValuation: number;
  };
  tabCounts: InventoryTabCounts;
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
  currency: string;
};

const PAGE_SIZE = 25;

export default function InventoryOverviewPage() {
  const { db, currentUser, hydrated } = usePharma();
  const canAdjust = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<StockOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"all" | "in-stock" | "low-stock" | "out-of-stock">("all");
  const [page, setPage] = useState(1);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search: query,
        category,
        status: statusFilter,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.inventory.getStockOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          category: filters.category,
          status: filters.status,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/inventory?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load inventory overview from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load stock overview.");
    } finally {
      setLoading(false);
    }
  }, [query, category, statusFilter, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadOverview();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadOverview]);

  const items = payload?.items ?? [];
  const categories = payload?.categories ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Boxes className="h-5 w-5" />}
        title="Inventory Management"
        description="Real-time SQLite branch stock levels, retail stock valuation, expiry tracking, and stock status."
        actions={
          <>
            <button type="button" onClick={() => void loadOverview()} className={secondaryBtnClass}>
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

      <InventoryTabs activeHref="/dashboard/inventory" counts={payload?.tabCounts} />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Inventory KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Package className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Stock On Hand"
          value={(summary?.totalUnits ?? 0).toLocaleString()}
          sub={`${summary?.totalSkus ?? 0} active SKUs (${summary?.inStockCount ?? 0} healthy)`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Stock Retail Valuation"
          value={formatMoney(summary?.totalRetailValuation ?? 0, cur)}
          sub={`Cost value: ${formatMoney(summary?.totalCostValuation ?? 0, cur)}`}
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Low & Out of Stock"
          value={(summary?.lowStockCount ?? 0).toLocaleString()}
          sub={`${summary?.outOfStockCount ?? 0} completely out of stock`}
        />
        <StatCard
          icon={<CalendarClock className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Expiring / Expired Batches"
          value={(summary?.expiringBatchesCount ?? 0).toLocaleString()}
          sub="Active lots within alert window"
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col lg:flex-row gap-3 justify-between">
          <SearchField
            value={query}
            onChange={(val) => {
              setQuery(val);
              setPage(1);
            }}
            placeholder="Filter by medicine name, generic, SKU, or category..."
            className="lg:w-80"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | "in-stock" | "low-stock" | "out-of-stock");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All Stock Statuses</option>
              <option value="in-stock">In Stock</option>
              <option value="low-stock">Low & Out of Stock</option>
              <option value="out-of-stock">Out of Stock</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Medicine</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">On Hand</th>
                <th className="p-3.5">Reorder Level</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 pr-5 text-right">Stock Retail Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    Loading stock overview from SQLite...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    No inventory items match the active filters.
                  </td>
                </tr>
              ) : (
                items.map((med) => (
                  <tr key={med.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg border-[0.5px] border-black/10 dark:border-white/10 bg-gray-50 dark:bg-[#151b2b] overflow-hidden flex items-center justify-center shrink-0">
                          {med.imageUrl ? (
                            <img
                              src={med.imageUrl}
                              alt={med.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Pill className="h-4 w-4 text-gray-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/dashboard/medicines/${med.id}`}
                            className="font-semibold text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                          >
                            {med.name}
                          </Link>
                          <p className="text-xs text-gray-400">
                            <span className="font-mono">{med.sku}</span>
                            {med.activeBatchCount > 0 ? ` · ${med.activeBatchCount} batch(es)` : " · No active stock"}
                            {med.nextExpiryDate ? ` · Next exp ${formatDateShort(med.nextExpiryDate)}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">{med.category}</td>
                    <td className="p-3.5">
                      <span className="font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                        {med.onHand} {med.unit}
                      </span>
                      {med.expiredStock > 0 && (
                        <p className="text-[11px] text-rose-500">{med.expiredStock} expired</p>
                      )}
                    </td>
                    <td className="p-3.5 text-xs text-gray-500 tabular-nums">{med.reorderLevel}</td>
                    <td className="p-3.5">
                      <StatusBadge
                        label={
                          med.stockStatus === "out-of-stock"
                            ? "Out of stock"
                            : med.stockStatus === "low-stock"
                              ? "Low stock"
                              : "In stock"
                        }
                        tone={
                          med.stockStatus === "out-of-stock"
                            ? "danger"
                            : med.stockStatus === "low-stock"
                              ? "warning"
                              : "success"
                        }
                      />
                    </td>
                    <td className="p-3.5 pr-5 text-right font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                      {formatMoney(med.stockRetailValue, cur)}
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
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> items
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
