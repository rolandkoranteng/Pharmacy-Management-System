import { z } from "zod";
import { getPrisma } from "../database/prisma";
import { AuthenticationService } from "./auth.service";
import { recordAudit, requireRole, requireSession, type SessionUser } from "./context";

const UpdateSettingsSchema = z.object({
  pharmacyName: z.string().trim().min(1).optional(),
  branchName: z.string().trim().min(1).optional(),
  licenseNumber: z.string().trim().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  currency: z.string().optional(),
  taxRate: z.number().min(0).max(100).optional(),
  receiptHeader: z.string().optional(),
  receiptFooter: z.string().optional(),
  showPharmacistOnReceipt: z.boolean().optional(),
  expiryAlertDays: z.number().int().min(1).max(365).optional(),
  autoBackupEnabled: z.boolean().optional(),
  autoBackupIntervalMinutes: z.number().int().min(5).max(1440).optional(),
  backupDirectory: z.string().optional(),
  ownerEmail: z.string().optional(),
  ownerPhone: z.string().optional(),
  allowPartialPayments: z.boolean().optional(),
  notifyLowStock: z.boolean().optional(),
  notifyExpiry: z.boolean().optional(),
  sessionTimeoutMinutes: z.number().int().min(5).max(1440).optional(),
});

type ExtendedSettingsRow = {
  ownerEmail: string;
  ownerPhone: string;
  allowPartialPayments: number | boolean;
  notifyLowStock: number | boolean;
  notifyExpiry: number | boolean;
  sessionTimeoutMinutes: number;
};

export class SettingsService {
  private static async readExtended(prisma: Awaited<ReturnType<typeof getPrisma>>) {
    const rows = await prisma.$queryRawUnsafe<ExtendedSettingsRow[]>(
      `SELECT "ownerEmail", "ownerPhone", "allowPartialPayments", "notifyLowStock", "notifyExpiry", "sessionTimeoutMinutes"
       FROM "PharmacySettings" WHERE "id" = 'default' LIMIT 1`
    );
    const ext = rows[0];
    return {
      ownerEmail: ext?.ownerEmail ?? "",
      ownerPhone: ext?.ownerPhone ?? "",
      allowPartialPayments: ext ? Boolean(ext.allowPartialPayments) : true,
      notifyLowStock: ext ? Boolean(ext.notifyLowStock) : true,
      notifyExpiry: ext ? Boolean(ext.notifyExpiry) : true,
      sessionTimeoutMinutes: Number(ext?.sessionTimeoutMinutes ?? 30),
    };
  }

  static async get(userOverride?: SessionUser) {
    requireSession(userOverride ?? AuthenticationService.getSession());
    const prisma = await getPrisma();
    const row =
      (await prisma.pharmacySettings.findUnique({ where: { id: "default" } })) ??
      (await prisma.pharmacySettings.create({ data: { id: "default" } }));
    const ext = await this.readExtended(prisma);
    return { ...row, ...ext };
  }

  static async update(rawInput: unknown, userOverride?: SessionUser) {
    const actor = requireRole(userOverride ?? AuthenticationService.getSession(), ["ADMIN"]);
    const input = UpdateSettingsSchema.parse(rawInput);
    const prisma = await getPrisma();

    const {
      ownerEmail,
      ownerPhone,
      allowPartialPayments,
      notifyLowStock,
      notifyExpiry,
      sessionTimeoutMinutes,
      ...coreInput
    } = input;

    const updated = await prisma.pharmacySettings.upsert({
      where: { id: "default" },
      update: coreInput,
      create: { id: "default", ...coreInput },
    });

    const sets: string[] = [];
    const params: unknown[] = [];
    if (ownerEmail !== undefined) {
      sets.push(`"ownerEmail" = ?`);
      params.push(ownerEmail);
    }
    if (ownerPhone !== undefined) {
      sets.push(`"ownerPhone" = ?`);
      params.push(ownerPhone);
    }
    if (allowPartialPayments !== undefined) {
      sets.push(`"allowPartialPayments" = ?`);
      params.push(allowPartialPayments ? 1 : 0);
    }
    if (notifyLowStock !== undefined) {
      sets.push(`"notifyLowStock" = ?`);
      params.push(notifyLowStock ? 1 : 0);
    }
    if (notifyExpiry !== undefined) {
      sets.push(`"notifyExpiry" = ?`);
      params.push(notifyExpiry ? 1 : 0);
    }
    if (sessionTimeoutMinutes !== undefined) {
      sets.push(`"sessionTimeoutMinutes" = ?`);
      params.push(sessionTimeoutMinutes);
    }
    if (sets.length > 0) {
      await prisma.$executeRawUnsafe(
        `UPDATE "PharmacySettings" SET ${sets.join(", ")} WHERE "id" = 'default'`,
        ...params
      );
    }

    await recordAudit(prisma, {
      userId: actor.id,
      actorName: actor.fullName,
      action: "UPDATE_SETTINGS",
      entity: "PharmacySettings",
      entityId: "default",
      details: "Updated pharmacy configuration",
    });

    const ext = await this.readExtended(prisma);
    return { ...updated, ...ext };
  }
}
