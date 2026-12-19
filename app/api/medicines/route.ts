import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { MedicineService } from "@/electron/services/medicines.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await MedicineService.getCatalog(
      {
        search: searchParams.get("search") ?? "",
        category: searchParams.get("category") ?? "All",
        stockStatus: searchParams.get("stockStatus") ?? "all",
        prescription: searchParams.get("prescription") ?? "all",
        status: searchParams.get("status") ?? "active",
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
    const data = await MedicineService.create(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
