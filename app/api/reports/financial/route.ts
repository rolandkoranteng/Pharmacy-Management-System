import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { ReportService } from "@/electron/services/reports.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await ReportService.getFinancialReport(
      {
        search: searchParams.get("search") ?? "",
        type: searchParams.get("type") ?? "all",
        status: searchParams.get("status") ?? "all",
        category: searchParams.get("category") ?? "All",
        paymentMethod: searchParams.get("paymentMethod") ?? "All",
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
