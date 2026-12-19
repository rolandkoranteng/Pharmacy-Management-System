"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Pencil, RefreshCw, Save, Trash2, Users, X } from "lucide-react";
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
  const router = useRouter();
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const cur = db.settings.currency;
  const canDelete = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [allergies, setAllergies] = useState("");
  const [notes, setNotes] = useState("");

  const syncForm = useCallback((c: CustomerDetail) => {
    setFullName(c.fullName || c.name);
    setPhone(c.phone);
    setEmail(c.email);
    setAddress(c.address);
    setAllergies(c.allergies);
    setNotes(c.notes);
  }, []);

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
        syncForm(res.data);
      } else {
        const res = await fetch(`/api/customers/${id}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Customer not found.");
          return;
        }
        setCustomer(json.data);
        syncForm(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load customer profile.");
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
    void loadCustomer();
  }, [hydrated, currentUser, loadCustomer]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!customer || saving) return;
    setErrorMsg("");
    setStatusMsg("");
    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        allergies: allergies.trim() || "None known",
        notes: notes.trim(),
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.customers.update(customer.id, payload);
        if (!res.ok) throw new Error(res.error);
        setCustomer(res.data);
        syncForm(res.data);
      } else {
        const res = await fetch(`/api/customers/${customer.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to update customer.");
        setCustomer(json.data);
        syncForm(json.data);
      }
      setEditing(false);
      setStatusMsg(`Updated customer "${payload.fullName}".`);
      await refreshFromBackend();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update customer.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!customer || !canDelete || deleting) return;
    const confirmed = window.confirm(
      `Delete customer "${customer.name}" (${customer.phone})?\n\nCustomers with existing sales or prescriptions cannot be deleted. This cannot be undone.`
    );
    if (!confirmed) return;

    setErrorMsg("");
    setDeleting(true);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.customers.delete(customer.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/customers/${customer.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete customer.");
      }
      await refreshFromBackend();
      router.push("/dashboard/customers");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete customer.");
      setDeleting(false);
    }
  }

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
            <button
              type="button"
              onClick={() => {
                if (editing && customer) syncForm(customer);
                setEditing((v) => !v);
              }}
              className={editing ? secondaryBtnClass : primaryBtnClass}
            >
              {editing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
              {editing ? "Cancel Edit" : "Edit Customer"}
            </button>
            {canDelete && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border-[0.5px] border-red-200/70 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" /> {deleting ? "Deleting..." : "Delete"}
              </button>
            )}
            <Link href="/dashboard/customers" className={secondaryBtnClass}>
              <ArrowLeft className="h-4 w-4" /> All Customers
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

      {editing && (
        <form onSubmit={handleSaveEdit} autoComplete="off" className={`${panelClass} p-6 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
          <div className="sm:col-span-2 flex items-center justify-between pb-2 border-b-[0.5px] border-black/5 dark:border-white/5">
            <h2 className="text-sm font-bold text-gray-900 dark:text-slate-100">Edit Customer Profile</h2>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Full Name *</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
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
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Known Allergies</label>
            <input value={allergies} onChange={(e) => setAllergies(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                syncForm(customer);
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
