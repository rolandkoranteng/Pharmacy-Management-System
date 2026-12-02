import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { SalesService } from "@/electron/services/sales.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { searchParams } = new URL(req.url);
    const data = await SalesService.getReturnsData(
      {
        search: searchParams.get("search") ?? "",
        restocked: searchParams.get("restocked") ?? "all",
        dateFrom: searchParams.get("dateFrom") ?? "",
        dateTo: searchParams.get("dateTo") ?? "",
      },
      user
    );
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
    const data = await SalesService.processReturn(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
