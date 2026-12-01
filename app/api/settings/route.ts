import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { SettingsService } from "@/electron/services/settings.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const data = await SettingsService.get(user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const body = await req.json();
    const data = await SettingsService.update(body, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
