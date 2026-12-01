import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { InventoryService } from "@/electron/services/inventory.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const daysParam = searchParams.get("days");
    const data = await InventoryService.getExpiringOverview(
      {
        search: searchParams.get("search") ?? "",
        status: searchParams.get("status") ?? "all",
        ...(daysParam ? { days: Number(daysParam) } : {}),
      },
      user
    );

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
