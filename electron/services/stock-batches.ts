import type { getPrisma } from "../database/prisma";
import { NO_EXPIRY_DATE, parseDateInput, ServiceError } from "./context";

type Tx = Pick<Awaited<ReturnType<typeof getPrisma>>, "medicineBatch" | "stockMovement">;

/**
 * Returns a batch number that is free for this medicine, e.g. "B20261223", then "B20261223-2", ...
 * Used when the user leaves the batch number blank.
 */
export async function generateBatchNumber(tx: Pick<Tx, "medicineBatch">, medicineId: string): Promise<string> {
  const d = new Date();
  const base = `B${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const taken = new Set(
    (
      await tx.medicineBatch.findMany({
        where: { medicineId, batchNumber: { startsWith: base } },
        select: { batchNumber: true },
      })
    ).map((b) => b.batchNumber.toLowerCase())
  );
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Throws if another batch of the same medicine already uses this batch number. */
export async function assertBatchNumberFree(
  tx: Pick<Tx, "medicineBatch">,
  medicineId: string,
  batchNumber: string,
  excludeBatchId?: string
): Promise<void> {
  const clash = await tx.medicineBatch.findFirst({
    where: { medicineId, batchNumber, ...(excludeBatchId ? { id: { not: excludeBatchId } } : {}) },
    select: { id: true },
  });
  if (clash) {
    throw new ServiceError("DUPLICATE_BATCH", `Batch number "${batchNumber}" already exists for this medicine.`);
  }
}

/**
 * The expiry date to store for a batch. Products marked "does not expire" always get the no-expiry date;
 * for every other product the expiry date is mandatory, so a forgotten date can never mean "does not expire".
 */
export function resolveBatchExpiry(value: string | null | undefined, noExpiry: boolean, label: string): Date {
  if (noExpiry) return NO_EXPIRY_DATE;
  if (!value?.trim()) {
    throw new ServiceError(
      "EXPIRY_REQUIRED",
      `Enter the expiry date for ${label}. If this product does not expire, tick "This product does not expire" on the medicine first.`
    );
  }
  return parseDateInput(value.trim(), `Expiry date for ${label}`);
}

/**
 * Creates a new stock batch with `quantity` units and logs the stock movement.
 * A blank batch number is generated; the expiry date is required unless the medicine is marked `noExpiry`.
 */
export async function createStockBatch(
  tx: Tx,
  input: {
    medicineId: string;
    batchNumber?: string;
    /** Required unless `noExpiry`. */
    expiryDate?: string;
    /** The medicine does not expire: the batch gets no expiry date. */
    noExpiry: boolean;
    quantity: number;
    costPrice: number; // pesewas
    sellingPrice: number; // pesewas
    supplierId?: string | null;
    movementType: "PURCHASE" | "ADJUSTMENT";
    reference: string;
    reason: string;
    userId: string;
  }
) {
  const batchNumber = input.batchNumber?.trim() || (await generateBatchNumber(tx, input.medicineId));
  const expiryDate = resolveBatchExpiry(input.expiryDate, input.noExpiry, `batch ${batchNumber}`);
  await assertBatchNumberFree(tx, input.medicineId, batchNumber);

  const batch = await tx.medicineBatch.create({
    data: {
      medicineId: input.medicineId,
      batchNumber,
      expiryDate,
      quantity: input.quantity,
      costPrice: input.costPrice,
      sellingPrice: input.sellingPrice,
      supplierId: input.supplierId || null,
    },
  });
  await tx.stockMovement.create({
    data: {
      medicineId: input.medicineId,
      batchId: batch.id,
      movementType: input.movementType,
      quantity: input.quantity,
      previousQuantity: 0,
      newQuantity: input.quantity,
      reference: input.reference,
      reason: input.reason,
      userId: input.userId,
    },
  });
  return batch;
}
