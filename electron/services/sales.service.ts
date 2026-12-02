import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { buildCreatedAtRange, fromPesewas, recordAudit, requireRole, requireSession, ServiceError, toPesewas, type SessionUser } from "./context";
import { CustomerService } from "./customers.service";
import { MedicineService } from "./medicines.service";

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
        refundAmount: z.number().nonnegative(),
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

export class SalesService {
  static async getPosCatalog(userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const [medicines, categories, customers, paymentMethods, settings] = await Promise.all([
      MedicineService.getAll(actor),
      MedicineService.getCategories(actor),
      CustomerService.getAll(actor),
      MedicineService.getMasterOptions("paymentMethod", actor),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    return {
      medicines,
      categories: categories.filter((c) => c.active),
      customers,
      paymentMethods: paymentMethods.filter((m) => m.active),
      settings: {
        currency: settings?.currency ?? "GH₵",
        taxRate: settings?.taxRate ?? 0,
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

  static async createSale(rawInput: unknown, userOverride?: SessionUser) {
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
    const amountPaidPesewas = toPesewas(input.amountPaid);

    const createdId = await prisma.$transaction(async (tx) => {
      const settings = await tx.pharmacySettings.findUnique({ where: { id: "default" } });
      const taxRate = settings?.taxRate ?? 0;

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
          await tx.medicineBatch.update({
            where: { id: batch.id },
            data: { quantity: newQty },
          });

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

      const taxablePesewas = Math.max(0, subtotalPesewas - discountPesewas);
      const taxPesewas = Math.round(taxablePesewas * (taxRate / 100));
      const totalPesewas = taxablePesewas + taxPesewas;

      if (input.paymentMethod === "Cash" && amountPaidPesewas < totalPesewas) {
        throw new ServiceError(
          "INSUFFICIENT_PAYMENT",
          `Cash tendered (${fromPesewas(amountPaidPesewas)}) is less than total due (${fromPesewas(totalPesewas)}).`
        );
      }

      const changePesewas = input.paymentMethod === "Cash" ? Math.max(0, amountPaidPesewas - totalPesewas) : 0;
      const recordedPaidPesewas = input.paymentMethod === "Cash" ? totalPesewas : Math.min(amountPaidPesewas, totalPesewas);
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

      await tx.payment.create({
        data: {
          saleId: sale.id,
          amount: recordedPaidPesewas,
          paymentMethod: input.paymentMethod,
          reference: receiptNumber,
          status: saleStatus === "Completed" ? "Paid" : "Outstanding",
        },
      });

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

    return this.getById(createdId, actor);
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

      const totalRefundPesewas = input.items.reduce((s, i) => s + toPesewas(i.refundAmount), 0);
      const maxRemainingRefund = Math.max(0, sale.total - previouslyRefundedPesewas);
      if (totalRefundPesewas > maxRemainingRefund) {
        throw new ServiceError(
          "INVALID_REFUND_AMOUNT",
          `Refund (${fromPesewas(totalRefundPesewas)}) exceeds remaining refundable total (${fromPesewas(maxRemainingRefund)}).`
        );
      }

      if (input.restock) {
        for (const item of input.items) {
          let remainingToRestock = item.quantity;
          const matchingSaleItems = sale.items.filter((si) => si.medicineId === item.medicineId);
          for (const origItem of matchingSaleItems) {
            if (remainingToRestock <= 0) break;
            const addQty = Math.min(origItem.quantity, remainingToRestock);
            const batch = await tx.medicineBatch.findUnique({ where: { id: origItem.batchId } });
            if (batch) {
              const newQty = batch.quantity + addQty;
              await tx.medicineBatch.update({ where: { id: batch.id }, data: { quantity: newQty } });
              await tx.stockMovement.create({
                data: {
                  medicineId: item.medicineId,
                  batchId: batch.id,
                  movementType: "RETURN",
                  quantity: addQty,
                  previousQuantity: batch.quantity,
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
          totalRefund: totalRefundPesewas,
          reason: input.reason,
          restocked: input.restock,
          itemsJson: JSON.stringify(input.items),
        },
      });

      // Check whether all units across the receipt have now been returned
      for (const item of input.items) {
        returnedByMed.set(item.medicineId, (returnedByMed.get(item.medicineId) ?? 0) + item.quantity);
      }
      const fullyReturned = Array.from(soldByMed.entries()).every(
        ([medId, soldQty]) => (returnedByMed.get(medId) ?? 0) >= soldQty
      );
      if (fullyReturned) {
        await tx.sale.update({ where: { id: sale.id }, data: { status: "Returned" } });
      }

      await tx.expense.create({
        data: {
          title: `Refund ${sale.receiptNumber}`,
          category: "Sales Refunds",
          amount: totalRefundPesewas,
          description: input.reason,
          paymentMethod: sale.paymentMethod,
          status: "Paid",
        },
      });

      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "PROCESS_RETURN",
        entity: "SaleReturn",
        entityId: ret.id,
        details: `Returned ${input.items.reduce((s, i) => s + i.quantity, 0)} unit(s) on ${sale.receiptNumber} (${fromPesewas(totalRefundPesewas)})`,
      });

      return {
        id: ret.id,
        saleId: ret.saleId,
        receiptNo: ret.receiptNumber,
        date: ret.createdAt.toISOString(),
        customerName: ret.customerName,
        items: input.items,
        totalRefund: fromPesewas(ret.totalRefund),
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
      items: JSON.parse(r.itemsJson) as Array<{
        medicineId: string;
        medicineName: string;
        quantity: number;
        refundAmount: number;
      }>,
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
      items: JSON.parse(r.itemsJson) as Array<{
        medicineId: string;
        medicineName: string;
        quantity: number;
        refundAmount: number;
      }>,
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
            return { ...m, alreadyReturnedQty, returnableQty };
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
