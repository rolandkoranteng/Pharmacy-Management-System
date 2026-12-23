"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer, RotateCcw } from "lucide-react";
import { PharmaCareMark } from "@/components/pharma/pharmacare-logo";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/pharma/ui-kit";

type SaleRecord = {
  id: string;
  receiptNo: string;
  date: string;
  customerName: string;
  cashierName?: string;
  paymentMethod: string;
  status: "Completed" | "Partial" | "Returned";
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountPaid: number;
  change?: number;
  items: Array<{
    medicineId: string;
    medicineName: string;
    unitName?: string;
    unitSize?: number;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
};

export default function SaleReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { db, currentUser, hydrated } = usePharma();
  const [sale, setSale] = useState<SaleRecord | null>(null);
  const [receiptSettings, setReceiptSettings] = useState(db.settings);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    let active = true;
    (async () => {
      try {
        const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
        if (api) {
          const [saleRes, settingsRes] = await Promise.all([
            api.sales.getById(id),
            api.settings.get(),
          ]);
          if (active && saleRes.ok) {
            setSale(saleRes.data);
          }
          if (active && settingsRes.ok) {
            setReceiptSettings((prev) => ({ ...prev, ...settingsRes.data }));
          }
        } else {
          const res = await fetch(`/api/sales/${encodeURIComponent(id)}`, { cache: "no-store" });
          const json = await res.json();
          if (active && json.ok) {
            setSale(json.data.sale);
            if (json.data.settings) {
              setReceiptSettings((prev) => ({ ...prev, ...json.data.settings }));
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, hydrated, currentUser]);

  const cur = receiptSettings.currency;

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center text-xs text-gray-400">
        Loading receipt from SQLite...
      </div>
    );
  }

  if (!sale) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">Receipt not found.</p>
        <Link href="/dashboard/sales" className={secondaryBtnClass}>
          Back to Sales History
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        title={`Receipt ${sale.receiptNo}`}
        description={`Issued ${formatDateShort(sale.date)} · ${sale.customerName}`}
        actions={
          <>
            <Link href="/dashboard/sales" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> Sales History
            </Link>
            <Link href={`/dashboard/sales/returns?saleId=${sale.id}`} className={secondaryBtnClass}>
              <RotateCcw className="h-4 w-4" /> Process Return
            </Link>
            <button type="button" onClick={() => window.print()} className={primaryBtnClass}>
              <Printer className="h-4 w-4" /> Print Receipt
            </button>
          </>
        }
      />

      <div className={`${panelClass} p-6 sm:p-8`}>
        <div className="flex items-start justify-between border-b-[0.5px] border-black/10 dark:border-white/10 pb-5 mb-5">
          <div className="flex items-center gap-3">
            <PharmaCareMark className="w-10 h-10 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-slate-100">{receiptSettings.pharmacyName}</h2>
              <p className="text-xs text-gray-500 dark:text-slate-400">{receiptSettings.address}</p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {receiptSettings.phone} · License: {receiptSettings.licenseNumber}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">{sale.receiptNo}</p>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{formatDateShort(sale.date)}</p>
            <div className="mt-1.5">
              <StatusBadge
                label={sale.status}
                tone={sale.status === "Completed" ? "success" : sale.status === "Partial" ? "warning" : "danger"}
              />
            </div>
          </div>
        </div>

        <p className="text-xs italic text-gray-500 dark:text-slate-400 mb-4">{receiptSettings.receiptHeader}</p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6 text-xs">
          <div>
            <p className="text-gray-400">Customer</p>
            <p className="font-semibold text-gray-900 dark:text-slate-100 mt-0.5">{sale.customerName}</p>
          </div>
          <div>
            <p className="text-gray-400">Payment Method</p>
            <p className="font-semibold text-gray-900 dark:text-slate-100 mt-0.5">{sale.paymentMethod}</p>
          </div>
          {receiptSettings.showPharmacistOnReceipt && (
            <div>
              <p className="text-gray-400">Dispensed By</p>
              <p className="font-semibold text-gray-900 dark:text-slate-100 mt-0.5">
                {sale.cashierName ?? receiptSettings.ownerName}
              </p>
            </div>
          )}
        </div>

        <table className="w-full text-left border-collapse mb-6">
          <thead>
            <tr className="border-b-[0.5px] border-black/10 dark:border-white/10 text-xs text-gray-500 dark:text-slate-400">
              <th className="py-2">Medicine</th>
              <th className="py-2 text-center">Qty</th>
              <th className="py-2 text-right">Unit Price</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
            {sale.items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-3 font-medium text-gray-900 dark:text-slate-100">{item.medicineName}</td>
                <td className="py-3 text-center text-gray-600 dark:text-slate-300">
                  {item.quantity}
                  {item.unitName ? ` ${item.unitName}` : ""}
                </td>
                <td className="py-3 text-right text-gray-600 dark:text-slate-300">
                  {formatMoney(item.unitPrice, cur)}
                  {item.unitName && <span className="text-[11px] text-gray-400"> / {item.unitName}</span>}
                </td>
                <td className="py-3 text-right font-semibold text-gray-900 dark:text-slate-100">
                  {formatMoney(item.total, cur)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="max-w-xs ml-auto flex flex-col gap-1.5 text-sm border-t-[0.5px] border-black/10 dark:border-white/10 pt-4">
          <div className="flex justify-between text-gray-500 dark:text-slate-400">
            <span>Subtotal</span>
            <span>{formatMoney(sale.subtotal, cur)}</span>
          </div>
          <div className="flex justify-between text-gray-500 dark:text-slate-400">
            <span>Discount</span>
            <span>- {formatMoney(sale.discount, cur)}</span>
          </div>
          {sale.tax > 0 && (
            <div className="flex justify-between text-gray-500 dark:text-slate-400">
              <span>Tax</span>
              <span>{formatMoney(sale.tax, cur)}</span>
            </div>
          )}
          <div className="flex justify-between text-gray-500 dark:text-slate-400">
            <span>Amount Paid</span>
            <span>{formatMoney(sale.amountPaid, cur)}</span>
          </div>
          {typeof sale.change === "number" && sale.change > 0 && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
              <span>Change Given</span>
              <span>{formatMoney(sale.change, cur)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base text-gray-900 dark:text-slate-100 pt-2 border-t-[0.5px] border-black/10 dark:border-white/10">
            <span>Total</span>
            <span>{formatMoney(sale.total, cur)}</span>
          </div>
        </div>

        <p className="mt-8 pt-4 border-t-[0.5px] border-black/5 dark:border-white/5 text-center text-xs text-gray-400">
          {receiptSettings.receiptFooter}
        </p>
      </div>
    </div>
  );
}
