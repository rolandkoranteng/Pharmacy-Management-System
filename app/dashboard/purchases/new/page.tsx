"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Plus, RefreshCw, Trash2, Truck } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  NumberInput,
  PageHeader,
  TabLinks,
  formatMoney,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type FormSupplier = {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  paymentTerms: string;
};

type FormMedicine = {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  /** Cost per base unit. */
  costPrice: number;
  sellUnits?: Array<{ id: string; name: string; baseQuantity: number }>;
  reorderLevel: number;
  currentStock: number;
};

type FormDataPayload = {
  suppliers: FormSupplier[];
  medicines: FormMedicine[];
  paymentMethods: string[];
  purchasesCount: number;
  currency: string;
};

/** sellUnitId null = ordered in the medicine's base unit; otherwise in one of its packs (e.g. Box). */
type OrderLine = {
  medicineId: string;
  sellUnitId: string | null;
  orderedQty: number;
  /** Cost of one ordered unit (e.g. one box). */
  unitCost: number;
};

function packSize(med: FormMedicine | undefined, sellUnitId: string | null): number {
  return med?.sellUnits?.find((u) => u.id === sellUnitId)?.baseQuantity ?? 1;
}

function defaultCost(med: FormMedicine | undefined, sellUnitId: string | null): number {
  return Number(((med?.costPrice ?? 0) * packSize(med, sellUnitId)).toFixed(2));
}

