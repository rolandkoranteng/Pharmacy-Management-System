"use client";

import { useMemo } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { inputClass } from "@/components/pharma/ui-kit";

export type DatePresetKey =
  | "all"
  | "today"
  | "yesterday"
  | "this-week"
  | "7d"
  | "this-month"
  | "30d"
  | "last-month"
  | "this-year";

const DAY_MS = 24 * 60 * 60 * 1000;

function toYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseYmd(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function addDays(ymd: string, deltaDays: number): string {
  return toYmd(new Date(parseYmd(ymd).getTime() + deltaDays * DAY_MS));
}

function lastDayOfMonth(year: number, monthIndex: number): Date {
  return new Date(Date.UTC(year, monthIndex + 1, 0));
}

export function getPresetDateRange(preset: DatePresetKey, now = new Date()): { dateFrom: string; dateTo: string } {
  const today = toYmd(now);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();

  switch (preset) {
    case "all":
      return { dateFrom: "", dateTo: "" };
    case "today":
      return { dateFrom: today, dateTo: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { dateFrom: y, dateTo: y };
    }
    case "this-week": {
      // Monday-start ISO week up through today
      const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ...
      const daysSinceMonday = utcDay === 0 ? 6 : utcDay - 1;
      return { dateFrom: addDays(today, -daysSinceMonday), dateTo: today };
    }
    case "7d":
      return { dateFrom: addDays(today, -6), dateTo: today };
    case "this-month":
      return {
        dateFrom: toYmd(new Date(Date.UTC(year, month, 1))),
        dateTo: today,
      };
    case "30d":
      return { dateFrom: addDays(today, -29), dateTo: today };
    case "last-month": {
      const prevYear = month === 0 ? year - 1 : year;
      const prevMonth = month === 0 ? 11 : month - 1;
      return {
        dateFrom: toYmd(new Date(Date.UTC(prevYear, prevMonth, 1))),
        dateTo: toYmd(lastDayOfMonth(prevYear, prevMonth)),
      };
    }
    case "this-year":
      return {
        dateFrom: toYmd(new Date(Date.UTC(year, 0, 1))),
        dateTo: today,
      };
  }
}

function stepDateRange(dateFrom: string, dateTo: string, direction: -1 | 1): { dateFrom: string; dateTo: string } {
  if (!dateFrom && !dateTo) {
    const base = getPresetDateRange(direction === -1 ? "yesterday" : "today");
    return base;
  }

  const from = dateFrom || dateTo;
  const to = dateTo || dateFrom;
  const start = parseYmd(from);
  const end = parseYmd(to);

  // Full or month-to-date calendar month -> step cleanly by calendar month
  const isMonthStart = start.getUTCDate() === 1;
  const isSameMonthEnd =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    (end.getUTCDate() === lastDayOfMonth(end.getUTCFullYear(), end.getUTCMonth()).getUTCDate() ||
      to === toYmd(new Date()));

  if (isMonthStart && isSameMonthEnd) {
    const nextMonthDate = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + direction, 1));
    return {
      dateFrom: toYmd(nextMonthDate),
      dateTo: toYmd(lastDayOfMonth(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth())),
    };
  }

  // Full or YTD calendar year -> step by calendar year
  if (
    start.getUTCMonth() === 0 &&
    start.getUTCDate() === 1 &&
    start.getUTCFullYear() === end.getUTCFullYear() &&
    ((end.getUTCMonth() === 11 && end.getUTCDate() === 31) || to === toYmd(new Date()))
  ) {
    const targetYear = start.getUTCFullYear() + direction;
    return {
      dateFrom: `${targetYear}-01-01`,
      dateTo: `${targetYear}-12-31`,
    };
  }

  // Single day or custom/week span -> shift by exact inclusive span length
  const spanDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1);
  return {
    dateFrom: addDays(from, direction * spanDays),
    dateTo: addDays(to, direction * spanDays),
  };
}

