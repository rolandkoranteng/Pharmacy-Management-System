import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { PurchaseService } from "@/electron/services/purchases.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const data = await PurchaseService.getFormData(user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
