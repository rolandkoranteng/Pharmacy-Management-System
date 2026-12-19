"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Building2, CheckCircle2, Pencil, RefreshCw, Save, Trash2, X } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  StatusBadge,
  formatDateShort,
  formatMoney,
  inputClass,
  panelClass,
  primaryBtnClass,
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
  const router = useRouter();
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const cur = db.settings.currency;
  const canEdit = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [sup, setSup] = useState<SupplierDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("Net 30 Days");
  const [address, setAddress] = useState("");

  const syncForm = useCallback((s: SupplierDetail) => {
    setName(s.name);
    setContactPerson(s.contactPerson);
    setPhone(s.phone);
    setEmail(s.email);
    setLicenseNo(s.licenseNo);
    setPaymentTerms(s.paymentTerms || "Net 30 Days");
    setAddress(s.address);
  }, []);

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
        syncForm(res.data);
      } else {
        const res = await fetch(`/api/suppliers/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Supplier not found.");
          return;
        }
        setSup(json.data);
        syncForm(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load supplier profile.");
    } finally {
      setLoading(false);
    }
  }, [id, syncForm]);

  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("edit") === "1") {
      setEditing(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadSupplier();
  }, [hydrated, currentUser, loadSupplier]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!sup || !canEdit || saving) return;
    setErrorMsg("");
    setStatusMsg("");
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        licenseNo: licenseNo.trim(),
        paymentTerms: paymentTerms.trim() || "Net 30 Days",
        address: address.trim(),
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.suppliers.update(sup.id, payload);
        if (!res.ok) throw new Error(res.error);
        setSup(res.data);
        syncForm(res.data);
      } else {
        const res = await fetch(`/api/suppliers/${sup.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to update supplier.");
        setSup(json.data);
        syncForm(json.data);
      }
      setEditing(false);
      setStatusMsg(`Updated supplier "${payload.name}".`);
      await refreshFromBackend();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update supplier.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!sup || !canEdit || deleting) return;
    const confirmed = window.confirm(
      `Delete supplier "${sup.name}"?\n\nSuppliers with existing purchase orders cannot be deleted. This cannot be undone.`
    );
    if (!confirmed) return;

    setErrorMsg("");
    setDeleting(true);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.suppliers.delete(sup.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/suppliers/${sup.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete supplier.");
      }
      await refreshFromBackend();
      router.push("/dashboard/suppliers");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete supplier.");
      setDeleting(false);
    }
  }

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
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (editing && sup) syncForm(sup);
                    setEditing((v) => !v);
                  }}
                  className={editing ? secondaryBtnClass : primaryBtnClass}
                >
                  {editing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                  {editing ? "Cancel Edit" : "Edit Supplier"}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border-[0.5px] border-red-200/70 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" /> {deleting ? "Deleting..." : "Delete"}
                </button>
              </>
            )}
            <Link href="/dashboard/suppliers" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Suppliers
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

      {statusMsg && (
        <div className="mb-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <p className="text-sm font-medium text-gray-800 dark:text-slate-200">{statusMsg}</p>
        </div>
      )}

      {editing && canEdit && (
        <form onSubmit={handleSaveEdit} autoComplete="off" className={`${panelClass} p-6 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
          <div className="sm:col-span-2 flex items-center justify-between pb-2 border-b-[0.5px] border-black/5 dark:border-white/5">
            <h2 className="text-sm font-bold text-gray-900 dark:text-slate-100">Edit Supplier Details</h2>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Company Name *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Contact Person *</label>
            <input required value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Phone *</label>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">FDA / Wholesale License</label>
            <input value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Payment Terms</label>
            <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                syncForm(sup);
                setEditing(false);
              }}
              className={secondaryBtnClass}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      )}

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
