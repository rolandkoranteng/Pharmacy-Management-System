import type { Prisma, PrismaClient } from "@prisma/client";

export type UserRole = "ADMIN" | "PHARMACIST" | "CASHIER";

export type SessionUser = {
  id: string;
  fullName: string;
  username: string;
  role: UserRole;
  isActive: boolean;
};

export class ServiceError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "ServiceError";
  }
}

export function requireSession(user: SessionUser | null): SessionUser {
  if (!user || !user.isActive) {
    throw new ServiceError("UNAUTHORIZED", "Authentication required. Please sign in.");
  }
  return user;
}

export function requireRole(user: SessionUser | null, allowed: UserRole[]): SessionUser {
  const active = requireSession(user);
  if (!allowed.includes(active.role)) {
    throw new ServiceError(
      "FORBIDDEN",
      `Role '${active.role}' is not permitted to perform this action. Required: ${allowed.join(", ")}.`
    );
  }
  return active;
}

export function toPesewas(cedis: number): number {
  if (!Number.isFinite(cedis)) return 0;
  return Math.round(cedis * 100);
}

export function fromPesewas(pesewas: number): number {
  return Number((pesewas / 100).toFixed(2));
}

export function buildCreatedAtRange(
  dateFrom?: string,
  dateTo?: string
): { gte?: Date; lte?: Date } | undefined {
  const from = dateFrom?.trim() ?? "";
  const to = dateTo?.trim() ?? "";
  if (!from && !to) return undefined;
  const createdAt: { gte?: Date; lte?: Date } = {};
  if (from) createdAt.gte = new Date(`${from}T00:00:00.000Z`);
  if (to) createdAt.lte = new Date(`${to}T23:59:59.999Z`);
  return createdAt;
}

export async function recordAudit(
  tx: PrismaClient | Prisma.TransactionClient,
  params: {
    userId?: string | null;
    actorName?: string;
    action: string;
    entity: string;
    entityId?: string;
    details?: string;
  }
): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: params.userId ?? null,
      actorName: params.actorName ?? "System",
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? "",
      details: params.details ?? "",
    },
  });
}
