import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { initializeDatabase } from "@/electron/database/initialize";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ServiceError, toSafeInternalError } from "@/electron/services/context";

export const SESSION_COOKIE_NAME = "pharmacare_session";

let dbInitPromise: Promise<unknown> | null = null;

export async function ensureDbReady(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = initializeDatabase().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  await dbInitPromise;
}

export async function getRequestSessionUser() {
  await ensureDbReady();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return AuthenticationService.getSessionByToken(token);
}

export function setSessionCookie(res: NextResponse, token: string, rememberMe: boolean) {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: rememberMe ? 30 * 24 * 60 * 60 : 12 * 60 * 60,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function handleAuthError(err: unknown) {
  if (err instanceof ServiceError) {
    const status =
      err.code === "UNAUTHORIZED"
        ? 401
        : err.code === "FORBIDDEN"
          ? 403
          : err.code === "ACCOUNT_LOCKED"
            ? 429
            : 400;
    return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status });
  }
  if (err instanceof ZodError) {
    const msg = err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
    return NextResponse.json({ ok: false, code: "VALIDATION_ERROR", error: msg }, { status: 400 });
  }
  const safe = toSafeInternalError(err, "api");
  const status = safe.code === "INTERNAL_ERROR" ? 500 : safe.code === "NOT_FOUND" ? 404 : 409;
  return NextResponse.json({ ok: false, code: safe.code, error: safe.message }, { status });
}
