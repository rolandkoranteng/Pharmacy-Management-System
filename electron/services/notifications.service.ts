import crypto from "crypto";
import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { fromPesewas, requireSession, ServiceError, type SessionUser } from "./context";

const NotificationsQuerySchema = z.object({
  type: z.enum(["all", "low-stock", "expiry", "payment"]).optional().default("all"),
  status: z.enum(["all", "unread", "read", "dismissed"]).optional().default("all"),
  search: z.string().optional().default(""),
});

export type NotificationItem = {
  id: string;
  type: "low-stock" | "expiry" | "payment";
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  date: string;
  href: string;
  read: boolean;
  dismissed: boolean;
};

type NotificationStateRow = {
  notificationKey: string;
  read: number | boolean;
  dismissed: number | boolean;
};

const SEVERITY_ORDER: Record<NotificationItem["severity"], number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

export class NotificationService {
  private static async buildAlerts(
    prisma: Awaited<ReturnType<typeof getPrisma>>,
    userId: string
  ) {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);

    const [settings, extSettingsRows, medicines, activeBatches, unpaidPurchases, partialSales, unpaidExpenses, stateRows] =
      await Promise.all([
        prisma.pharmacySettings.findUnique({ where: { id: "default" } }),
        prisma.$queryRawUnsafe<Array<{ notifyLowStock: number | boolean; notifyExpiry: number | boolean }>>(
          `SELECT "notifyLowStock", "notifyExpiry" FROM "PharmacySettings" WHERE "id" = 'default' LIMIT 1`
        ),
        prisma.medicine.findMany({
          where: { isActive: true },
          include: { batches: { select: { quantity: true } } },
          orderBy: { name: "asc" },
        }),
        prisma.medicineBatch.findMany({
          where: { quantity: { gt: 0 }, medicine: { isActive: true } },
          include: { medicine: { select: { name: true, unit: true } } },
          orderBy: { expiryDate: "asc" },
        }),
        prisma.purchase.findMany({
          where: { paymentStatus: { not: "Paid" } },
          include: { supplier: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.sale.findMany({
          where: { status: "Partial" },
          orderBy: { createdAt: "desc" },
        }),
        prisma.expense.findMany({
          where: { status: "Outstanding" },
          orderBy: { createdAt: "desc" },
        }),
        prisma.$queryRawUnsafe<NotificationStateRow[]>(
          `SELECT "notificationKey", "read", "dismissed" FROM "NotificationState" WHERE "userId" = ?`,
          userId
        ),
      ]);

    const expiryAlertDays = settings?.expiryAlertDays ?? 45;
    const currency = settings?.currency ?? "GH₵";
    const notifyLowStock = extSettingsRows[0] ? Boolean(extSettingsRows[0].notifyLowStock) : true;
    const notifyExpiry = extSettingsRows[0] ? Boolean(extSettingsRows[0].notifyExpiry) : true;
    const expiryCutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);

    const stateMap = new Map<string, { read: boolean; dismissed: boolean }>();
    for (const row of stateRows) {
      stateMap.set(row.notificationKey, {
        read: Boolean(row.read),
        dismissed: Boolean(row.dismissed),
      });
    }

    const alerts: NotificationItem[] = [];

    if (notifyExpiry) {
      for (const b of activeBatches) {
        if (b.expiryDate > expiryCutoff) continue;
        const isExpired = b.expiryDate <= now;
        const key = `exp-${b.id}`;
        const st = stateMap.get(key);
        const expIso = b.expiryDate.toISOString().slice(0, 10);
        alerts.push({
          id: key,
          type: "expiry",
          severity: isExpired ? "critical" : "warning",
          title: `${isExpired ? "Expired" : "Expiring Soon"}: ${b.medicine.name}`,
          message: `Batch ${b.batchNumber} (${b.quantity} ${b.medicine.unit}) — Exp ${expIso}`,
          date: expIso,
          href: "/dashboard/inventory/expired",
          read: st?.read ?? false,
          dismissed: st?.dismissed ?? false,
        });
      }
    }

    if (notifyLowStock) {
      for (const m of medicines) {
        const onHand = m.batches.reduce((s, b) => s + Math.max(0, b.quantity), 0);
        if (onHand > m.reorderLevel) continue;
        const key = `low-${m.id}`;
        const st = stateMap.get(key);
        alerts.push({
          id: key,
          type: "low-stock",
          severity: onHand === 0 ? "critical" : "warning",
          title: `${onHand === 0 ? "Out of Stock" : "Low Stock"}: ${m.name}`,
          message: `${onHand} ${m.unit} remaining (reorder level ${m.reorderLevel})`,
          date: todayIso,
          href: "/dashboard/inventory/low-stock",
          read: st?.read ?? false,
          dismissed: st?.dismissed ?? false,
        });
      }
    }

    for (const po of unpaidPurchases) {
      const balancePesewas = Math.max(0, po.totalCost - po.paidAmount);
      if (balancePesewas <= 0) continue;
      const key = `pay-bal-${po.id}`;
      const st = stateMap.get(key);
      alerts.push({
        id: key,
        type: "payment",
        severity: "warning",
        title: `Supplier Payable Due: ${po.invoiceNumber}`,
        message: `${po.supplier.name} — ${currency}${fromPesewas(balancePesewas).toFixed(2)} balance (${po.paymentStatus})`,
        date: po.createdAt.toISOString().slice(0, 10),
        href: "/dashboard/accounting/payments",
        read: st?.read ?? false,
        dismissed: st?.dismissed ?? false,
      });
    }

    for (const sale of partialSales) {
      const balancePesewas = Math.max(0, sale.total - sale.amountPaid - sale.creditedAmount);
      if (balancePesewas <= 0) continue;
      const key = `pay-rec-${sale.id}`;
      const st = stateMap.get(key);
      alerts.push({
        id: key,
        type: "payment",
        severity: "info",
        title: `Customer Receivable: ${sale.receiptNumber}`,
        message: `${sale.customerName} owes ${currency}${fromPesewas(balancePesewas).toFixed(2)} (${sale.paymentMethod})`,
        date: sale.createdAt.toISOString().slice(0, 10),
        href: "/dashboard/accounting/payments",
        read: st?.read ?? false,
        dismissed: st?.dismissed ?? false,
      });
    }

    for (const exp of unpaidExpenses) {
      const key = `pay-exp-${exp.id}`;
      const st = stateMap.get(key);
      alerts.push({
        id: key,
        type: "payment",
        severity: "warning",
        title: `Unpaid Expense: ${exp.title}`,
        message: `${exp.category} — ${currency}${fromPesewas(exp.amount).toFixed(2)} due`,
        date: exp.createdAt.toISOString().slice(0, 10),
        href: "/dashboard/accounting/payments",
        read: st?.read ?? false,
        dismissed: st?.dismissed ?? false,
      });
    }

    alerts.sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      if (SEVERITY_ORDER[a.severity] !== SEVERITY_ORDER[b.severity]) {
        return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      }
      return b.date.localeCompare(a.date);
    });

