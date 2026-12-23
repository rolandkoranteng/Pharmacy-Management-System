-- Products that do not expire (e.g. bandages, devices) are marked once on the medicine.
-- Every other medicine must have an expiry date on each batch of stock.
ALTER TABLE "Medicine" ADD COLUMN "noExpiry" BOOLEAN NOT NULL DEFAULT false;
