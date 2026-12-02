"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Plus, Save } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import type { Medicine } from "@/lib/pharma-types";
import { inputClass, panelClass, primaryBtnClass, secondaryBtnClass, selectClass } from "@/components/pharma/ui-kit";

export function MedicineForm({ initial }: { initial?: Medicine }) {
  const router = useRouter();
  const { db, addMedicine, updateMedicine } = usePharma();
  const cur = db.settings.currency;

  const [name, setName] = useState(initial?.name ?? "");
  const [genericName, setGenericName] = useState(initial?.genericName ?? "");
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [category, setCategory] = useState(initial?.category ?? db.categories[0]?.name ?? "Antibiotics");
  const [dosageForm, setDosageForm] = useState(initial?.dosageForm ?? db.dosageForms[0]?.name ?? "Tablet");
  const [unit, setUnit] = useState(initial?.unit ?? db.units[0]?.name ?? "Strip (10s)");
  const [costPrice, setCostPrice] = useState(initial ? String(initial.costPrice) : "");
  const [sellingPrice, setSellingPrice] = useState(initial ? String(initial.sellingPrice) : "");
  const [reorderLevel, setReorderLevel] = useState(initial ? String(initial.reorderLevel) : "");
  const [requiresPrescription, setRequiresPrescription] = useState(initial?.requiresPrescription ?? false);
  const [manufacturer, setManufacturer] = useState(initial?.manufacturer ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");

  const [openingQty, setOpeningQty] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  function resetNewMedicineForm() {
    setName("");
    setGenericName("");
    setSku("");
    setBarcode("");
    setCategory(db.categories[0]?.name ?? "Antibiotics");
    setDosageForm(db.dosageForms[0]?.name ?? "Tablet");
    setUnit(db.units[0]?.name ?? "Strip (10s)");
    setCostPrice("");
    setSellingPrice("");
    setReorderLevel("");
    setRequiresPrescription(false);
    setManufacturer("");
    setDescription("");
    setOpeningQty("");
    setBatchNumber("");
    setExpiryDate("");
  }

  async function submitMedicine(addAnother: boolean) {
    if (submitting) return;
    setErrorMsg("");
    setSavedMsg("");

    const parsedCost = Number(costPrice);
    const parsedSell = Number(sellingPrice);
    const parsedReorder = reorderLevel.trim() === "" ? 10 : Number(reorderLevel);
    const parsedOpeningQty = openingQty.trim() === "" ? 0 : Number(openingQty);

    if (!Number.isFinite(parsedCost) || parsedCost < 0 || costPrice.trim() === "") {
      setErrorMsg("Enter a valid cost price.");
      return;
    }
    if (!Number.isFinite(parsedSell) || parsedSell < 0 || sellingPrice.trim() === "") {
      setErrorMsg("Enter a valid selling price.");
      return;
    }
    if (!initial && parsedOpeningQty > 0 && (!batchNumber.trim() || !expiryDate.trim())) {
      setErrorMsg("Enter both Batch Number and Expiry Date when adding an opening quantity.");
      return;
    }

    setSubmitting(true);
    const payload = {
      name: name.trim(),
      genericName: genericName.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      category,
      dosageForm,
      unit,
      costPrice: parsedCost,
      sellingPrice: parsedSell,
      reorderLevel: Math.max(0, Math.floor(parsedReorder)),
      requiresPrescription,
      manufacturer: manufacturer.trim(),
      description: description.trim(),
    };

    try {
      if (initial) {
        await updateMedicine(initial.id, payload);
        router.push(`/dashboard/medicines/${initial.id}`);
      } else {
        const initialBatch =
          parsedOpeningQty > 0
            ? {
                batchNumber: batchNumber.trim(),
                quantity: Math.floor(parsedOpeningQty),
                expiryDate,
                supplierId: db.suppliers[0]?.id ?? "",
              }
            : undefined;
        const created = await addMedicine(payload, initialBatch);
        resetNewMedicineForm();
        if (addAnother) {
          setSavedMsg(`Saved medicine "${created.name}". Ready for the next entry.`);
          return;
        }
        router.push(`/dashboard/medicines/${created.id}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save medicine.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitMedicine(false);
  }

  return (
    <form onSubmit={handleSubmit} autoComplete="off" className={`${panelClass} p-6 flex flex-col gap-5`}>
      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-3.5 flex items-center gap-2.5 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {savedMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-3.5 flex items-center gap-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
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
          <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Auto-generated if left blank (e.g. MED-2001)" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Barcode</label>
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="e.g. 8901234000110" className={inputClass} />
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
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Cost Price ({cur}) *</label>
          <input required type="number" step="0.01" min={0} value={costPrice} onChange={(e) => setCostPrice(e.target.value)} placeholder="e.g. 10.00" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Selling Price ({cur}) *</label>
          <input required type="number" step="0.01" min={0} value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} placeholder="e.g. 18.00" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reorder Alert Level</label>
          <input type="number" min={0} value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} placeholder="e.g. 15" className={inputClass} />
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
              <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="e.g. BAT-001" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Opening Quantity</label>
              <input type="number" min={0} value={openingQty} onChange={(e) => setOpeningQty(e.target.value)} placeholder="e.g. 30" className={inputClass} />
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
          placeholder="Optional storage instructions or clinical notes..."
          className="w-full p-3 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl text-gray-800 dark:text-slate-200 focus:outline-none focus:border-indigo-400"
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link href="/dashboard/medicines" className={secondaryBtnClass}>Cancel</Link>
        {!initial && (
          <button
            type="button"
            disabled={submitting || !name.trim() || !genericName.trim() || costPrice === "" || sellingPrice === ""}
            onClick={() => void submitMedicine(true)}
            className={secondaryBtnClass}
          >
            <Plus className="h-4 w-4" /> Save &amp; Add Another
          </button>
        )}
        <button type="submit" disabled={submitting} className={primaryBtnClass}>
          <Save className="h-4 w-4" /> {submitting ? "Saving..." : initial ? "Save Changes" : "Create Medicine"}
        </button>
      </div>
    </form>
  );
}
