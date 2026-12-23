-- Sell medicines in more than one unit (e.g. by the tablet, the strip or the box).
-- Stock stays counted in each medicine's base unit (Medicine.unit); larger packs are listed here.
CREATE TABLE "MedicineSellUnit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "medicineId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "baseQuantity" INTEGER NOT NULL,
    "sellingPrice" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MedicineSellUnit_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MedicineSellUnit_medicineId_name_key" ON "MedicineSellUnit"("medicineId", "name");
CREATE INDEX "MedicineSellUnit_medicineId_idx" ON "MedicineSellUnit"("medicineId");

-- Which unit each sale line was sold in. Existing lines were sold in the medicine's base unit.
ALTER TABLE "SaleItem" ADD COLUMN "unitName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "SaleItem" ADD COLUMN "unitSize" INTEGER NOT NULL DEFAULT 1;
UPDATE "SaleItem" SET "unitName" = COALESCE((SELECT "unit" FROM "Medicine" WHERE "Medicine"."id" = "SaleItem"."medicineId"), '');

-- Which unit each purchase line was ordered in. Existing lines were ordered in the base unit.
ALTER TABLE "PurchaseItem" ADD COLUMN "unitName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PurchaseItem" ADD COLUMN "unitSize" INTEGER NOT NULL DEFAULT 1;
UPDATE "PurchaseItem" SET "unitName" = COALESCE((SELECT "unit" FROM "Medicine" WHERE "Medicine"."id" = "PurchaseItem"."medicineId"), '');
