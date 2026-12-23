"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Boxes, CheckCircle2, ImagePlus, Layers, Plus, Save, Scissors, Trash2, Upload } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import type { BatchEdit, Medicine } from "@/lib/pharma-types";
import { inputClass, NoExpiryField, panelClass, primaryBtnClass, secondaryBtnClass, selectClass } from "@/components/pharma/ui-kit";

const CUSTOM_SENTINEL = "__CUSTOM__";
const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_DATA_URL_LENGTH = 1_500_000;

async function readAndOptimizeMedicineImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPG, WebP, or GIF).");
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error("Selected image is too large (max 10 MB).");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image file."));
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  if (file.type === "image/svg+xml" || file.type === "image/gif") {
    if (rawDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new Error("Animated GIF/SVG is too large; please use a smaller file.");
    }
    return rawDataUrl;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Invalid image file."));
      el.src = rawDataUrl;
    });

    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return rawDataUrl;

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const webp = canvas.toDataURL("image/webp", 0.82);
    if (webp.startsWith("data:image/webp") && webp.length <= MAX_IMAGE_DATA_URL_LENGTH) {
      return webp;
    }
    const jpeg = canvas.toDataURL("image/jpeg", 0.82);
    if (jpeg.length <= MAX_IMAGE_DATA_URL_LENGTH) {
      return jpeg;
    }
  } catch {
    // Fallback to raw Data URL if canvas resizing isn't supported
  }

  if (rawDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
    throw new Error("Image is too large after compression. Please pick a smaller photo.");
  }
  return rawDataUrl;
}

function SelectOrCustomField({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ id: string; name: string }>;
  placeholder: string;
  onChange: (nextValue: string) => void;
}) {
  const isListed = options.some((o) => o.name === value);
  const [customMode, setCustomMode] = useState(!isListed && value.trim() !== "");

  function handleSelectChange(next: string) {
    if (next === CUSTOM_SENTINEL) {
      setCustomMode(true);
      if (isListed) onChange("");
      return;
    }
    setCustomMode(false);
    onChange(next);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-medium text-gray-600 dark:text-slate-400">{label}</label>
        <button
          type="button"
          onClick={() => {
            if (customMode) {
              setCustomMode(false);
              if (!isListed && options[0]) onChange(options[0].name);
            } else {
              setCustomMode(true);
              if (isListed) onChange("");
            }
          }}
          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          {customMode ? "Choose from list" : "+ Enter custom"}
        </button>
      </div>
      {customMode ? (
        <input
          required
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={inputClass}
        />
      ) : (
        <select
          value={isListed ? value : CUSTOM_SENTINEL}
          onChange={(e) => handleSelectChange(e.target.value)}
          className={`${selectClass} w-full`}
        >
          {options.map((opt) => (
            <option key={opt.id} value={opt.name}>
              {opt.name}
            </option>
          ))}
          <option value={CUSTOM_SENTINEL}>+ Enter custom value...</option>
        </select>
      )}
    </div>
  );
}

function pickPreferredOption(
  options: Array<{ name: string }>,
  preferred: string[],
  fallback: string
): string {
  for (const candidate of preferred) {
    const match = options.find((o) => o.name === candidate);
    if (match) return match.name;
  }
  return options[0]?.name ?? fallback;
}

type PackDraft = { id?: string; name: string; baseQuantity: string; sellingPrice: string };

type BatchDraft = { id?: string; batchNumber: string; expiryDate: string; quantity: string; originalQuantity?: number };

function packsFromMedicine(med?: Medicine): PackDraft[] {
  return [...(med?.sellUnits ?? [])]
    .sort((a, b) => a.baseQuantity - b.baseQuantity)
    .map((u) => ({ id: u.id, name: u.name, baseQuantity: String(u.baseQuantity), sellingPrice: String(u.sellingPrice) }));
}

