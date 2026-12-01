import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { MedicineService } from "@/electron/services/medicines.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const body = await req.json();

    if (body?.action === "toggle") {
      const data = await MedicineService.toggleMasterOption(id, user);
      return NextResponse.json({ ok: true, data });
    }

    const data = await MedicineService.updateMasterOption(id, body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const data = await MedicineService.deleteMasterOption(id, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
