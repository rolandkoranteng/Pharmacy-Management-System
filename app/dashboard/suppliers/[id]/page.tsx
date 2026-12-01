"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, RefreshCw } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  formatMoney,
  panelClass,
  secondaryBtnClass,
} from "@/components/pharma/ui-kit";

type SupplierDetail = {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  licenseNo: string;
  paymentTerms: string;
  purchases: Array<{
    id: string;
    poNumber: string;
    date: string;
    status: "Ordered" | "Partial" | "Received";
    paymentStatus: "Paid" | "Pending" | "Partial";
    totalCost: number;
    paidAmount: number;
    balanceDue: number;
    itemCount: number;
  }>;
};

export default function SupplierDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { db, currentUser, hydrated } = usePharma();
  const cur = db.settings.currency;

  const [sup, setSup] = useState<SupplierDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadSupplier = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.suppliers.getById(id);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setSup(res.data);
      } else {
        const res = await fetch(`/api/suppliers/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Supplier not found.");
          return;
        }
        setSup(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load supplier profile.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadSupplier();
  }, [hydrated, currentUser, loadSupplier]);

  if (loading && !sup) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center text-sm text-gray-400">
        Loading supplier profile from SQLite...
      </div>
    );
  }

  if (!sup) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">{errorMsg || "Supplier not found."}</p>
        <Link href="/dashboard/suppliers" className={secondaryBtnClass}>Back to Suppliers</Link>
      </div>
    );
  }

  const orders = sup.purchases ?? [];

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<Building2 className="h-5 w-5" />}
        title={sup.name}
        description={`${sup.contactPerson} · ${sup.phone}${sup.licenseNo ? ` · ${sup.licenseNo}` : ""}`}
        actions={
          <>
            <button type="button" onClick={() => void loadSupplier()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/suppliers" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Suppliers
            </Link>
          </>
        }
      />

      <div className={`${panelClass} p-5 mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs`}>
        <div>
          <p className="text-gray-400">Email</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{sup.email || "—"}</p>
        </div>
        <div>
          <p className="text-gray-400">Payment Terms</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{sup.paymentTerms}</p>
        </div>
        <div>
          <p className="text-gray-400">Address</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{sup.address || "—"}</p>
        </div>
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Supplier Purchase History ({orders.length})</h2>
        </div>
        <div className="divide-y divide-black/5 dark:divide-white/5">
          {orders.length === 0 ? (
            <p className="p-6 text-xs text-gray-400 text-center">No purchase orders recorded for this supplier.</p>
          ) : (
            orders.map((po) => (
              <div key={po.id} className="p-4 flex items-center justify-between">
                <div>
                  <Link
                    href={`/dashboard/purchases/${po.id}`}
                    className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {po.poNumber}
                  </Link>
                  <p className="text-xs text-gray-400">
                    {formatDateShort(po.date)} · {po.itemCount} line(s)
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge label={po.status} tone={po.status === "Received" ? "success" : "info"} />
                  <span className="text-sm font-bold text-gray-900 dark:text-slate-100">{formatMoney(po.totalCost, cur)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
