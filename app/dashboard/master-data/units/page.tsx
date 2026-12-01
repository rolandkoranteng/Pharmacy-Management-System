"use client";
import { Scale } from "lucide-react";
import { MasterDataView } from "@/components/pharma/master-data-view";
import { MasterDataTabs } from "@/components/pharma/master-data-tabs";

export default function MasterUnitsPage() {
  return (
    <MasterDataView
      kind="units"
      title="Units of Measurement"
      description="Packaging and dispensing units such as strips, packs, boxes, and bottles."
      icon={<Scale className="h-5 w-5" />}
      tabs={<MasterDataTabs activeHref="/dashboard/master-data/units" />}
    />
  );
}
