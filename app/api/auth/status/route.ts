import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ensureDbReady, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    await ensureDbReady();
    const data = await AuthenticationService.getSetupStatus();
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
