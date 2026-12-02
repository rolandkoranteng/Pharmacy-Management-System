"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, CheckCircle2, Plus, Save } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { PageHeader, inputClass, panelClass, primaryBtnClass, secondaryBtnClass } from "@/components/pharma/ui-kit";

export default function AddSupplierPage() {
  const router = useRouter();
  const { addSupplier } = usePharma();
  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("Net 30 Days");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  function resetForm() {
    setName("");
    setContactPerson("");
    setPhone("");
    setEmail("");
    setAddress("");
    setLicenseNo("");
    setPaymentTerms("Net 30 Days");
  }

  async function submitSupplier(addAnother: boolean) {
    if (submitting) return;
    setErrorMsg("");
    setSavedMsg("");
    setSubmitting(true);
    try {
      const created = await addSupplier({ name, contactPerson, phone, email, address, licenseNo, paymentTerms });
      resetForm();
      if (addAnother) {
        setSavedMsg(`Saved supplier "${created.name}". Ready for the next entry.`);
        return;
      }
      router.push(`/dashboard/suppliers/${created.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save supplier.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitSupplier(false);
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        icon={<Building2 className="h-5 w-5" />}
        title="Add Supplier"
        description="Register a licensed pharmaceutical wholesaler."
        actions={<Link href="/dashboard/suppliers" className={secondaryBtnClass}>Cancel</Link>}
      />

      {errorMsg && (
        <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-3.5 flex items-center gap-2.5 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedMsg && (
        <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-3.5 flex items-center gap-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} autoComplete="off" className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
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
        <div className="sm:col-span-2 flex flex-wrap justify-end gap-3 pt-2">
          <Link href="/dashboard/suppliers" className={secondaryBtnClass}>Cancel</Link>
          <button
            type="button"
            disabled={submitting || !name.trim() || !contactPerson.trim() || !phone.trim()}
            onClick={() => void submitSupplier(true)}
            className={secondaryBtnClass}
          >
            <Plus className="h-4 w-4" /> Save &amp; Add Another
          </button>
          <button type="submit" disabled={submitting} className={primaryBtnClass}>
            <Save className="h-4 w-4" /> {submitting ? "Saving..." : "Save Supplier"}
          </button>
        </div>
      </form>
    </div>
  );
}
