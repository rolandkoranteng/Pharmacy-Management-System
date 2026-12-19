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

type StoredReturnItem = { medicineId: string; medicineName: string; quantity: number; refundAmount: number };

function parseReturnItems(json: string): StoredReturnItem[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p: Partial<StoredReturnItem>) => ({
      medicineId: String(p.medicineId ?? ""),
      medicineName: String(p.medicineName ?? ""),
      quantity: Number(p.quantity ?? 0),
      refundAmount: Number(p.refundAmount ?? 0),
    }));
  } catch {
    return [];
  }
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
      items: s.items.map((it) => ({
        medicineId: it.medicineId,
        medicineName: it.medicine.name,
        batchId: it.batchId,
        quantity: it.quantity,
        unitPrice: fromPesewas(it.unitPrice),
        total: fromPesewas(it.subtotal),
      })),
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
        items: s.items.map((it) => ({
          medicineId: it.medicineId,
          medicineName: it.medicine.name,
          batchId: it.batchId,
          quantity: it.quantity,
          unitPrice: fromPesewas(it.unitPrice),
          total: fromPesewas(it.subtotal),
        })),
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
      items: s.items.map((it) => ({
        medicineId: it.medicineId,
        medicineName: it.medicine.name,
        batchId: it.batchId,
        quantity: it.quantity,
        unitPrice: fromPesewas(it.unitPrice),
        total: fromPesewas(it.subtotal),
      })),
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
        unitPrice: number;
        unitCost: number;
        subtotal: number;
        previousQty: number;
        newQty: number;
      }> = [];

      for (const reqItem of input.items) {
        const med = await tx.medicine.findUnique({ where: { id: reqItem.medicineId } });
        if (!med || !med.isActive) {
          throw new ServiceError("NOT_FOUND", `Medicine ${reqItem.medicineId} not found.`);
        }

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
        if (totalAvailable < reqItem.quantity) {
          throw new ServiceError(
            "INSUFFICIENT_STOCK",
            `Insufficient non-expired stock for ${med.name}. Available: ${totalAvailable}, requested: ${reqItem.quantity}.`
          );
        }

        // FEFO allocation across non-expired batches
        let remaining = reqItem.quantity;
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

          const lineSubtotal = med.sellingPrice * take;
          subtotalPesewas += lineSubtotal;

          itemAllocations.push({
            medicineId: med.id,
            medicineName: med.name,
            batchId: batch.id,
            quantity: take,
            unitPrice: med.sellingPrice,
            unitCost: batch.costPrice,
            subtotal: lineSubtotal,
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

      // Tally sold & already-returned quantities per medicineId
      const soldByMed = new Map<string, number>();
      for (const si of sale.items) {
        soldByMed.set(si.medicineId, (soldByMed.get(si.medicineId) ?? 0) + si.quantity);
      }

      const returnedByMed = new Map<string, number>();
      let previouslyRefundedPesewas = 0;
      for (const prevRet of sale.returns) {
        previouslyRefundedPesewas += prevRet.totalRefund;
        try {
          const parsed = JSON.parse(prevRet.itemsJson) as Array<{ medicineId: string; quantity: number }>;
          for (const pi of parsed) {
            returnedByMed.set(pi.medicineId, (returnedByMed.get(pi.medicineId) ?? 0) + pi.quantity);
          }
        } catch {
          // Ignore malformed legacy JSON
        }
      }

      // Validate requested return quantities against remaining returnable quantities
      for (const item of input.items) {
        const sold = soldByMed.get(item.medicineId) ?? 0;
        const alreadyReturned = returnedByMed.get(item.medicineId) ?? 0;
        const remainingReturnable = sold - alreadyReturned;
        if (sold === 0) {
          throw new ServiceError("INVALID_RETURN_ITEM", `${item.medicineName} was not part of receipt ${sale.receiptNumber}.`);
        }
        if (item.quantity > remainingReturnable) {
          throw new ServiceError(
            "EXCEEDS_SOLD_QUANTITY",
            `Cannot return ${item.quantity} of ${item.medicineName}; only ${remainingReturnable} unit(s) remain returnable.`
          );
        }
      }

      // Refund value is computed here from what was actually charged: each unit's share of the line
      // subtotal, scaled by total/subtotal so the sale-level discount and tax are apportioned fairly.
      const lineSubtotalByMed = new Map<string, number>();
      for (const si of sale.items) {
        lineSubtotalByMed.set(si.medicineId, (lineSubtotalByMed.get(si.medicineId) ?? 0) + si.subtotal);
      }
      const chargeRatio = sale.subtotal > 0 ? sale.total / sale.subtotal : 0;
      const pricedItems = input.items.map((item) => {
        const sold = soldByMed.get(item.medicineId) ?? 0;
        const lineSubtotal = lineSubtotalByMed.get(item.medicineId) ?? 0;
        const valuePesewas = sold > 0 ? Math.round(((lineSubtotal * item.quantity) / sold) * chargeRatio) : 0;
        return { ...item, valuePesewas };
      });

      const remainingValuePesewas = Math.max(0, sale.total - previouslyRefundedPesewas);
      const returnedAfter = new Map(returnedByMed);
      for (const item of input.items) {
        returnedAfter.set(item.medicineId, (returnedAfter.get(item.medicineId) ?? 0) + item.quantity);
      }
      const fullyReturned = Array.from(soldByMed.entries()).every(
        ([medId, soldQty]) => (returnedAfter.get(medId) ?? 0) >= soldQty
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
        for (const item of input.items) {
          let remainingToRestock = item.quantity;
          const matchingSaleItems = sale.items.filter((si) => si.medicineId === item.medicineId);
          for (const origItem of matchingSaleItems) {
            if (remainingToRestock <= 0) break;
            const addQty = Math.min(origItem.quantity, remainingToRestock);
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
        const returnedMap = new Map<string, number>();
        let alreadyRefundedPesewas = 0;
        for (const r of s.returns) {
          alreadyRefundedPesewas += r.totalRefund;
          try {
            const parsed = JSON.parse(r.itemsJson) as Array<{ medicineId: string; quantity: number }>;
            for (const pi of parsed) {
              returnedMap.set(pi.medicineId, (returnedMap.get(pi.medicineId) ?? 0) + pi.quantity);
            }
          } catch {
            // ignore
          }
        }

        // Aggregate per medicineId in case FEFO split a medicine across multiple SaleItems
        const medMap = new Map<
          string,
          { medicineId: string; medicineName: string; soldQty: number; unitPrice: number; total: number }
        >();
        for (const it of s.items) {
          const prev = medMap.get(it.medicineId);
          if (prev) {
            prev.soldQty += it.quantity;
            prev.total = Number((prev.total + fromPesewas(it.subtotal)).toFixed(2));
          } else {
            medMap.set(it.medicineId, {
              medicineId: it.medicineId,
              medicineName: it.medicine.name,
              soldQty: it.quantity,
              unitPrice: fromPesewas(it.unitPrice),
              total: fromPesewas(it.subtotal),
            });
          }
        }

        const items = Array.from(medMap.values())
          .map((m) => {
            const alreadyReturnedQty = returnedMap.get(m.medicineId) ?? 0;
            const returnableQty = Math.max(0, m.soldQty - alreadyReturnedQty);
            // Net value per unit actually charged (after sale discount and tax) = server refund basis.
            const refundUnitValue =
              m.soldQty > 0 && s.subtotal > 0
                ? Number(((m.total / m.soldQty) * (s.total / s.subtotal)).toFixed(4))
                : 0;
            return { ...m, alreadyReturnedQty, returnableQty, refundUnitValue };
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
