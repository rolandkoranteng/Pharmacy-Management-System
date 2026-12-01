import { NextResponse } from "next/server";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET() {
  try {
    const user = await getRequestSessionUser();
    return NextResponse.json({ ok: true, data: user });
  } catch (err) {
    return handleAuthError(err);
  }
}
