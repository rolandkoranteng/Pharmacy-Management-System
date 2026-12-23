"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Wallet,
  PackageCheck,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { DateRangeFilter } from "@/components/pharma/date-range-filter";
import {
  NumberInput,
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  TabLinks,
  formatDateShort,
  formatMoney,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type ReturnItem = {
  medicineId: string;
  medicineName: string;
  unitName?: string;
  unitSize?: number;
  quantity: number;
  refundAmount: number;
};

/** One sold line (medicine + unit sold in); quantities and prices are in that unit. */
type EligibleItem = {
  lineKey?: string;
  medicineId: string;
  medicineName: string;
  unitName?: string;
  unitSize?: number;
  soldQty: number;
  alreadyReturnedQty: number;
  returnableQty: number;
  unitPrice: number;
  total: number;
  /** Net value per unit actually charged (after discount and tax); the server refunds exactly this. */
  refundUnitValue?: number;
};

type EligibleSale = {
  id: string;
  receiptNo: string;
  date: string;
  customerName: string;
  paymentMethod: string;
  discount?: number;
  total: number;
  remainingRefundable: number;
  status: string;
  items: EligibleItem[];
};

type ReturnRow = {
  id: string;
  saleId: string;
  receiptNo: string;
  date: string;
  customerName: string;
  items: ReturnItem[];
  totalRefund: number;
  reason: string;
  restocked: boolean;
};

type ReturnsPayload = {
  eligibleSales: EligibleSale[];
  returns: ReturnRow[];
  salesCount: number;
  summary: {
    totalReturnsCount: number;
    totalRefundedAmount: number;
    restockedUnits: number;
    writtenOffCount: number;
  };
  currency: string;
};

function itemKey(it: EligibleItem): string {
  return it.lineKey ?? it.medicineId;
}

function ReturnsContent() {
  const searchParams = useSearchParams();
  const preselectedSaleId = searchParams.get("saleId") ?? "";
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();

  const [payload, setPayload] = useState<ReturnsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("Customer returned sealed pack");
  const [restock, setRestock] = useState(true);
  const [search, setSearch] = useState("");
  const [restockFilter, setRestockFilter] = useState<"all" | "restocked" | "written-off">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [doneMsg, setDoneMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadReturnsData = useCallback(async () => {
    setLoading(true);
    try {
      const filters = { search, restocked: restockFilter, dateFrom, dateTo };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      let nextData: ReturnsPayload | null = null;
      if (api) {
        const res = await api.sales.getReturnsData(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        nextData = res.data;
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/sales/returns?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load returns data.");
          return;
        }
        nextData = json.data;
      }

      if (nextData) {
        setPayload(nextData);
        setSelectedSaleId((prev) => {
          if (preselectedSaleId && nextData!.eligibleSales.some((s) => s.id === preselectedSaleId)) {
            return preselectedSaleId;
          }
          if (prev && nextData!.eligibleSales.some((s) => s.id === prev)) {
            return prev;
          }
          return nextData!.eligibleSales[0]?.id ?? "";
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load returns data.");
    } finally {
      setLoading(false);
    }
  }, [search, restockFilter, dateFrom, dateTo, preselectedSaleId]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadReturnsData();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadReturnsData]);

  const eligibleSales = payload?.eligibleSales ?? [];
  const returns = payload?.returns ?? [];
  const summary = payload?.summary;
  const cur = payload?.currency ?? db.settings.currency;
  const salesCount = payload?.salesCount ?? 0;

  const selectedSale = useMemo(
    () => eligibleSales.find((s) => s.id === selectedSaleId) ?? null,
    [eligibleSales, selectedSaleId]
  );

  // Initialize return quantities whenever selected receipt changes
  useEffect(() => {
    if (!selectedSale) {
      setReturnQtyMap({});
      return;
    }
    const next: Record<string, number> = {};
    for (const it of selectedSale.items) {
      next[itemKey(it)] = it.returnableQty;
    }
    setReturnQtyMap(next);
  }, [selectedSale]);

  const selectedReturnItems: ReturnItem[] = useMemo(() => {
    if (!selectedSale) return [];
    const rawItems = selectedSale.items
      .map((it) => {
        const qty = Math.min(it.returnableQty, Math.max(0, returnQtyMap[itemKey(it)] ?? 0));
        return {
          medicineId: it.medicineId,
          medicineName: it.medicineName,
          unitName: it.unitName,
          unitSize: it.unitSize,
          quantity: qty,
          refundAmount: Number((qty * (it.refundUnitValue ?? it.unitPrice)).toFixed(2)),
        };
      })
      .filter((i) => i.quantity > 0);

    const rawTotal = rawItems.reduce((sum, i) => sum + i.refundAmount, 0);
    const maxRefund = selectedSale.remainingRefundable ?? selectedSale.total;
    if (rawTotal <= maxRefund || rawTotal <= 0) {
      return rawItems;
    }

    // Cap and proportionally allocate refund across items when a sale-level discount applied
    const ratio = maxRefund / rawTotal;
    let allocated = 0;
    return rawItems.map((item, idx) => {
      const isLast = idx === rawItems.length - 1;
      const cappedAmount = isLast
        ? Number(Math.max(0, maxRefund - allocated).toFixed(2))
        : Number((item.refundAmount * ratio).toFixed(2));
      allocated = Number((allocated + cappedAmount).toFixed(2));
      return { ...item, refundAmount: cappedAmount };
    });
  }, [selectedSale, returnQtyMap]);

  const calculatedRefund = selectedReturnItems.reduce((sum, i) => sum + i.refundAmount, 0);

  async function handleReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSale || selectedReturnItems.length === 0 || submitting) return;
    setErrorMsg("");
    setDoneMsg("");
    setSubmitting(true);
    try {
      const body = {
        saleId: selectedSale.id,
        items: selectedReturnItems,
        reason,
        restock,
      };

      let ret: ReturnRow;
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.sales.processReturn(body);
        if (!res.ok) throw new Error(res.error);
        ret = res.data;
      } else {
        const res = await fetch("/api/sales/returns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to process return.");
        ret = json.data;
      }

      const credit = (ret as { creditApplied?: number }).creditApplied ?? 0;
      const cash = (ret as { cashRefund?: number }).cashRefund ?? ret.totalRefund;
      setDoneMsg(
        `Return of ${formatMoney(ret.totalRefund, cur)} processed for ${ret.receiptNo} (${
          ret.restocked ? "restocked to batch" : "written off"
        }). ` +
          (credit > 0
            ? `${formatMoney(credit, cur)} cancelled from the customer's unpaid balance; pay out ${formatMoney(cash, cur)} in cash.`
            : `Pay out ${formatMoney(cash, cur)} to the customer.`)
      );
      await Promise.all([loadReturnsData(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to process return.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<RotateCcw className="h-5 w-5" />}
        title="Returns and Refunds"
        description="Process partial or full receipt returns, issue refunds, and optionally restock sealed items into SQLite."
        actions={
          <button type="button" onClick={() => void loadReturnsData()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <TabLinks
        activeHref="/dashboard/sales/returns"
        items={[
          { label: "New Sale (POS)", href: "/dashboard/sales/pos" },
          { label: "Sales History", href: "/dashboard/sales", count: salesCount },
          { label: "Returns & Refunds", href: "/dashboard/sales/returns", count: summary?.totalReturnsCount ?? returns.length },
        ]}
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

      {/* Refund KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<RotateCcw className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Returns"
          value={(summary?.totalReturnsCount ?? 0).toLocaleString()}
          sub={`${eligibleSales.length} receipt(s) eligible`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-red-500" />}
          iconBg="bg-red-50 dark:bg-red-500/10"
          label="Total Refunded"
          value={formatMoney(summary?.totalRefundedAmount ?? 0, cur)}
          sub="Posted to refund ledger"
          positive={false}
        />
        <StatCard
          icon={<PackageCheck className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Restocked Units"
          value={(summary?.restockedUnits ?? 0).toLocaleString()}
          sub="Returned to original batches"
        />
        <StatCard
          icon={<Trash2 className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Written-Off Returns"
          value={(summary?.writtenOffCount ?? 0).toLocaleString()}
          sub="Non-restocked disposals"
          positive={false}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Process Return Form */}
        <form onSubmit={handleReturn} className={`${panelClass} p-5 flex flex-col gap-4 h-fit`}>
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Process Return</h2>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Select Receipt</label>
            <select
              value={selectedSaleId}
              onChange={(e) => setSelectedSaleId(e.target.value)}
              className={`${selectClass} w-full`}
            >
              {eligibleSales.length === 0 && <option value="">No eligible receipts</option>}
              {eligibleSales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.receiptNo} — {s.customerName} ({formatMoney(s.total, cur)})
                </option>
              ))}
            </select>
          </div>

          {selectedSale && (
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#151b2b] text-xs flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-gray-800 dark:text-slate-200">Select items & quantities:</p>
                <Link
                  href={`/dashboard/sales/${selectedSale.id}`}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                >
                  View receipt
                </Link>
              </div>
              {selectedSale.items.map((it) => {
                const key = itemKey(it);
                const qty = returnQtyMap[key] ?? 0;
                return (
                  <div key={key} className="flex items-center justify-between gap-2 pt-2 border-t border-black/5 dark:border-white/5">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-800 dark:text-slate-200 truncate">
                        {it.medicineName}
                        {it.unitName ? <span className="text-gray-400 font-normal"> · {it.unitName}</span> : null}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Max {it.returnableQty}
                        {it.unitName ? ` ${it.unitName}` : ""} · {formatMoney(it.unitPrice, cur)} ea
                      </p>
                    </div>
                    <NumberInput
                      min={0}
                      max={it.returnableQty}
                      integer
                      value={qty}
                      onValueChange={(nextQty) =>
                        setReturnQtyMap((prev) => ({ ...prev, [key]: nextQty }))
                      }
                      className="w-16 h-8 px-2 text-xs text-center rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#0f1117] text-gray-900 dark:text-slate-100"
                    />
                  </div>
                );
              })}
              <div className="flex justify-between pt-2 border-t border-black/10 dark:border-white/10 font-bold text-gray-900 dark:text-slate-100">
                <span>Refund Amount</span>
                <span>{formatMoney(calculatedRefund, cur)}</span>
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Reason</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className={inputClass}
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
              className="accent-indigo-600"
            />
            Return sealed quantities back into original batch
          </label>

          <button
            type="submit"
            disabled={!selectedSale || selectedReturnItems.length === 0 || submitting}
            className={primaryBtnClass}
          >
            {submitting ? "Processing..." : `Issue Refund (${formatMoney(calculatedRefund, cur)})`}
          </button>
        </form>

        {/* Refund Log */}
        <div className={`${panelClass} lg:col-span-2 overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col gap-3">
            <DateRangeFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={(from, to) => {
                setDateFrom(from);
                setDateTo(to);
              }}
              compact
            />
            <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100">Refund Log</h2>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <SearchField
                  value={search}
                  onChange={setSearch}
                  placeholder="Search receipt, customer, or medicine..."
                  className="sm:w-64"
                />
                <select
                  value={restockFilter}
                  onChange={(e) => setRestockFilter(e.target.value as any)}
                  className={selectClass}
                >
                  <option value="all">All Types</option>
                  <option value="restocked">Restocked</option>
                  <option value="written-off">Written Off</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading && returns.length === 0 ? (
              <p className="p-8 text-center text-xs text-gray-400">Loading refund log from SQLite...</p>
            ) : returns.length === 0 ? (
              <p className="p-8 text-center text-xs text-gray-400">No matching returns recorded.</p>
            ) : (
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Receipt</th>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5">Customer</th>
                    <th className="p-3.5">Returned Items & Reason</th>
                    <th className="p-3.5">Restocked</th>
                    <th className="p-3.5 pr-5 text-right">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
                  {returns.map((ret) => (
                    <tr key={ret.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                      <td className="p-3.5 pl-5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <Link href={`/dashboard/sales/${ret.saleId}`} className="hover:underline">
                          {ret.receiptNo}
                        </Link>
                      </td>
                      <td className="p-3.5 text-xs text-gray-500">{formatDateShort(ret.date)}</td>
                      <td className="p-3.5 text-gray-800 dark:text-slate-200 font-medium">{ret.customerName}</td>
                      <td className="p-3.5 text-xs text-gray-500 dark:text-slate-400">
                        <p className="font-medium text-gray-700 dark:text-slate-300">
                          {ret.items
                            .map((it) => `${it.medicineName} × ${it.quantity}${it.unitName ? ` ${it.unitName}` : ""}`)
                            .join(", ")}
                        </p>
                        <p className="text-[11px] text-gray-400">{ret.reason}</p>
                      </td>
                      <td className="p-3.5">
                        <StatusBadge
                          label={ret.restocked ? "Restocked" : "Written off"}
                          tone={ret.restocked ? "success" : "warning"}
                        />
                      </td>
                      <td className="p-3.5 pr-5 text-right font-semibold text-red-600 dark:text-red-400">
                        {formatMoney(ret.totalRefund, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SalesReturnsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-400">Loading returns...</div>}>
      <ReturnsContent />
    </Suspense>
  );
}
