import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ensureDbReady, handleAuthError, setSessionCookie } from "@/lib/server-auth";

export async function POST(req: Request) {
  try {
    await ensureDbReady();
    const body = await req.json();
    const result = await AuthenticationService.setupInitialAdmin(body);
    const res = NextResponse.json({ ok: true, data: result });
    setSessionCookie(res, result.sessionToken, Boolean(body?.rememberMe ?? true));
    return res;
  } catch (err) {
    return handleAuthError(err);
  }
}
