import { NextResponse } from "next/server";
import { ServiceError } from "@/electron/services/context";
import { ExpenseService } from "@/electron/services/expenses.service";
import { getRequestSessionUser, handleAuthError } from "@/lib/server-auth";

export async function GET(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");

    const { searchParams } = new URL(req.url);
    const data = await ExpenseService.getAccountingOverview(
      {
        search: searchParams.get("search") ?? "",
        type: searchParams.get("type") ?? "all",
        status: searchParams.get("status") ?? "all",
        category: searchParams.get("category") ?? "All",
        paymentMethod: searchParams.get("paymentMethod") ?? "All",
        dateFrom: searchParams.get("dateFrom") ?? "",
        dateTo: searchParams.get("dateTo") ?? "",
      },
      user
    );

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
    const data =
      body?.action === "opening-balances"
        ? await ExpenseService.setOpeningBalances(body, user)
        : body?.action === "transfer"
          ? await ExpenseService.transferFunds(body, user)
          : body?.action === "close-cash-day"
            ? await ExpenseService.closeCashDay(body, user)
            : body?.action === "cash-drawer-settings"
              ? await ExpenseService.updateCashDrawerSettings(body, user)
              : body?.action === "adjust-balance"
                ? await ExpenseService.adjustBalance(body, user)
                : await ExpenseService.create(body, user);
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
    const compositeId = typeof body?.compositeId === "string" ? body.compositeId : "";
    const options = {
      paymentMethod: typeof body?.paymentMethod === "string" ? body.paymentMethod : undefined,
      amount: typeof body?.amount === "number" ? body.amount : undefined,
      reference: typeof body?.reference === "string" ? body.reference : undefined,
    };
    const data = await ExpenseService.settleEntry(compositeId, options, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getRequestSessionUser();
    if (!user) throw new ServiceError("UNAUTHORIZED", "Authentication required.");
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") ?? "";
    const data = await ExpenseService.deleteExpense(id, user);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return handleAuthError(err);
  }
}
