import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { buildCreatedAtRange, fromPesewas, recordAudit, requireRole, requireSession, ServiceError, type SessionUser } from "./context";

const CustomerSchema = z.object({
  fullName: z.string().trim().min(1, "Customer name is required"),
  phone: z.string().trim().min(3, "Phone number is required"),
  email: z.string().optional().default(""),
  address: z.string().optional().default(""),
  allergies: z.string().optional().default("None known"),
  notes: z.string().optional().default(""),
});

const CustomerUpdateSchema = z.object({
  fullName: z.string().trim().min(1, "Customer name is required").optional(),
  phone: z.string().trim().min(3, "Phone number is required").optional(),
  email: z.string().optional(),
  address: z.string().optional(),
  allergies: z.string().optional(),
  notes: z.string().optional(),
});

const CustomerCatalogQuerySchema = z.object({
  search: z.string().optional().default(""),
  allergyFilter: z.enum(["all", "with-allergies", "no-allergies"]).optional().default("all"),
  sortBy: z.enum(["newest", "spend", "orders", "name"]).optional().default("newest"),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

const CustomerHistoryQuerySchema = z.object({
  search: z.string().optional().default(""),
  customerType: z.enum(["all", "registered", "walk-in"]).optional().default("all"),
  status: z.enum(["All", "Completed", "Partial", "Returned"]).optional().default("All"),
  paymentMethod: z.string().optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

function hasRecordedAllergy(allergies: string): boolean {
  const val = allergies.trim().toLowerCase();
  return Boolean(val) && !["none", "none known", "n/a", "nil", "no", "-"].includes(val);
}

export class CustomerService {
  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.customer.findMany({ orderBy: { createdAt: "desc" } });
    return rows.map((c) => ({
      id: c.id,
      name: c.fullName,
      fullName: c.fullName,
      phone: c.phone,
      email: c.email,
      address: c.address,
      allergies: c.allergies,
      notes: c.notes,
      joinedDate: c.createdAt.toISOString().slice(0, 10),
    }));
  }

  static async getCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = CustomerCatalogQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const [rows, salesCount, settings] = await Promise.all([
      prisma.customer.findMany({
        include: {
          sales: {
            select: {
              id: true,
              total: true,
              status: true,
              createdAt: true,
              returns: { select: { totalRefund: true } },
            },
            orderBy: { createdAt: "desc" },
          },
          _count: { select: { prescriptions: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sale.count(),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const mapped = rows.map((c) => {
      const ordersCount = c.sales.length;
      const totalSpendPesewas = c.sales.reduce((sum, s) => {
        const refunded = s.returns.reduce((rSum, r) => rSum + r.totalRefund, 0);
        return sum + Math.max(0, s.total - refunded);
      }, 0);
      return {
        id: c.id,
        name: c.fullName,
        fullName: c.fullName,
        phone: c.phone,
        email: c.email,
        address: c.address,
        allergies: c.allergies,
        hasAllergy: hasRecordedAllergy(c.allergies),
        notes: c.notes,
        joinedDate: c.createdAt.toISOString().slice(0, 10),
        ordersCount,
        prescriptionsCount: c._count.prescriptions,
        totalSpend: fromPesewas(totalSpendPesewas),
        lastVisitDate: c.sales[0]?.createdAt.toISOString().slice(0, 10) ?? null,
      };
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((c) => {
      const allergyOk =
        q.allergyFilter === "all" ||
        (q.allergyFilter === "with-allergies" && c.hasAllergy) ||
        (q.allergyFilter === "no-allergies" && !c.hasAllergy);
      const termOk =
        !term ||
        c.name.toLowerCase().includes(term) ||
        c.phone.toLowerCase().includes(term) ||
        c.email.toLowerCase().includes(term) ||
        c.address.toLowerCase().includes(term) ||
        c.allergies.toLowerCase().includes(term);
      return allergyOk && termOk;
    });

    if (q.sortBy === "spend") {
      filtered.sort((a, b) => b.totalSpend - a.totalSpend || b.ordersCount - a.ordersCount);
    } else if (q.sortBy === "orders") {
      filtered.sort((a, b) => b.ordersCount - a.ordersCount || b.totalSpend - a.totalSpend);
    } else if (q.sortBy === "name") {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const customers = filtered.slice(start, start + q.pageSize);

    const customersWithAllergies = mapped.filter((c) => c.hasAllergy).length;
    const repeatCustomers = mapped.filter((c) => c.ordersCount >= 2).length;
    const totalCustomerSpend = Number(mapped.reduce((sum, c) => sum + c.totalSpend, 0).toFixed(2));

    return {
      customers,
      summary: {
        totalCustomers: mapped.length,
        customersWithAllergies,
        repeatCustomers,
        totalCustomerSpend,
        salesCount,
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

  static async getPurchaseHistory(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = CustomerHistoryQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [salesRows, customersCount, paymentOptions, settings] = await Promise.all([
      prisma.sale.findMany({
        where: createdAtRange ? { createdAt: createdAtRange } : undefined,
        include: {
          customer: { select: { id: true, fullName: true, phone: true } },
          items: { include: { medicine: { select: { name: true } } } },
          returns: { select: { totalRefund: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.customer.count(),
      prisma.masterOption.findMany({
        where: { kind: "paymentMethod", active: true },
        orderBy: { name: "asc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const mapped = salesRows.map((s) => {
      const refundedPesewas = s.returns.reduce((sum, r) => sum + r.totalRefund, 0);
      const netPesewas = Math.max(0, s.total - refundedPesewas);
      const unitsCount = s.items.reduce((sum, it) => sum + it.quantity, 0);
      return {
        id: s.id,
        receiptNo: s.receiptNumber,
        date: s.createdAt.toISOString(),
        customerId: s.customerId ?? "walk-in",
        customerName: s.customer?.fullName ?? s.customerName,
        customerPhone: s.customer?.phone ?? "",
        isRegistered: Boolean(s.customerId),
        paymentMethod: s.paymentMethod,
        status: s.status as "Completed" | "Partial" | "Returned",
        prescriptionId: s.prescriptionId ?? null,
        itemCount: s.items.length,
        unitsCount,
        grossTotal: fromPesewas(s.total),
        refundedAmount: fromPesewas(refundedPesewas),
        netTotal: fromPesewas(netPesewas),
        medicineNames: s.items.map((it) => it.medicine.name),
      };
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((row) => {
      const custOk =
        q.customerType === "all" ||
        (q.customerType === "registered" && row.isRegistered) ||
        (q.customerType === "walk-in" && !row.isRegistered);
      const statusOk = q.status === "All" || row.status === q.status;
      const payOk = q.paymentMethod === "All" || row.paymentMethod === q.paymentMethod;
      const termOk =
        !term ||
        row.customerName.toLowerCase().includes(term) ||
        row.customerPhone.toLowerCase().includes(term) ||
        row.receiptNo.toLowerCase().includes(term) ||
        row.medicineNames.some((n) => n.toLowerCase().includes(term));
      return custOk && statusOk && payOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const records = filtered.slice(start, start + q.pageSize).map(({ medicineNames: _ignored, ...rest }) => rest);

    const registeredCustomerOrders = mapped.filter((r) => r.isRegistered).length;
    const walkInOrders = mapped.length - registeredCustomerOrders;
    const netRevenue = Number(mapped.reduce((sum, r) => sum + r.netTotal, 0).toFixed(2));

    const paymentMethods = Array.from(
      new Set([...paymentOptions.map((o) => o.name), ...mapped.map((r) => r.paymentMethod)])
    ).sort();

    return {
      records,
      paymentMethods,
      summary: {
        totalTransactions: mapped.length,
        registeredCustomerOrders,
        walkInOrders,
        netRevenue,
        customersCount,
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
    const c = await prisma.customer.findUnique({
      where: { id },
      include: {
        sales: {
          orderBy: { createdAt: "desc" },
          include: { returns: { select: { totalRefund: true } } },
        },
        prescriptions: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!c) throw new ServiceError("NOT_FOUND", "Customer not found.");
    return {
      id: c.id,
      name: c.fullName,
      fullName: c.fullName,
      phone: c.phone,
      email: c.email,
      address: c.address,
      allergies: c.allergies,
      notes: c.notes,
      joinedDate: c.createdAt.toISOString().slice(0, 10),
      sales: c.sales.map((s) => {
        const refunded = s.returns.reduce((rSum, r) => rSum + r.totalRefund, 0);
        return {
          id: s.id,
          receiptNo: s.receiptNumber,
          date: s.createdAt.toISOString(),
          paymentMethod: s.paymentMethod,
          total: fromPesewas(Math.max(0, s.total - refunded)),
          status: s.status,
        };
      }),
      prescriptions: c.prescriptions.map((p) => ({
        id: p.id,
        rxNumber: p.prescriptionNumber,
        diagnosis: p.diagnosis,
        prescriberName: p.prescriberName,
        status: p.status,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST", "CASHIER"]);
    const input = CustomerSchema.parse(rawInput);
    const prisma = await getPrisma();
    const created = await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.create({ data: input });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "CREATE_CUSTOMER",
        entity: "Customer",
        entityId: cust.id,
        details: `Registered customer ${cust.fullName}`,
      });
      return cust;
    });
    return this.getById(created.id, actor);
  }

  static async update(id: string, rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST", "CASHIER"]);
    const input = CustomerUpdateSchema.parse(rawInput);
    const prisma = await getPrisma();

    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) throw new ServiceError("NOT_FOUND", "Customer not found.");

    await prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id },
        data: {
          ...(input.fullName !== undefined && { fullName: input.fullName }),
          ...(input.phone !== undefined && { phone: input.phone }),
          ...(input.email !== undefined && { email: input.email }),
          ...(input.address !== undefined && { address: input.address }),
          ...(input.allergies !== undefined && { allergies: input.allergies }),
          ...(input.notes !== undefined && { notes: input.notes }),
        },
      });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "UPDATE_CUSTOMER",
        entity: "Customer",
        entityId: updated.id,
        details: `Updated customer ${updated.fullName}`,
      });
    });

    return this.getById(id, actor);
  }

  static async delete(id: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();

    const existing = await prisma.customer.findUnique({
      where: { id },
      include: {
        _count: {
          select: { sales: true, prescriptions: true },
        },
      },
    });
    if (!existing) throw new ServiceError("NOT_FOUND", "Customer not found.");

    const { sales, prescriptions } = existing._count;
    if (sales > 0 || prescriptions > 0) {
      const links: string[] = [];
      if (sales > 0) links.push(`${sales} sale(s)`);
      if (prescriptions > 0) links.push(`${prescriptions} prescription(s)`);
      throw new ServiceError(
        "CUSTOMER_IN_USE",
        `Cannot delete customer "${existing.fullName}" because they have ${links.join(" and ")} on record.`
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.customer.delete({ where: { id } });
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DELETE_CUSTOMER",
        entity: "Customer",
        entityId: id,
        details: `Deleted customer ${existing.fullName}`,
      });
    });

    return { ok: true as const, id };
  }
}
