import { NextResponse } from "next/server";
import { AuthenticationService } from "@/electron/services/auth.service";
import { ServiceError } from "@/electron/services/context";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const data = await AuthenticationService.listUsers(user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const body = await req.json();
    const data = await AuthenticationService.createUser(body, user);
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
    const userId = typeof body?.userId === "string" ? body.userId : "";
    if (!userId) throw new ServiceError("INVALID_INPUT", "User ID is required.");
    const data = await AuthenticationService.toggleUserActive(userId, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
