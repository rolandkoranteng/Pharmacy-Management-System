import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ensureDbReady, handleAuthError, setSessionCookie } from "@/lib/server-auth";

export async function POST(req: Request) {
  try {
    await ensureDbReady();
    const body = await req.json();
    // desktop: false — a browser sign-in must never replace the desktop app's session.
    const { sessionToken, ...user } = await AuthenticationService.login(body, { desktop: false });
    // The token travels only in the httpOnly cookie, never in a body readable by page scripts.
    const res = NextResponse.json({ ok: true, data: user });
    setSessionCookie(res, sessionToken, Boolean(body?.rememberMe));
    return res;
  } catch (err) {
    return handleAuthError(err);
  }
}
