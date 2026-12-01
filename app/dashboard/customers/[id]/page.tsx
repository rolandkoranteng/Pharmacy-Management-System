"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Users } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  formatMoney,
  panelClass,
  secondaryBtnClass,
} from "@/components/pharma/ui-kit";

type CustomerDetail = {
  id: string;
  name: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  allergies: string;
  notes: string;
  joinedDate: string;
  sales: Array<{
    id: string;
    receiptNo: string;
    date: string;
    paymentMethod: string;
    total: number;
    status: string;
  }>;
  prescriptions: Array<{
    id: string;
    rxNumber: string;
    diagnosis: string;
    prescriberName: string;
    status: string;
    createdAt: string;
  }>;
};

export default function CustomerDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { db, currentUser, hydrated } = usePharma();
  const cur = db.settings.currency;

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.customers.getById(id);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setCustomer(res.data);
      } else {
        const res = await fetch(`/api/customers/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Customer not found.");
          return;
        }
        setCustomer(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load customer profile.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadCustomer();
  }, [hydrated, currentUser, loadCustomer]);

  if (loading && !customer) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center text-sm text-gray-400">
        Loading customer profile from SQLite...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">{errorMsg || "Customer not found."}</p>
        <Link href="/dashboard/customers" className={secondaryBtnClass}>Back to Customers</Link>
      </div>
    );
  }

  const sales = customer.sales ?? [];
  const rxs = customer.prescriptions ?? [];

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<Users className="h-5 w-5" />}
        title={customer.name}
        description={`${customer.phone} · ${customer.address || "No address on file"}`}
        actions={
          <>
            <button type="button" onClick={() => void loadCustomer()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/customers" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Customers
            </Link>
          </>
        }
      />

      <div className={`${panelClass} p-5 mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs`}>
        <div>
          <p className="text-gray-400">Allergies</p>
          <p className="font-semibold text-amber-600 dark:text-amber-400 mt-1">{customer.allergies || "None"}</p>
        </div>
        <div>
          <p className="text-gray-400">Email</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{customer.email || "—"}</p>
        </div>
        <div>
          <p className="text-gray-400">Clinical Notes</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{customer.notes || "—"}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`${panelClass} overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Purchase History ({sales.length})</h2>
          </div>
          <div className="divide-y divide-black/5 dark:divide-white/5">
            {sales.length === 0 ? (
              <p className="p-6 text-xs text-gray-400 text-center">No sales yet.</p>
            ) : (
              sales.map((s) => (
                <div key={s.id} className="p-4 flex items-center justify-between">
                  <div>
                    <Link
                      href={`/dashboard/sales/${s.id}`}
                      className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {s.receiptNo}
                    </Link>
                    <p className="text-xs text-gray-400">
                      {formatDateShort(s.date)} · {s.paymentMethod}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-gray-900 dark:text-slate-100">{formatMoney(s.total, cur)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className={`${panelClass} overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Prescriptions ({rxs.length})</h2>
          </div>
          <div className="divide-y divide-black/5 dark:divide-white/5">
            {rxs.length === 0 ? (
              <p className="p-6 text-xs text-gray-400 text-center">No prescriptions on file.</p>
            ) : (
              rxs.map((rx) => (
                <div key={rx.id} className="p-4 flex items-center justify-between">
                  <div>
                    <Link
                      href={`/dashboard/prescriptions/${rx.id}`}
                      className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {rx.rxNumber}
                    </Link>
                    <p className="text-xs text-gray-400">
                      {rx.diagnosis} · {rx.prescriberName}
                    </p>
                  </div>
                  <StatusBadge label={rx.status} tone={rx.status === "Dispensed" ? "success" : "warning"} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
