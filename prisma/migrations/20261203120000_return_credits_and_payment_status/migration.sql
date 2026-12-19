-- Returns on part-paid sales first cancel the unpaid balance; track that separately from cash refunds.
ALTER TABLE "Sale" ADD COLUMN "creditedAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SaleReturn" ADD COLUMN "creditApplied" INTEGER NOT NULL DEFAULT 0;

-- Payment rows linked to a sale or purchase record money that was actually received or paid.
-- Earlier versions marked deposits on part-paid sales/purchases as "Outstanding", double-counting them.
UPDATE "Payment" SET "status" = 'Paid'
WHERE "status" = 'Outstanding' AND ("saleId" IS NOT NULL OR "purchaseId" IS NOT NULL);
