import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import {
  buildCreatedAtRange,
  fromPesewas,
  isUniqueConstraintError,
  recordAudit,
  requireRole,
  requireSession,
  ServiceError,
  toPesewas,
  type SessionUser,
} from "./context";
import { CustomerService } from "./customers.service";
import { MedicineService } from "./medicines.service";
import { SettingsService } from "./settings.service";

/** Largest sale-level discount a CASHIER may apply without a pharmacist/admin, as % of the cart subtotal. */
export const CASHIER_MAX_DISCOUNT_PERCENT = 10;

const CreateSaleSchema = z.object({
  idempotencyKey: z.string().min(4).optional(),
  customerId: z.string().optional().nullable(),
  customerName: z.string().trim().optional().default("Walk-in Customer"),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        quantity: z.number().int().positive("Quantity must be at least 1"),
        /** Pack to sell in (MedicineSellUnit id). Omitted or null: the medicine's base unit. */
        sellUnitId: z.string().min(1).optional().nullable(),
      })
    )
    .min(1, "Cart cannot be empty"),
  discount: z.number().nonnegative().default(0),
  paymentMethod: z.string().min(1).default("Cash"),
  amountPaid: z.number().nonnegative(),
  prescriptionId: z.string().optional(),
});

const ReturnSchema = z.object({
  saleId: z.string().min(1),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        medicineName: z.string().min(1),
        /** Unit the line was sold in; omitted by older clients, meaning the base unit. */
        unitName: z.string().optional(),
        unitSize: z.number().int().positive().optional(),
        /** In the line's unit (e.g. 2 strips), not base units. */
        quantity: z.number().int().positive(),
        // Ignored for pricing: the refund value is always computed on the server from the original sale.
        refundAmount: z.number().nonnegative().optional(),
      })
    )
    .min(1, "Select at least one item to return"),
  reason: z.string().trim().min(2, "Return reason is required"),
  restock: z.boolean().default(true),
});

const ReturnsQuerySchema = z.object({
  search: z.string().optional().default(""),
  restocked: z.enum(["all", "restocked", "written-off"]).optional().default("all"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
});

const SalesHistoryQuerySchema = z.object({
  search: z.string().optional().default(""),
  status: z.enum(["All", "Completed", "Partial", "Returned"]).optional().default("All"),
  paymentMethod: z.string().optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(15),
});

type StoredReturnItem = {
  medicineId: string;
  medicineName: string;
  /** Empty for returns recorded before medicines could be sold in packs (base unit). */
  unitName: string;
  unitSize: number;
  /** In unitName. */
  quantity: number;
  refundAmount: number;
};

function parseReturnItems(json: string): StoredReturnItem[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p: Partial<StoredReturnItem>) => ({
      medicineId: String(p.medicineId ?? ""),
      medicineName: String(p.medicineName ?? ""),
      unitName: String(p.unitName ?? ""),
      unitSize: Math.max(1, Number(p.unitSize ?? 1) || 1),
      quantity: Number(p.quantity ?? 0),
      refundAmount: Number(p.refundAmount ?? 0),
    }));
  } catch {
    return [];
  }
}

type SaleItemRow = {
  medicineId: string;
  batchId: string;
  quantity: number;
  unitName: string;
  unitSize: number;
  unitPrice: number;
  subtotal: number;
  medicine: { name: string; unit: string };
};

/** One line as the customer bought it, e.g. "2 × Strip", rebuilt from its per-batch SaleItem rows. */
type SaleLine = {
  key: string;
  medicineId: string;
  medicineName: string;
  batchId: string;
  unitName: string;
  unitSize: number;
  baseQuantity: number;
  unitPricePesewas: number;
  subtotalPesewas: number;
};

function lineKey(medicineId: string, unitName: string, unitSize: number): string {
  return `${medicineId}::${unitName}::${unitSize}`;
}

function rowUnit(it: SaleItemRow): { unitName: string; unitSize: number } {
  return { unitName: it.unitName || it.medicine.unit, unitSize: Math.max(1, it.unitSize || 1) };
}

function groupSaleLines(items: SaleItemRow[]): SaleLine[] {
  const lines = new Map<string, SaleLine>();
  for (const it of items) {
    const { unitName, unitSize } = rowUnit(it);
    const key = lineKey(it.medicineId, unitName, unitSize);
    const line = lines.get(key);
    if (line) {
      line.baseQuantity += it.quantity;
      line.subtotalPesewas += it.subtotal;
    } else {
      lines.set(key, {
        key,
        medicineId: it.medicineId,
        medicineName: it.medicine.name,
        batchId: it.batchId,
        unitName,
        unitSize,
        baseQuantity: it.quantity,
        unitPricePesewas: it.unitPrice,
        subtotalPesewas: it.subtotal,
      });
    }
  }
  return Array.from(lines.values());
}

function soldUnits(line: { baseQuantity: number; unitSize: number }): number {
  return Number((line.baseQuantity / line.unitSize).toFixed(2));
}

