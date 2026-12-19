import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { clearSessionCookie, ensureDbReady, handleAuthError, SESSION_COOKIE_NAME } from "@/lib/server-auth";

export async function POST() {
  try {
    await ensureDbReady();
    const store = await cookies();
    const token = store.get(SESSION_COOKIE_NAME)?.value;
    // Only revoke this browser's own session; never fall through to the desktop app's session.
    if (token) await AuthenticationService.logout(token);
    const res = NextResponse.json({ ok: true, data: { ok: true } });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    return handleAuthError(err);
  }
}
