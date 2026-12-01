"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  PackageMinus,
  RefreshCw,
  Truck,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { InventoryTabs, type InventoryTabCounts } from "@/components/pharma/inventory-tabs";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type LowStockItem = {
  id: string;
  name: string;
  genericName: string;
  sku: string;
  category: string;
  unit: string;
  reorderLevel: number;
  currentStock: number;
  sellableStock: number;
  deficit: number;
  costPrice: number;
  estimatedRestockCost: number;
};

type LowStockPayload = {
  items: LowStockItem[];
  categories: string[];
  summary: {
    totalLowStock: number;
    outOfStockCount: number;
    lowOnlyCount: number;
    totalDeficitUnits: number;
    estimatedRestockBudget: number;
  };
  tabCounts: InventoryTabCounts;
  currency: string;
};

export default function LowStockPage() {
  const { db, currentUser, hydrated } = usePharma();
  const [payload, setPayload] = useState<LowStockPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [severity, setSeverity] = useState<"all" | "out-of-stock" | "low-only">("all");

  const loadLowStock = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, category, severity };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.inventory.getLowStockOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/inventory/low-stock?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load low stock alerts from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load low stock alerts.");
    } finally {
      setLoading(false);
    }
  }, [search, category, severity]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadLowStock();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadLowStock]);

  const items = payload?.items ?? [];
  const categories = payload?.categories ?? [];
  const summary = payload?.summary;
  const cur = payload?.currency ?? db.settings.currency;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<AlertTriangle className="h-5 w-5" />}
        title="Low Stock Alerts"
        description="SQLite medicines at or below their configured reorder threshold."
        actions={
          <>
            <button type="button" onClick={() => void loadLowStock()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/purchases/new" className={primaryBtnClass}>
              <Truck className="h-4 w-4" /> Reorder Stock
            </Link>
          </>
        }
      />

      <InventoryTabs activeHref="/dashboard/inventory/low-stock" counts={payload?.tabCounts} />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Low Stock KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Total Low Stock SKUs"
          value={(summary?.totalLowStock ?? 0).toLocaleString()}
          sub={`${summary?.lowOnlyCount ?? 0} low · ${summary?.outOfStockCount ?? 0} depleted`}
        />
        <StatCard
          icon={<PackageMinus className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Out of Stock"
          value={(summary?.outOfStockCount ?? 0).toLocaleString()}
          sub="Zero units remaining"
        />
        <StatCard
          icon={<Truck className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Unit Deficit"
          value={(summary?.totalDeficitUnits ?? 0).toLocaleString()}
          sub="Units needed to reach threshold"
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Est. Restock Cost"
          value={formatMoney(summary?.estimatedRestockBudget ?? 0, cur)}
          sub="Suggested replenishment budget"
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col lg:flex-row gap-3 justify-between">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Search low stock medicine, generic, or SKU..."
            className="lg:w-80"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as "all" | "out-of-stock" | "low-only")}
              className={selectClass}
            >
              <option value="all">All Severities</option>
              <option value="out-of-stock">Out of Stock (0 left)</option>
              <option value="low-only">Low Stock (&gt; 0 left)</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/5">
          {loading && !payload ? (
            <p className="p-8 text-sm text-gray-400 text-center">Loading low stock alerts from SQLite...</p>
          ) : items.length === 0 ? (
            <p className="p-8 text-sm text-gray-400 text-center">
              All active medicines are currently above their reorder levels.
            </p>
          ) : (
            items.map((med) => (
              <div key={med.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/dashboard/medicines/${med.id}`}
                      className="font-semibold text-sm text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                    >
                      {med.name}
                    </Link>
                    <span className="font-mono text-xs text-gray-400">{med.sku}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                    {med.category} · Reorder level: {med.reorderLevel} {med.unit} · Est. restock:{" "}
                    {formatMoney(med.estimatedRestockCost, cur)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge
                    label={`${med.currentStock} remaining`}
                    tone={med.currentStock === 0 ? "danger" : "warning"}
                  />
                  <Link
                    href="/dashboard/purchases/new"
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Order now
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