/** Splits the base unit into a smaller one (e.g. Strip -> Tablet) so the medicine can be sold loose. */
function SplitUnitPanel({ med }: { med: Medicine }) {
  const router = useRouter();
  const { db, refreshFromBackend } = usePharma();
  const cur = db.settings.currency;
  const [open, setOpen] = useState(false);
  const [newUnit, setNewUnit] = useState("Tablet");
  const [perCurrentUnit, setPerCurrentUnit] = useState("");
  const [newSellingPrice, setNewSellingPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const n = Number(perCurrentUnit);
  const validN = Number.isInteger(n) && n >= 2;

  async function handleSplit() {
    setError("");
    const price = Number(newSellingPrice);
    if (!newUnit.trim()) return setError("Enter the smaller unit, e.g. Tablet.");
    if (!validN) return setError(`Enter how many ${newUnit.trim() || "pieces"} are in one ${med.unit} (at least 2).`);
    if (newSellingPrice.trim() === "" || !Number.isFinite(price) || price < 0) {
      return setError(`Enter the selling price of one ${newUnit.trim()}.`);
    }
    if (
      !window.confirm(
        `Change how ${med.name} is counted?\n\nStock, past sales, purchases and stock history will be converted from ${med.unit} to ${newUnit.trim()} ` +
          `(1 ${med.unit} = ${n} ${newUnit.trim()}). ${med.unit} stays available as a pack at ${formatMoneyPlain(med.sellingPrice, cur)}.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const body = { newUnit: newUnit.trim(), perCurrentUnit: n, newSellingPrice: price };
      if (window.pharmaAPI) {
        const res = await window.pharmaAPI.medicines.changeBaseUnit(med.id, body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/${med.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "changeBaseUnit", ...body }),
        });
        const json = await res.json();
        if (!json?.ok) throw new Error(json?.error || "Failed to change the stock unit.");
      }
      await refreshFromBackend();
      router.push(`/dashboard/medicines/${med.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change the stock unit.");
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border-[0.5px] border-black/10 dark:border-white/10 p-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-slate-100 cursor-pointer"
      >
        <Scissors className="h-4 w-4 text-indigo-500" />
        Sell {med.unit} in smaller pieces
      </button>
      <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1">
        For example, sell single tablets from a strip. Stock will then be counted in the smaller unit, and {med.unit} stays
        available as a pack.
      </p>
      {open && (
        <div className="mt-3 flex flex-col gap-3">
          {error && (
            <div className="rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Smaller unit</label>
              <input list="medicine-unit-options" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="e.g. Tablet" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                How many in one {med.unit}
              </label>
              <input type="number" min={2} step={1} onWheel={(e) => e.currentTarget.blur()} value={perCurrentUnit} onChange={(e) => setPerCurrentUnit(e.target.value)} placeholder="e.g. 10" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Price per {newUnit.trim() || "piece"} ({cur})
              </label>
              <input type="number" min={0} step="0.01" onWheel={(e) => e.currentTarget.blur()} value={newSellingPrice} onChange={(e) => setNewSellingPrice(e.target.value)} placeholder={validN ? (med.sellingPrice / n).toFixed(2) : "e.g. 0.50"} className={inputClass} />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="button" disabled={busy} onClick={() => void handleSplit()} className={secondaryBtnClass}>
              <Scissors className="h-4 w-4" /> {busy ? "Converting..." : `Split ${med.unit} into ${newUnit.trim() || "pieces"}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatMoneyPlain(value: number, cur: string) {
  return `${cur} ${value.toFixed(2)}`;
}

export function MedicineForm({ initial }: { initial?: Medicine }) {
  const router = useRouter();
  const { db, addMedicine, updateMedicine, getMedicineBatches } = usePharma();
  const cur = db.settings.currency;

  const activeCategories = db.categories.filter((c) => c.active !== false || c.name === initial?.category);
  const activeDosageForms = db.dosageForms.filter((d) => d.active !== false || d.name === initial?.dosageForm);
  const activeUnits = db.units.filter((u) => u.active !== false || u.name === initial?.unit);

  const defaultCategory = pickPreferredOption(activeCategories, ["Antibiotics", "Analgesics"], "Antibiotics");
  const defaultDosageForm = pickPreferredOption(activeDosageForms, ["Tablet", "Capsule"], "Tablet");
  const defaultUnit = pickPreferredOption(activeUnits, ["Strip", "Piece", "Strip (10s)", "Bottle"], "Strip");

  const [name, setName] = useState(initial?.name ?? "");
  const [genericName, setGenericName] = useState(initial?.genericName ?? "");
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [category, setCategory] = useState(initial?.category ?? defaultCategory);
  const [dosageForm, setDosageForm] = useState(initial?.dosageForm ?? defaultDosageForm);
  const [unit, setUnit] = useState(initial?.unit ?? defaultUnit);
  const [costPrice, setCostPrice] = useState(initial ? String(initial.costPrice) : "");
  const [sellingPrice, setSellingPrice] = useState(initial ? String(initial.sellingPrice) : "");
  const [reorderLevel, setReorderLevel] = useState(initial ? String(initial.reorderLevel) : "");
  const [requiresPrescription, setRequiresPrescription] = useState(initial?.requiresPrescription ?? false);
  const [noExpiry, setNoExpiry] = useState(initial?.noExpiry ?? false);
  // Changing the unit of a medicine that has stock would relabel the numbers without converting them.
  const unitLocked = !!initial && getMedicineBatches(initial.id).length > 0;
  const [manufacturer, setManufacturer] = useState(initial?.manufacturer ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [packs, setPacks] = useState<PackDraft[]>(() => packsFromMedicine(initial));
  const [imageBusy, setImageBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [batchRows, setBatchRows] = useState<BatchDraft[]>(() =>
    initial
      ? getMedicineBatches(initial.id).map((b) => ({
          id: b.id,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate,
          quantity: String(b.quantity),
          originalQuantity: b.quantity,
        }))
      : []
  );
  const [stockReason, setStockReason] = useState("Physical stock count correction");
  const stockChanged = batchRows.some((b) =>
    b.id ? b.quantity.trim() !== "" && Number(b.quantity) !== b.originalQuantity : Number(b.quantity) > 0
  );

  const [openingQty, setOpeningQty] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [resetCount, setResetCount] = useState(0);

  async function handleImageSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorMsg("");
    setImageBusy(true);
    try {
      const optimized = await readAndOptimizeMedicineImage(file);
      setImageUrl(optimized);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load image.");
    } finally {
      setImageBusy(false);
    }
  }

  function resetNewMedicineForm() {
    setName("");
    setGenericName("");
    setSku("");
    setBarcode("");
    setCategory(defaultCategory);
    setDosageForm(defaultDosageForm);
    setUnit(defaultUnit);
    setCostPrice("");
    setSellingPrice("");
    setReorderLevel("");
    setRequiresPrescription(false);
    setNoExpiry(false);
    setManufacturer("");
    setDescription("");
    setImageUrl("");
    setPacks([]);
    setOpeningQty("");
    setBatchNumber("");
    setExpiryDate("");
    setResetCount((c) => c + 1);
  }

  async function submitMedicine(addAnother: boolean) {
    if (submitting) return;
    setErrorMsg("");
    setSavedMsg("");

    const parsedCost = Number(costPrice);
    const parsedSell = Number(sellingPrice);
    const parsedReorder = reorderLevel.trim() === "" ? 10 : Number(reorderLevel);
    const parsedOpeningQty = openingQty.trim() === "" ? 0 : Number(openingQty);

    if (!category.trim() || !dosageForm.trim() || !unit.trim()) {
      setErrorMsg("Enter or select Category, Dosage Form, and Unit of Measurement.");
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0 || costPrice.trim() === "") {
      setErrorMsg("Enter a valid cost price.");
      return;
    }
    if (!Number.isFinite(parsedSell) || parsedSell < 0 || sellingPrice.trim() === "") {
      setErrorMsg("Enter a valid selling price.");
      return;
    }
    const sellUnits = [];
    for (const p of packs) {
      if (!p.name.trim() && p.baseQuantity.trim() === "" && p.sellingPrice.trim() === "") continue;
      const size = Number(p.baseQuantity);
      const price = Number(p.sellingPrice);
      if (!p.name.trim()) {
        setErrorMsg("Enter a name for each pack, e.g. Strip or Box.");
        return;
      }
      if (!Number.isInteger(size) || size < 2) {
        setErrorMsg(`Enter how many ${unit.trim()} are in one ${p.name.trim()} (a whole number, at least 2).`);
        return;
      }
      if (p.sellingPrice.trim() === "" || !Number.isFinite(price) || price < 0) {
        setErrorMsg(`Enter a valid selling price for one ${p.name.trim()}.`);
        return;
      }
      sellUnits.push({ ...(p.id ? { id: p.id } : {}), name: p.name.trim(), baseQuantity: size, sellingPrice: price });
    }

    const batchEdits: BatchEdit[] = [];
    if (initial) {
      for (const b of batchRows) {
        const isNew = !b.id;
        if (isNew && !b.batchNumber.trim() && !b.expiryDate.trim() && b.quantity.trim() === "") continue;
        const q = Number(b.quantity);
        const label = b.batchNumber.trim() || "the new batch";
        if (b.quantity.trim() === "" || !Number.isInteger(q) || q < 0) {
          setErrorMsg(`Enter a whole-number quantity for ${label}.`);
          return;
        }
        if (isNew && q === 0) {
          setErrorMsg("Enter a quantity above 0 for the new batch, or remove it.");
          return;
        }
        if (!isNew && !b.batchNumber.trim()) {
          setErrorMsg("A batch number cannot be emptied. Enter a batch number.");
          return;
        }
        if (!noExpiry && !b.expiryDate.trim()) {
          setErrorMsg(
            `Enter the expiry date of ${label}. If this product does not expire, tick "This product does not expire" above.`
          );
          return;
        }
        batchEdits.push({
          ...(b.id ? { id: b.id, originalQuantity: b.originalQuantity } : {}),
          batchNumber: b.batchNumber.trim(),
          expiryDate: noExpiry ? "" : b.expiryDate,
          quantity: q,
        });
      }
      if (stockChanged && stockReason.trim().length < 2) {
        setErrorMsg("Enter a reason for the stock quantity change.");
        return;
      }
    }

    if (!initial && parsedOpeningQty > 0 && !noExpiry && !expiryDate.trim()) {
      setErrorMsg(
        'Enter the Expiry Date of the opening stock. If this product does not expire, tick "This product does not expire".'
      );
      return;
    }

    setSubmitting(true);
    const payload = {
      name: name.trim(),
      genericName: genericName.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      category: category.trim(),
      dosageForm: dosageForm.trim(),
      unit: unit.trim(),
      costPrice: parsedCost,
      sellingPrice: parsedSell,
      reorderLevel: Math.max(0, Math.floor(parsedReorder)),
      requiresPrescription,
      noExpiry,
      manufacturer: manufacturer.trim(),
      description: description.trim(),
      imageUrl,
      sellUnits,
    };

    try {
      if (initial) {
        await updateMedicine(initial.id, {
          ...payload,
          ...(batchEdits.length ? { batches: batchEdits, stockReason: stockReason.trim() } : {}),
        });
        router.push(`/dashboard/medicines/${initial.id}`);
      } else {
        const initialBatch =
          parsedOpeningQty > 0
            ? {
                batchNumber: batchNumber.trim(),
                quantity: Math.floor(parsedOpeningQty),
                expiryDate: noExpiry ? "" : expiryDate,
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
          <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Leave blank to auto-generate (optional)" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Barcode</label>
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="e.g. 8901234000110" className={inputClass} />
        </div>
        <SelectOrCustomField
          key={`cat-${resetCount}`}
          label="Category *"
          value={category}
          options={activeCategories}
          placeholder="e.g. Dermatology"
          onChange={setCategory}
        />
        <SelectOrCustomField
          key={`df-${resetCount}`}
          label="Dosage Form *"
          value={dosageForm}
          options={activeDosageForms}
          placeholder="e.g. Patch"
          onChange={setDosageForm}
        />
        {unitLocked ? (
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Smallest Unit Sold</label>
            <input value={unit} readOnly disabled className={`${inputClass} opacity-70 cursor-not-allowed`} />
            <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-1">
              Locked because stock is counted in {unit}. To sell smaller pieces, use &ldquo;Sell {unit} in smaller pieces&rdquo; below.
            </p>
          </div>
        ) : (
          <SelectOrCustomField
            key={`unit-${resetCount}`}
            label="Smallest Unit Sold *"
            value={unit}
            options={activeUnits}
            placeholder="e.g. Box (50s)"
            onChange={setUnit}
          />
        )}
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Manufacturer</label>
          <input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} placeholder="e.g. Kinapharma Ltd" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Cost Price per {unit || "unit"} ({cur}) *</label>
          <input required type="number" step="0.01" min={0} onWheel={(e) => e.currentTarget.blur()} value={costPrice} onChange={(e) => setCostPrice(e.target.value)} placeholder="e.g. 10.00" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Selling Price per {unit || "unit"} ({cur}) *</label>
          <input required type="number" step="0.01" min={0} onWheel={(e) => e.currentTarget.blur()} value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} placeholder="e.g. 18.00" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reorder Alert Level (in {unit || "units"})</label>
          <input type="number" min={0} onWheel={(e) => e.currentTarget.blur()} value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} placeholder="e.g. 15" className={inputClass} />
        </div>
        <div className="flex flex-col justify-end gap-2 pb-2">
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={requiresPrescription} onChange={(e) => setRequiresPrescription(e.target.checked)} className="accent-indigo-600 w-4 h-4" />
            Prescription required (Rx)
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={noExpiry}
              onChange={(e) => {
                if (
                  e.target.checked &&
                  !window.confirm(
                    "Mark this product as NOT EXPIRING?\n\nIts stock will have no expiry date and will never appear in expiry alerts. " +
                      "Only use this for items that truly do not expire, such as bandages or devices."
                  )
                ) {
                  return;
                }
                setNoExpiry(e.target.checked);
              }}
              className="accent-indigo-600 w-4 h-4"
            />
            This product does not expire
          </label>
        </div>
      </div>

      <div className="pt-4 border-t-[0.5px] border-black/10 dark:border-white/10 flex flex-col gap-3">
        <datalist id="medicine-unit-options">
          {activeUnits.map((u) => (
            <option key={u.id} value={u.name} />
          ))}
        </datalist>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-500" /> Packs (Optional)
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
              Bigger packs this medicine is also sold or bought in, e.g. a Strip of 10 or a Box of 100. Stock is always
              counted in {unit || "the smallest unit"}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPacks((prev) => [...prev, { name: "", baseQuantity: "", sellingPrice: "" }])}
            className={secondaryBtnClass}
          >
            <Plus className="h-3.5 w-3.5" /> Add Pack
          </button>
        </div>
        {packs.map((p, idx) => {
          const size = Number(p.baseQuantity);
          const price = Number(p.sellingPrice);
          const perPiece = Number.isInteger(size) && size >= 2 && p.sellingPrice.trim() !== "" ? price / size : null;
          return (
            <div key={p.id ?? `new-${idx}`} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 rounded-xl bg-gray-50 dark:bg-[#151b2b]">
              <div className="sm:col-span-4">
                <label className="text-[11px] text-gray-500 mb-1 block">Pack name</label>
                <input
                  list="medicine-unit-options"
                  value={p.name}
                  onChange={(e) => setPacks((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                  placeholder="e.g. Strip"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11px] text-gray-500 mb-1 block">{unit || "Units"} in one pack</label>
                <input
                  type="number"
                  min={2}
                  step={1}
                  onWheel={(e) => e.currentTarget.blur()}
                  value={p.baseQuantity}
                  onChange={(e) => setPacks((prev) => prev.map((x, i) => (i === idx ? { ...x, baseQuantity: e.target.value } : x)))}
                  placeholder="e.g. 10"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-[11px] text-gray-500 mb-1 block">
                  Pack price ({cur}){perPiece !== null ? ` · ${perPiece.toFixed(2)} per ${unit}` : ""}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={p.sellingPrice}
                  onChange={(e) => setPacks((prev) => prev.map((x, i) => (i === idx ? { ...x, sellingPrice: e.target.value } : x)))}
                  placeholder="e.g. 5.00"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setPacks((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-2 text-gray-400 hover:text-red-500"
                  title="Remove pack"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
        {initial && <SplitUnitPanel med={initial} />}
      </div>

      {!initial && (
        <div className="pt-4 border-t-[0.5px] border-black/10 dark:border-white/10">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100 mb-3">Initial Stock Batch (Optional)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Batch Number (optional)</label>
              <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="Blank = auto-generate" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Opening Quantity (in {unit || "units"})</label>
              <input type="number" min={0} onWheel={(e) => e.currentTarget.blur()} value={openingQty} onChange={(e) => setOpeningQty(e.target.value)} placeholder="e.g. 30" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">
                Expiry Date{noExpiry ? "" : " *"}
              </label>
              {noExpiry ? (
                <NoExpiryField />
              ) : (
                <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={inputClass} />
              )}
            </div>
          </div>
          <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-2">
            Leave the batch fields blank to add the medicine with no stock. The expiry date is required when you enter a
            quantity, unless the product is marked as not expiring.
          </p>
        </div>
      )}

      {initial && (
        <div className="pt-4 border-t-[0.5px] border-black/10 dark:border-white/10 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100 flex items-center gap-2">
                <Boxes className="h-4 w-4 text-indigo-500" /> Stock Batches
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Correct batch numbers, expiry dates and quantities (in {initial.unit}). Quantity changes are logged as stock
                adjustments.{noExpiry ? " This product does not expire, so its batches have no expiry date." : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBatchRows((prev) => [...prev, { batchNumber: "", expiryDate: "", quantity: "" }])}
              className={secondaryBtnClass}
            >
              <Plus className="h-3.5 w-3.5" /> Add Batch
            </button>
          </div>
          {batchRows.length === 0 && (
            <p className="text-xs text-gray-400">No stock batches yet. Click Add Batch to record stock on hand.</p>
          )}
          {batchRows.map((b, idx) => (
            <div key={b.id ?? `new-batch-${idx}`} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 rounded-xl bg-gray-50 dark:bg-[#151b2b]">
              <div className="sm:col-span-4">
                <label className="text-[11px] text-gray-500 mb-1 block">Batch number{b.id ? "" : " (optional)"}</label>
                <input
                  value={b.batchNumber}
                  onChange={(e) => setBatchRows((prev) => prev.map((x, i) => (i === idx ? { ...x, batchNumber: e.target.value } : x)))}
                  placeholder={b.id ? "" : "Blank = auto-generate"}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="text-[11px] text-gray-500 mb-1 block">Expiry date{noExpiry ? "" : " *"}</label>
                {noExpiry ? (
                  <NoExpiryField />
                ) : (
                  <input
                    type="date"
                    value={b.expiryDate}
                    onChange={(e) => setBatchRows((prev) => prev.map((x, i) => (i === idx ? { ...x, expiryDate: e.target.value } : x)))}
                    className={inputClass}
                  />
                )}
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11px] text-gray-500 mb-1 block">
                  Quantity{b.id && b.quantity.trim() !== "" && Number(b.quantity) !== b.originalQuantity ? ` (was ${b.originalQuantity})` : ""}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  onWheel={(e) => e.currentTarget.blur()}
                  value={b.quantity}
                  onChange={(e) => setBatchRows((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                  placeholder="e.g. 30"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                {!b.id && (
                  <button
                    type="button"
                    onClick={() => setBatchRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-gray-400 hover:text-red-500"
                    title="Remove new batch"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
          {stockChanged && (
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reason for stock change *</label>
              <input value={stockReason} onChange={(e) => setStockReason(e.target.value)} className={inputClass} />
            </div>
          )}
        </div>
      )}

      <div className="pt-4 border-t-[0.5px] border-black/10 dark:border-white/10">
        <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-2 block">
          Medicine Image (Optional)
        </label>
        <div className="flex flex-wrap items-center gap-4">
          <div className="h-20 w-20 rounded-xl border-[0.5px] border-black/10 dark:border-white/10 bg-gray-50 dark:bg-[#151b2b] overflow-hidden flex items-center justify-center shrink-0">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={name || "Medicine preview"}
                className="h-full w-full object-cover"
              />
            ) : (
              <ImagePlus className="h-6 w-6 text-gray-400" />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => void handleImageSelected(e)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => fileInputRef.current?.click()}
                className={secondaryBtnClass}
              >
                <Upload className="h-4 w-4" />
                {imageBusy ? "Processing..." : imageUrl ? "Change Image" : "Upload Image"}
              </button>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border-[0.5px] border-red-200/70 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </div>
            <p className="text-[11px] text-gray-400">
              Stored offline in your local SQLite database &amp; backups (PNG, JPG, WebP).
            </p>
          </div>
        </div>
      </div>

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
