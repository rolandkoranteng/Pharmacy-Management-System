import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { ReportService } from "@/electron/services/reports.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await ReportService.getInventoryReport(
      {
        search: searchParams.get("search") ?? "",
        category: searchParams.get("category") ?? "All",
        stockStatus: searchParams.get("stockStatus") ?? "all",
        sortBy: searchParams.get("sortBy") ?? "retail-desc",
      },
      user
    );

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
