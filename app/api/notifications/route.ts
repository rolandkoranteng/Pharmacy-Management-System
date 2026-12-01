import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { NotificationService } from "@/electron/services/notifications.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await NotificationService.getAll(
      {
        type: searchParams.get("type") ?? "all",
        status: searchParams.get("status") ?? "all",
        search: searchParams.get("search") ?? "",
      },
      user
    );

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
    const action = body?.action;

    if (action === "markAllRead") {
      const type =
        body?.type === "low-stock" || body?.type === "expiry" || body?.type === "payment"
          ? body.type
          : "all";
      const data = await NotificationService.markAllRead(type, user);
      return NextResponse.json({ ok: true, data });
    }

    if (action === "dismiss") {
      const id = typeof body?.id === "string" ? body.id : "";
      const data = await NotificationService.dismiss(id, user);
      return NextResponse.json({ ok: true, data });
    }

    if (action === "restoreAll") {
      const data = await NotificationService.restoreAll(user);
      return NextResponse.json({ ok: true, data });
    }

    const id = typeof body?.id === "string" ? body.id : "";
    const read = body?.read !== false;
    const data = await NotificationService.markRead(id, read, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