export default function NewPurchasePage() {
  const router = useRouter();
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canCreate = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [formData, setFormData] = useState<FormDataPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [supplierId, setSupplierId] = useState("");
  const [items, setItems] = useState<OrderLine[]>([]);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");

  const loadFormData = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      let nextData: FormDataPayload | null = null;
      if (api) {
        const res = await api.purchases.getFormData();
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        nextData = res.data;
      } else {
        const res = await fetch("/api/purchases/new", { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load suppliers and medicines from SQLite.");
          return;
        }
        nextData = json.data;
      }

      if (nextData) {
        setFormData(nextData);
        setSupplierId((prev) =>
          prev && nextData!.suppliers.some((s) => s.id === prev)
            ? prev
            : (nextData!.suppliers[0]?.id ?? "")
        );
        setPaymentMethod((prev) =>
          prev && nextData!.paymentMethods.includes(prev)
            ? prev
            : (nextData!.paymentMethods[0] ?? "Bank Transfer")
        );
        setItems((prev) => {
          if (prev.length > 0) return prev;
          const firstMed = nextData!.medicines[0];
          return firstMed ? [{ medicineId: firstMed.id, sellUnitId: null, orderedQty: 20, unitCost: firstMed.costPrice }] : [];
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load purchase form data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadFormData();
  }, [hydrated, currentUser, loadFormData]);

  const suppliers = formData?.suppliers ?? [];
  const medicines = formData?.medicines ?? [];
  const paymentMethods = formData?.paymentMethods ?? ["Bank Transfer", "Cash", "Mobile Money"];
  const cur = formData?.currency ?? db.settings.currency;
  const purchasesCount = formData?.purchasesCount ?? 0;

  const totalCost = items.reduce((s, i) => s + i.orderedQty * i.unitCost, 0);
  const balanceDue = Math.max(0, totalCost - paidAmount);

  function addLine() {
    const unusedMed = medicines.find((m) => !items.some((i) => i.medicineId === m.id)) ?? medicines[0];
    if (!unusedMed) return;
    setItems((prev) => [...prev, { medicineId: unusedMed.id, sellUnitId: null, orderedQty: 10, unitCost: unusedMed.costPrice }]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreate || !supplierId || items.length === 0 || submitting) return;
    setErrorMsg("");
    if (paidAmount > totalCost) {
      setErrorMsg(`Deposit (${formatMoney(paidAmount, cur)}) cannot exceed order total (${formatMoney(totalCost, cur)}).`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        supplierId,
        items,
        paidAmount,
        paymentMethod,
      };
      let createdPo: { id: string };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.purchases.create(payload);
        if (!res.ok) throw new Error(res.error);
        createdPo = res.data;
      } else {
        const res = await fetch("/api/purchases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to create purchase order.");
        createdPo = json.data;
      }

      await refreshFromBackend();
      setPaidAmount(0);
      setItems(
        medicines[0] ? [{ medicineId: medicines[0].id, sellUnitId: null, orderedQty: 10, unitCost: medicines[0].costPrice }] : []
      );
      setSubmitting(false);
      router.push(`/dashboard/purchases/${createdPo.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create purchase order.");
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<Truck className="h-5 w-5" />}
        title="New Purchase Order"
        description="Order stock replenishment from a registered SQLite wholesale supplier."
        actions={
          <>
            <button type="button" onClick={() => void loadFormData()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/purchases" className={secondaryBtnClass}>
              All Purchases
            </Link>
          </>
        }
      />

      <TabLinks
        activeHref="/dashboard/purchases/new"
        items={[
          { label: "All Purchases", href: "/dashboard/purchases", count: purchasesCount },
          { label: "New Purchase", href: "/dashboard/purchases/new" },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className={`${panelClass} p-6 flex flex-col gap-5`}>
        {!canCreate && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            View-only mode: Pharmacist or Admin access is required to create purchase orders.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-1">
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Supplier</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              disabled={!canCreate || suppliers.length === 0}
              className={`${selectClass} w-full`}
            >
              {suppliers.length === 0 ? (
                <option value="">No suppliers registered</option>
              ) : (
                suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.paymentTerms})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
              Deposit Paid ({cur})
            </label>
            <NumberInput
              min={0}
              value={paidAmount}
              onValueChange={setPaidAmount}
              placeholder="0.00"
              disabled={!canCreate}
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              disabled={!canCreate}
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
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">Order Items</h3>
            <button
              type="button"
              onClick={addLine}
              disabled={!canCreate || medicines.length === 0}
              className={secondaryBtnClass}
            >
              <Plus className="h-3.5 w-3.5" /> Add Line
            </button>
          </div>

          {loading && !formData ? (
            <p className="text-sm text-gray-400 py-6 text-center">Loading suppliers and medicines from SQLite...</p>
          ) : medicines.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center">No active medicines available to order.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {items.map((line, idx) => {
                const selectedMed = medicines.find((m) => m.id === line.medicineId);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 rounded-xl bg-gray-50 dark:bg-[#151b2b]"
                  >
                    <div className="sm:col-span-4">
                      <label className="text-[11px] text-gray-500 mb-1 block">
                        Medicine {selectedMed ? `(${selectedMed.currentStock} ${selectedMed.unit} on hand)` : ""}
                      </label>
                      <select
                        value={line.medicineId}
                        onChange={(e) => {
                          const med = medicines.find((m) => m.id === e.target.value);
                          setItems((prev) =>
                            prev.map((p, i) =>
                              i === idx
                                ? { ...p, medicineId: e.target.value, sellUnitId: null, unitCost: med?.costPrice ?? p.unitCost }
                                : p
                            )
                          );
                        }}
                        disabled={!canCreate}
                        className={`${selectClass} w-full`}
                      >
                        {medicines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.sku})
                            {m.currentStock <= m.reorderLevel ? " [Low Stock]" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[11px] text-gray-500 mb-1 block">Order in</label>
                      <select
                        value={line.sellUnitId ?? ""}
                        onChange={(e) => {
                          const nextUnitId = e.target.value || null;
                          setItems((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, sellUnitId: nextUnitId, unitCost: defaultCost(selectedMed, nextUnitId) } : p
                            )
                          );
                        }}
                        disabled={!canCreate || !selectedMed?.sellUnits?.length}
                        className={`${selectClass} w-full`}
                      >
                        <option value="">{selectedMed?.unit ?? "Unit"}</option>
                        {(selectedMed?.sellUnits ?? []).map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.baseQuantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-1">
                      <label className="text-[11px] text-gray-500 mb-1 block">Qty</label>
                      <NumberInput
                        min={1}
                        integer
                        emptyValue={1}
                        value={line.orderedQty}
                        onValueChange={(nextQty) =>
                          setItems((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, orderedQty: nextQty } : p))
                          )
                        }
                        disabled={!canCreate}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[11px] text-gray-500 mb-1 block">
                        Cost per {selectedMed?.sellUnits?.find((u) => u.id === line.sellUnitId)?.name ?? selectedMed?.unit ?? "unit"} ({cur})
                      </label>
                      <NumberInput
                        min={0}
                        value={line.unitCost}
                        onValueChange={(nextCost) =>
                          setItems((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, unitCost: nextCost } : p))
                          )
                        }
                        disabled={!canCreate}
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2 text-right">
                      <span className="text-[11px] text-gray-400 block">
                        Subtotal
                        {packSize(selectedMed, line.sellUnitId) > 1
                          ? ` · ${line.orderedQty * packSize(selectedMed, line.sellUnitId)} ${selectedMed?.unit}`
                          : ""}
                      </span>
                      <span className="text-xs font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                        {formatMoney(line.orderedQty * line.unitCost, cur)}
                      </span>
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={!canCreate || items.length <= 1}
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-gray-400 hover:text-red-500 disabled:opacity-30"
                        title="Remove line"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t-[0.5px] border-black/10 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-5 text-sm">
            <div>
              <span className="text-gray-500">Order Total: </span>
              <span className="font-bold text-gray-900 dark:text-slate-100 tabular-nums">
                {formatMoney(totalCost, cur)}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Balance Due: </span>
              <span className={`font-bold tabular-nums ${balanceDue > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600"}`}>
                {formatMoney(balanceDue, cur)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!canCreate || !supplierId || items.length === 0 || submitting}
            className={primaryBtnClass}
          >
            {submitting ? "Creating Purchase Order..." : "Create Purchase Order"}
          </button>
        </div>
      </form>
    </div>
  );
}
