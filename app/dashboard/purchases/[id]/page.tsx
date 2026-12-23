"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, PackageCheck, RefreshCw, Truck } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  formatMoney,
  inputClass,
  NoExpiryField,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/pharma/ui-kit";

type PurchaseDetail = {
  id: string;
  poNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  status: "Ordered" | "Partial" | "Received";
  totalCost: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: "Paid" | "Pending" | "Partial";
  items: Array<{
    medicineId: string;
    medicineName: string;
    unitName?: string;
    unitSize?: number;
    orderedQty: number;
    receivedQty: number;
    unitCost: number;
    batchNumber?: string;
    expiryDate?: string;
    /** The product does not expire: received stock gets no expiry date. */
    noExpiry?: boolean;
  }>;
};

export default function PurchaseDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canReceive = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";
  const cur = db.settings.currency;

  const [po, setPo] = useState<PurchaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [receiving, setReceiving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [doneMsg, setDoneMsg] = useState("");
  const [batchMap, setBatchMap] = useState<Record<string, { batchNumber: string; expiryDate: string }>>({});

  const loadPurchase = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.purchases.getById(id);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPo(res.data);
      } else {
        const res = await fetch(`/api/purchases/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Purchase order not found.");
          return;
        }
        setPo(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load purchase order.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadPurchase();
  }, [hydrated, currentUser, loadPurchase]);

  async function handleReceiveAll() {
    if (!po || !canReceive || receiving) return;
    setErrorMsg("");
    setDoneMsg("");
    // The expiry date is mandatory, except for products marked "does not expire".
    const missingExpiry = po.items.filter(
      (i) => i.receivedQty < i.orderedQty && !i.noExpiry && !batchMap[i.medicineId]?.expiryDate
    );
    if (missingExpiry.length > 0) {
      setErrorMsg(`Enter the expiry date for: ${missingExpiry.map((i) => i.medicineName).join(", ")}.`);
      return;
    }
    setReceiving(true);
    try {
      const receivedItems = po.items
        .filter((i) => i.receivedQty < i.orderedQty)
        .map((i, idx) => ({
          medicineId: i.medicineId,
          qty: i.orderedQty - i.receivedQty,
          batchNumber: batchMap[i.medicineId]?.batchNumber?.trim() || `BAT-${po.poNumber.slice(-4)}-${idx + 1}`,
          expiryDate: i.noExpiry ? "" : batchMap[i.medicineId]?.expiryDate ?? "",
        }));

      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.purchases.receiveStock({ purchaseId: po.id, receivedItems });
        if (!res.ok) throw new Error(res.error);
        setPo(res.data);
      } else {
        const res = await fetch(`/api/purchases/${po.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ receivedItems }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to receive stock.");
        setPo(json.data);
      }

      setDoneMsg(`Stock received for ${po.poNumber} and added to FEFO inventory batches.`);
      await refreshFromBackend();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to receive stock.");
    } finally {
      setReceiving(false);
    }
  }

  if (loading && !po) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center text-sm text-gray-400">
        Loading purchase order from SQLite...
      </div>
    );
  }

  if (!po) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">{errorMsg || "Purchase order not found."}</p>
        <Link href="/dashboard/purchases" className={secondaryBtnClass}>Back to Purchases</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<Truck className="h-5 w-5" />}
        title={`Purchase ${po.poNumber}`}
        description={`${po.supplierName} · Ordered ${formatDateShort(po.date)}`}
        actions={
          <>
            <button type="button" onClick={() => void loadPurchase()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/purchases" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Purchases
            </Link>
            {po.status !== "Received" && canReceive && (
              <button type="button" onClick={() => void handleReceiveAll()} disabled={receiving} className={primaryBtnClass}>
                <PackageCheck className="h-4 w-4" /> {receiving ? "Receiving..." : "Receive Stock into Inventory"}
              </button>
            )}
          </>
        }
      />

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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Delivery Status</p>
          <div className="mt-1.5">
            <StatusBadge
              label={po.status}
              tone={po.status === "Received" ? "success" : po.status === "Partial" ? "warning" : "info"}
            />
          </div>
        </div>
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Payment Status</p>
          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100 mt-1.5">
            {po.paymentStatus} ({formatMoney(po.paidAmount, cur)} / {formatMoney(po.totalCost, cur)})
          </p>
        </div>
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Order Value</p>
          <p className="text-xl font-bold text-gray-900 dark:text-slate-100 mt-1">{formatMoney(po.totalCost, cur)}</p>
        </div>
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Line Items & Batch Receiving</h2>
        </div>
        <div className="divide-y divide-black/5 dark:divide-white/5">
          {po.items.map((item, idx) => {
            const pending = item.orderedQty - item.receivedQty;
            return (
              <div key={item.medicineId} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                <div className="md:col-span-5">
                  <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{item.medicineName}</p>
                  <p className="text-xs text-gray-500">
                    Ordered {item.orderedQty}
                    {item.unitName ? ` ${item.unitName}` : ""} · Received {item.receivedQty} · Cost{" "}
                    {formatMoney(item.unitCost, cur)}
                    {item.unitName ? ` / ${item.unitName}` : ""}
                    {item.unitSize && item.unitSize > 1 ? ` (${item.unitSize} per ${item.unitName})` : ""}
                  </p>
                </div>
                {pending > 0 ? (
                  <>
                    <div className="md:col-span-3">
                      <input
                        placeholder={`BAT-${po.poNumber.slice(-4)}-${idx + 1}`}
                        value={batchMap[item.medicineId]?.batchNumber ?? ""}
                        onChange={(e) =>
                          setBatchMap((prev) => ({
                            ...prev,
                            [item.medicineId]: {
                              batchNumber: e.target.value,
                              expiryDate: prev[item.medicineId]?.expiryDate ?? "",
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-3">
                      {item.noExpiry ? (
                        <NoExpiryField />
                      ) : (
                      <input
                        type="date"
                        required
                        aria-label="Expiry date"
                        value={batchMap[item.medicineId]?.expiryDate ?? ""}
                        onChange={(e) =>
                          setBatchMap((prev) => ({
                            ...prev,
                            [item.medicineId]: {
                              batchNumber: prev[item.medicineId]?.batchNumber ?? "",
                              expiryDate: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                      )}
                    </div>
                    <div className="md:col-span-1 text-right text-xs font-semibold text-amber-600">
                      +{pending}
                      {item.unitName ? ` ${item.unitName}` : ""}
                    </div>
                  </>
                ) : (
                  <div className="md:col-span-7 flex items-center justify-between text-xs text-gray-500">
                    <span>Batch {item.batchNumber} · {item.expiryDate ? `Exp ${item.expiryDate}` : "No expiry"}</span>
                    <StatusBadge label="Received" tone="success" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
