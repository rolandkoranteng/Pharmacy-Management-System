"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Save } from "lucide-react";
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const created = await addSupplier({ name, contactPerson, phone, email, address, licenseNo, paymentTerms });
    router.push(`/dashboard/suppliers/${created.id}`);
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        icon={<Building2 className="h-5 w-5" />}
        title="Add Supplier"
        description="Register a licensed pharmaceutical wholesaler."
        actions={<Link href="/dashboard/suppliers" className={secondaryBtnClass}>Cancel</Link>}
      />

      <form onSubmit={handleSubmit} className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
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
          <Link href="/dashboard/suppliers" className={secondaryBtnClass}>Cancel</Link>
          <button type="submit" className={primaryBtnClass}><Save className="h-4 w-4" /> Save Supplier</button>
        </div>
      </form>
    </div>
  );
}
