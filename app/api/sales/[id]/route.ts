import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { SalesService } from "@/electron/services/sales.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { id } = await context.params;
    const [sale, catalog] = await Promise.all([
      SalesService.getById(id, user),
      SalesService.getPosCatalog(user),
    ]);
    return NextResponse.json({
      ok: true,
      data: {
        sale,
        settings: catalog.settings,
      },
    });
  } catch (err) {
    return handleAuthError(err);
  }
}
