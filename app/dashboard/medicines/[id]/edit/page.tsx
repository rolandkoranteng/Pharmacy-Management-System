"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Pill } from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { MedicineForm } from "@/components/pharma/medicine-form";
import { PageHeader, secondaryBtnClass } from "@/components/pharma/ui-kit";

export default function EditMedicinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { db } = usePharma();
  const med = db.medicines.find((m) => m.id === id);

  if (!med) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-sm text-gray-500 mb-4">Medicine not found.</p>
        <Link href="/dashboard/medicines" className={secondaryBtnClass}>Back to Medicines</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<Pill className="h-5 w-5" />}
        title={`Edit ${med.name}`}
        description="Update catalog specification, pricing, reorder thresholds, and stock batches."
        actions={
          <Link href={`/dashboard/medicines/${med.id}`} className={secondaryBtnClass}>
            <ArrowLeft className="h-4 w-4" /> Back to Details
          </Link>
        }
      />
      <MedicineForm initial={med} />
    </div>
  );
}
