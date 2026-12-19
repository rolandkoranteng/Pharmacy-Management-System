import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ensureDbReady, handleAuthError, setSessionCookie } from "@/lib/server-auth";

export async function POST(req: Request) {
  try {
    await ensureDbReady();
    const body = await req.json();
    const { sessionToken, ...result } = await AuthenticationService.setupInitialAdmin(body, { desktop: false });
    // The token travels only in the httpOnly cookie, never in a body readable by page scripts.
    const res = NextResponse.json({ ok: true, data: result });
    setSessionCookie(res, sessionToken, Boolean(body?.rememberMe ?? true));
    return res;
  } catch (err) {
    return handleAuthError(err);
  }
}
