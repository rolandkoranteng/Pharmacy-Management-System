import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { PrescriptionService } from "@/electron/services/prescriptions.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const data = await PrescriptionService.getById(id, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const body = await req.json();
    const data = await PrescriptionService.dispense(id, body?.paymentMethod || "Cash", user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
