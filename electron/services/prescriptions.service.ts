import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import {
  buildCreatedAtRange,
  fromPesewas,
  nextDocumentNumber,
  recordAudit,
  requireRole,
  requireSession,
  ServiceError,
  type SessionUser,
} from "./context";
import { SalesService } from "./sales.service";

const CreatePrescriptionSchema = z.object({
  customerId: z.string().optional().nullable(),
  customerName: z.string().trim().min(1, "Patient name is required"),
  prescriberName: z.string().trim().min(1, "Prescriber name is required"),
  clinicName: z.string().optional().default(""),
  diagnosis: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        dosage: z.string().trim().min(1),
        duration: z.string().optional().default("5 days"),
        quantity: z.number().int().positive(),
      })
    )
    .min(1, "Add at least one prescribed medicine"),
});

const PrescriptionCatalogQuerySchema = z.object({
  search: z.string().optional().default(""),
  status: z.enum(["All", "Pending", "Partially Dispensed", "Dispensed"]).optional().default("All"),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

const DispensingHistoryQuerySchema = z.object({
  search: z.string().optional().default(""),
  dateFrom: z.string().optional().default(""),
  dateTo: z.string().optional().default(""),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

function mapPrescriptionRow(p: {
  id: string;
  prescriptionNumber: string;
  createdAt: Date;
  customerId: string | null;
  customerName: string;
  prescriberName: string;
  clinicName: string;
  diagnosis: string;
  notes: string;
  status: string;
  customer?: { phone: string } | null;
  items: Array<{
    medicineId: string;
    medicine: { name: string; sellingPrice: number };
    dosage: string;
    duration: string;
    quantity: number;
    dispensed: boolean;
  }>;
}) {
  const totalUnits = p.items.reduce((s, it) => s + it.quantity, 0);
  const dispensedItemsCount = p.items.filter((it) => it.dispensed).length;
  const estimatedValue = Number(
    p.items.reduce((s, it) => s + fromPesewas(it.medicine.sellingPrice) * it.quantity, 0).toFixed(2)
  );
  return {
    id: p.id,
    rxNumber: p.prescriptionNumber,
    date: p.createdAt.toISOString(),
    customerId: p.customerId ?? "",
    customerName: p.customerName,
    customerPhone: p.customer?.phone ?? "",
    prescriberName: p.prescriberName,
    clinicName: p.clinicName,
    diagnosis: p.diagnosis,
    notes: p.notes,
    status: p.status as "Pending" | "Partially Dispensed" | "Dispensed",
    itemCount: p.items.length,
    totalUnits,
    dispensedItemsCount,
    estimatedValue,
    items: p.items.map((it) => ({
      medicineId: it.medicineId,
      medicineName: it.medicine.name,
      dosage: it.dosage,
      duration: it.duration,
      quantity: it.quantity,
      dispensed: it.dispensed,
    })),
  };
}

export class PrescriptionService {
  static async getAll(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const rows = await prisma.prescription.findMany({
      include: {
        customer: { select: { phone: true } },
        items: { include: { medicine: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapPrescriptionRow);
  }

  static async getCatalog(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = PrescriptionCatalogQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [rows, linkedSales, settings] = await Promise.all([
      prisma.prescription.findMany({
        where: createdAtRange ? { createdAt: createdAtRange } : undefined,
        include: {
          customer: { select: { phone: true } },
          items: { include: { medicine: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sale.findMany({
        where: { prescriptionId: { not: null } },
        select: { id: true, receiptNumber: true, prescriptionId: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const saleByRxId = new Map<string, { id: string; receiptNo: string }>();
    for (const s of linkedSales) {
      if (s.prescriptionId && !saleByRxId.has(s.prescriptionId)) {
        saleByRxId.set(s.prescriptionId, { id: s.id, receiptNo: s.receiptNumber });
      }
    }

    const mapped = rows.map((p) => {
      const base = mapPrescriptionRow(p);
      const sale = saleByRxId.get(p.id);
      return {
        ...base,
        linkedSaleId: sale?.id ?? null,
        linkedReceiptNo: sale?.receiptNo ?? null,
      };
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((rx) => {
      const statusOk = q.status === "All" || rx.status === q.status;
      const termOk =
        !term ||
        rx.rxNumber.toLowerCase().includes(term) ||
        rx.customerName.toLowerCase().includes(term) ||
        rx.customerPhone.toLowerCase().includes(term) ||
        rx.prescriberName.toLowerCase().includes(term) ||
        rx.clinicName.toLowerCase().includes(term) ||
        rx.diagnosis.toLowerCase().includes(term) ||
        rx.items.some((it) => it.medicineName.toLowerCase().includes(term));
      return statusOk && termOk;
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const prescriptions = filtered.slice(start, start + q.pageSize);

    const pendingCount = mapped.filter((p) => p.status === "Pending").length;
    const partialCount = mapped.filter((p) => p.status === "Partially Dispensed").length;
    const dispensedCount = mapped.filter((p) => p.status === "Dispensed").length;
    const totalPrescribedUnits = mapped.reduce((s, p) => s + p.totalUnits, 0);

    return {
      prescriptions,
      summary: {
        totalPrescriptions: mapped.length,
        pendingCount,
        partialCount,
        dispensedCount,
        totalPrescribedUnits,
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

  static async getDispensingHistory(rawQuery: unknown = {}, userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const q = DispensingHistoryQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const createdAtRange = buildCreatedAtRange(q.dateFrom, q.dateTo);
    const [dispensedSales, prescriptionsCount, settings] = await Promise.all([
      prisma.sale.findMany({
        where: {
          prescriptionId: { not: null },
          ...(createdAtRange ? { createdAt: createdAtRange } : {}),
        },
        include: {
          user: { select: { fullName: true } },
          items: {
            include: {
              medicine: { select: { id: true, name: true, sku: true, unit: true } },
              batch: { select: { batchNumber: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.prescription.count(),
      prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
    ]);

    const rxIds = Array.from(
      new Set(dispensedSales.map((s) => s.prescriptionId).filter((id): id is string => Boolean(id)))
    );
    const rxRows = rxIds.length
      ? await prisma.prescription.findMany({
          where: { id: { in: rxIds } },
          select: {
            id: true,
            prescriptionNumber: true,
            prescriberName: true,
            clinicName: true,
          },
        })
      : [];
    const rxById = new Map(rxRows.map((r) => [r.id, r]));

    const mapped = dispensedSales.flatMap((sale) => {
      const rx = sale.prescriptionId ? rxById.get(sale.prescriptionId) : undefined;
      return sale.items.map((item) => ({
        id: item.id,
        prescriptionId: rx?.id ?? sale.prescriptionId ?? "",
        rxNumber: rx?.prescriptionNumber ?? "—",
        saleId: sale.id,
        receiptNo: sale.receiptNumber,
        date: sale.createdAt.toISOString(),
        patientName: sale.customerName,
        prescriberName: rx?.prescriberName ?? "—",
        clinicName: rx?.clinicName ?? "",
        medicineId: item.medicineId,
        medicineName: item.medicine.name,
        sku: item.medicine.sku,
        unit: item.medicine.unit,
        batchNumber: item.batch.batchNumber,
        quantityDispensed: item.quantity,
        lineTotal: fromPesewas(item.subtotal),
        dispensedBy: sale.user?.fullName ?? "Pharmacist",
      }));
    });

    const term = q.search.trim().toLowerCase();
    const filtered = mapped.filter((row) => {
      if (!term) return true;
      return (
        row.medicineName.toLowerCase().includes(term) ||
        row.sku.toLowerCase().includes(term) ||
        row.rxNumber.toLowerCase().includes(term) ||
        row.receiptNo.toLowerCase().includes(term) ||
        row.patientName.toLowerCase().includes(term) ||
        row.prescriberName.toLowerCase().includes(term) ||
        row.batchNumber.toLowerCase().includes(term) ||
        row.dispensedBy.toLowerCase().includes(term)
      );
    });

    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / q.pageSize));
    const page = Math.min(q.page, totalPages);
    const start = (page - 1) * q.pageSize;
    const records = filtered.slice(start, start + q.pageSize);

    const dispensedPrescriptionsCount = new Set(dispensedSales.map((s) => s.prescriptionId).filter(Boolean)).size;
    const totalUnitsDispensed = mapped.reduce((s, r) => s + r.quantityDispensed, 0);
    const totalDispensedValue = Number(mapped.reduce((s, r) => s + r.lineTotal, 0).toFixed(2));

    return {
      records,
      summary: {
        totalDispensingEvents: mapped.length,
        dispensedPrescriptionsCount,
        totalUnitsDispensed,
        totalDispensedValue,
        prescriptionsCount,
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
    const [row, paymentOptions, linkedSale] = await Promise.all([
      prisma.prescription.findUnique({
        where: { id },
        include: {
          customer: { select: { phone: true } },
          items: { include: { medicine: true } },
        },
      }),
      prisma.masterOption.findMany({
        where: { kind: "paymentMethod", active: true },
        orderBy: { name: "asc" },
      }),
      prisma.sale.findFirst({
        where: { prescriptionId: id },
        select: { id: true, receiptNumber: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    if (!row) throw new ServiceError("NOT_FOUND", "Prescription not found.");
    const paymentMethods = paymentOptions.map((o) => o.name);
    return {
      ...mapPrescriptionRow(row),
      linkedSaleId: linkedSale?.id ?? null,
      linkedReceiptNo: linkedSale?.receiptNumber ?? null,
      paymentMethods: paymentMethods.length > 0 ? paymentMethods : ["Cash", "Mobile Money", "Card"],
    };
  }

  static async create(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const input = CreatePrescriptionSchema.parse(rawInput);
    const prisma = await getPrisma();

    const rxNumber = await nextDocumentNumber(
      "RX",
      () => prisma.prescription.count(),
      async (candidate) => !!(await prisma.prescription.findUnique({ where: { prescriptionNumber: candidate } }))
    );

    const created = await prisma.prescription.create({
      data: {
        prescriptionNumber: rxNumber,
        customerId: input.customerId || null,
        customerName: input.customerName,
        userId: actor.id,
        prescriberName: input.prescriberName,
        clinicName: input.clinicName,
        diagnosis: input.diagnosis,
        notes: input.notes,
        status: "Pending",
        items: {
          create: input.items.map((i) => ({
            medicineId: i.medicineId,
            dosage: i.dosage,
            duration: i.duration,
            quantity: i.quantity,
            dispensed: false,
          })),
        },
      },
    });

    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "CREATE_PRESCRIPTION",
      entity: "Prescription",
      entityId: created.id,
      details: `Logged ${rxNumber} for ${input.customerName}`,
    });

    return this.getById(created.id, actor);
  }

  static async dispense(prescriptionId: string, paymentMethod: string, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN", "PHARMACIST"]);
    const prisma = await getPrisma();
    const rx = await prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { items: { include: { medicine: true } } },
    });
    if (!rx) throw new ServiceError("NOT_FOUND", "Prescription not found.");
    const pending = rx.items.filter((i) => !i.dispensed);
    if (pending.length === 0) throw new ServiceError("ALREADY_DISPENSED", "Prescription already dispensed.");

    // Merge duplicate lines for the same medicine into one cart line.
    const qtyByMed = new Map<string, number>();
    for (const i of pending) qtyByMed.set(i.medicineId, (qtyByMed.get(i.medicineId) ?? 0) + i.quantity);

    // createSale marks the prescription dispensed inside the same transaction as the stock deduction,
    // and the idempotency key makes a double-click return the first sale instead of selling twice.
    const sale = await SalesService.createSale(
      {
        idempotencyKey: `rx-dispense:${rx.id}:${rx.items.length - pending.length}`,
        customerId: rx.customerId,
        customerName: rx.customerName,
        items: Array.from(qtyByMed.entries()).map(([medicineId, quantity]) => ({ medicineId, quantity })),
        discount: 0,
        paymentMethod: paymentMethod || "Cash",
        amountPaid: 0,
        prescriptionId: rx.id,
      },
      actor,
      { payInFull: true }
    );

    await prisma.$transaction(async (tx) => {
      await recordAudit(tx, {
        userId: actor.id,
        actorName: actor.fullName,
        action: "DISPENSE_PRESCRIPTION",
        entity: "Prescription",
        entityId: rx.id,
        details: `Dispensed ${rx.prescriptionNumber} via ${sale.receiptNo}`,
      });
    });

    return sale;
  }
}
