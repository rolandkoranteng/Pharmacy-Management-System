"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Receipt,
  User,
  CreditCard,
  AlertCircle,
  Pill,
  RefreshCw,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  NumberInput,
  PageHeader,
  SearchField,
  StatusBadge,
  formatMoney,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";
import { formatStock, sellOptions, type SellOption } from "@/lib/sell-units";
import type { SellUnit } from "@/lib/pharma-types";

/** sellUnitId null = the medicine's base unit (e.g. Tablet); otherwise one of its packs (e.g. Strip). */
type CartLine = { medicineId: string; sellUnitId: string | null; quantity: number };

function lineKey(line: { medicineId: string; sellUnitId: string | null }) {
  return `${line.medicineId}|${line.sellUnitId ?? "base"}`;
}

type PosMedicine = {
  id: string;
  name: string;
  genericName: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  sellingPrice: number;
  reorderLevel: number;
  requiresPrescription: boolean;
  imageUrl?: string;
  sellUnits?: SellUnit[];
  totalStock: number;
  sellableStock: number;
  expiredStock: number;
  nextExpiryDate: string | null;
};

type PosCatalog = {
  medicines: PosMedicine[];
  categories: Array<{ id: string; name: string }>;
  customers: Array<{ id: string; name: string; phone: string }>;
  paymentMethods: Array<{ id: string; name: string }>;
  settings: {
    currency: string;
    taxRate: number;
    allowPartialPayments?: boolean;
  };
};

