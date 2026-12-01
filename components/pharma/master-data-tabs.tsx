"use client";

import { usePharma } from "@/components/pharma/pharma-provider";
import { TabLinks } from "@/components/pharma/ui-kit";

export function MasterDataTabs({
  activeHref,
  counts,
}: {
  activeHref: string;
  counts?: {
    categories?: number;
    units?: number;
    dosageForms?: number;
    paymentMethods?: number;
  };
}) {
  const { db } = usePharma();
  return (
    <TabLinks
      activeHref={activeHref}
      items={[
        {
          label: "Categories",
          href: "/dashboard/master-data/categories",
          count: counts?.categories ?? db.categories.length,
        },
        {
          label: "Units",
          href: "/dashboard/master-data/units",
          count: counts?.units ?? db.units.length,
        },
        {
          label: "Dosage Forms",
          href: "/dashboard/master-data/dosage-forms",
          count: counts?.dosageForms ?? db.dosageForms.length,
        },
        {
          label: "Payment Methods",
          href: "/dashboard/master-data/payment-methods",
          count: counts?.paymentMethods ?? db.paymentMethods.length,
        },
      ]}
    />
  );
}
