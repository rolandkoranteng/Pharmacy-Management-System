"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, FileText, RefreshCw } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type PrescriptionDetail = {
  id: string;
  rxNumber: string;
  date: string;
  customerId: string;
  customerName: string;
  prescriberName: string;
  clinicName: string;
  diagnosis: string;
  notes: string;
  status: "Pending" | "Partially Dispensed" | "Dispensed";
  linkedSaleId: string | null;
  linkedReceiptNo: string | null;
  paymentMethods: string[];
  items: Array<{
    medicineId: string;
    medicineName: string;
    dosage: string;
    duration: string;
    quantity: number;
    dispensed: boolean;
  }>;
};

export default function PrescriptionDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { currentUser, hydrated, refreshFromBackend } = usePharma();
  const canDispense = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [rx, setRx] = useState<PrescriptionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [dispensing, setDispensing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");

  const loadRx = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      let nextRx: PrescriptionDetail | null = null;
      if (api) {
        const res = await api.prescriptions.getById(id);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        nextRx = res.data;
      } else {
        const res = await fetch(`/api/prescriptions/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Prescription not found.");
          return;
        }
        nextRx = json.data;
      }

      if (nextRx) {
        setRx(nextRx);
        setPaymentMethod((prev) =>
          prev && nextRx!.paymentMethods.includes(prev) ? prev : (nextRx!.paymentMethods[0] ?? "Cash")
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load prescription details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadRx();
  }, [hydrated, currentUser, loadRx]);

  async function handleDispense() {
    if (!rx || !canDispense || dispensing) return;
    setErrorMsg("");
    setDispensing(true);
    try {
      let sale: { id: string };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.prescriptions.dispense(rx.id, paymentMethod);
        if (!res.ok) throw new Error(res.error);
        sale = res.data;
      } else {
        const res = await fetch(`/api/prescriptions/${rx.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentMethod }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to dispense prescription.");
        sale = json.data;
      }
      await refreshFromBackend();
      router.push(`/dashboard/sales/${sale.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to dispense prescription.");
      setDispensing(false);
    }
  }

  if (loading && !rx) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center text-sm text-gray-400">
        Loading prescription details from SQLite...
      </div>
    );
  }

  if (!rx) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">{errorMsg || "Prescription not found."}</p>
        <Link href="/dashboard/prescriptions" className={secondaryBtnClass}>Back to Prescriptions</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<FileText className="h-5 w-5" />}
        title={`Prescription ${rx.rxNumber}`}
        description={`${rx.customerName} · ${rx.prescriberName}${rx.clinicName ? ` (${rx.clinicName})` : ""}`}
        actions={
          <>
            <button type="button" onClick={() => void loadRx()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/prescriptions" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Prescriptions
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

      <div className={`${panelClass} p-5 mb-6 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs`}>
        <div>
          <p className="text-gray-400">Date</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{formatDateShort(rx.date)}</p>
        </div>
        <div>
          <p className="text-gray-400">Diagnosis</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{rx.diagnosis || "—"}</p>
        </div>
        <div>
          <p className="text-gray-400">Counseling Notes</p>
          <p className="font-semibold text-gray-900 dark:text-slate-100 mt-1">{rx.notes || "—"}</p>
        </div>
        <div>
          <p className="text-gray-400">Status</p>
          <div className="mt-1 flex items-center gap-2">
            <StatusBadge label={rx.status} tone={rx.status === "Dispensed" ? "success" : "warning"} />
            {rx.linkedSaleId && rx.linkedReceiptNo && (
              <Link
                href={`/dashboard/sales/${rx.linkedSaleId}`}
                className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                {rx.linkedReceiptNo}
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className={`${panelClass} overflow-hidden mb-6`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Prescribed Items</h2>
        </div>
        <div className="divide-y divide-black/5 dark:divide-white/5">
          {rx.items.map((item, idx) => (
            <div key={idx} className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{item.medicineName}</p>
                <p className="text-xs text-gray-500">
                  Dosage: {item.dosage} · Duration: {item.duration} · Qty: {item.quantity}
                </p>
              </div>
              <StatusBadge label={item.dispensed ? "Dispensed" : "Pending"} tone={item.dispensed ? "success" : "warning"} />
            </div>
          ))}
        </div>
      </div>

      {rx.status !== "Dispensed" && canDispense && (
        <div className={`${panelClass} p-5 flex flex-wrap items-center justify-between gap-4`}>
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400">Payment Method:</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={selectClass}>
              {rx.paymentMethods.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => void handleDispense()} disabled={dispensing} className={primaryBtnClass}>
            <CheckCircle2 className="h-4 w-4" /> {dispensing ? "Dispensing..." : "Dispense & Generate Receipt"}
          </button>
        </div>
      )}
    </div>
  );
}
