import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import {
  buildCreatedAtRange,
  expiryToIso,
  fromPesewas,
  hasExpiry,
  nextDocumentNumber,
  recordAudit,
  requireRole,
  requireSession,
  ServiceError,
  toPesewas,
  type SessionUser,
} from "./context";
import { resolveBatchExpiry } from "./stock-batches";

const CreatePurchaseSchema = z.object({
  supplierId: z.string().min(1),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        /** Pack ordered in (MedicineSellUnit id). Omitted or null: the medicine's base unit. */
        sellUnitId: z.string().min(1).optional().nullable(),
        /** In the ordered unit, e.g. 5 boxes. */
        orderedQty: z.number().int().positive(),
        /** Cost of one ordered unit, e.g. one box. */
        unitCost: z.number().nonnegative(),
      })
    )
    .min(1, "Add at least one medicine line item"),
  paidAmount: z.number().nonnegative().default(0),
  paymentMethod: z.string().trim().min(1).optional().default("Bank Transfer"),
});

const ReceivePurchaseSchema = z.object({
  purchaseId: z.string().min(1),
  receivedItems: z.array(
    z.object({
      medicineId: z.string().min(1),
      /** In the purchase line's unit (e.g. boxes), not base units. */
      qty: z.number().int().positive(),
      batchNumber: z.string().trim().min(1),
      /** Required unless the medicine is marked noExpiry. */
      expiryDate: z.string().trim().optional().default(""),
    })
  ),
});

