/**
 * Daily cash drawer. With the daily reset on, the Cash account starts every day at the float left the night
 * before (zero by default): whatever is left at the end of a day counts as taken out at close. Past days close
 * automatically; a CashClosing row (made with "Close Day") records the cash actually counted and the float left.
 * All amounts are in pesewas; days are YYYY-MM-DD, matching ledger entry dates.
 */

export type CashMovement = {
  date: string;
  type: "income" | "expense";
  status: string;
  amountPesewas: number;
  /** When it was recorded; lets a hand-made closing cover only what came before it. */
  atMs?: number;
};
export type CashClosingRow = {
  date: string;
  counted: number | null;
  floatLeft: number;
  note: string;
  /** When the day was (last) closed by hand; cash recorded later that day stays in the drawer. */
  closedAtMs?: number;
};

export type CashDay = {
  date: string;
  start: number;
  /** Cash in / out over the whole day so far. */
  cashIn: number;
  cashOut: number;
  /** What should have been in the drawer when it was closed (or now, while open). */
  expected: number;
  /** start + all cash in - out so far: what closing the day again now would count against. */
  expectedNow: number;
  /** Net cash recorded after a hand-made closing (it stays in the drawer). */
  afterClose: number;
  /** false only for today when it has not been closed yet. */
  closed: boolean;
  /** Closed with "Close Day" (true) or automatically (false). */
  closedByHand: boolean;
  counted: number | null;
  floatLeft: number;
  takenOut: number;
  /** expected - counted: positive = cash short, negative = cash over. */
  shortage: number;
  note: string;
  /** In the drawer at the end of the day (the float once closed). */
  end: number;
};

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Works out every day of the drawer from `since` to `until` (at most today). The first day starts at zero:
 * `carryIn`, the running Cash balance from before the reset was switched on, is treated as taken out at the
 * close of the day before `since` (the caller shows it there).
 */
export function computeCashDays(input: {
  movements: CashMovement[];
  closings: CashClosingRow[];
  since: string;
  until: string;
  today: string;
  defaultFloat: number;
}): { days: CashDay[]; carryIn: number } {
  const { since, today, defaultFloat } = input;
  const until = input.until < today ? input.until : today;
  const byDay = new Map<string, CashMovement[]>();
  let carryIn = 0;
  for (const m of input.movements) {
    if (m.status !== "Paid") continue;
    if (m.date < since) {
      carryIn += m.type === "income" ? m.amountPesewas : -m.amountPesewas;
      continue;
    }
    const list = byDay.get(m.date) ?? [];
    list.push(m);
    byDay.set(m.date, list);
  }
  const closings = new Map(input.closings.map((c) => [c.date, c]));
  const sum = (list: CashMovement[], type: "income" | "expense") =>
    list.filter((m) => m.type === type).reduce((s, m) => s + m.amountPesewas, 0);

  const days: CashDay[] = [];
  let carry = 0;
  for (let d = since; d <= until; d = addDays(d, 1)) {
    const list = byDay.get(d) ?? [];
    const start = carry;
    const cashIn = sum(list, "income");
    const cashOut = sum(list, "expense");
    const expectedNow = start + cashIn - cashOut;
    const closing = closings.get(d);
    const closed = d < today || !!closing;
    if (!closed) {
      days.push({
        date: d, start, cashIn, cashOut, expected: expectedNow, expectedNow, afterClose: 0, closed: false,
        closedByHand: false, counted: null, floatLeft: 0, takenOut: 0, shortage: 0, note: "", end: expectedNow,
      });
      carry = expectedNow;
      continue;
    }
    // A hand-made closing covers what was recorded before it; anything later that day stays in the drawer.
    const cutoff = closing?.closedAtMs;
    const late = cutoff === undefined ? [] : list.filter((m) => (m.atMs ?? 0) > cutoff);
    const afterClose = sum(late, "income") - sum(late, "expense");
    const expected = expectedNow - afterClose;
    const counted = closing?.counted ?? null;
    const actual = counted ?? expected;
    // Never leave more than is there; a negative drawer (more paid out than taken in) carries forward.
    const wantedFloat = closing ? closing.floatLeft : defaultFloat;
    const floatLeft = actual <= 0 ? actual : Math.min(wantedFloat, actual);
    const takenOut = Math.max(0, actual - floatLeft);
    days.push({
      date: d, start, cashIn, cashOut, expected, expectedNow, afterClose, closed: true, closedByHand: !!closing,
      counted, floatLeft, takenOut, shortage: counted === null ? 0 : expected - counted,
      note: closing?.note ?? "", end: floatLeft + afterClose,
    });
    carry = floatLeft + afterClose;
  }
  return { days, carryIn };
}
