import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { MedicineService } from "@/electron/services/medicines.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const data = await MedicineService.getById(id, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const body = await req.json();
    const data =
      body?.action === "restore"
        ? await MedicineService.restore(id, user)
        : body?.action === "changeBaseUnit"
          ? await MedicineService.changeBaseUnit(id, body, user)
          : await MedicineService.update(id, body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const permanent = new URL(req.url).searchParams.get("permanent") === "true";
    const data = permanent
      ? await MedicineService.deletePermanent(id, user)
      : await MedicineService.archive(id, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
