"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  History,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { DateRangeFilter } from "@/components/pharma/date-range-filter";
import { InventoryTabs, type InventoryTabCounts } from "@/components/pharma/inventory-tabs";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  formatDateShort,
  panelClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type MovementRow = {
  id: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  unit: string;
  batchNumber: string;
  type: "sale" | "dispense" | "purchase" | "adjustment" | "return";
  quantityChange: number;
  previousQuantity: number;
  newQuantity: number;
  reference: string;
  reason: string;
  actorName: string;
  date: string;
};

type MovementsPayload = {
  movements: MovementRow[];
  summary: {
    totalMovements: number;
    inflowUnits: number;
    outflowUnits: number;
    adjustmentsCount: number;
  };
  tabCounts: InventoryTabCounts;
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
};

const PAGE_SIZE = 25;

export default function StockMovementsPage() {
  const { currentUser, hydrated } = usePharma();
  const [payload, setPayload] = useState<MovementsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "sale" | "dispense" | "purchase" | "adjustment" | "return">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, type: typeFilter, dateFrom, dateTo, page, pageSize: PAGE_SIZE };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.inventory.getMovementsCatalog(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          type: filters.type,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/inventory/movements?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load stock movements from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load stock movement history.");
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadMovements();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadMovements]);

  const movements = payload?.movements ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<History className="h-5 w-5" />}
        title="Stock Movement History"
        description="Complete SQLite audit trail of all sales, purchases, dispensing, returns, and adjustments."
        actions={
          <button type="button" onClick={() => void loadMovements()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <InventoryTabs activeHref="/dashboard/inventory/movements" counts={payload?.tabCounts} />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Movement KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<History className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Movements"
          value={(summary?.totalMovements ?? 0).toLocaleString()}
          sub="Immutable stock ledger entries"
        />
        <StatCard
          icon={<ArrowUpRight className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Total Inflow"
          value={`+${(summary?.inflowUnits ?? 0).toLocaleString()}`}
          sub="Purchases, returns & additions"
        />
        <StatCard
          icon={<ArrowDownRight className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Total Outflow"
          value={`-${(summary?.outflowUnits ?? 0).toLocaleString()}`}
          sub="POS sales & write-offs"
        />
        <StatCard
          icon={<SlidersHorizontal className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Manual Adjustments"
          value={(summary?.adjustmentsCount ?? 0).toLocaleString()}
          sub="Count corrections & disposals"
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
          <div className="flex flex-col sm:flex-row gap-3 justify-between pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
            <SearchField
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search medicine, batch, reason, ref, or staff..."
              className="sm:w-80"
            />
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as "all" | "sale" | "dispense" | "purchase" | "adjustment" | "return");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All Movement Types</option>
              <option value="sale">Sale</option>
              <option value="dispense">Prescription Dispense</option>
              <option value="purchase">Purchase</option>
              <option value="return">Return</option>
              <option value="adjustment">Adjustment</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Date</th>
                <th className="p-3.5">Medicine</th>
                <th className="p-3.5">Batch</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5">Reason / Ref</th>
                <th className="p-3.5">Stock Transition</th>
                <th className="p-3.5 pr-5 text-right">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    Loading stock movements from SQLite...
                  </td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    No stock movements match the active filters.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5 text-xs text-gray-500 whitespace-nowrap">
                      {formatDateShort(m.date)}
                    </td>
                    <td className="p-3.5">
                      <Link
                        href={`/dashboard/medicines/${m.medicineId}`}
                        className="font-medium text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                      >
                        {m.medicineName}
                      </Link>
                      <p className="text-[11px] text-gray-400 font-mono">{m.sku}</p>
                    </td>
                    <td className="p-3.5 font-mono text-xs text-gray-500">{m.batchNumber}</td>
                    <td className="p-3.5">
                      <StatusBadge
                        label={m.type}
                        tone={
                          m.type === "purchase" || m.type === "return"
                            ? "success"
                            : m.type === "adjustment"
                              ? "warning"
                              : "info"
                        }
                      />
                    </td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">
                      <p>{m.reason}</p>
                      <p className="text-[11px] text-gray-400">
                        Ref: <span className="font-mono">{m.reference}</span> · {m.actorName}
                      </p>
                    </td>
                    <td className="p-3.5 text-xs text-gray-500 tabular-nums">
                      {m.previousQuantity} → {m.newQuantity} {m.unit}
                    </td>
                    <td
                      className={`p-3.5 pr-5 text-right font-bold tabular-nums ${
                        m.quantityChange >= 0 ? "text-emerald-600" : "text-red-500"
                      }`}
                    >
                      {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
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
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> movements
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
