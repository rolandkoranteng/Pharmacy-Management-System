"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import type { Medicine } from "@/lib/pharma-types";
import { inputClass, panelClass, primaryBtnClass, secondaryBtnClass, selectClass } from "@/components/pharma/ui-kit";

export function MedicineForm({ initial }: { initial?: Medicine }) {
  const router = useRouter();
  const { db, addMedicine, updateMedicine } = usePharma();
  const cur = db.settings.currency;

  const [name, setName] = useState(initial?.name ?? "");
  const [genericName, setGenericName] = useState(initial?.genericName ?? "");
  const [sku, setSku] = useState(initial?.sku ?? `MED-${1011 + db.medicines.length}`);
  const [barcode, setBarcode] = useState(initial?.barcode ?? `8901234000${110 + db.medicines.length}`);
  const [category, setCategory] = useState(initial?.category ?? db.categories[0]?.name ?? "Antibiotics");
  const [dosageForm, setDosageForm] = useState(initial?.dosageForm ?? db.dosageForms[0]?.name ?? "Tablet");
  const [unit, setUnit] = useState(initial?.unit ?? db.units[0]?.name ?? "Strip (10s)");
  const [costPrice, setCostPrice] = useState(initial?.costPrice ?? 10);
  const [sellingPrice, setSellingPrice] = useState(initial?.sellingPrice ?? 18);
  const [reorderLevel, setReorderLevel] = useState(initial?.reorderLevel ?? 20);
  const [requiresPrescription, setRequiresPrescription] = useState(initial?.requiresPrescription ?? false);
  const [manufacturer, setManufacturer] = useState(initial?.manufacturer ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");

  const [openingQty, setOpeningQty] = useState(30);
  const [batchNumber, setBatchNumber] = useState(`BAT-${Date.now().toString().slice(-4)}`);
  const [expiryDate, setExpiryDate] = useState("2027-12-31");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      name,
      genericName,
      sku,
      barcode,
      category,
      dosageForm,
      unit,
      costPrice: Number(costPrice),
      sellingPrice: Number(sellingPrice),
      reorderLevel: Number(reorderLevel),
      requiresPrescription,
      manufacturer,
      description,
    };

    if (initial) {
      await updateMedicine(initial.id, payload);
      router.push(`/dashboard/medicines/${initial.id}`);
    } else {
      const created = await addMedicine(payload, {
        batchNumber,
        quantity: Number(openingQty),
        expiryDate,
        supplierId: db.suppliers[0]?.id ?? "sup-1",
      });
      router.push(`/dashboard/medicines/${created.id}`);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${panelClass} p-6 flex flex-col gap-5`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Brand / Product Name *</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ciprofloxacin 500mg" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Generic Name *</label>
          <input required value={genericName} onChange={(e) => setGenericName(e.target.value)} placeholder="e.g. Ciprofloxacin HCl" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">SKU</label>
          <input required value={sku} onChange={(e) => setSku(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Barcode</label>
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${selectClass} w-full`}>
            {db.categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Dosage Form</label>
          <select value={dosageForm} onChange={(e) => setDosageForm(e.target.value)} className={`${selectClass} w-full`}>
            {db.dosageForms.map((d) => (
              <option key={d.id} value={d.name}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Unit of Measurement</label>
          <select value={unit} onChange={(e) => setUnit(e.target.value)} className={`${selectClass} w-full`}>
            {db.units.map((u) => (
              <option key={u.id} value={u.name}>{u.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Manufacturer</label>
          <input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} placeholder="e.g. Kinapharma Ltd" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Cost Price ({cur})</label>
          <input type="number" step="0.01" min={0} value={costPrice} onChange={(e) => setCostPrice(Number(e.target.value))} className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Selling Price ({cur})</label>
          <input type="number" step="0.01" min={0} value={sellingPrice} onChange={(e) => setSellingPrice(Number(e.target.value))} className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reorder Alert Level</label>
          <input type="number" min={1} value={reorderLevel} onChange={(e) => setReorderLevel(Number(e.target.value))} className={inputClass} />
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={requiresPrescription} onChange={(e) => setRequiresPrescription(e.target.checked)} className="accent-indigo-600 w-4 h-4" />
            Prescription required (Rx)
          </label>
        </div>
      </div>

      {!initial && (
        <div className="pt-4 border-t-[0.5px] border-black/10 dark:border-white/10">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100 mb-3">Initial Stock Batch (Optional)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Batch Number</label>
              <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Opening Quantity</label>
              <input type="number" min={0} value={openingQty} onChange={(e) => setOpeningQty(Number(e.target.value))} className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Expiry Date</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={inputClass} />
            </div>
          </div>
        </div>
      )}

      <div>
        <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Clinical Notes / Description</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full p-3 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl text-gray-800 dark:text-slate-200 focus:outline-none focus:border-indigo-400"
        />
      </div>

      <div className="flex items-center justify-end gap-3">
        <Link href="/dashboard/medicines" className={secondaryBtnClass}>Cancel</Link>
        <button type="submit" className={primaryBtnClass}>
          <Save className="h-4 w-4" /> {initial ? "Save Changes" : "Create Medicine"}
        </button>
      </div>
    </form>
  );
}
