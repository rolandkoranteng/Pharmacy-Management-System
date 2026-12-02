"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ShoppingCart,
  Pill,
  AlertTriangle,
  Wallet,
  Plus,
  ArrowRight,
  FileText,
  Truck,
  TrendingUp,
  PackageCheck,
  RefreshCw,
} from "lucide-react";
import type { DashboardOverview } from "@/electron/services/reports.service";
import { usePharma } from "@/components/pharma/pharma-provider";
import { DateRangeFilter, getPresetDateRange } from "@/components/pharma/date-range-filter";
import { StatCard, StatusBadge, formatDateShort, formatMoney, panelClass } from "@/components/pharma/ui-kit";

function DynamicRevenueChart({
  series,
  currency,
}: {
  series: DashboardOverview["dailySeries"];
  currency: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = useMemo(() => {
    const m = Math.max(...series.map((s) => s.total), 0);
    if (m <= 0) return 100;
    const step = Math.pow(10, Math.floor(Math.log10(m)));
    return Math.ceil(m / step) * step;
  }, [series]);

  const width = 480;
  const height = 140;
  const padX = 8;
  const padTop = 10;
  const padBottom = 8;
  const plotH = height - padTop - padBottom;
  const plotW = width - padX * 2;

  const points = useMemo(() => {
    if (series.length === 0) return [];
    return series.map((pt, i) => {
      const x = series.length === 1 ? width / 2 : padX + (i / (series.length - 1)) * plotW;
      const y = padTop + plotH - (pt.total / maxVal) * plotH;
      return { x, y, ...pt };
    });
  }, [series, maxVal, plotH, plotW]);

  const peakIdx = useMemo(() => {
    if (points.length === 0) return -1;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].total > points[best].total) best = i;
    }
    return best;
  }, [points]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIdx;
  const activePoint = activeIdx >= 0 ? points[activeIdx] : null;

  const linePath = useMemo(() => {
    if (points.length === 0) return "";
    if (points.length === 1) return `M${points[0].x} ${points[0].y}`;
    let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` C${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  }, [points]);

  const areaPath = linePath
    ? `${linePath} L${points[points.length - 1].x.toFixed(1)} ${height - padBottom} L${points[0].x.toFixed(1)} ${height - padBottom} Z`
    : "";

  const yTicks = [maxVal, Math.round(maxVal * 0.75), Math.round(maxVal * 0.5), Math.round(maxVal * 0.25), 0];
  const xTickIndices =
    series.length <= 7
      ? series.map((_, i) => i)
      : [0, Math.floor(series.length / 4), Math.floor(series.length / 2), Math.floor((series.length * 3) / 4), series.length - 1];

  return (
    <>
      <div className="relative h-48 sm:h-56 pl-14">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible" preserveAspectRatio="none">
          <defs>
            <linearGradient id="pharmaLiveGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
            </linearGradient>
          </defs>
          {areaPath && <path d={areaPath} fill="url(#pharmaLiveGrad)" />}
          {linePath && (
            <path d={linePath} stroke="#6366f1" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          )}
          {points.map((pt, idx) => (
            <g key={pt.date}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={activeIdx === idx ? 4.5 : 2.5}
                fill={activeIdx === idx ? "#4f46e5" : "#818cf8"}
                stroke="white"
                strokeWidth="1.5"
              />
              <rect
                x={pt.x - plotW / Math.max(points.length * 2, 2)}
                y={0}
                width={plotW / Math.max(points.length, 1)}
                height={height}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>

        {/* Y-axis labels */}
        <div className="absolute left-0 top-0 bottom-2 flex flex-col justify-between text-[10px] text-gray-400 dark:text-slate-500 pointer-events-none">
          {yTicks.map((val, i) => (
            <span key={i}>
              {currency} {val}
            </span>
          ))}
        </div>

        {/* Active / Peak tooltip */}
        {activePoint && (
          <div className="absolute right-2 top-2 bg-gray-900 dark:bg-[#1e293b] text-white text-xs px-3 py-2 rounded-xl shadow-xl pointer-events-none">
            <p className="text-gray-400 text-[10px] mb-0.5">{activePoint.label}</p>
            <p className="font-bold">
              {formatMoney(activePoint.total, currency)} · {activePoint.count} sale(s)
            </p>
          </div>
        )}
      </div>

      {/* X-axis dates */}
      <div className="flex justify-between text-[10px] text-gray-400 dark:text-slate-500 mt-2 pl-14">
        {xTickIndices.map((idx) => (
          <span key={idx}>{series[idx]?.label ?? ""}</span>
        ))}
      </div>
    </>
  );
}

export default function DashboardPage() {
  const { db, currentUser, hydrated } = usePharma();
  const initialRange = useMemo(() => getPresetDateRange("7d"), []);
  const [dateFrom, setDateFrom] = useState(initialRange.dateFrom);
  const [dateTo, setDateTo] = useState(initialRange.dateTo);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadOverview = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setErrorMsg("");
    try {
      const isAllTime = !from && !to;
      const query = isAllTime ? { all: true } : { dateFrom: from, dateTo: to };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.reports.getDashboardOverview(query);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setOverview(res.data);
      } else {
        const params = new URLSearchParams();
        if (isAllTime) {
          params.set("all", "1");
        } else {
          if (from) params.set("dateFrom", from);
          if (to) params.set("dateTo", to);
        }
        const res = await fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load dashboard overview.");
          return;
        }
        setOverview(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load dashboard overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void loadOverview(dateFrom, dateTo);
  }, [hydrated, currentUser, dateFrom, dateTo, loadOverview]);

  const cur = overview?.pharmacy.currency ?? db.settings.currency;
  const pharmacyName = overview?.pharmacy.pharmacyName ?? db.settings.pharmacyName;
  const branchName = overview?.pharmacy.branchName ?? db.settings.branchName;
  const kpis = overview?.kpis;
  const firstName = (currentUser?.fullName ?? db.settings.ownerName).split(" ")[0];
  const isAllTime = !dateFrom && !dateTo;
  const granularity = overview?.period?.granularity ?? "daily";
  const periodTitle = isAllTime
    ? "All Time"
    : dateFrom === dateTo
      ? formatDateShort(dateFrom)
      : `${overview?.days ?? 7}d`;

  const growthLabel =
    kpis && kpis.salesGrowthPct !== 0
      ? `${kpis.salesGrowthPct > 0 ? "+" : ""}${kpis.salesGrowthPct}%`
      : "0%";

  return (
    <div className="max-w-[1400px] mx-auto">
      {/* Page heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-slate-100">
            Good morning, {firstName}
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
            {pharmacyName} · {branchName} live database overview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadOverview(dateFrom, dateTo)}
            className="flex items-center justify-center w-10 h-10 text-gray-500 dark:text-slate-400 bg-white dark:bg-[#0f1117] border-[0.5px] border-black/5 dark:border-white/5 rounded-xl hover:bg-gray-50 dark:hover:bg-[#151b2b] transition-colors shadow-sm cursor-pointer"
            title="Refresh live stats"
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/dashboard/sales/pos"
            className="inline-flex items-center gap-2 text-sm text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-xl font-semibold shadow-sm transition-colors"
          >
            <Plus className="h-4 w-4" /> New Sale (POS)
          </Link>
        </div>
      </div>

      {/* Period / Date Range Filter */}
      <div className={`${panelClass} p-4 mb-6`}>
        <DateRangeFilter
          dateFrom={dateFrom}
          dateTo={dateTo}
          onChange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
          }}
        />
      </div>

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 px-4 py-3 text-xs text-red-600 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<ShoppingCart className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label={`Sales (${periodTitle})`}
          value={formatMoney(kpis?.periodSales ?? 0, cur)}
          change={isAllTime ? undefined : growthLabel}
          sub={`${kpis?.periodReceiptCount ?? 0} receipts in period`}
          positive={(kpis?.salesGrowthPct ?? 0) >= 0}
        />
        <StatCard
          icon={<Pill className="h-5 w-5 text-blue-500" />}
          iconBg="bg-blue-50 dark:bg-blue-500/10"
          label="Stock Units"
          value={(kpis?.totalStockUnits ?? 0).toLocaleString()}
          change={`${kpis?.skuCount ?? 0} SKUs`}
          sub={`Worth ${formatMoney(kpis?.inventoryRetailValue ?? 0, cur)}`}
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Stock & Expiry Alerts"
          value={`${(kpis?.lowStockCount ?? 0) + (kpis?.expiryAlertCount ?? 0)}`}
          change={`${kpis?.expiryAlertCount ?? 0} expiry`}
          sub={`${kpis?.lowStockCount ?? 0} low stock items`}
          positive={false}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label={`Cashflow (${periodTitle})`}
          value={formatMoney(kpis?.cashflowBalance ?? 0, cur)}
          change={`${kpis?.pendingPrescriptions ?? 0} Rx`}
          sub="Pending prescriptions"
          positive={(kpis?.cashflowBalance ?? 0) >= 0}
        />
      </div>

      {/* Sales Chart + Expiry Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className={`${panelClass} p-5 lg:col-span-2`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-2">
            <div>
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-lg">Sales Statistics</h2>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {granularity === "hourly"
                  ? "Hourly counter & prescription dispensing revenue"
                  : granularity === "monthly"
                    ? "Monthly counter & prescription dispensing revenue"
                    : "Daily counter & prescription dispensing revenue"}{" "}
                ({periodTitle} · SQLite ledger)
              </p>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-gray-500 dark:text-slate-400 font-medium">
                {formatMoney(kpis?.totalSales ?? 0, cur)} all-time
              </span>
              {!isAllTime && (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-0.5 rounded-full text-xs">
                  <TrendingUp className="h-3 w-3" /> {growthLabel}
                </span>
              )}
            </div>
          </div>

          <DynamicRevenueChart series={overview?.dailySeries ?? []} currency={cur} />
        </div>

        {/* Expiry & Low Stock Alerts */}
        <div className={`${panelClass} p-5 flex flex-col`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900 dark:text-slate-100">Expiry & Stock Alerts</h2>
            <Link
              href="/dashboard/inventory/expired"
              className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 hover:gap-1.5 transition-all"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="flex flex-col divide-y divide-black/5 dark:divide-white/5 flex-1">
            {(!overview || (overview.expiryAlerts.length === 0 && overview.lowStockItems.length === 0)) ? (
              <div className="py-10 text-center text-xs text-gray-400 dark:text-slate-500">
                No expired, expiring, or low-stock items right now.
              </div>
            ) : (
              <>
                {overview.expiryAlerts.slice(0, 4).map((batch) => (
                  <div key={batch.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800 dark:text-slate-200 truncate">
                        {batch.medicineName}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-slate-500">
                        Batch {batch.batchNumber} · {batch.quantity} left · Exp {formatDateShort(batch.expiryDate)}
                      </p>
                    </div>
                    <StatusBadge
                      label={batch.status === "expired" ? "Expired" : "Expiring"}
                      tone={batch.status === "expired" ? "danger" : "warning"}
                    />
                  </div>
                ))}
                {overview.lowStockItems.slice(0, 2).map((med) => (
                  <div key={med.id} className="py-3 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800 dark:text-slate-200 truncate">{med.name}</p>
                      <p className="text-xs text-gray-400 dark:text-slate-500">
                        Stock {med.currentStock} / Reorder {med.reorderLevel}
                      </p>
                    </div>
                    <StatusBadge label="Low Stock" tone="warning" />
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions + Quick Actions & Business Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        {/* Recent Transactions */}
        <div className={`${panelClass} p-5 xl:col-span-2 overflow-hidden`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-lg">Recent Transactions</h2>
              <p className="text-xs text-gray-500 dark:text-slate-400">Latest counter receipts & prescriptions from SQLite</p>
            </div>
            <Link
              href="/dashboard/sales"
              className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 hover:gap-1.5 transition-all"
            >
              Sales history <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {(!overview || overview.recentTransactions.length === 0) ? (
            <div className="py-10 text-center">
              <p className="text-xs text-gray-400 dark:text-slate-500 mb-3">
                No sales have been recorded yet in this database.
              </p>
              <Link
                href="/dashboard/sales/pos"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open Point of Sale <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[560px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 text-[11px] uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    <th className="py-2.5 font-semibold">Receipt</th>
                    <th className="py-2.5 font-semibold">Customer</th>
                    <th className="py-2.5 font-semibold">Method</th>
                    <th className="py-2.5 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
                  {overview.recentTransactions.map((sale) => (
                    <tr key={sale.id} className="hover:bg-gray-50/70 dark:hover:bg-[#151b2b]/60 transition-colors">
                      <td className="py-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <Link href={`/dashboard/sales/${sale.id}`} className="hover:underline">
                          {sale.receiptNo}
                        </Link>
                      </td>
                      <td className="py-3 text-gray-800 dark:text-slate-200 font-medium">{sale.customerName}</td>
                      <td className="py-3 text-gray-500 dark:text-slate-400 text-xs">{sale.paymentMethod}</td>
                      <td className="py-3">
                        <StatusBadge
                          label={sale.status}
                          tone={sale.status === "Completed" ? "success" : sale.status === "Partial" ? "warning" : "danger"}
                        />
                      </td>
                      <td className="py-3 text-right font-semibold text-gray-900 dark:text-slate-100">
                        {formatMoney(sale.total, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Quick Actions & Business Summary */}
        <div className={`${panelClass} p-5 flex flex-col justify-between`}>
          <div>
            <h2 className="font-bold text-gray-900 dark:text-slate-100 mb-3">Quick Actions</h2>
            <div className="flex flex-col gap-2">
              <Link
                href="/dashboard/sales/pos"
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold h-10 rounded-xl transition-colors"
              >
                <ShoppingCart className="h-4 w-4" /> Start New Sale (POS)
              </Link>
              <Link
                href="/dashboard/medicines/new"
                className="w-full flex items-center gap-3 text-sm text-gray-700 dark:text-slate-300 h-10 px-3 rounded-xl hover:bg-gray-50 dark:hover:bg-[#151b2b] transition-colors border-[0.5px] border-black/5 dark:border-white/5"
              >
                <Pill className="h-4 w-4 text-gray-400" /> Add New Medicine
              </Link>
              <Link
                href="/dashboard/purchases/new"
                className="w-full flex items-center gap-3 text-sm text-gray-700 dark:text-slate-300 h-10 px-3 rounded-xl hover:bg-gray-50 dark:hover:bg-[#151b2b] transition-colors border-[0.5px] border-black/5 dark:border-white/5"
              >
                <Truck className="h-4 w-4 text-gray-400" /> Create Purchase Order
              </Link>
              <Link
                href="/dashboard/prescriptions/new"
                className="w-full flex items-center gap-3 text-sm text-gray-700 dark:text-slate-300 h-10 px-3 rounded-xl hover:bg-gray-50 dark:hover:bg-[#151b2b] transition-colors border-[0.5px] border-black/5 dark:border-white/5"
              >
                <FileText className="h-4 w-4 text-gray-400" /> Log Prescription
              </Link>
            </div>
          </div>

          <div className="mt-5 relative overflow-hidden bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-500/10 dark:to-purple-500/10 rounded-xl p-4 border-[0.5px] border-indigo-100 dark:border-indigo-500/20">
            <div className="flex items-center gap-2 mb-1.5">
              <PackageCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <p className="font-bold text-gray-900 dark:text-slate-100 text-sm">Business Summary</p>
            </div>
            <p className="text-xs text-gray-600 dark:text-slate-400 mb-3">
              {kpis?.customerCount ?? 0} registered patients · {kpis?.supplierCount ?? 0} verified suppliers ·{" "}
              {kpis?.openPurchases ?? 0} open purchase order(s).
            </p>
            <Link
              href="/dashboard/reports/financial"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold h-8 rounded-lg transition-colors flex items-center justify-center gap-1.5"
            >
              View Financial Report <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
