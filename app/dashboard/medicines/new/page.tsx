"use client";

import Link from "next/link";
import { ArrowLeft, Pill } from "lucide-react";
import { MedicineForm } from "@/components/pharma/medicine-form";
import { PageHeader, secondaryBtnClass } from "@/components/pharma/ui-kit";

export default function AddMedicinePage() {
  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        icon={<Pill className="h-5 w-5" />}
        title="Add New Medicine"
        description="Register a new medicine SKU with pricing, unit metadata, and opening stock batch."
        actions={
          <Link href="/dashboard/medicines" className={secondaryBtnClass}>
            <ArrowLeft className="h-4 w-4" /> All Medicines
          </Link>
        }
      />
      <MedicineForm />
    </div>
  );
}
