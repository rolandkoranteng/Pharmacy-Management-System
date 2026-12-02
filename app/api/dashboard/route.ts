import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { ReportService } from "@/electron/services/reports.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) {
      throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    }
    const { searchParams } = new URL(req.url);
    const dateFrom = searchParams.get("dateFrom") ?? "";
    const dateTo = searchParams.get("dateTo") ?? "";
    const all = searchParams.get("all") === "1" || searchParams.get("all") === "true";
    const daysParam = searchParams.get("days");
    const query =
      dateFrom || dateTo || all
        ? { dateFrom, dateTo, all }
        : Number(daysParam) === 30
          ? 30
          : 7;
    const data = await ReportService.getDashboardOverview(query, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
