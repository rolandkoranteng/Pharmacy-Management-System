"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Plus, Save, Trash2 } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { NumberInput, PageHeader, inputClass, panelClass, primaryBtnClass, secondaryBtnClass, selectClass } from "@/components/pharma/ui-kit";

export default function NewPrescriptionPage() {
  const router = useRouter();
  const { db, createPrescription } = usePharma();

  const [customerId, setCustomerId] = useState(db.customers[0]?.id ?? "");
  const [prescriberName, setPrescriberName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState([
    {
      medicineId: db.medicines[0]?.id ?? "",
      dosage: "",
      duration: "",
      quantity: 1,
    },
  ]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const customer = db.customers.find((c) => c.id === customerId);
    const created = await createPrescription({
      date: new Date().toISOString().slice(0, 10),
      customerId,
      customerName: customer?.name ?? "Patient",
      prescriberName,
      clinicName,
      diagnosis,
      notes,
      items: items.map((it) => ({
        ...it,
        dosage: it.dosage.trim() || "As directed",
        medicineName: db.medicines.find((m) => m.id === it.medicineId)?.name ?? "Medicine",
        dispensed: false,
      })),
    });
    setPrescriberName("");
    setClinicName("");
    setDiagnosis("");
    setNotes("");
    setItems([
      {
        medicineId: db.medicines[0]?.id ?? "",
        dosage: "",
        duration: "",
        quantity: 1,
      },
    ]);
    router.push(`/dashboard/prescriptions/${created.id}`);
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<FileText className="h-5 w-5" />}
        title="New Prescription"
        description="Log a patient prescription and prescribed dosage regimen."
        actions={<Link href="/dashboard/prescriptions" className={secondaryBtnClass}>Cancel</Link>}
      />

      <form onSubmit={handleSubmit} autoComplete="off" className={`${panelClass} p-6 flex flex-col gap-5`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Patient</label>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={`${selectClass} w-full`}>
              {db.customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Prescriber Name *</label>
            <input required value={prescriberName} onChange={(e) => setPrescriberName(e.target.value)} placeholder="Dr. Evelyn Darko" className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Hospital / Clinic</label>
            <input value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="Nyaho Medical Centre" className={inputClass} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Diagnosis / Indication</label>
            <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-slate-100">Prescribed Medicines</h3>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  { medicineId: db.medicines[0]?.id ?? "", dosage: "", duration: "", quantity: 1 },
                ])
              }
              className={secondaryBtnClass}
            >
              <Plus className="h-3.5 w-3.5" /> Add Medicine
            </button>
          </div>
          <div className="flex flex-col gap-3">
            {items.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 rounded-xl bg-gray-50 dark:bg-[#151b2b]">
                <div className="sm:col-span-4">
                  <label className="text-[11px] text-gray-500 mb-1 block">Medicine</label>
                  <select
                    value={line.medicineId}
                    onChange={(e) =>
                      setItems((prev) => prev.map((p, i) => (i === idx ? { ...p, medicineId: e.target.value } : p)))
                    }
                    className={`${selectClass} w-full`}
                  >
                    {db.medicines.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="text-[11px] text-gray-500 mb-1 block">Dosage Sig</label>
                  <input
                    required
                    value={line.dosage}
                    onChange={(e) =>
                      setItems((prev) => prev.map((p, i) => (i === idx ? { ...p, dosage: e.target.value } : p)))
                    }
                    placeholder="e.g. 1 tab BD x 7 days"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="text-[11px] text-gray-500 mb-1 block">Packs Qty</label>
                  <NumberInput
                    min={1}
                    integer
                    emptyValue={1}
                    value={line.quantity}
                    onValueChange={(nextQty) =>
                      setItems((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, quantity: nextQty } : p))
                      )
                    }
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="p-2 text-gray-400 hover:text-red-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Counseling Notes</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </div>

        <div className="flex justify-end gap-3">
          <Link href="/dashboard/prescriptions" className={secondaryBtnClass}>Cancel</Link>
          <button type="submit" className={primaryBtnClass}><Save className="h-4 w-4" /> Save Prescription</button>
        </div>
      </form>
    </div>
  );
}
