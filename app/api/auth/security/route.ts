import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ServiceError } from "@/electron/services/context";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function POST(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) {
      throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    }
    const body = await req.json();
    if (body?.action === "regenerateRecoveryKey") {
      const data = await AuthenticationService.regenerateRecoveryKey(user);
      return NextResponse.json({ ok: true, data });
    }
    if (body?.action === "changePassword") {
      const data = await AuthenticationService.changePassword(body, user);
      return NextResponse.json({ ok: true, data });
    }
    throw new ServiceError("INVALID_ACTION", "Unknown security action.");
  } catch (err) {
    return handleAuthError(err);
  }
}
