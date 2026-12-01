"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Package,
  RefreshCw,
  Trash2,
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
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type ExpiringBatchRow = {
  id: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  category: string;
  unit: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
  daysRemaining: number;
  status: "expired" | "expiring";
  costValueAtRisk: number;
  supplierName: string;
};

type ExpiringPayload = {
  items: ExpiringBatchRow[];
  expiryAlertDays: number;
  summary: {
    totalFlagged: number;
    expiredCount: number;
    expiringCount: number;
    unitsAtRisk: number;
    costValueAtRisk: number;
  };
  tabCounts: InventoryTabCounts;
  currency: string;
};

export default function ExpiredMedicinesPage() {
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canWriteOff = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<ExpiringPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [writingOffId, setWritingOffId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [doneMsg, setDoneMsg] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "expired" | "expiring">("all");

  const loadExpiring = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, status: statusFilter };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.inventory.getExpiringOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/inventory/expired?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load expiry alerts from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load expiring batches.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadExpiring();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadExpiring]);

  async function handleWriteOff(batch: ExpiringBatchRow) {
    if (!canWriteOff || writingOffId) return;
    setErrorMsg("");
    setDoneMsg("");
    setWritingOffId(batch.id);
    try {
      const body = {
        medicineId: batch.medicineId,
        batchId: batch.id,
        delta: -batch.quantity,
        reason: "Expired batch write-off",
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.inventory.adjustStock(body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/inventory/adjustments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to write off expired batch.");
      }

      setDoneMsg(`Wrote off ${batch.quantity} ${batch.unit} from expired batch ${batch.batchNumber} (${batch.medicineName}).`);
      await Promise.all([loadExpiring(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to write off expired batch.");
    } finally {
      setWritingOffId(null);
    }
  }

  const items = payload?.items ?? [];
  const summary = payload?.summary;
  const alertDays = payload?.expiryAlertDays ?? db.settings.expiryAlertDays;
  const cur = payload?.currency ?? db.settings.currency;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<AlertTriangle className="h-5 w-5" />}
        title="Expired & Expiring Medicines"
        description={`SQLite batches already expired or expiring within ${alertDays} days.`}
        actions={
          <button type="button" onClick={() => void loadExpiring()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <InventoryTabs activeHref="/dashboard/inventory/expired" counts={payload?.tabCounts} />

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

      {/* Expiry KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Expired Lots"
          value={(summary?.expiredCount ?? 0).toLocaleString()}
          sub="Blocked from FEFO POS checkout"
        />
        <StatCard
          icon={<CalendarClock className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Expiring Soon"
          value={(summary?.expiringCount ?? 0).toLocaleString()}
          sub={`Within ${alertDays} days`}
        />
        <StatCard
          icon={<Package className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Units At Risk"
          value={(summary?.unitsAtRisk ?? 0).toLocaleString()}
          sub={`Across ${summary?.totalFlagged ?? 0} flagged batches`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Cost Value At Risk"
          value={formatMoney(summary?.costValueAtRisk ?? 0, cur)}
          sub="Purchase cost of flagged lots"
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row gap-3 justify-between">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Search medicine, batch number, SKU, or supplier..."
            className="sm:w-80"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "expired" | "expiring")}
            className={selectClass}
          >
            <option value="all">All Flagged Lots</option>
            <option value="expired">Expired Only</option>
            <option value="expiring">Expiring Soon Only</option>
          </select>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/5">
          {loading && !payload ? (
            <p className="p-8 text-sm text-gray-400 text-center">Loading expiry alerts from SQLite...</p>
          ) : items.length === 0 ? (
            <p className="p-8 text-sm text-gray-400 text-center">
              No expired or near-expiry batches with stock on hand.
            </p>
          ) : (
            items.map((batch) => (
              <div key={batch.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/dashboard/medicines/${batch.medicineId}`}
                      className="font-semibold text-sm text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                    >
                      {batch.medicineName}
                    </Link>
                    <span className="font-mono text-xs text-gray-400">{batch.sku}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                    Batch <span className="font-mono font-semibold">{batch.batchNumber}</span> · {batch.quantity}{" "}
                    {batch.unit} · Exp {formatDateShort(batch.expiryDate)} (
                    {batch.daysRemaining <= 0
                      ? `${Math.abs(batch.daysRemaining)}d overdue`
                      : `${batch.daysRemaining}d left`}
                    ) · Cost at risk: {formatMoney(batch.costValueAtRisk, cur)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge
                    label={batch.status === "expired" ? "Expired" : "Expiring Soon"}
                    tone={batch.status === "expired" ? "danger" : "warning"}
                  />
                  {batch.status === "expired" && canWriteOff && (
                    <button
                      type="button"
                      disabled={writingOffId === batch.id}
                      onClick={() => void handleWriteOff(batch)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-500/10 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {writingOffId === batch.id ? "Writing off..." : "Write off"}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
