import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ensureDbReady, handleAuthError } from "@/lib/server-auth";

export async function POST(req: Request) {
  try {
    await ensureDbReady();
    const body = await req.json();
    const data = await AuthenticationService.resetPasswordWithToken(body);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
