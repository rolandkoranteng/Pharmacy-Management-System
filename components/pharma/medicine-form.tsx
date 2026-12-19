"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ImagePlus, Plus, Save, Trash2, Upload } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import type { Medicine } from "@/lib/pharma-types";
import { inputClass, panelClass, primaryBtnClass, secondaryBtnClass, selectClass } from "@/components/pharma/ui-kit";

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

export function MedicineForm({ initial }: { initial?: Medicine }) {
  const router = useRouter();
  const { db, addMedicine, updateMedicine } = usePharma();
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
  const [manufacturer, setManufacturer] = useState(initial?.manufacturer ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [imageBusy, setImageBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    setManufacturer("");
    setDescription("");
    setImageUrl("");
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
      category: category.trim(),
      dosageForm: dosageForm.trim(),
      unit: unit.trim(),
      costPrice: parsedCost,
      sellingPrice: parsedSell,
      reorderLevel: Math.max(0, Math.floor(parsedReorder)),
      requiresPrescription,
      manufacturer: manufacturer.trim(),
      description: description.trim(),
      imageUrl,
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
        <SelectOrCustomField
          key={`unit-${resetCount}`}
          label="Unit of Measurement *"
          value={unit}
          options={activeUnits}
          placeholder="e.g. Box (50s)"
          onChange={setUnit}
        />
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Manufacturer</label>
          <input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} placeholder="e.g. Kinapharma Ltd" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Cost Price ({cur}) *</label>
          <input required type="number" step="0.01" min={0} onWheel={(e) => e.currentTarget.blur()} value={costPrice} onChange={(e) => setCostPrice(e.target.value)} placeholder="e.g. 10.00" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Selling Price ({cur}) *</label>
          <input required type="number" step="0.01" min={0} onWheel={(e) => e.currentTarget.blur()} value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} placeholder="e.g. 18.00" className={inputClass} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reorder Alert Level</label>
          <input type="number" min={0} onWheel={(e) => e.currentTarget.blur()} value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} placeholder="e.g. 15" className={inputClass} />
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
              <input type="number" min={0} onWheel={(e) => e.currentTarget.blur()} value={openingQty} onChange={(e) => setOpeningQty(e.target.value)} placeholder="e.g. 30" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Expiry Date</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={inputClass} />
            </div>
          </div>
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
