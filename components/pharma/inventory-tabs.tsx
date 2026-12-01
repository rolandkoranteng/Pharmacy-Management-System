"use client";

import { getExpiryStatus, usePharma } from "@/components/pharma/pharma-provider";
import { TabLinks } from "@/components/pharma/ui-kit";

export type InventoryTabCounts = {
  overviewCount: number;
  batchesCount: number;
  lowStockCount: number;
  expiredCount: number;
  movementsCount: number;
};

export function InventoryTabs({
  activeHref,
  counts,
}: {
  activeHref: string;
  counts?: InventoryTabCounts | null;
}) {
  const { db, getMedicineStock } = usePharma();
  const lowCount = counts?.lowStockCount ?? db.medicines.filter((m) => getMedicineStock(m.id) <= m.reorderLevel).length;
  const expCount =
    counts?.expiredCount ??
    db.batches.filter(
      (b) => b.quantity > 0 && getExpiryStatus(b.expiryDate, db.settings.expiryAlertDays) !== "healthy"
    ).length;

  return (
    <TabLinks
      activeHref={activeHref}
      items={[
        { label: "Stock Overview", href: "/dashboard/inventory", count: counts?.overviewCount ?? db.medicines.length },
        { label: "Stock Batches", href: "/dashboard/inventory/batches", count: counts?.batchesCount ?? db.batches.length },
        { label: "Low Stock", href: "/dashboard/inventory/low-stock", count: lowCount },
        { label: "Expired & Expiring", href: "/dashboard/inventory/expired", count: expCount },
        { label: "Adjustments", href: "/dashboard/inventory/adjustments" },
        { label: "Movement History", href: "/dashboard/inventory/movements", count: counts?.movementsCount ?? db.movements.length },
      ]}
    />
  );
}
