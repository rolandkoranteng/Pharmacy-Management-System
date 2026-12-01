import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { PurchaseService } from "@/electron/services/purchases.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const data = await PurchaseService.getById(id, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const body = await req.json();
    const data = await PurchaseService.receiveStock(
      {
        purchaseId: id,
        receivedItems: body?.receivedItems ?? [],
      },
      user
    );
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