    return { alerts, currency };
  }

  static async getAll(rawQuery: unknown = {}, userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const q = NotificationsQuerySchema.parse(rawQuery ?? {});
    const prisma = await getPrisma();

    const { alerts, currency } = await this.buildAlerts(prisma, actor.id);
    const activeAlerts = alerts.filter((a) => !a.dismissed);
    const dismissedAlerts = alerts.filter((a) => a.dismissed);

    const term = q.search.trim().toLowerCase();
    const source = q.status === "dismissed" ? dismissedAlerts : activeAlerts;

    const items = source.filter((a) => {
      const typeOk = q.type === "all" || a.type === q.type;
      const statusOk =
        q.status === "all" ||
        q.status === "dismissed" ||
        (q.status === "unread" ? !a.read : a.read);
      const termOk =
        !term ||
        a.title.toLowerCase().includes(term) ||
        a.message.toLowerCase().includes(term) ||
        a.type.toLowerCase().includes(term);
      return typeOk && statusOk && termOk;
    });

    return {
      items,
      summary: {
        total: activeAlerts.length,
        unread: activeAlerts.filter((a) => !a.read).length,
        read: activeAlerts.filter((a) => a.read).length,
        dismissedCount: dismissedAlerts.length,
        lowStockCount: activeAlerts.filter((a) => a.type === "low-stock").length,
        expiryCount: activeAlerts.filter((a) => a.type === "expiry").length,
        paymentCount: activeAlerts.filter((a) => a.type === "payment").length,
        criticalCount: activeAlerts.filter((a) => a.severity === "critical").length,
      },
      currency,
    };
  }

  static async markRead(notificationKey: string, read = true, userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const key = notificationKey.trim();
    if (!key) throw new ServiceError("INVALID_INPUT", "Notification key is required.");
    const prisma = await getPrisma();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "NotificationState" ("id", "userId", "notificationKey", "read", "dismissed", "updatedAt")
       VALUES (?, ?, ?, ?, 0, CURRENT_TIMESTAMP)
       ON CONFLICT("userId", "notificationKey") DO UPDATE SET "read" = ?, "updatedAt" = CURRENT_TIMESTAMP`,
      crypto.randomUUID(),
      actor.id,
      key,
      read ? 1 : 0,
      read ? 1 : 0
    );

    return { ok: true as const, id: key, read };
  }

  static async markAllRead(
    type: "all" | "low-stock" | "expiry" | "payment" = "all",
    userOverride?: SessionUser
  ) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const { alerts } = await this.buildAlerts(prisma, actor.id);

    const targets = alerts.filter((a) => !a.dismissed && (type === "all" || a.type === type));

    await prisma.$transaction(async (tx) => {
      for (const item of targets) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "NotificationState" ("id", "userId", "notificationKey", "read", "dismissed", "updatedAt")
           VALUES (?, ?, ?, 1, 0, CURRENT_TIMESTAMP)
           ON CONFLICT("userId", "notificationKey") DO UPDATE SET "read" = 1, "updatedAt" = CURRENT_TIMESTAMP`,
          crypto.randomUUID(),
          actor.id,
          item.id
        );
      }
    });

    return { ok: true as const, count: targets.length };
  }

  static async dismiss(notificationKey: string, userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const key = notificationKey.trim();
    if (!key) throw new ServiceError("INVALID_INPUT", "Notification key is required.");
    const prisma = await getPrisma();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "NotificationState" ("id", "userId", "notificationKey", "read", "dismissed", "updatedAt")
       VALUES (?, ?, ?, 1, 1, CURRENT_TIMESTAMP)
       ON CONFLICT("userId", "notificationKey") DO UPDATE SET "read" = 1, "dismissed" = 1, "updatedAt" = CURRENT_TIMESTAMP`,
      crypto.randomUUID(),
      actor.id,
      key
    );

    return { ok: true as const, id: key };
  }

  static async restoreAll(userOverride?: SessionUser) {
    const actor = requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    await prisma.$executeRawUnsafe(
      `UPDATE "NotificationState" SET "dismissed" = 0, "updatedAt" = CURRENT_TIMESTAMP WHERE "userId" = ? AND "dismissed" = 1`,
      actor.id
    );
    return { ok: true as const };
  }
}
