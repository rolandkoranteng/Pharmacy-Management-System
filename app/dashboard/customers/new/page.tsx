"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users, Save } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { PageHeader, inputClass, panelClass, primaryBtnClass, secondaryBtnClass } from "@/components/pharma/ui-kit";

export default function AddCustomerPage() {
  const router = useRouter();
  const { addCustomer } = usePharma();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [allergies, setAllergies] = useState("None known");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const created = await addCustomer({ name, phone, email, address, allergies, notes });
    router.push(`/dashboard/customers/${created.id}`);
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        icon={<Users className="h-5 w-5" />}
        title="Add Customer"
        description="Register a patient or regular retail customer."
        actions={<Link href="/dashboard/customers" className={secondaryBtnClass}>Cancel</Link>}
      />

      <form onSubmit={handleSubmit} className={`${panelClass} p-6 grid grid-cols-1 sm:grid-cols-2 gap-4`}>
        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Full Name *</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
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
          <Link href="/dashboard/customers" className={secondaryBtnClass}>Cancel</Link>
          <button type="submit" className={primaryBtnClass}><Save className="h-4 w-4" /> Save Customer</button>
        </div>
      </form>
    </div>
  );
}