function makeOrderKey() {
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function PosPage() {
  const router = useRouter();
  const { currentUser, hydrated, refreshFromBackend } = usePharma();

  const [catalog, setCatalog] = useState<PosCatalog | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderKey, setOrderKey] = useState<string>(makeOrderKey);
  const [customerId, setCustomerId] = useState("walk-in");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [discount, setDiscount] = useState(0);
  const [amountTendered, setAmountTendered] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [completedSale, setCompletedSale] = useState<{
    id: string;
    receiptNo: string;
    change: number;
    total: number;
  } | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.sales.getPosCatalog();
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setCatalog(res.data);
        if (res.data.paymentMethods?.length > 0) {
          setPaymentMethod((prev) =>
            res.data.paymentMethods.some((m: any) => m.name === prev)
              ? prev
              : res.data.paymentMethods[0].name
          );
        }
      } else {
        const res = await fetch("/api/sales/pos", { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load POS catalog.");
          return;
        }
        setCatalog(json.data);
        if (json.data.paymentMethods?.length > 0) {
          setPaymentMethod((prev) =>
            json.data.paymentMethods.some((m: any) => m.name === prev)
              ? prev
              : json.data.paymentMethods[0].name
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load POS catalog.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadCatalog();
  }, [hydrated, currentUser, loadCatalog]);

  const medicines = catalog?.medicines ?? [];
  const categories = catalog?.categories ?? [];
  const customers = catalog?.customers ?? [];
  const paymentMethods = catalog?.paymentMethods ?? [];
  const cur = catalog?.settings.currency ?? "GH₵";
  const taxRate = catalog?.settings.taxRate ?? 0;
  const allowPartialPayments = catalog?.settings.allowPartialPayments ?? true;

  const filteredMeds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return medicines.filter((m) => {
      const catOk = categoryFilter === "All" || m.category === categoryFilter;
      const qOk =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.barcode.includes(q);
      return catOk && qOk;
    });
  }, [medicines, query, categoryFilter]);

  const findMed = useCallback((medicineId: string) => medicines.find((m) => m.id === medicineId), [medicines]);

  const optionFor = useCallback(
    (line: { medicineId: string; sellUnitId: string | null }): SellOption | undefined => {
      const med = findMed(line.medicineId);
      return med ? sellOptions(med).find((o) => o.id === line.sellUnitId) : undefined;
    },
    [findMed]
  );

  /** Most of this line's unit that can still be added, given the other cart lines of the same medicine. */
  const maxQtyFor = useCallback(
    (lines: CartLine[], target: { medicineId: string; sellUnitId: string | null }) => {
      const med = findMed(target.medicineId);
      const option = optionFor(target);
      if (!med || !option) return 0;
      const targetKey = lineKey(target);
      const usedElsewhere = lines
        .filter((l) => l.medicineId === target.medicineId && lineKey(l) !== targetKey)
        .reduce((sum, l) => sum + l.quantity * (optionFor(l)?.baseQuantity ?? 1), 0);
      return Math.max(0, Math.floor((med.sellableStock - usedElsewhere) / option.baseQuantity));
    },
    [findMed, optionFor]
  );

  const addToCart = (medicineId: string, sellUnitId: string | null = null) => {
    const med = findMed(medicineId);
    if (!med) return;
    if (med.sellableStock <= 0) {
      if (med.expiredStock > 0) {
        setErrorMsg(`Cannot sell ${med.name}: remaining ${med.expiredStock} ${med.unit} are expired.`);
      }
      return;
    }
    const target = { medicineId, sellUnitId };
    const existing = cart.find((l) => lineKey(l) === lineKey(target));
    const max = maxQtyFor(cart, target);
    if ((existing?.quantity ?? 0) + 1 > max) {
      const option = optionFor(target);
      setErrorMsg(
        `Not enough stock to add another ${option?.name ?? med.unit} of ${med.name}. Sellable: ${formatStock(med.sellableStock, med)}.`
      );
      return;
    }
    setErrorMsg("");
    setCart((prev) =>
      existing
        ? prev.map((l) => (lineKey(l) === lineKey(target) ? { ...l, quantity: l.quantity + 1 } : l))
        : [...prev, { ...target, quantity: 1 }]
    );
  };

  const updateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) =>
          lineKey(l) === key
            ? { ...l, quantity: Math.min(maxQtyFor(prev, l), Math.max(0, l.quantity + delta)) }
            : l
        )
        .filter((l) => l.quantity > 0)
    );
  };

  const changeUnit = (key: string, sellUnitId: string | null) => {
    const line = cart.find((l) => lineKey(l) === key);
    if (!line) return;
    const med = findMed(line.medicineId);
    const target = { medicineId: line.medicineId, sellUnitId };
    const withoutLine = cart.filter((l) => lineKey(l) !== key);
    const existing = withoutLine.find((l) => lineKey(l) === lineKey(target));
    const max = maxQtyFor(withoutLine, target);
    const wanted = (existing?.quantity ?? 0) + line.quantity;
    const quantity = Math.min(max, wanted);
    if (quantity < 1) {
      setErrorMsg(`Not enough stock of ${med?.name ?? "this medicine"} to sell a ${optionFor(target)?.name ?? "pack"}.`);
      return;
    }
    setErrorMsg(quantity < wanted ? `Quantity reduced to the ${quantity} available.` : "");
    setCart(
      existing
        ? withoutLine.map((l) => (lineKey(l) === lineKey(target) ? { ...l, quantity } : l))
        : cart.map((l) => (lineKey(l) === key ? { ...target, quantity } : l))
    );
  };

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter") return;
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exact = medicines.find(
      (m) => m.barcode.toLowerCase() === q || m.sku.toLowerCase() === q
    );
    const target = exact ?? (filteredMeds.length === 1 ? filteredMeds[0] : null);
    if (target) {
      e.preventDefault();
      addToCart(target.id);
      setQuery("");
    }
  }

  const subtotal = Number(
    cart.reduce((sum, line) => sum + (optionFor(line)?.sellingPrice ?? 0) * line.quantity, 0).toFixed(2)
  );
  const tax = Number((Math.max(0, subtotal - discount) * (taxRate / 100)).toFixed(2));
  const total = Math.max(0, Number((subtotal - discount + tax).toFixed(2)));
  const paidNum = amountTendered === "" ? total : Math.max(0, Number(amountTendered) || 0);
  const isPartialAmount = total > 0 && paidNum < total;
  const remainingBalanceDue = isPartialAmount ? Number((total - paidNum).toFixed(2)) : 0;
  const changeDue = paymentMethod === "Cash" ? Math.max(0, Number((paidNum - total).toFixed(2))) : 0;

  async function handleCheckout() {
    if (cart.length === 0 || submitting) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      const customer = customers.find((c) => c.id === customerId);
      const payload = {
        idempotencyKey: orderKey,
        customerId: customerId === "walk-in" ? null : customerId,
        customerName: customer ? customer.name : "Walk-in Customer",
        items: cart.map((l) => ({ medicineId: l.medicineId, sellUnitId: l.sellUnitId, quantity: l.quantity })),
        discount,
        paymentMethod,
        amountPaid: paidNum,
      };

      let sale: any;
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.sales.create(payload);
        if (!res.ok) throw new Error(res.error);
        sale = res.data;
      } else {
        const res = await fetch("/api/sales/pos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Checkout failed.");
        sale = json.data;
      }

      setCart([]);
      setDiscount(0);
      setAmountTendered("");
      setOrderKey(makeOrderKey());
      setCompletedSale({
        id: sale.id,
        receiptNo: sale.receiptNo,
        change: sale.change ?? Math.max(0, paidNum - total),
        total: sale.total ?? total,
      });

      await Promise.all([loadCatalog(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to complete sale.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<ShoppingCart className="h-5 w-5" />}
        title="Point of Sale (POS)"
        description="Search medicines by name, generic, SKU, or barcode and complete SQLite-backed checkout."
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className={secondaryBtnClass}
              title="Refresh stock catalog"
            >
              <RefreshCw className={`h-4 w-4 ${loadingCatalog ? "animate-spin" : ""}`} />
              Refresh Stock
            </button>
            <Link href="/dashboard/sales" className={secondaryBtnClass}>
              Sales History
            </Link>
          </>
        }
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {completedSale && (
        <div className="mb-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                Sale {completedSale.receiptNo} saved to SQLite ({formatMoney(completedSale.total, cur)})
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                FEFO batches deducted. Change due: {formatMoney(completedSale.change, cur)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/dashboard/sales/${completedSale.id}`)}
            className={primaryBtnClass}
          >
            <Receipt className="h-4 w-4" /> View Receipt
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`${panelClass} p-5 lg:col-span-2`}>
          <div className="flex flex-col sm:flex-row gap-3 mb-4" onKeyDown={handleSearchKeyDown}>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Scan barcode or search medicine (Enter to quick-add)..."
              className="flex-1"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={selectClass}
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loadingCatalog && medicines.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-12">Loading medicine catalog from SQLite...</p>
          ) : filteredMeds.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-gray-500 dark:text-slate-400 mb-3">
                {medicines.length === 0
                  ? "No medicines found in the database yet."
                  : "No medicines match your search filter."}
              </p>
              {medicines.length === 0 && (
                <Link href="/dashboard/medicines/new" className={primaryBtnClass}>
                  <Plus className="h-4 w-4" /> Add First Medicine
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[560px] overflow-y-auto pr-1">
              {filteredMeds.map((med) => {
                const stock = med.sellableStock;
                const out = stock <= 0;
                const expiredOnly = out && med.expiredStock > 0;
                const packs = sellOptions(med).slice(1);
                return (
                  <div
                    key={med.id}
                    className={`rounded-xl border-[0.5px] transition-all ${
                      out
                        ? "opacity-55 border-black/5 dark:border-white/5 bg-gray-50 dark:bg-[#151b2b]"
                        : "border-black/10 dark:border-white/10 bg-gray-50/50 dark:bg-[#151b2b]/60 hover:border-indigo-400 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/10"
                    }`}
                  >
                  <button
                    type="button"
                    disabled={out}
                    onClick={() => addToCart(med.id)}
                    title={`Add 1 ${med.unit}`}
                    className={`w-full text-left p-3.5 ${out ? "cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="h-10 w-10 rounded-lg border-[0.5px] border-black/10 dark:border-white/10 bg-white dark:bg-[#0f1117] overflow-hidden flex items-center justify-center shrink-0">
                          {med.imageUrl ? (
                            <img
                              src={med.imageUrl}
                              alt={med.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Pill className="h-4 w-4 text-gray-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{med.name}</p>
                          <p className="text-xs text-gray-500 dark:text-slate-400">
                            {med.genericName}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400 shrink-0 text-right">
                        {formatMoney(med.sellingPrice, cur)}
                        <span className="block text-[10px] font-medium text-gray-400">per {med.unit}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <span className="text-[11px] font-mono text-gray-400">
                        {med.sku}
                        {med.nextExpiryDate ? ` · Exp ${med.nextExpiryDate}` : ""}
                      </span>
                      <StatusBadge
                        label={
                          expiredOnly
                            ? "Expired only"
                            : out
                              ? "Out of stock"
                              : `${formatStock(stock, med)} sellable`
                        }
                        tone={out ? "danger" : stock <= med.reorderLevel ? "warning" : "success"}
                      />
                    </div>
                  </button>
                  {packs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 px-3.5 pb-3 -mt-1">
                      {packs.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          disabled={stock < p.baseQuantity}
                          onClick={() => addToCart(med.id, p.id)}
                          title={`Add 1 ${p.name} (${p.baseQuantity} ${med.unit})`}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold border-[0.5px] border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-[#0f1117] text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          + {p.name} · {formatMoney(p.sellingPrice, cur)}
                        </button>
                      ))}
                    </div>
                  )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={`${panelClass} p-5 flex flex-col justify-between`}>
          <div>
            <div className="flex items-center justify-between pb-3 mb-4 border-b-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100">Current Order</h2>
              <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                {cart.reduce((s, i) => s + i.quantity, 0)} item(s)
              </span>
            </div>

            <div className="mb-3">
              <label className="text-xs font-medium text-gray-500 dark:text-slate-400 flex items-center gap-1.5 mb-1">
                <User className="h-3.5 w-3.5" /> Customer
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="walk-in">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2.5 max-h-56 overflow-y-auto my-3">
              {cart.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">
                  Tap any medicine on the left to add it to the counter cart.
                </p>
              ) : (
                cart.map((line) => {
                  const med = findMed(line.medicineId);
                  const option = optionFor(line);
                  if (!med || !option) return null;
                  const key = lineKey(line);
                  const options = sellOptions(med);
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 dark:bg-[#151b2b]"
                    >
                      {med.imageUrl && (
                        <img
                          src={med.imageUrl}
                          alt={med.name}
                          className="h-8 w-8 rounded-lg object-cover border-[0.5px] border-black/10 dark:border-white/10 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-gray-900 dark:text-slate-100 truncate">{med.name}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-slate-400">
                          {options.length > 1 ? (
                            <select
                              value={line.sellUnitId ?? ""}
                              onChange={(e) => changeUnit(key, e.target.value || null)}
                              className="h-6 px-1 rounded-md text-[11px] bg-white dark:bg-[#0f1117] border border-black/10 dark:border-white/10 text-gray-700 dark:text-slate-200"
                              title="Unit sold"
                            >
                              {options.map((o) => (
                                <option key={o.id ?? "base"} value={o.id ?? ""}>
                                  {o.name}
                                  {o.baseQuantity > 1 ? ` (${o.baseQuantity})` : ""}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span>{option.name}</span>
                          )}
                          <span className="truncate">
                            {formatMoney(option.sellingPrice, cur)} × {line.quantity}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateQty(key, -1)}
                          className="w-6 h-6 rounded-lg bg-white dark:bg-[#0f1117] border border-black/10 dark:border-white/10 flex items-center justify-center text-gray-600 dark:text-slate-300"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-xs font-bold w-5 text-center text-gray-900 dark:text-slate-100">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(key, 1)}
                          className="w-6 h-6 rounded-lg bg-white dark:bg-[#0f1117] border border-black/10 dark:border-white/10 flex items-center justify-center text-gray-600 dark:text-slate-300"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(key, -line.quantity)}
                          className="ml-1 text-gray-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-4 border-t-[0.5px] border-black/5 dark:border-white/5 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-gray-500 dark:text-slate-400 mb-1 block">
                  Discount ({cur})
                </label>
                <NumberInput
                  min={0}
                  value={discount}
                  onValueChange={setDiscount}
                  placeholder="0.00"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-gray-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <CreditCard className="h-3 w-3" /> Payment
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className={`${selectClass} w-full`}
                >
                  {(paymentMethods.length > 0
                    ? paymentMethods
                    : [{ id: "cash", name: "Cash" }]
                  ).map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-gray-500 dark:text-slate-400 mb-1 block">
                Amount Tendered ({cur})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                onWheel={(e) => e.currentTarget.blur()}
                placeholder={total.toFixed(2)}
                value={amountTendered}
                onChange={(e) => setAmountTendered(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1.5 text-xs pt-2">
              <div className="flex justify-between text-gray-500 dark:text-slate-400">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal, cur)}</span>
              </div>
              <div className="flex justify-between text-gray-500 dark:text-slate-400">
                <span>Discount</span>
                <span>- {formatMoney(discount, cur)}</span>
              </div>
              {taxRate > 0 && (
                <div className="flex justify-between text-gray-500 dark:text-slate-400">
                  <span>Tax ({taxRate}%)</span>
                  <span>{formatMoney(tax, cur)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-gray-900 dark:text-slate-100 pt-1.5 border-t-[0.5px] border-black/5 dark:border-white/5">
                <span>Total Due</span>
                <span>{formatMoney(total, cur)}</span>
              </div>
              {paymentMethod === "Cash" && !isPartialAmount && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Change Due</span>
                  <span>{formatMoney(changeDue, cur)}</span>
                </div>
              )}
              {isPartialAmount && (
                <div
                  className={`mt-1 rounded-lg px-2.5 py-2 text-[11px] font-medium ${
                    !allowPartialPayments || (paymentMethod === "Cash" && customerId === "walk-in")
                      ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/20"
                      : "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/20"
                  }`}
                >
                  {!allowPartialPayments
                    ? "Partial credit payments are disabled in Settings. Enter full amount due."
                    : paymentMethod === "Cash" && customerId === "walk-in"
                      ? "Walk-in Cash sales require full payment. Select a registered customer to record a partial credit sale."
                      : `Partial Credit Sale · Paid now: ${formatMoney(paidNum, cur)} · Receivable balance: ${formatMoney(remainingBalanceDue, cur)}`}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCheckout}
              className={`${primaryBtnClass} w-full h-11 font-semibold cursor-pointer`}
            >
              {submitting ? "Processing..." : "Complete Sale & Print Receipt"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
