"use client";
import { Pill } from "lucide-react";
import { MasterDataView } from "@/components/pharma/master-data-view";
import { MasterDataTabs } from "@/components/pharma/master-data-tabs";

export default function MasterDosageFormsPage() {
  return (
    <MasterDataView
      kind="dosageForms"
      title="Dosage Forms"
      description="Tablets, capsules, syrups, injections, and topical preparations."
      icon={<Pill className="h-5 w-5" />}
      tabs={<MasterDataTabs activeHref="/dashboard/master-data/dosage-forms" />}
    />
  );
}