function formatReadableRange(dateFrom: string, dateTo: string, activePreset: DatePresetKey | null): string {
  if (!dateFrom && !dateTo) return "All Time";
  if (activePreset) {
    const found = PRESET_OPTIONS.find((p) => p.key === activePreset);
    if (found) return found.label;
  }
  const fmt = (ymd: string) =>
    parseYmd(ymd).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  if (dateFrom && dateTo && dateFrom === dateTo) return fmt(dateFrom);
  if (dateFrom && dateTo) return `${fmt(dateFrom)} – ${fmt(dateTo)}`;
  if (dateFrom) return `From ${fmt(dateFrom)}`;
  return `Up to ${fmt(dateTo)}`;
}

const PRESET_OPTIONS: Array<{ key: DatePresetKey; label: string }> = [
  { key: "all", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this-week", label: "This Week" },
  { key: "7d", label: "Last 7 Days" },
  { key: "this-month", label: "This Month" },
  { key: "last-month", label: "Last Month" },
  { key: "30d", label: "Last 30 Days" },
  { key: "this-year", label: "This Year" },
];

export function DateRangeFilter({
  dateFrom,
  dateTo,
  onChange,
  label = "Period",
  compact = false,
  className = "",
}: {
  dateFrom: string;
  dateTo: string;
  onChange: (dateFrom: string, dateTo: string) => void;
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const activePreset = useMemo<DatePresetKey | null>(() => {
    for (const opt of PRESET_OPTIONS) {
      const range = getPresetDateRange(opt.key);
      if (range.dateFrom === dateFrom && range.dateTo === dateTo) {
        return opt.key;
      }
    }
    return null;
  }, [dateFrom, dateTo]);

  const readableRange = useMemo(
    () => formatReadableRange(dateFrom, dateTo, activePreset),
    [dateFrom, dateTo, activePreset]
  );

  function handleFromChange(nextFrom: string) {
    if (nextFrom && dateTo && nextFrom > dateTo) {
      onChange(nextFrom, nextFrom);
      return;
    }
    onChange(nextFrom, dateTo);
  }

  function handleToChange(nextTo: string) {
    if (dateFrom && nextTo && nextTo < dateFrom) {
      onChange(nextTo, nextTo);
      return;
    }
    onChange(dateFrom, nextTo);
  }

  const hasRange = Boolean(dateFrom || dateTo);

  return (
    <div className={`flex flex-col gap-2.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 dark:text-slate-400 mr-1">
            <Calendar className="h-3.5 w-3.5 text-indigo-500" />
            {label}:
          </span>
          {PRESET_OPTIONS.map((opt) => {
            const isActive = activePreset === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  const range = getPresetDateRange(opt.key);
                  onChange(range.dateFrom, range.dateTo);
                }}
                aria-pressed={isActive}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasRange && (
            <div className="inline-flex items-center rounded-lg border border-black/10 dark:border-white/10 bg-gray-50 dark:bg-[#0b1120] p-0.5">
              <button
                type="button"
                onClick={() => {
                  const next = stepDateRange(dateFrom, dateTo, -1);
                  onChange(next.dateFrom, next.dateTo);
                }}
                title="Previous period"
                aria-label="Previous period"
                className="p-1 rounded-md text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                {readableRange}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = stepDateRange(dateFrom, dateTo, 1);
                  onChange(next.dateFrom, next.dateTo);
                }}
                title="Next period"
                aria-label="Next period"
                className="p-1 rounded-md text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!compact && (
            <>
              <label className="text-[11px] font-medium text-gray-500 dark:text-slate-400 ml-1">From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => handleFromChange(e.target.value)}
                className={`${inputClass} h-8 text-xs`}
                style={{ width: "auto" }}
                aria-label="From date"
              />
              <label className="text-[11px] font-medium text-gray-500 dark:text-slate-400">To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => handleToChange(e.target.value)}
                className={`${inputClass} h-8 text-xs`}
                style={{ width: "auto" }}
                aria-label="To date"
              />
            </>
          )}

          {compact && (
            <>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => handleFromChange(e.target.value)}
                className={`${inputClass} h-8 text-xs`}
                style={{ width: "auto" }}
                title="From date"
                aria-label="From date"
              />
              <span className="text-xs text-gray-400">–</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => handleToChange(e.target.value)}
                className={`${inputClass} h-8 text-xs`}
                style={{ width: "auto" }}
                title="To date"
                aria-label="To date"
              />
            </>
          )}

          {hasRange && (
            <button
              type="button"
              onClick={() => onChange("", "")}
              title="Clear date filter"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
