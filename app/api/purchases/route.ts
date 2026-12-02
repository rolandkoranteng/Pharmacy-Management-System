import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { PurchaseService } from "@/electron/services/purchases.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await PurchaseService.getCatalog(
      {
        search: searchParams.get("search") ?? "",
        deliveryStatus: searchParams.get("deliveryStatus") ?? "All",
        paymentStatus: searchParams.get("paymentStatus") ?? "All",
        dateFrom: searchParams.get("dateFrom") ?? "",
        dateTo: searchParams.get("dateTo") ?? "",
        page: Number(searchParams.get("page")) || 1,
        pageSize: Number(searchParams.get("pageSize")) || 25,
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
    const data = await PurchaseService.create(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
