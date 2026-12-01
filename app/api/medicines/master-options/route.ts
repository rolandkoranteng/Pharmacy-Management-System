import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { MedicineService } from "@/electron/services/medicines.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("kind");
    if (kind === "unit" || kind === "dosageForm" || kind === "paymentMethod") {
      const data = await MedicineService.getMasterOptionsOverview(
        {
          kind,
          search: searchParams.get("search") ?? "",
          status: searchParams.get("status") ?? "all",
        },
        user
      );
      return NextResponse.json({ ok: true, data });
    }

    const data = await MedicineService.getMasterOptions(undefined, user);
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
    const data = await MedicineService.createMasterOption(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
