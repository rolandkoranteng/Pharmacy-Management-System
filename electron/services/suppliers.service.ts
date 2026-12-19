import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { buildCreatedAtRange, fromPesewas, recordAudit, requireRole, requireSession, ServiceError, type SessionUser } from "./context";

const SupplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required"),
  contactPerson: z.string().trim().min(1, "Contact person is required"),
  phone: z.string().trim().min(3, "Phone number is required"),
  email: z.string().optional().default(""),
  address: z.string().optional().default(""),
  licenseNo: z.string().optional().default(""),
  paymentTerms: z.string().optional().default("Net 30 Days"),
});

const SupplierUpdateSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required").optional(),
  contactPerson: z.string().trim().min(1, "Contact person is required").optional(),
  phone: z.string().trim().min(3, "Phone number is required").optional(),
  email: z.string().optional(),
  address: z.string().optional(),
  licenseNo: z.string().optional(),
  paymentTerms: z.string().optional(),
});

const SupplierCatalogQuerySchema = z.object({
  search: z.string().optional().default(""),
  paymentTerms: z.string().optional().default("All"),
  sortBy: z.enum(["newest", "spend", "orders", "name"]).optional().default("newest"),
});

const SupplierHistoryQuerySchema = z.object({
  search: z.string().optional().default(""),
  supplierId: z.string().optional().default("All"),
  deliveryStatus: z.enum(["All", "Ordered", "Partial", "Received"]).optional().default("All"),
  paymentStatus: z.enum(["All", "Paid", "Partial", "Pending"]).optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

export class SupplierService {
  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    return prisma.supplier.findMany({ orderBy: { createdAt: "desc" } });
  }

  static async getCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = SupplierCatalogQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const [rows, purchasesCount, settings] = await Promise.all([
      prisma.supplier.findMany({
        include: {
          purchases: {
            select: {
              id: true,
              totalCost: true,
              paidAmount: true,
              deliveryStatus: true,
            },
          },
          _count: { select: { batches: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.purchase.count(),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const mapped = rows.map((sup) => {
      const ordersCount = sup.purchases.length;
      const totalOrderedPesewas = sup.purchases.reduce((sum, p) => sum + p.totalCost, 0);
      const totalPaidPesewas = sup.purchases.reduce((sum, p) => sum + p.paidAmount, 0);
      const outstandingPesewas = Math.max(0, totalOrderedPesewas - totalPaidPesewas);

      return {
        id: sup.id,
        name: sup.name,
        contactPerson: sup.contactPerson,
        phone: sup.phone,
        email: sup.email,
        address: sup.address,
        licenseNo: sup.licenseNo,
        paymentTerms: sup.paymentTerms,
        ordersCount,
        batchesCount: sup._count.batches,
        totalOrdered: fromPesewas(totalOrderedPesewas),
        totalPaid: fromPesewas(totalPaidPesewas),
        outstandingBalance: fromPesewas(outstandingPesewas),
      };
    });

    const term = q.search.trim().toLowerCase();
    const suppliers = mapped.filter((sup) => {
      const termsOk = q.paymentTerms === "All" || sup.paymentTerms === q.paymentTerms;
      const searchOk =
        !term ||
        sup.name.toLowerCase().includes(term) ||
        sup.contactPerson.toLowerCase().includes(term) ||
        sup.phone.toLowerCase().includes(term) ||
        sup.email.toLowerCase().includes(term) ||
        sup.licenseNo.toLowerCase().includes(term) ||
        sup.address.toLowerCase().includes(term);
      return termsOk && searchOk;
    });

    if (q.sortBy === "spend") {
      suppliers.sort((a, b) => b.totalOrdered - a.totalOrdered || b.ordersCount - a.ordersCount);
    } else if (q.sortBy === "orders") {
      suppliers.sort((a, b) => b.ordersCount - a.ordersCount || b.totalOrdered - a.totalOrdered);
    } else if (q.sortBy === "name") {
      suppliers.sort((a, b) => a.name.localeCompare(b.name));
    }

    const totalOrderedSpend = Number(mapped.reduce((sum, s) => sum + s.totalOrdered, 0).toFixed(2));
    const outstandingPayables = Number(mapped.reduce((sum, s) => sum + s.outstandingBalance, 0).toFixed(2));
    const activeSuppliers = mapped.filter((s) => s.ordersCount > 0 || s.batchesCount > 0).length;
    const paymentTermsOptions = Array.from(new Set(mapped.map((s) => s.paymentTerms).filter(Boolean))).sort();

    return {
      suppliers,
      paymentTermsOptions,
      summary: {
        totalSuppliers: mapped.length,
        activeSuppliers,
        totalOrderedSpend,
        outstandingPayables,
        purchasesCount,
      },
      currency: settings?.currency ?? "GH₵",
    };
  }

  static async getPurchaseHistory(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = SupplierHistoryQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [rows, supplierList, settings] = await Promise.all([
      prisma.purchase.findMany({
        where: createdAtRange ? { createdAt: createdAtRange } : undefined,
        include: {
          supplier: { select: { id: true, name: true, phone: true, paymentTerms: true } },
          items: { include: { medicine: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.supplier.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const mapped = rows.map((po) => {
      const totalCost = fromPesewas(po.totalCost);
      const paidAmount = fromPesewas(po.paidAmount);
      const balanceDue = Number(Math.max(0, totalCost - paidAmount).toFixed(2));
      const orderedUnits = po.items.reduce((s, it) => s + it.quantity, 0);
      const receivedUnits = po.items.reduce((s, it) => s + it.receivedQty, 0);
      return {
        id: po.id,
        poNumber: po.invoiceNumber,
        date: po.createdAt.toISOString(),
        supplierId: po.supplierId,
        supplierName: po.supplier.name,
        supplierPhone: po.supplier.phone,
        paymentTerms: po.supplier.paymentTerms,
        status: po.deliveryStatus as "Ordered" | "Partial" | "Received",
        paymentStatus: po.paymentStatus as "Paid" | "Pending" | "Partial",
        itemCount: po.items.length,
        orderedUnits,
        receivedUnits,
        paidAmount,
        totalCost,
        balanceDue,
        medicineNames: po.items.map((it) => it.medicine.name),
      };
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((row) => {
      const supOk = q.supplierId === "All" || row.supplierId === q.supplierId;
      const delOk = q.deliveryStatus === "All" || row.status === q.deliveryStatus;
      const payOk = q.paymentStatus === "All" || row.paymentStatus === q.paymentStatus;
      const termOk =
        !term ||
        row.poNumber.toLowerCase().includes(term) ||
        row.supplierName.toLowerCase().includes(term) ||
        row.medicineNames.some((n) => n.toLowerCase().includes(term));
      return supOk && delOk && payOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const records = filtered.slice(start, start + q.pageSize).map(({ medicineNames: _ignored, ...rest }) => rest);

    const totalProcurementValue = Number(mapped.reduce((sum, r) => sum + r.totalCost, 0).toFixed(2));
    const totalPaidAmount = Number(mapped.reduce((sum, r) => sum + r.paidAmount, 0).toFixed(2));
    const outstandingPayables = Number(mapped.reduce((sum, r) => sum + r.balanceDue, 0).toFixed(2));

    return {
      records,
      suppliers: supplierList,
      summary: {
        totalOrders: mapped.length,
        totalProcurementValue,
        totalPaidAmount,
        outstandingPayables,
        suppliersCount: supplierList.length,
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

  static async getById(id: string, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const sup = await prisma.supplier.findUnique({
      where: { id },
      include: {
        purchases: {
          include: { items: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!sup) throw new ServiceError("NOT_FOUND", "Supplier not found.");

    return {
      id: sup.id,
      name: sup.name,
      contactPerson: sup.contactPerson,
      phone: sup.phone,
      email: sup.email,
      address: sup.address,
      licenseNo: sup.licenseNo,
      paymentTerms: sup.paymentTerms,
      purchases: sup.purchases.map((po) => ({
        id: po.id,
        poNumber: po.invoiceNumber,
        date: po.createdAt.toISOString().slice(0, 10),
        status: po.deliveryStatus as "Ordered" | "Partial" | "Received",
        paymentStatus: po.paymentStatus as "Paid" | "Pending" | "Partial",
        totalCost: fromPesewas(po.totalCost),
        paidAmount: fromPesewas(po.paidAmount),
        balanceDue: fromPesewas(Math.max(0, po.totalCost - po.paidAmount)),
        itemCount: po.items.length,
      })),
    };
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = SupplierSchema.parse(rawInput);
    const prisma = await getPrisma();
    const created = await prisma.$transaction(async (tx) => {
      const sup = await tx.supplier.create({ data: input });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_SUPPLIER",
        entity: "Supplier",
        entityId: sup.id,
        details: `Added supplier ${sup.name}`,
      });
      return sup;
    });
    return this.getById(created.id, actor);
  }

  static async update(id: string, rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = SupplierUpdateSchema.parse(rawInput);
    const prisma = await getPrisma();

    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new ServiceError("NOT_FOUND", "Supplier not found.");

    await prisma.$transaction(async (tx) => {
      const updated = await tx.supplier.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.contactPerson !== undefined && { contactPerson: input.contactPerson }),
          ...(input.phone !== undefined && { phone: input.phone }),
          ...(input.email !== undefined && { email: input.email }),
          ...(input.address !== undefined && { address: input.address }),
          ...(input.licenseNo !== undefined && { licenseNo: input.licenseNo }),
          ...(input.paymentTerms !== undefined && { paymentTerms: input.paymentTerms }),
        },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_SUPPLIER",
        entity: "Supplier",
        entityId: updated.id,
        details: `Updated supplier ${updated.name}`,
      });
    });

    return this.getById(id, actor);
  }

  static async delete(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();

    const existing = await prisma.supplier.findUnique({
      where: { id },
      include: {
        _count: {
          select: { purchases: true },
        },
      },
    });
    if (!existing) throw new ServiceError("NOT_FOUND", "Supplier not found.");

    if (existing._count.purchases > 0) {
      throw new ServiceError(
        "SUPPLIER_IN_USE",
        `Cannot delete supplier "${existing.name}" because it has ${existing._count.purchases} purchase order(s) on record.`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.supplier.delete({ where: { id } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DELETE_SUPPLIER",
        entity: "Supplier",
        entityId: id,
        details: `Deleted supplier ${existing.name}`,
      });
    });

    return { ok: true as const, id };
  }
}