const PurchasesCatalogQuerySchema = z.object({
  search: z.string().optional().default(""),
  deliveryStatus: z.enum(["All", "Ordered", "Partial", "Received"]).optional().default("All"),
  paymentStatus: z.enum(["All", "Paid", "Partial", "Pending"]).optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

function mapPurchaseRow(p: {
  id: string;
  invoiceNumber: string;
  createdAt: Date;
  supplierId: string;
  supplier: { name: string };
  deliveryStatus: string;
  totalCost: number;
  paidAmount: number;
  paymentStatus: string;
  items: Array<{
    medicineId: string;
    medicine: { name: string; unit: string; noExpiry: boolean };
    quantity: number;
    receivedQty: number;
    unitName: string;
    unitSize: number;
    costPrice: number;
    batchNumber: string;
    expiryDate: Date | null;
  }>;
}) {
  const totalCost = fromPesewas(p.totalCost);
  const paidAmount = fromPesewas(p.paidAmount);
  const balanceDue = Number(Math.max(0, totalCost - paidAmount).toFixed(2));
  const orderedUnits = p.items.reduce((s, i) => s + i.quantity, 0);
  const receivedUnits = p.items.reduce((s, i) => s + i.receivedQty, 0);
  return {
    id: p.id,
    poNumber: p.invoiceNumber,
    date: p.createdAt.toISOString().slice(0, 10),
    supplierId: p.supplierId,
    supplierName: p.supplier.name,
    status: p.deliveryStatus as "Ordered" | "Partial" | "Received",
    totalCost,
    paidAmount,
    balanceDue,
    paymentStatus: p.paymentStatus as "Paid" | "Pending" | "Partial",
    itemCount: p.items.length,
    orderedUnits,
    receivedUnits,
    items: p.items.map((i) => ({
      medicineId: i.medicineId,
      medicineName: i.medicine.name,
      unitName: i.unitName || i.medicine.unit,
      unitSize: Math.max(1, i.unitSize || 1),
      orderedQty: i.quantity,
      receivedQty: i.receivedQty,
      unitCost: fromPesewas(i.costPrice),
      batchNumber: i.batchNumber || undefined,
      // "" for a received item that does not expire.
      expiryDate: i.expiryDate ? expiryToIso(i.expiryDate) : undefined,
      noExpiry: i.medicine.noExpiry,
    })),
  };
}

export class PurchaseService {
  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.purchase.findMany({
      include: { supplier: true, items: { include: { medicine: true } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapPurchaseRow);
  }

  static async getCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = PurchasesCatalogQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [rows, settings] = await Promise.all([
      prisma.purchase.findMany({
        where: createdAtRange ? { createdAt: createdAtRange } : undefined,
        include: { supplier: true, items: { include: { medicine: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const allPurchases = rows.map(mapPurchaseRow);
    const term = q.search.trim().toLowerCase();

    const filtered = allPurchases.filter((p) => {
      const delOk = q.deliveryStatus === "All" || p.status === q.deliveryStatus;
      const payOk = q.paymentStatus === "All" || p.paymentStatus === q.paymentStatus;
      const termOk =
        !term ||
        p.poNumber.toLowerCase().includes(term) ||
        p.supplierName.toLowerCase().includes(term) ||
        p.items.some((it) => it.medicineName.toLowerCase().includes(term));
      return delOk && payOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const purchases = filtered.slice(start, start + q.pageSize);

    const totalSpend = Number(allPurchases.reduce((s, p) => s + p.totalCost, 0).toFixed(2));
    const totalPaid = Number(allPurchases.reduce((s, p) => s + p.paidAmount, 0).toFixed(2));
    const outstandingPayables = Number(allPurchases.reduce((s, p) => s + p.balanceDue, 0).toFixed(2));
    const pendingDeliveries = allPurchases.filter((p) => p.status !== "Received").length;
    const receivedOrders = allPurchases.filter((p) => p.status === "Received").length;

    return {
      purchases,
      summary: {
        totalOrders: allPurchases.length,
        totalSpend,
        totalPaid,
        outstandingPayables,
        pendingDeliveries,
        receivedOrders,
      },
      pagination: {
        page,
        pageSize: q.pageSize,
        totalFiltered,
        totalPages,
      },
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getFormData(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();

    const [suppliers, medicines, paymentOptions, purchasesCount, settings] = await Promise.all([
      prisma.supplier.findMany({ orderBy: { name: "asc" } }),
      prisma.medicine.findMany({
        where: { isActive: true },
        include: { batches: true, category: true, sellUnits: { orderBy: { baseQuantity: "asc" } } },
        orderBy: { name: "asc" },
      }),
      prisma.masterOption.findMany({
        where: { kind: "paymentMethod", active: true },
        orderBy: { name: "asc" },
      }),
      prisma.purchase.count(),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const mappedPaymentMethods = paymentOptions.map((o) => o.name);
    if (!mappedPaymentMethods.includes("Bank Transfer")) {
      mappedPaymentMethods.unshift("Bank Transfer");
    }

    return {
      suppliers: suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        contactPerson: s.contactPerson,
        phone: s.phone,
        paymentTerms: s.paymentTerms,
      })),
      medicines: medicines.map((m) => ({
        id: m.id,
        name: m.name,
        sku: m.sku,
        category: m.category.name,
        unit: m.unit,
        costPrice: fromPesewas(m.costPrice),
        sellUnits: m.sellUnits.map((u) => ({ id: u.id, name: u.name, baseQuantity: u.baseQuantity })),
        reorderLevel: m.reorderLevel,
        currentStock: m.batches.reduce((sum, b) => sum + Math.max(0, b.quantity), 0),
      })),
      paymentMethods: mappedPaymentMethods,
      purchasesCount,
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getById(id: string, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const row = await prisma.purchase.findUnique({
      where: { id },
      include: { supplier: true, items: { include: { medicine: true } } },
    });
    if (!row) throw new ServiceError("NOT_FOUND", "Purchase order not found.");
    return mapPurchaseRow(row);
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = CreatePurchaseSchema.parse(rawInput);
    const prisma = await getPrisma();

    const totalCostPesewas = input.items.reduce((s, i) => s + i.orderedQty * toPesewas(i.unitCost), 0);
    const paidPesewas = toPesewas(input.paidAmount);
    if (paidPesewas > totalCostPesewas) {
      throw new ServiceError(
        "INVALID_PAYMENT_AMOUNT",
        `Deposit (${fromPesewas(paidPesewas)}) cannot exceed order total (${fromPesewas(totalCostPesewas)}).`
      );
    }
    const paymentStatus = paidPesewas >= totalCostPesewas ? "Paid" : paidPesewas > 0 ? "Partial" : "Pending";

    const poId = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId } });
      if (!supplier) throw new ServiceError("NOT_FOUND", "Supplier not found.");

      const medIds = Array.from(new Set(input.items.map((i) => i.medicineId)));
      const foundMeds = await tx.medicine.findMany({
        where: { id: { in: medIds }, isActive: true },
        select: { id: true, name: true, unit: true, sellUnits: true },
      });
      if (foundMeds.length !== medIds.length) {
        throw new ServiceError("INVALID_MEDICINE", "One or more selected medicines are unavailable or archived.");
      }

      const invoiceNumber = await nextDocumentNumber(
        "PO",
        () => tx.purchase.count(),
        async (candidate) => !!(await tx.purchase.findUnique({ where: { invoiceNumber: candidate } }))
      );

      const po = await tx.purchase.create({
        data: {
          supplierId: supplier.id,
          invoiceNumber,
          totalCost: totalCostPesewas,
          paidAmount: paidPesewas,
          paymentStatus,
          deliveryStatus: "Ordered",
        },
      });

      for (const item of input.items) {
        const med = foundMeds.find((m) => m.id === item.medicineId)!;
        let unitName = med.unit;
        let unitSize = 1;
        if (item.sellUnitId) {
          const pack = med.sellUnits.find((u) => u.id === item.sellUnitId);
          if (!pack) {
            throw new ServiceError("INVALID_SELL_UNIT", `The selected pack is no longer available for ${med.name}.`);
          }
          unitName = pack.name;
          unitSize = pack.baseQuantity;
        }
        await tx.purchaseItem.create({
          data: {
            purchaseId: po.id,
            medicineId: item.medicineId,
            unitName,
            unitSize,
            quantity: item.orderedQty,
            receivedQty: 0,
            costPrice: toPesewas(item.unitCost),
          },
        });
      }

      if (paidPesewas > 0) {
        await tx.payment.create({
          data: {
            purchaseId: po.id,
            amount: paidPesewas,
            paymentMethod: input.paymentMethod,
            reference: invoiceNumber,
            // A deposit is money already paid to the supplier; the remaining balance is tracked on the PO.
            status: "Paid",
          },
        });
      }

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_PURCHASE",
        entity: "Purchase",
        entityId: po.id,
        details: `Created ${invoiceNumber} for ${supplier.name}`,
      });

      return po.id;
    });

    return this.getById(poId, actor);
  }

  static async receiveStock(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = ReceivePurchaseSchema.parse(rawInput);
    const prisma = await getPrisma();

    await prisma.$transaction(async (tx) => {
      const po = await tx.purchase.findUnique({
        where: { id: input.purchaseId },
        include: { items: { include: { medicine: true } }, supplier: true },
      });
      if (!po) throw new ServiceError("NOT_FOUND", "Purchase order not found.");

      const now = new Date();
      // Track received quantities locally so several receipt rows (or duplicate PO lines for the
      // same medicine) are allocated correctly within this one transaction.
      const lineState = po.items.map((i) => ({ ...i }));

      for (const rec of input.receivedItems) {
        const medLines = lineState.filter((l) => l.medicineId === rec.medicineId);
        if (medLines.length === 0) {
          throw new ServiceError("INVALID_RECEIPT_ITEM", "A received item is not part of this purchase order.");
        }

        const expiryDate = resolveBatchExpiry(
          rec.expiryDate,
          medLines[0].medicine.noExpiry,
          `${medLines[0].medicine.name} (batch ${rec.batchNumber})`
        );
        if (hasExpiry(expiryDate) && expiryDate <= now) {
          throw new ServiceError(
            "EXPIRED_ON_RECEIPT",
            `Batch ${rec.batchNumber} has expiry date ${rec.expiryDate}, which has already passed. Expired stock cannot be received.`
          );
        }

        // rec.qty is in the purchase line's unit (e.g. boxes); stock is added in base units.
        let toReceive = rec.qty;
        let delta = 0;
        let pricingLine: (typeof medLines)[number] | null = null;
        for (const line of medLines) {
          if (toReceive <= 0) break;
          const take = Math.min(line.quantity - line.receivedQty, toReceive);
          if (take <= 0) continue;
          pricingLine ??= line;
          line.receivedQty += take;
          toReceive -= take;
          delta += take * Math.max(1, line.unitSize || 1);
          await tx.purchaseItem.update({
            where: { id: line.id },
            data: { receivedQty: line.receivedQty, batchNumber: rec.batchNumber, expiryDate },
          });
        }
        if (delta <= 0 || !pricingLine) continue;

        const existingBatch = await tx.medicineBatch.findUnique({
          where: {
            medicineId_batchNumber: {
              medicineId: rec.medicineId,
              batchNumber: rec.batchNumber,
            },
          },
        });

        let batchId: string;
        let newQty: number;

        if (existingBatch) {
          // Same batch number must mean the same manufacturing batch: never silently rewrite its expiry.
          if (existingBatch.expiryDate.toISOString().slice(0, 10) !== expiryDate.toISOString().slice(0, 10)) {
            throw new ServiceError(
              "BATCH_EXPIRY_MISMATCH",
              `Batch ${rec.batchNumber} already exists with ${hasExpiry(existingBatch.expiryDate) ? `expiry ${expiryToIso(existingBatch.expiryDate)}` : "no expiry date"}. ` +
                `Check the expiry date or use a different batch number.`
            );
          }
          const updated = await tx.medicineBatch.update({
            where: { id: existingBatch.id },
            data: { quantity: { increment: delta } },
          });
          batchId = existingBatch.id;
          newQty = updated.quantity;
        } else {
          const createdBatch = await tx.medicineBatch.create({
            data: {
              medicineId: rec.medicineId,
              batchNumber: rec.batchNumber,
              expiryDate,
              quantity: delta,
              // Batch cost is per base unit; the PO line's cost is per ordered unit (e.g. per box).
              costPrice: Math.round(pricingLine.costPrice / Math.max(1, pricingLine.unitSize || 1)),
              sellingPrice: pricingLine.medicine.sellingPrice,
              supplierId: po.supplierId,
            },
          });
          batchId = createdBatch.id;
          newQty = delta;
        }

        await tx.stockMovement.create({
          data: {
            medicineId: rec.medicineId,
            batchId,
            movementType: "PURCHASE",
            quantity: delta,
            previousQuantity: newQty - delta,
            newQuantity: newQty,
            reference: po.invoiceNumber,
            reason: `Received ${po.invoiceNumber}`,
            userId: actor.id,
          },
        });
      }

      const refreshedItems = await tx.purchaseItem.findMany({ where: { purchaseId: po.id } });
      const allDone = refreshedItems.every((i) => i.receivedQty >= i.quantity);
      const anyDone = refreshedItems.some((i) => i.receivedQty > 0);
      await tx.purchase.update({
        where: { id: po.id },
        data: { deliveryStatus: allDone ? "Received" : anyDone ? "Partial" : "Ordered" },
      });

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "RECEIVE_PURCHASE",
        entity: "Purchase",
        entityId: po.id,
        details: `Received stock for ${po.invoiceNumber} (${po.supplier.name})`,
      });
    });

    return this.getById(input.purchaseId, actor);
  }
}
