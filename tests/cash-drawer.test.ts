import { describe, expect, it } from "vitest";
import { computeCashDays, type CashMovement } from "../electron/services/cash-drawer";

const inc = (date: string, amountPesewas: number): CashMovement => ({ date, type: "income", status: "Paid", amountPesewas });
const exp = (date: string, amountPesewas: number): CashMovement => ({ date, type: "expense", status: "Paid", amountPesewas });

describe("daily cash drawer", () => {
  // Mon 300 in / 50 out, Tue 400 in, Wed (today, open) 150 in / 20 out.
  const movements = [inc("2026-12-21", 300), exp("2026-12-21", 50), inc("2026-12-22", 400), inc("2026-12-23", 150), exp("2026-12-23", 20)];
  const base = { movements, since: "2026-12-21", until: "2026-12-23", today: "2026-12-23", defaultFloat: 0 };

  it("empties the drawer at each close and keeps today open", () => {
    const { days } = computeCashDays({ ...base, closings: [] });
    expect(days.map((d) => [d.date, d.start, d.expected, d.takenOut, d.end, d.closed])).toEqual([
      ["2026-12-21", 0, 250, 250, 0, true],
      ["2026-12-22", 0, 400, 400, 0, true],
      ["2026-12-23", 0, 130, 0, 130, false],
    ]);
  });

  it("leaves the default float, never more than is in the drawer", () => {
    const { days } = computeCashDays({ ...base, closings: [], defaultFloat: 300 });
    expect(days.map((d) => [d.start, d.floatLeft, d.takenOut])).toEqual([
      [0, 250, 0], // only 250 there: all of it stays
      [250, 300, 350], // 650 there: 300 stays
      [300, 0, 0], // today: open
    ]);
  });

  it("records a counted shortage, a hand-set float and an early close of today", () => {
    const { days } = computeCashDays({
      ...base,
      closings: [
        { date: "2026-12-22", counted: 380, floatLeft: 50, note: "20 missing" },
        { date: "2026-12-23", counted: null, floatLeft: 0, note: "" },
      ],
    });
    expect(days[1]).toMatchObject({ expected: 400, counted: 380, shortage: 20, floatLeft: 50, takenOut: 330, closedByHand: true });
    expect(days[2]).toMatchObject({ start: 50, expected: 180, closed: true, takenOut: 180, end: 0 });
  });

  it("starts the first day at zero and reports the earlier running balance as carried in", () => {
    const { days, carryIn } = computeCashDays({
      ...base,
      movements: [inc("2026-12-01", 900), ...movements],
      closings: [],
    });
    expect(carryIn).toBe(900);
    expect(days[0].start).toBe(0);
  });

  it("ignores unpaid entries and carries a negative drawer forward", () => {
    const { days } = computeCashDays({
      ...base,
      movements: [exp("2026-12-21", 100), { date: "2026-12-21", type: "income", status: "Outstanding", amountPesewas: 999 }],
      closings: [],
    });
    expect(days[0]).toMatchObject({ expected: -100, takenOut: 0, end: -100 });
    expect(days[1].start).toBe(-100);
  });
});
