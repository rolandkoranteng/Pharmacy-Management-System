-- AlterTable
ALTER TABLE "PharmacySettings" ADD COLUMN "ownerEmail" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PharmacySettings" ADD COLUMN "ownerPhone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PharmacySettings" ADD COLUMN "allowPartialPayments" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PharmacySettings" ADD COLUMN "notifyLowStock" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PharmacySettings" ADD COLUMN "notifyExpiry" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PharmacySettings" ADD COLUMN "sessionTimeoutMinutes" INTEGER NOT NULL DEFAULT 30;
