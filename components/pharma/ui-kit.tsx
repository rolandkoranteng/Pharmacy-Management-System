"use client";

import React from "react";
import Link from "next/link";
import { Search, TrendingUp } from "lucide-react";

export function formatMoney(amount: number, currency = "GH₵") {
  return `${currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDateShort(dateStr: string) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Shows a batch expiry date; an empty date means the item does not expire. */
export function formatExpiry(dateStr: string | null | undefined) {
  return dateStr ? formatDateShort(dateStr) : "No expiry";
}

/** Stands in for the expiry date input of a product marked "does not expire". */
export function NoExpiryField() {
  return (
    <div className="w-full h-10 px-3 flex items-center rounded-xl border-[0.5px] border-dashed border-black/15 dark:border-white/15 text-xs font-medium text-gray-500 dark:text-slate-400">
      No expiry (product does not expire)
    </div>
  );
}

export const panelClass =
  "bg-white dark:bg-[#0f1117] rounded-xl border-[0.5px] border-black/5 dark:border-white/5 shadow-none";

export const inputClass =
  "w-full h-10 px-3 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl text-gray-800 dark:text-slate-200 placeholder:text-gray-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100/50 dark:focus:ring-indigo-500/10 transition-all";

export const selectClass =
  "h-10 px-3 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl text-gray-800 dark:text-slate-200 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100/50 dark:focus:ring-indigo-500/10 transition-all";

export const primaryBtnClass =
  "inline-flex items-center justify-center gap-2 text-sm text-white bg-indigo-600 px-4 py-2 rounded-xl hover:bg-indigo-700 transition-colors font-medium shadow-sm disabled:opacity-50 disabled:cursor-not-allowed";

export const secondaryBtnClass =
  "inline-flex items-center justify-center gap-2 text-sm text-gray-700 dark:text-slate-300 bg-white dark:bg-[#0f1117] border-[0.5px] border-black/10 dark:border-white/10 px-4 py-2 rounded-xl hover:bg-gray-50 dark:hover:bg-[#151b2b] transition-colors font-medium shadow-sm";

export function PageHeader({
  icon,
  title,
  description,
  actions,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div className="flex items-start gap-3.5">
        {icon && (
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0 border-[0.5px] border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400">
            {icon}
          </div>
        )}
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100 leading-tight">{title}</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">{description}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  change,
  sub,
  iconBg,
  positive = true,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  change?: string;
  sub: string;
  iconBg: string;
  positive?: boolean;
}) {
  return (
    <div className={`${panelClass} p-4 transition-colors`}>
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconBg}`}>{icon}</div>
        <span className="text-sm text-gray-500 dark:text-slate-400 font-medium">{label}</span>
      </div>
      <div className="text-2xl font-bold text-gray-900 dark:text-slate-100 mb-1">{value}</div>
      <div className="flex items-center gap-1.5 text-xs">
        {change && (
          <span
            className={`font-semibold flex items-center gap-0.5 ${
              positive ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
            }`}
          >
            <TrendingUp className="h-3 w-3" /> {change}
          </span>
        )}
        <span className="text-gray-400 dark:text-slate-500">{sub}</span>
      </div>
    </div>
  );
}

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "success" | "warning" | "danger" | "info" | "neutral";
}) {
  const tones = {
    success: "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    warning: "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400",
    danger: "bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400",
    info: "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    neutral: "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${tones[tone]}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {label}
    </span>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-4 h-10 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl text-gray-700 dark:text-slate-200 placeholder:text-gray-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100/50 dark:focus:ring-indigo-500/10 transition-all"
      />
    </div>
  );
}

export function TabLinks({
  items,
  activeHref,
}: {
  items: { label: string; href: string; count?: number }[];
  activeHref: string;
}) {
  return (
    <div className="flex items-center gap-6 border-b-[0.5px] border-black/5 dark:border-white/5 mb-6 overflow-x-auto">
      {items.map((item) => {
        const active = activeHref === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors relative flex items-center gap-2 ${
              active
                ? "text-indigo-600 dark:text-indigo-400"
                : "text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200"
            }`}
          >
            {item.label}
            {typeof item.count === "number" && (
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                  active
                    ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                    : "bg-gray-100 dark:bg-[#1e293b] text-gray-500 dark:text-slate-400"
                }`}
              >
                {item.count}
              </span>
            )}
            {active && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-t-full" />}
          </Link>
        );
      })}
    </div>
  );
}

type NumberInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "min" | "max"
> & {
  value: number;
  onValueChange: (next: number) => void;
  min?: number;
  max?: number;
  integer?: boolean;
  emptyValue?: number;
  blankWhenZero?: boolean;
};

/**
 * Controlled numeric input that lets users backspace completely and type decimals
 * freely while focused, clamping to [min, max] on blur.
 */
export function NumberInput({
  value,
  onValueChange,
  min,
  max,
  integer = false,
  emptyValue,
  blankWhenZero = false,
  className = inputClass,
  onFocus,
  onBlur,
  onWheel,
  ...rest
}: NumberInputProps) {
  const formatDisplay = (n: number) => (blankWhenZero && n === 0 ? "" : String(n));
  const [focused, setFocused] = React.useState(false);
  const [text, setText] = React.useState(() => formatDisplay(value));

  const displayed = focused ? text : formatDisplay(value);

  function clamp(n: number): number {
    let out = integer ? Math.round(n) : n;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return out;
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      value={displayed}
      onFocus={(e) => {
        setText(formatDisplay(value));
        setFocused(true);
        onFocus?.(e);
      }}
      onWheel={(e) => {
        e.currentTarget.blur();
        onWheel?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        const pattern = integer ? /^\d*$/ : /^\d*\.?\d*$/;
        if (!pattern.test(raw)) return;
        setText(raw);
        if (raw === "" || raw === ".") {
          onValueChange(emptyValue ?? min ?? 0);
          return;
        }
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          onValueChange(clamp(parsed));
        }
      }}
      onBlur={(e) => {
        setFocused(false);
        const parsed = Number(text);
        if (text.trim() === "" || text === "." || !Number.isFinite(parsed)) {
          const fallback = clamp(emptyValue ?? min ?? 0);
          onValueChange(fallback);
          setText(formatDisplay(fallback));
        } else {
          const finalVal = clamp(parsed);
          onValueChange(finalVal);
          setText(formatDisplay(finalVal));
        }
        onBlur?.(e);
      }}
      className={className}
    />
  );
}
