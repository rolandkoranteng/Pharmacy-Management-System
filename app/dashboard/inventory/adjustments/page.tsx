"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { InventoryTabs, type InventoryTabCounts } from "@/components/pharma/inventory-tabs";
import {
  NoExpiryField,
  NumberInput,
  PageHeader,
  SearchField,
  StatCard,
  formatDateShort,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type AdjustableBatch = {
  id: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string;
};

type AdjustableMedicine = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  /** The product does not expire: new batches get no expiry date. */
  noExpiry: boolean;
  batches: AdjustableBatch[];
};

type AdjustmentRow = {
  id: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  unit: string;
  batchId: string;
  batchNumber: string;
  quantityChange: number;
  previousQuantity: number;
  newQuantity: number;
  reference: string;
  reason: string;
  actorName: string;
  date: string;
};

type AdjustmentsPayload = {
  medicines: AdjustableMedicine[];
  adjustments: AdjustmentRow[];
  summary: {
    totalAdjustments: number;
    unitsAdded: number;
    unitsDeducted: number;
    netDelta: number;
  };
  tabCounts: InventoryTabCounts;
};

export default function StockAdjustmentsPage() {
  const { currentUser, hydrated, refreshFromBackend } = usePharma();
  const canAdjust = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<AdjustmentsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const [medicineId, setMedicineId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [mode, setMode] = useState<"add" | "remove">("remove");
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState("Physical stock count correction");
  const [newBatchNumber, setNewBatchNumber] = useState("");
  const [newBatchExpiry, setNewBatchExpiry] = useState("");

  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState<"all" | "increase" | "decrease">("all");

  const loadAdjustments = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, direction };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      let nextData: AdjustmentsPayload | null = null;
      if (api) {
        const res = await api.inventory.getAdjustmentsData(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        nextData = res.data;
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/inventory/adjustments?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load stock adjustments from SQLite.");
          return;
        }
        nextData = json.data;
      }

      if (nextData) {
        setPayload(nextData);
        setMedicineId((prev) => {
          if (prev && nextData!.medicines.some((m) => m.id === prev)) return prev;
          return nextData!.medicines[0]?.id ?? "";
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load stock adjustments.");
    } finally {
      setLoading(false);
    }
  }, [search, direction]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadAdjustments();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadAdjustments]);

  const medicines = payload?.medicines ?? [];
  const selectedMed = useMemo(
    () => medicines.find((m) => m.id === medicineId) ?? medicines[0] ?? null,
    [medicines, medicineId]
  );
  const batches = selectedMed?.batches ?? [];
  const NEW_BATCH = "__new__";
  // A medicine with no batches can only receive stock as a new batch.
  const isNewBatch = batchId === NEW_BATCH || batches.length === 0;
  const activeBatch = useMemo(
    () => (isNewBatch ? null : batches.find((b) => b.id === batchId) ?? batches[0] ?? null),
    [batches, batchId, isNewBatch]
  );
  const effectiveMode = isNewBatch ? "add" : mode;

  const delta = effectiveMode === "add" ? qty : -qty;
  const projectedQty = activeBatch ? activeBatch.quantity + delta : isNewBatch ? delta : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canAdjust || !selectedMed || (!activeBatch && !isNewBatch) || qty <= 0 || submitting) return;
    setErrorMsg("");
    setSavedMsg("");
    if (isNewBatch && !selectedMed.noExpiry && !newBatchExpiry) {
      setErrorMsg(
        `Enter the expiry date of the new ${selectedMed.name} stock. If this product does not expire, mark it as "does not expire" on the medicine first.`
      );
      return;
    }
    setSubmitting(true);
    try {
      const body = activeBatch
        ? { medicineId: selectedMed.id, batchId: activeBatch.id, delta, reason: reason.trim() }
        : {
            medicineId: selectedMed.id,
            newBatch: { batchNumber: newBatchNumber.trim(), expiryDate: selectedMed.noExpiry ? "" : newBatchExpiry },
            delta,
            reason: reason.trim(),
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
        if (!json.ok) throw new Error(json.error || "Failed to apply stock adjustment.");
      }

      setSavedMsg(
        activeBatch
          ? `Adjusted ${selectedMed.name} (${activeBatch.batchNumber}) by ${delta > 0 ? `+${delta}` : delta} ${selectedMed.unit}.`
          : `Added a new batch of ${delta} ${selectedMed.unit} for ${selectedMed.name}.`
      );
      if (!activeBatch) {
        setNewBatchNumber("");
        setNewBatchExpiry("");
        setBatchId("");
      }
      await Promise.all([loadAdjustments(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to apply stock adjustment.");
    } finally {
      setSubmitting(false);
    }
  }

  const adjustments = payload?.adjustments ?? [];
  const summary = payload?.summary;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<SlidersHorizontal className="h-5 w-5" />}
        title="Stock Adjustments"
        description="Correct physical counts, record damaged packs, or write off expired stock in SQLite."
        actions={
          <button type="button" onClick={() => void loadAdjustments()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <InventoryTabs activeHref="/dashboard/inventory/adjustments" counts={payload?.tabCounts} />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {savedMsg && (
        <div className="mb-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <p className="text-sm font-medium text-gray-800 dark:text-slate-200">{savedMsg}</p>
        </div>
      )}

      {/* Adjustment KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<SlidersHorizontal className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Adjustments"
          value={(summary?.totalAdjustments ?? 0).toLocaleString()}
          sub="Logged audit movements"
        />
        <StatCard
          icon={<ArrowUpRight className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Units Added"
          value={`+${(summary?.unitsAdded ?? 0).toLocaleString()}`}
          sub="Count corrections & restocks"
        />
        <StatCard
          icon={<ArrowDownRight className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Units Deducted"
          value={`-${(summary?.unitsDeducted ?? 0).toLocaleString()}`}
          sub="Damage & expiry write-offs"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Net Unit Delta"
          value={
            (summary?.netDelta ?? 0) > 0
              ? `+${summary!.netDelta.toLocaleString()}`
              : (summary?.netDelta ?? 0).toLocaleString()
          }
          sub="Across all adjusted batches"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className={`${panelClass} p-5 flex flex-col gap-3.5 h-fit`}>
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Record Adjustment</h2>

          {!canAdjust && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              View-only mode: Pharmacist or Admin access is required to adjust batch stock.
            </p>
          )}

          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Medicine</label>
            <select
              value={selectedMed?.id ?? ""}
              onChange={(e) => {
                setMedicineId(e.target.value);
                setBatchId("");
              }}
              disabled={!canAdjust || medicines.length === 0}
              className={`${selectClass} w-full`}
            >
              {medicines.length === 0 ? (
                <option value="">No medicines available</option>
              ) : (
                medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.sku})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Batch</label>
            <select
              value={isNewBatch ? NEW_BATCH : activeBatch?.id ?? ""}
              onChange={(e) => setBatchId(e.target.value)}
              disabled={!canAdjust || !selectedMed}
              className={`${selectClass} w-full`}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchNumber} ({b.quantity} units · {b.expiryDate ? `exp ${b.expiryDate}` : "no expiry"})
                </option>
              ))}
              <option value={NEW_BATCH}>+ New batch (add stock)</option>
            </select>
          </div>

          {isNewBatch && selectedMed && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Batch number (optional)</label>
                <input
                  value={newBatchNumber}
                  onChange={(e) => setNewBatchNumber(e.target.value)}
                  placeholder="Blank = auto-generate"
                  disabled={!canAdjust}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                  Expiry date{selectedMed.noExpiry ? "" : " *"}
                </label>
                {selectedMed.noExpiry ? (
                  <NoExpiryField />
                ) : (
                  <input
                    type="date"
                    value={newBatchExpiry}
                    onChange={(e) => setNewBatchExpiry(e.target.value)}
                    required
                    disabled={!canAdjust}
                    className={inputClass}
                  />
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Type</label>
              <select
                value={effectiveMode}
                onChange={(e) => setMode(e.target.value as "add" | "remove")}
                disabled={!canAdjust || isNewBatch}
                className={`${selectClass} w-full`}
              >
                <option value="remove">Deduct (-)</option>
                <option value="add">Increase (+)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Quantity</label>
              <NumberInput
                min={1}
                integer
                emptyValue={1}
                value={qty}
                onValueChange={setQty}
                disabled={!canAdjust}
                className={inputClass}
              />
            </div>
          </div>

          {(activeBatch || (isNewBatch && selectedMed)) && (
            <div className="rounded-lg bg-gray-50 dark:bg-[#0b1120] border border-black/5 dark:border-white/5 px-3 py-2 text-xs flex items-center justify-between">
              <span className="text-gray-500 dark:text-slate-400">Batch count preview</span>
              <span className={`font-semibold tabular-nums ${projectedQty < 0 ? "text-red-500" : "text-gray-900 dark:text-slate-100"}`}>
                {activeBatch ? activeBatch.quantity : 0} → {projectedQty} {selectedMed?.unit}
              </span>
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reason</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              disabled={!canAdjust}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={!canAdjust || !selectedMed || (!activeBatch && !isNewBatch) || projectedQty < 0 || submitting}
            className={primaryBtnClass}
          >
            {submitting ? "Applying..." : "Apply Adjustment"}
          </button>
        </form>

        <div className={`${panelClass} lg:col-span-2 overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Adjustment History</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search medicine, batch, reason..."
                className="sm:w-56"
              />
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as "all" | "increase" | "decrease")}
                className={selectClass}
              >
                <option value="all">All Changes</option>
                <option value="increase">Increases (+)</option>
                <option value="decrease">Deductions (-)</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-black/5 dark:divide-white/5">
            {loading && !payload ? (
              <div className="p-8 text-center text-sm text-gray-400">Loading adjustment history from SQLite...</div>
            ) : adjustments.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-400">No stock adjustments match your filters.</div>
            ) : (
              adjustments.map((adj) => (
                <div key={adj.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/dashboard/medicines/${adj.medicineId}`}
                        className="text-sm font-semibold text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                      >
                        {adj.medicineName}
                      </Link>
                      <span className="font-mono text-[11px] text-gray-400">{adj.reference}</span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                      Batch <span className="font-mono">{adj.batchNumber}</span> · {adj.previousQuantity} → {adj.newQuantity} ·{" "}
                      {adj.reason} · {adj.actorName} · {formatDateShort(adj.date)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      adj.quantityChange >= 0 ? "text-emerald-600" : "text-red-500"
                    }`}
                  >
                    {adj.quantityChange >= 0 ? `+${adj.quantityChange}` : adj.quantityChange}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