function mapSaleLines(items: SaleItemRow[]) {
  return groupSaleLines(items).map((l) => ({
    medicineId: l.medicineId,
    medicineName: l.medicineName,
    batchId: l.batchId,
    unitName: l.unitName,
    unitSize: l.unitSize,
    quantity: soldUnits(l),
    baseQuantity: l.baseQuantity,
    unitPrice: fromPesewas(l.unitPricePesewas),
    total: fromPesewas(l.subtotalPesewas),
  }));
}

/**
 * Finds the sale line a return item refers to. Items without a unit come from returns recorded before
 * pack selling existed, when every line was in the base unit (size 1).
 */
function findLineForReturn(lines: SaleLine[], item: { medicineId: string; unitName?: string; unitSize?: number }) {
  const forMed = lines.filter((l) => l.medicineId === item.medicineId);
  if (item.unitName) {
    return forMed.find((l) => l.unitName === item.unitName && (!item.unitSize || l.unitSize === item.unitSize));
  }
  const size = item.unitSize ?? 1;
  return forMed.find((l) => l.unitSize === size) ?? (forMed.length === 1 ? forMed[0] : undefined);
}

/** Formats base units for messages, e.g. 23 tablets with a 10-tablet strip -> "2 Strip + 3 Tablet". */
function describeStock(baseQty: number, baseUnit: string, packs: Array<{ name: string; baseQuantity: number }>): string {
  if (baseQty <= 0) return `0 ${baseUnit}`;
  let rest = baseQty;
  const parts: string[] = [];
  for (const p of [...packs].sort((a, b) => b.baseQuantity - a.baseQuantity)) {
    const count = Math.floor(rest / p.baseQuantity);
    if (count > 0) {
      parts.push(`${count} ${p.name}`);
      rest -= count * p.baseQuantity;
    }
  }
  if (rest > 0) parts.push(`${rest} ${baseUnit}`);
  return parts.join(" + ");
}

export class SalesService {
  static async getPosCatalog(userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const [medicines, categories, customers, paymentMethods, settings] = await Promise.all([
      MedicineService.getAll(actor),
      MedicineService.getCategories(actor),
      CustomerService.getAll(actor),
      MedicineService.getMasterOptions("paymentMethod", actor),
      SettingsService.get(actor),
    ]);

    return {
      medicines,
      categories: categories.filter((c) => c.active),
      customers,
      paymentMethods: paymentMethods.filter((m) => m.active),
      settings: {
        currency: settings?.currency ?? "GH₵",
        taxRate: settings?.taxRate ?? 0,
        allowPartialPayments: settings?.allowPartialPayments ?? true,
        pharmacyName: settings?.pharmacyName ?? "PharmaCare Pharmacy",
        address: settings?.address ?? "",
        phone: settings?.phone ?? "",
        licenseNumber: settings?.licenseNumber ?? "",
        receiptHeader: settings?.receiptHeader ?? "",
        receiptFooter: settings?.receiptFooter ?? "",
        showPharmacistOnReceipt: settings?.showPharmacistOnReceipt ?? true,
      },
    };
  }

  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.sale.findMany({
      include: { items: { include: { medicine: true } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((s) => ({
      id: s.id,
      receiptNo: s.receiptNumber,
      date: s.createdAt.toISOString(),
      customerId: s.customerId ?? "walk-in",
      customerName: s.customerName,
      items: mapSaleLines(s.items),
      subtotal: fromPesewas(s.subtotal),
      discount: fromPesewas(s.discount),
      tax: fromPesewas(s.tax),
      total: fromPesewas(s.total),
      paymentMethod: s.paymentMethod,
      amountPaid: fromPesewas(s.amountPaid),
      change: fromPesewas(s.change),
      status: s.status as "Completed" | "Partial" | "Returned",
      prescriptionId: s.prescriptionId ?? undefined,
    }));
  }

  static async getSalesHistory(rawQuery: unknown = {}, userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const q = SalesHistoryQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const where: any = {};
    if (q.status !== "All") {
      where.status = q.status;
    }
    if (q.paymentMethod && q.paymentMethod !== "All") {
      where.paymentMethod = q.paymentMethod;
    }
    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    if (createdAtRange) {
      where.createdAt = createdAtRange;
    }
    const term = q.search.trim();
    if (term) {
      where.OR = [
        { receiptNumber: { contains: term } },
        { customerName: { contains: term } },
        { paymentMethod: { contains: term } },
        { items: { some: { medicine: { name: { contains: term } } } } },
      ];
    }

    const [matchingRows, returnsCount, settings, paymentMethods] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: { items: { include: { medicine: true } }, user: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.saleReturn.count(),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
      MedicineService.getMasterOptions("paymentMethod", actor),
    ]);

    const totalCount = matchingRows.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / q.pageSize));
    const safePage = Math.min(q.page, totalPages);
    const startIdx = (safePage - 1) * q.pageSize;
    const pagedRows = matchingRows.slice(startIdx, startIdx + q.pageSize);

    let completedCount = 0;
    let partialCount = 0;
    let returnedCount = 0;
    let grossPesewas = 0;
    let netPesewas = 0;

    for (const row of matchingRows) {
      grossPesewas += row.total;
      if (row.status === "Completed") {
        completedCount += 1;
        netPesewas += row.total;
      } else if (row.status === "Partial") {
        partialCount += 1;
        netPesewas += row.amountPaid;
      } else if (row.status === "Returned") {
        returnedCount += 1;
      }
    }

    return {
      sales: pagedRows.map((s) => ({
        id: s.id,
        receiptNo: s.receiptNumber,
        date: s.createdAt.toISOString(),
        customerId: s.customerId ?? "walk-in",
        customerName: s.customerName,
        cashierName: s.user?.fullName ?? "Pharmacist",
        items: mapSaleLines(s.items),
        subtotal: fromPesewas(s.subtotal),
        discount: fromPesewas(s.discount),
        tax: fromPesewas(s.tax),
        total: fromPesewas(s.total),
        paymentMethod: s.paymentMethod,
        amountPaid: fromPesewas(s.amountPaid),
        change: fromPesewas(s.change),
        status: s.status as "Completed" | "Partial" | "Returned",
        prescriptionId: s.prescriptionId ?? undefined,
      })),
      pagination: {
        page: safePage,
        pageSize: q.pageSize,
        totalCount,
        totalPages,
      },
      summary: {
        totalCount,
        completedCount,
        partialCount,
        returnedCount,
        grossRevenue: fromPesewas(grossPesewas),
        netRevenue: fromPesewas(netPesewas),
      },
      returnsCount,
      currency: settings?.currency ?? "GH₵",
      paymentMethods: paymentMethods.filter((m) => m.active).map((m) => m.name),
    };
  }

