-- Cash drawer starts each day clean: whatever cash is left at the end of a day is treated as taken out,
-- except a float. Bank, Mobile Money and Card keep running balances.
ALTER TABLE "PharmacySettings" ADD COLUMN "cashDrawerResetSince" TEXT;
ALTER TABLE "PharmacySettings" ADD COLUMN "cashDrawerFloat" INTEGER NOT NULL DEFAULT 0;
-- On from the day this update is installed; earlier days keep their running balance.
UPDATE "PharmacySettings" SET "cashDrawerResetSince" = date('now');

-- Days closed by hand (cash counted, float left, note). Other days close automatically.
CREATE TABLE "CashClosing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" TEXT NOT NULL,
    "counted" INTEGER,
    "floatLeft" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "CashClosing_date_key" ON "CashClosing"("date");
