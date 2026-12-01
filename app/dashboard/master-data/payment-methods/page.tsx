"use client";
import { CreditCard } from "lucide-react";
import { MasterDataView } from "@/components/pharma/master-data-view";
import { MasterDataTabs } from "@/components/pharma/master-data-tabs";

export default function MasterPaymentMethodsPage() {
  return (
    <MasterDataView
      kind="paymentMethods"
      title="Payment Methods"
      description="Configure accepted payment channels at POS and supplier settlement."
      icon={<CreditCard className="h-5 w-5" />}
      tabs={<MasterDataTabs activeHref="/dashboard/master-data/payment-methods" />}
    />
  );
}
