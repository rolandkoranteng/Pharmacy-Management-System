"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Pencil, Pill } from "lucide-react";
import { getExpiryStatus, usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  formatExpiry,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/pharma/ui-kit";
import { formatStock } from "@/lib/sell-units";

export default function MedicineDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { db, getMedicineBatches, getMedicineStock } = usePharma();
  const cur = db.settings.currency;

  const med = db.medicines.find((m) => m.id === id);
  if (!med) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">Medicine not found.</p>
        <Link href="/dashboard/medicines" className={secondaryBtnClass}>Back to Medicines</Link>
      </div>
    );
  }

  const batches = getMedicineBatches(med.id);
  const totalStock = getMedicineStock(med.id);
  const movements = db.movements.filter((m) => m.medicineId === med.id);

  return (
    <div className="max-w-[1200px] mx-auto">
      <PageHeader
        icon={
          med.imageUrl ? (
            <img src={med.imageUrl} alt={med.name} className="h-9 w-9 rounded-lg object-cover" />
          ) : (
            <Pill className="h-5 w-5" />
          )
        }
        title={med.name}
        description={`${med.genericName} · ${med.sku} · ${med.manufacturer}`}
        actions={
          <>
            <Link href="/dashboard/medicines" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Medicines
            </Link>
            <Link href={`/dashboard/medicines/${med.id}/edit`} className={primaryBtnClass}>
              <Pencil className="h-4 w-4" /> Edit Medicine
            </Link>
          </>
        }
      />

      {med.imageUrl && (
        <div className={`${panelClass} p-4 mb-6 flex flex-wrap items-center gap-4`}>
          <img
            src={med.imageUrl}
            alt={med.name}
            className="h-24 w-24 rounded-xl object-cover border-[0.5px] border-black/10 dark:border-white/10 shrink-0"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Product Image</p>
            <p className="text-sm font-medium text-gray-800 dark:text-slate-200 mt-0.5">{med.name}</p>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
              {med.dosageForm} · {med.unit}
              {med.description ? ` · ${med.description}` : ""}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Available Stock</p>
          <p className="text-xl font-bold text-gray-900 dark:text-slate-100 mt-1">{formatStock(totalStock, med)}</p>
          {(med.sellUnits?.length ?? 0) > 0 && (
            <p className="text-[11px] text-gray-400 mt-0.5">
              {totalStock} {med.unit} in total
            </p>
          )}
        </div>
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Cost / Selling Price per {med.unit}</p>
          <p className="text-xl font-bold text-gray-900 dark:text-slate-100 mt-1">
            {formatMoney(med.costPrice, cur)} / {formatMoney(med.sellingPrice, cur)}
          </p>
          {[...(med.sellUnits ?? [])]
            .sort((a, b) => a.baseQuantity - b.baseQuantity)
            .map((u) => (
              <p key={u.id} className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                {u.name} ({u.baseQuantity} {med.unit}): {formatMoney(u.sellingPrice, cur)}
              </p>
            ))}
        </div>
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Category & Form</p>
          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100 mt-1.5">
            {med.category} · {med.dosageForm}
          </p>
        </div>
        <div className={`${panelClass} p-4`}>
          <p className="text-xs text-gray-400">Dispensing Rule</p>
          <div className="mt-1.5">
            <StatusBadge
              label={med.requiresPrescription ? "Prescription Required" : "Over-the-Counter (OTC)"}
              tone={med.requiresPrescription ? "info" : "success"}
            />
          </div>
          {med.noExpiry && (
            <div className="mt-1.5">
              <StatusBadge label="No expiry (does not expire)" tone="neutral" />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`${panelClass} overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex justify-between items-center">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Stock Batches</h2>
            <Link href="/dashboard/inventory/adjustments" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              Adjust stock
            </Link>
          </div>
          <div className="divide-y divide-black/5 dark:divide-white/5">
            {batches.map((b) => {
              const expStatus = getExpiryStatus(b.expiryDate, db.settings.expiryAlertDays);
              return (
                <div key={b.id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs font-bold text-gray-900 dark:text-slate-100">{b.batchNumber}</p>
                    <p className="text-xs text-gray-400">
                      {b.expiryDate ? `Exp ${formatExpiry(b.expiryDate)}` : "No expiry"} · Qty {formatStock(b.quantity, med)}
                    </p>
                  </div>
                  <StatusBadge
                    label={!b.expiryDate ? "No expiry" : expStatus === "expired" ? "Expired" : expStatus === "expiring" ? "Expiring soon" : "Healthy"}
                    tone={expStatus === "expired" ? "danger" : expStatus === "expiring" ? "warning" : "success"}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className={`${panelClass} overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Recent Stock Movements</h2>
          </div>
          <div className="divide-y divide-black/5 dark:divide-white/5">
            {movements.length === 0 ? (
              <p className="p-6 text-xs text-gray-400 text-center">No movements logged yet.</p>
            ) : (
              movements.slice(0, 8).map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-gray-800 dark:text-slate-200">{m.reason}</p>
                    <p className="text-gray-400">Batch {m.batchNumber} · {formatDateShort(m.date)}</p>
                  </div>
                  <span className={`font-bold ${m.quantityChange >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                    {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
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
