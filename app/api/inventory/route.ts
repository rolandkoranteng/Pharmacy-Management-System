import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { InventoryService } from "@/electron/services/inventory.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await InventoryService.getStockOverview(
      {
        search: searchParams.get("search") ?? "",
        category: searchParams.get("category") ?? "All",
        status: searchParams.get("status") ?? "all",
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