  static async getById(id: string, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const s = await prisma.sale.findUnique({
      where: { id },
      include: { items: { include: { medicine: true } }, user: true },
    });
    if (!s) throw new ServiceError("NOT_FOUND", "Sale receipt not found.");
    return {
      id: s.id,
      receiptNo: s.receiptNumber,
      date: s.createdAt.toISOString(),
      customerId: s.customerId ?? "walk-in",
      customerName: s.customerName,
      cashierName: s.user?.fullName ?? "Pharmacist",
      items: mapSaleLines(s.items),
      subtotal: fromPesewas(s.subtotal),
      discount: fromPesewas(s.discount),
      tax: fromPesewas(s.tax),
      total: fromPesewas(s.total),
      paymentMethod: s.paymentMethod,
      amountPaid: fromPesewas(s.amountPaid),
      change: fromPesewas(s.change),
      status: s.status as "Completed" | "Partial" | "Returned",
      prescriptionId: s.prescriptionId ?? undefined,
    };
  }

  /**
   * @param options.payInFull Server-side only (never reachable from IPC/HTTP input): record the sale as fully
   *   paid at the computed total, including tax. Used by prescription dispensing.
   */
  static async createSale(rawInput: unknown, userOverride?: SessionUser, options: { payInFull?: boolean } = {}) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST", "CASHIER"]);
    const input = CreateSaleSchema.parse(rawInput);
    const prisma = await getPrisma();

