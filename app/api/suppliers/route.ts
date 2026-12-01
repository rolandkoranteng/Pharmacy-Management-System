import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { SupplierService } from "@/electron/services/suppliers.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await SupplierService.getCatalog(
      {
        search: searchParams.get("search") ?? "",
        paymentTerms: searchParams.get("paymentTerms") ?? "All",
        sortBy: searchParams.get("sortBy") ?? "newest",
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
    const data = await SupplierService.create(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
