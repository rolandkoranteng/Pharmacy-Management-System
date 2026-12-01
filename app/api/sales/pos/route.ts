import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { SalesService } from "@/electron/services/sales.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const data = await SalesService.getPosCatalog(user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const body = await req.json();
    const data = await SalesService.createSale(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