    // Prevent duplicate checkout submission via idempotency key
    if (input.idempotencyKey) {
      const existing = await prisma.sale.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) {
        return this.getById(existing.id, actor);
      }
    }

    const now = new Date();
    const discountPesewas = toPesewas(input.discount);

    let createdId: string;
    try {
      createdId = await this.createSaleInTransaction(prisma, input, actor, now, discountPesewas, options);
    } catch (err) {
      // A concurrent submission with the same idempotency key won the race: return that sale instead.
      if (input.idempotencyKey && isUniqueConstraintError(err, "idempotencyKey")) {
        const existing = await prisma.sale.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (existing) return this.getById(existing.id, actor);
      }
      throw err;
    }

    return this.getById(createdId, actor);
  }

  private static async createSaleInTransaction(
    prisma: Awaited<ReturnType<typeof getPrisma>>,
    input: z.infer<typeof CreateSaleSchema>,
    actor: SessionUser,
    now: Date,
    discountPesewas: number,
    options: { payInFull?: boolean }
  ): Promise<string> {
    return prisma.$transaction(async (tx) => {
      const settings = await tx.pharmacySettings.findUnique({ where: { id: "default" } });
      const taxRate = settings?.taxRate ?? 0;

      // Load and validate the linked prescription (if any) inside the transaction so that two
      // concurrent dispense attempts cannot both succeed.
      let prescription: { id: string; prescriptionNumber: string; items: Array<{ id: string; medicineId: string; dispensed: boolean }> } | null = null;
      if (input.prescriptionId) {
        prescription = await tx.prescription.findUnique({
          where: { id: input.prescriptionId },
          select: { id: true, prescriptionNumber: true, items: { select: { id: true, medicineId: true, dispensed: true } } },
        });
        if (!prescription) throw new ServiceError("NOT_FOUND", "Linked prescription not found.");
        const pendingMedIds = new Set(prescription.items.filter((i) => !i.dispensed).map((i) => i.medicineId));
        if (pendingMedIds.size === 0) {
          throw new ServiceError("ALREADY_DISPENSED", `Prescription ${prescription.prescriptionNumber} has already been dispensed.`);
        }
        for (const reqItem of input.items) {
          if (!pendingMedIds.has(reqItem.medicineId)) {
            throw new ServiceError(
              "INVALID_PRESCRIPTION_ITEM",
              `A cart item is not a pending line on prescription ${prescription.prescriptionNumber}.`
            );
          }
        }
      }
      const prescribedMedIds = new Set(prescription?.items.map((i) => i.medicineId) ?? []);
      const unprescribedRxOnly: string[] = [];

      let subtotalPesewas = 0;
      const itemAllocations: Array<{
        medicineId: string;
        medicineName: string;
        batchId: string;
        quantity: number;
        unitName: string;
        unitSize: number;
        unitPrice: number;
        unitCost: number;
        subtotal: number;
        previousQty: number;
        newQty: number;
      }> = [];

      for (const reqItem of input.items) {
        const med = await tx.medicine.findUnique({ where: { id: reqItem.medicineId }, include: { sellUnits: true } });
        if (!med || !med.isActive) {
          throw new ServiceError("NOT_FOUND", `Medicine ${reqItem.medicineId} not found.`);
        }

        // Resolve the unit sold: the base unit, or one of the medicine's packs (priced per pack).
        let unitName = med.unit;
        let unitSize = 1;
        let unitPrice = med.sellingPrice;
        if (reqItem.sellUnitId) {
          const pack = med.sellUnits.find((u) => u.id === reqItem.sellUnitId);
          if (!pack) {
            throw new ServiceError("INVALID_SELL_UNIT", `The selected pack is no longer available for ${med.name}. Refresh and try again.`);
          }
          unitName = pack.name;
          unitSize = pack.baseQuantity;
          unitPrice = pack.sellingPrice;
        }
        const baseQtyRequested = reqItem.quantity * unitSize;
        const lineTotal = reqItem.quantity * unitPrice;

        // Prescription-only medicines: cashiers may only sell them against a prescription.
        // Pharmacists/admins may dispense on professional judgement, which is audit-logged below.
        if (med.requiresPrescription && !prescribedMedIds.has(med.id)) {
          if (actor.role === "CASHIER") {
            throw new ServiceError(
              "PRESCRIPTION_REQUIRED",
              `${med.name} is a prescription-only medicine. A pharmacist must dispense it.`
            );
          }
          unprescribedRxOnly.push(med.name);
        }

        const allBatches = await tx.medicineBatch.findMany({
          where: { medicineId: med.id, quantity: { gt: 0 } },
          orderBy: { expiryDate: "asc" },
        });

        const validBatches = allBatches.filter((b) => b.expiryDate > now);
        const totalAvailable = validBatches.reduce((sum, b) => sum + b.quantity, 0);

        if (totalAvailable === 0 && allBatches.length > 0) {
          throw new ServiceError(
            "EXPIRED_STOCK",
            `Cannot sell ${med.name}: all remaining batches are expired.`
          );
        }
        if (totalAvailable < baseQtyRequested) {
          throw new ServiceError(
            "INSUFFICIENT_STOCK",
            `Insufficient non-expired stock for ${med.name}. Available: ${describeStock(totalAvailable, med.unit, med.sellUnits)}, ` +
              `requested: ${reqItem.quantity} ${unitName}${unitSize > 1 ? ` (${baseQtyRequested} ${med.unit})` : ""}.`
          );
        }

        // FEFO allocation across non-expired batches. A pack may come from more than one batch; the line
        // price is shared between the batch rows by quantity, with any rounding left on the last row.
        let remaining = baseQtyRequested;
        let lineCharged = 0;
        subtotalPesewas += lineTotal;
        for (const batch of validBatches) {
          if (remaining <= 0) break;
          const take = Math.min(batch.quantity, remaining);
          const newQty = batch.quantity - take;
          // Atomic guarded decrement: fails instead of overselling if another process changed this batch.
          const dec = await tx.medicineBatch.updateMany({
            where: { id: batch.id, quantity: { gte: take } },
            data: { quantity: { decrement: take } },
          });
          if (dec.count !== 1) {
            throw new ServiceError("STOCK_CHANGED", `Stock for ${med.name} changed while checking out. Please try again.`);
          }

          const isLastRow = take === remaining;
          const rowSubtotal = isLastRow
            ? lineTotal - lineCharged
            : Math.round((lineTotal * take) / baseQtyRequested);
          lineCharged += rowSubtotal;

          itemAllocations.push({
            medicineId: med.id,
            medicineName: med.name,
            batchId: batch.id,
            quantity: take,
            unitName,
            unitSize,
            unitPrice,
            unitCost: batch.costPrice,
            subtotal: rowSubtotal,
            previousQty: batch.quantity,
            newQty,
          });
          remaining -= take;
        }
      }

      if (discountPesewas > subtotalPesewas) {
        throw new ServiceError(
          "INVALID_DISCOUNT",
          `Discount (${fromPesewas(discountPesewas)}) cannot exceed the cart subtotal (${fromPesewas(subtotalPesewas)}).`
        );
      }
      if (
        actor.role === "CASHIER" &&
        discountPesewas > Math.round((subtotalPesewas * CASHIER_MAX_DISCOUNT_PERCENT) / 100)
      ) {
        throw new ServiceError(
          "DISCOUNT_NOT_ALLOWED",
          `Cashiers can give at most ${CASHIER_MAX_DISCOUNT_PERCENT}% discount. Ask a pharmacist or admin to approve a larger discount.`
        );
      }

      const taxablePesewas = Math.max(0, subtotalPesewas - discountPesewas);
      const taxPesewas = Math.round(taxablePesewas * (taxRate / 100));
      const totalPesewas = taxablePesewas + taxPesewas;
      const amountPaidPesewas = options.payInFull ? totalPesewas : toPesewas(input.amountPaid);

      let allowPartialPayments = true;
      try {
        const allowPartialRows = await tx.$queryRawUnsafe<Array<{ allowPartialPayments: number | boolean }>>(
          `SELECT "allowPartialPayments" FROM "PharmacySettings" WHERE "id" = 'default' LIMIT 1`
        );
        if (allowPartialRows.length > 0) {
          allowPartialPayments = Boolean(allowPartialRows[0].allowPartialPayments);
        }
      } catch {
        allowPartialPayments = true;
      }

      const resolvedCustomerId =
        input.customerId && input.customerId !== "walk-in" ? input.customerId : null;

      if (amountPaidPesewas < totalPesewas) {
        if (!allowPartialPayments) {
          throw new ServiceError(
            "INSUFFICIENT_PAYMENT",
            `Partial payments are disabled in Settings. Payment (${fromPesewas(amountPaidPesewas)}) must cover total due (${fromPesewas(totalPesewas)}).`
          );
        }
        // A balance owed must be attached to a registered customer, whatever the payment method,
        // otherwise there is nobody to collect it from.
        if (!resolvedCustomerId) {
          throw new ServiceError(
            "INSUFFICIENT_PAYMENT",
            `Amount paid (${fromPesewas(amountPaidPesewas)}) is less than total due (${fromPesewas(totalPesewas)}). Select a registered customer to record a partial credit sale.`
          );
        }
        const customer = await tx.customer.findUnique({ where: { id: resolvedCustomerId }, select: { id: true } });
        if (!customer) throw new ServiceError("NOT_FOUND", "Selected customer not found.");
      }

      const changePesewas =
        input.paymentMethod === "Cash" && amountPaidPesewas >= totalPesewas
          ? amountPaidPesewas - totalPesewas
          : 0;
      const recordedPaidPesewas = Math.min(amountPaidPesewas, totalPesewas);
      const saleStatus = recordedPaidPesewas >= totalPesewas ? "Completed" : "Partial";

      const count = await tx.sale.count();
      const year = now.getFullYear();
      const receiptNumber = `RCP-${year}-${String(count + 1).padStart(4, "0")}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const sale = await tx.sale.create({
        data: {
          receiptNumber,
          idempotencyKey: input.idempotencyKey ?? null,
          customerId: input.customerId && input.customerId !== "walk-in" ? input.customerId : null,
          customerName: input.customerName,
          userId: actor.id,
          subtotal: subtotalPesewas,
          discount: discountPesewas,
          tax: taxPesewas,
          total: totalPesewas,
          amountPaid: amountPaidPesewas,
          change: changePesewas,
          paymentMethod: input.paymentMethod,
          status: saleStatus,
          prescriptionId: input.prescriptionId ?? null,
        },
      });

      for (const alloc of itemAllocations) {
        await tx.saleItem.create({
          data: {
            saleId: sale.id,
            medicineId: alloc.medicineId,
            batchId: alloc.batchId,
            quantity: alloc.quantity,
            unitName: alloc.unitName,
            unitSize: alloc.unitSize,
            unitPrice: alloc.unitPrice,
            unitCost: alloc.unitCost,
            subtotal: alloc.subtotal,
          },
        });

        await tx.stockMovement.create({
          data: {
            medicineId: alloc.medicineId,
            batchId: alloc.batchId,
            movementType: input.prescriptionId ? "DISPENSE" : "SALE",
            quantity: -alloc.quantity,
            previousQuantity: alloc.previousQty,
            newQuantity: alloc.newQty,
            reference: receiptNumber,
            reason: `POS Sale ${receiptNumber}`,
            userId: actor.id,
          },
        });
      }

      // The payment row records money actually received, so it is always "Paid".
      // Any unpaid balance is tracked on the sale itself (status "Partial") as a receivable.
      if (recordedPaidPesewas > 0) {
        await tx.payment.create({
          data: {
            saleId: sale.id,
            amount: recordedPaidPesewas,
            paymentMethod: input.paymentMethod,
            reference: receiptNumber,
            status: "Paid",
          },
        });
      }

      if (prescription) {
        const soldMedIds = new Set(input.items.map((i) => i.medicineId));
        await tx.prescriptionItem.updateMany({
          where: { prescriptionId: prescription.id, medicineId: { in: Array.from(soldMedIds) } },
          data: { dispensed: true },
        });
        const stillPending = prescription.items.some((i) => !i.dispensed && !soldMedIds.has(i.medicineId));
        await tx.prescription.update({
          where: { id: prescription.id },
          data: { status: stillPending ? "Partially Dispensed" : "Dispensed" },
        });
      }

      if (unprescribedRxOnly.length > 0) {
        await recordAudit(tx, {
          userId: actor.id,
          actorName: actor.fullName,
          action: "RX_ONLY_WITHOUT_PRESCRIPTION",
          entity: "Sale",
          entityId: sale.id,
          details: `${actor.role} sold prescription-only item(s) without a linked prescription on ${receiptNumber}: ${unprescribedRxOnly.join(", ")}`,
        });
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_SALE",
        entity: "Sale",
        entityId: sale.id,
        details: `Completed ${receiptNumber} for ${input.customerName} (${fromPesewas(totalPesewas)})`,
      });

      return sale.id;
    });
  }

  static async processReturn(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = ReturnSchema.parse(rawInput);
    const prisma = await getPrisma();

    return prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: input.saleId },
        include: { items: { include: { medicine: true } }, returns: true },
      });
      if (!sale) throw new ServiceError("NOT_FOUND", "Original sale not found.");
      if (sale.status === "Returned") throw new ServiceError("ALREADY_RETURNED", "Sale has already been fully returned.");

      // Work per sale line (medicine + unit sold in), counting in base units so a strip and loose
      // tablets of the same medicine are tracked separately but restocked into the same batches.
      const lines = groupSaleLines(sale.items);
      const returnedBaseByLine = new Map<string, number>();
      let previouslyRefundedPesewas = 0;
      for (const prevRet of sale.returns) {
        previouslyRefundedPesewas += prevRet.totalRefund;
        for (const pi of parseReturnItems(prevRet.itemsJson)) {
          const line = findLineForReturn(lines, {
            medicineId: pi.medicineId,
            unitName: pi.unitName || undefined,
            unitSize: pi.unitSize,
          });
          if (!line) continue;
          returnedBaseByLine.set(line.key, (returnedBaseByLine.get(line.key) ?? 0) + pi.quantity * line.unitSize);
        }
      }

      // Validate requested return quantities against remaining returnable quantities
      const requested: Array<{ item: (typeof input.items)[number]; line: SaleLine; baseQty: number }> = [];
      const requestedBaseByLine = new Map<string, number>();
      for (const item of input.items) {
        const line = findLineForReturn(lines, item);
        if (!line) {
          throw new ServiceError(
            "INVALID_RETURN_ITEM",
            `${item.medicineName}${item.unitName ? ` (${item.unitName})` : ""} was not part of receipt ${sale.receiptNumber}.`
          );
        }
        const baseQty = item.quantity * line.unitSize;
        const alreadyRequested = requestedBaseByLine.get(line.key) ?? 0;
        const remainingBase = line.baseQuantity - (returnedBaseByLine.get(line.key) ?? 0) - alreadyRequested;
        if (baseQty > remainingBase) {
          const remainingUnits = Math.max(0, Math.floor(remainingBase / line.unitSize));
          throw new ServiceError(
            "EXCEEDS_SOLD_QUANTITY",
            `Cannot return ${item.quantity} ${line.unitName} of ${item.medicineName}; only ${remainingUnits} ${line.unitName} remain returnable.`
          );
        }
        requestedBaseByLine.set(line.key, alreadyRequested + baseQty);
        requested.push({ item, line, baseQty });
      }

      // Refund value is computed here from what was actually charged: each unit's share of the line
      // subtotal, scaled by total/subtotal so the sale-level discount and tax are apportioned fairly.
      const chargeRatio = sale.subtotal > 0 ? sale.total / sale.subtotal : 0;
      const pricedItems = requested.map(({ item, line, baseQty }) => ({
        medicineId: item.medicineId,
        medicineName: item.medicineName,
        unitName: line.unitName,
        unitSize: line.unitSize,
        quantity: item.quantity,
        valuePesewas:
          line.baseQuantity > 0
            ? Math.round(((line.subtotalPesewas * baseQty) / line.baseQuantity) * chargeRatio)
            : 0,
      }));

      const remainingValuePesewas = Math.max(0, sale.total - previouslyRefundedPesewas);
      const fullyReturned = lines.every(
        (l) => (returnedBaseByLine.get(l.key) ?? 0) + (requestedBaseByLine.get(l.key) ?? 0) >= l.baseQuantity
      );

      let totalRefundPesewas = pricedItems.reduce((s, i) => s + i.valuePesewas, 0);
      // Settle rounding so a full return gives back exactly what remains, and never more.
      if (fullyReturned || totalRefundPesewas > remainingValuePesewas) {
        const diff = remainingValuePesewas - totalRefundPesewas;
        totalRefundPesewas = remainingValuePesewas;
        if (pricedItems.length > 0) {
          const last = pricedItems[pricedItems.length - 1];
          last.valuePesewas = Math.max(0, last.valuePesewas + diff);
        }
      }

      // If the customer still owes on this sale, the returned value first cancels that debt;
      // only the remainder is paid back in cash.
      const collectedPesewas = Math.min(sale.amountPaid, sale.total);
      const outstandingPesewas = Math.max(0, sale.total - collectedPesewas - sale.creditedAmount);
      const creditAppliedPesewas = Math.min(totalRefundPesewas, outstandingPesewas);
      const cashRefundPesewas = totalRefundPesewas - creditAppliedPesewas;
      const storedItems = pricedItems.map(({ valuePesewas, ...rest }) => ({
        ...rest,
        refundAmount: fromPesewas(valuePesewas),
      }));

      if (input.restock) {
        // What earlier returns of this receipt already put back into each batch, so a second partial return
        // refills the batches that are still short instead of the first batch again.
        const restockedByBatch = new Map<string, number>();
        for (const mv of await tx.stockMovement.findMany({
          where: { reference: sale.receiptNumber, movementType: "RETURN" },
          select: { batchId: true, quantity: true },
        })) {
          if (mv.batchId) restockedByBatch.set(mv.batchId, (restockedByBatch.get(mv.batchId) ?? 0) + mv.quantity);
        }
        for (const { item, line, baseQty } of requested) {
          let remainingToRestock = baseQty;
          const matchingSaleItems = sale.items.filter((si) => {
            const u = rowUnit(si);
            return si.medicineId === line.medicineId && u.unitName === line.unitName && u.unitSize === line.unitSize;
          });
          for (const origItem of matchingSaleItems) {
            if (remainingToRestock <= 0) break;
            const alreadyBack = Math.min(origItem.quantity, restockedByBatch.get(origItem.batchId) ?? 0);
            restockedByBatch.set(origItem.batchId, (restockedByBatch.get(origItem.batchId) ?? 0) - alreadyBack);
            const room = origItem.quantity - alreadyBack;
            if (room <= 0) continue;
            const addQty = Math.min(room, remainingToRestock);
            const batch = await tx.medicineBatch.findUnique({ where: { id: origItem.batchId } });
            if (batch) {
              const updatedBatch = await tx.medicineBatch.update({
                where: { id: batch.id },
                data: { quantity: { increment: addQty } },
              });
              const newQty = updatedBatch.quantity;
              await tx.stockMovement.create({
                data: {
                  medicineId: item.medicineId,
                  batchId: batch.id,
                  movementType: "RETURN",
                  quantity: addQty,
                  previousQuantity: newQty - addQty,
                  newQuantity: newQty,
                  reference: sale.receiptNumber,
                  reason: `Return: ${input.reason}`,
                  userId: actor.id,
                },
              });
              remainingToRestock -= addQty;
            }
          }
        }
      }

      const ret = await tx.saleReturn.create({
        data: {
          saleId: sale.id,
          receiptNumber: sale.receiptNumber,
          customerName: sale.customerName,
          // totalRefund = full value of the returned goods (reduces sales revenue);
          // creditApplied = the part of it that cancelled an unpaid balance instead of being paid out.
          totalRefund: totalRefundPesewas,
          creditApplied: creditAppliedPesewas,
          reason: input.reason,
          restocked: input.restock,
          itemsJson: JSON.stringify(storedItems),
        },
      });

      const outstandingAfter = outstandingPesewas - creditAppliedPesewas;
      await tx.sale.update({
        where: { id: sale.id },
        data: {
          creditedAmount: { increment: creditAppliedPesewas },
          ...(fullyReturned
            ? { status: "Returned" }
            : sale.status === "Partial" && outstandingAfter <= 0
              ? { status: "Completed" }
              : {}),
        },
      });

      // Only money actually handed back to the customer is a cash outflow.
      if (cashRefundPesewas > 0) {
        await tx.expense.create({
          data: {
            title: `Refund ${sale.receiptNumber}`,
            category: "Sales Refunds",
            amount: cashRefundPesewas,
            description: input.reason,
            paymentMethod: sale.paymentMethod,
            status: "Paid",
          },
        });
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "PROCESS_RETURN",
        entity: "SaleReturn",
        entityId: ret.id,
        details:
          `Returned ${input.items.reduce((s, i) => s + i.quantity, 0)} unit(s) on ${sale.receiptNumber} ` +
          `(value ${fromPesewas(totalRefundPesewas)}; cash refund ${fromPesewas(cashRefundPesewas)}; ` +
          `balance credit ${fromPesewas(creditAppliedPesewas)})`,
      });

      return {
        id: ret.id,
        saleId: ret.saleId,
        receiptNo: ret.receiptNumber,
        date: ret.createdAt.toISOString(),
        customerName: ret.customerName,
        items: storedItems,
        totalRefund: fromPesewas(ret.totalRefund),
        cashRefund: fromPesewas(cashRefundPesewas),
        creditApplied: fromPesewas(creditAppliedPesewas),
        reason: ret.reason,
        restocked: ret.restocked,
      };
    });
  }

  static async getReturns(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.saleReturn.findMany({ orderBy: { createdAt: "desc" } });
    return rows.map((r) => ({
      id: r.id,
      saleId: r.saleId,
      receiptNo: r.receiptNumber,
      date: r.createdAt.toISOString(),
      customerName: r.customerName,
      items: parseReturnItems(r.itemsJson),
      totalRefund: fromPesewas(r.totalRefund),
      reason: r.reason,
      restocked: r.restocked,
    }));
  }

  static async getReturnsData(rawQuery: unknown = {}, userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const q = ReturnsQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const returnsRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [salesRows, returnRows, settings] = await Promise.all([
      prisma.sale.findMany({
        where: { status: { not: "Returned" } },
        include: { items: { include: { medicine: true } }, returns: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.saleReturn.findMany({
        where: returnsRange ? { createdAt: returnsRange } : undefined,
        orderBy: { createdAt: "desc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const allReturns = returnRows.map((r) => ({
      id: r.id,
      saleId: r.saleId,
      receiptNo: r.receiptNumber,
      date: r.createdAt.toISOString(),
      customerName: r.customerName,
      items: parseReturnItems(r.itemsJson),
      totalRefund: fromPesewas(r.totalRefund),
      reason: r.reason,
      restocked: r.restocked,
    }));

    const eligibleSales = salesRows
      .map((s) => {
        const lines = groupSaleLines(s.items);
        const returnedBaseByLine = new Map<string, number>();
        let alreadyRefundedPesewas = 0;
        for (const r of s.returns) {
          alreadyRefundedPesewas += r.totalRefund;
          for (const pi of parseReturnItems(r.itemsJson)) {
            const line = findLineForReturn(lines, {
              medicineId: pi.medicineId,
              unitName: pi.unitName || undefined,
              unitSize: pi.unitSize,
            });
            if (!line) continue;
            returnedBaseByLine.set(line.key, (returnedBaseByLine.get(line.key) ?? 0) + pi.quantity * line.unitSize);
          }
        }

        // One entry per sale line (medicine + unit sold in); quantities are in that unit.
        const items = lines
          .map((l) => {
            const soldQty = Math.floor(l.baseQuantity / l.unitSize);
            const alreadyReturnedQty = Math.floor((returnedBaseByLine.get(l.key) ?? 0) / l.unitSize);
            const returnableQty = Math.max(0, soldQty - alreadyReturnedQty);
            const total = fromPesewas(l.subtotalPesewas);
            // Net value per unit actually charged (after sale discount and tax) = server refund basis.
            const refundUnitValue =
              soldQty > 0 && s.subtotal > 0 ? Number(((total / soldQty) * (s.total / s.subtotal)).toFixed(4)) : 0;
            return {
              lineKey: l.key,
              medicineId: l.medicineId,
              medicineName: l.medicineName,
              unitName: l.unitName,
              unitSize: l.unitSize,
              soldQty,
              unitPrice: fromPesewas(l.unitPricePesewas),
              total,
              alreadyReturnedQty,
              returnableQty,
              refundUnitValue,
            };
          })
          .filter((m) => m.returnableQty > 0);

        return {
          id: s.id,
          receiptNo: s.receiptNumber,
          date: s.createdAt.toISOString(),
          customerName: s.customerName,
          paymentMethod: s.paymentMethod,
          discount: fromPesewas(s.discount),
          total: fromPesewas(s.total),
          remainingRefundable: fromPesewas(Math.max(0, s.total - alreadyRefundedPesewas)),
          status: s.status,
          items,
        };
      })
      .filter((s) => s.items.length > 0);

    const term = q.search.trim().toLowerCase();
    const filteredReturns = allReturns.filter((r) => {
      const restockOk =
        q.restocked === "all" ||
        (q.restocked === "restocked" && r.restocked) ||
        (q.restocked === "written-off" && !r.restocked);
      const termOk =
        !term ||
        r.receiptNo.toLowerCase().includes(term) ||
        r.customerName.toLowerCase().includes(term) ||
        r.reason.toLowerCase().includes(term) ||
        r.items.some((it) => it.medicineName.toLowerCase().includes(term));
      return restockOk && termOk;
    });

    const totalRefundedAmount = Number(
      allReturns.reduce((s, r) => s + r.totalRefund, 0).toFixed(2)
    );
    const restockedUnits = allReturns
      .filter((r) => r.restocked)
      .reduce((s, r) => s + r.items.reduce((acc, it) => acc + it.quantity, 0), 0);
    const writtenOffCount = allReturns.filter((r) => !r.restocked).length;

    return {
      eligibleSales,
      returns: filteredReturns,
      salesCount: await prisma.sale.count(),
      summary: {
        totalReturnsCount: allReturns.length,
        totalRefundedAmount,
        restockedUnits,
        writtenOffCount,
      },
      currency: settings?.currency ?? "GH₵",
    };
  }
}
