"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Package,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  inputClass,
  panelClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type LogFilter = "all" | "sales" | "inventory" | "financial" | "system";

type AuditLogRow = {
  id: string;
  category: "sales" | "inventory" | "financial" | "system";
  action: string;
  entity: string;
  entityId: string;
  title: string;
  detail: string;
  timestamp: string;
  createdAt: string;
  actor: string;
  userId: string | null;
  href?: string;
};

type ActivityLogsPayload = {
  logs: AuditLogRow[];
  actors: string[];
  summary: {
    totalLogs: number;
    salesCount: number;
    inventoryCount: number;
    financialCount: number;
    systemCount: number;
    actorsCount: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
};

const PAGE_SIZE = 25;

export default function ActivityLogsPage() {
  const { currentUser, hydrated } = usePharma();

  const [payload, setPayload] = useState<ActivityLogsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [filter, setFilter] = useState<LogFilter>("all");
  const [query, setQuery] = useState("");
  const [actorFilter, setActorFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search: query,
        category: filter,
        actor: actorFilter,
        dateFrom,
        dateTo,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.reports.getActivityLogsOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          category: filters.category,
          actor: filters.actor,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/activity-logs?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load activity logs from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load activity logs.");
    } finally {
      setLoading(false);
    }
  }, [query, filter, actorFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadLogs();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadLogs]);

  const summary = payload?.summary;
  const logs = payload?.logs ?? [];
  const pagination = payload?.pagination;

  const tabs: { id: LogFilter; label: string; count?: number }[] = [
    { id: "all", label: "All Activity", count: summary?.totalLogs },
    { id: "sales", label: "Sales Activity", count: summary?.salesCount },
    { id: "inventory", label: "Inventory Changes", count: summary?.inventoryCount },
    { id: "financial", label: "Financial Activity", count: summary?.financialCount },
    { id: "system", label: "System Activity", count: summary?.systemCount },
  ];

  function handleExportCsv() {
    if (!logs.length) return;
    const lines = [
      `"Timestamp","Category","Action","Entity","Actor","Details"`,
      ...logs.map(
        (l) =>
          `"${l.timestamp}","${l.category}","${l.action}","${l.entity}","${l.actor.replace(/"/g, '""')}","${l.detail.replace(/"/g, '""')}"`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmacare-activity-logs-${dateFrom || "all"}-${dateTo || "present"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-[1200px] mx-auto">
      <PageHeader
        icon={<History className="h-5 w-5" />}
        title="Activity Logs"
        description="Immutable SQLite audit trail of counter sales, stock updates, financial postings, and system changes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleExportCsv} className={secondaryBtnClass}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button type="button" onClick={() => void loadLogs()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        }
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<ShieldCheck className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Audit Events"
          value={(summary?.totalLogs ?? 0).toLocaleString()}
          sub={`${summary?.actorsCount ?? 0} active staff actor(s)`}
        />
        <StatCard
          icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Sales & Customer"
          value={(summary?.salesCount ?? 0).toLocaleString()}
          sub="POS receipts, returns & patients"
        />
        <StatCard
          icon={<Package className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Inventory & Supply"
          value={(summary?.inventoryCount ?? 0).toLocaleString()}
          sub="Stock batches, POs & Rx dispensing"
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Financial & System"
          value={((summary?.financialCount ?? 0) + (summary?.systemCount ?? 0)).toLocaleString()}
          sub={`${summary?.financialCount ?? 0} financial · ${summary?.systemCount ?? 0} system`}
        />
      </div>

      <div className="flex items-center gap-6 border-b-[0.5px] border-black/5 dark:border-white/5 mb-6 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setFilter(t.id);
              setPage(1);
            }}
            className={`pb-3 text-sm font-medium whitespace-nowrap relative cursor-pointer inline-flex items-center gap-2 ${
              filter === t.id
                ? "text-indigo-600 dark:text-indigo-400"
                : "text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200"
            }`}
          >
            <span>{t.label}</span>
            {t.count !== undefined && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300">
                {t.count}
              </span>
            )}
            {filter === t.id && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 rounded-t-full" />}
          </button>
        ))}
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <SearchField
            value={query}
            onChange={(val) => {
              setQuery(val);
              setPage(1);
            }}
            placeholder="Search action, entity, details, or staff actor..."
            className="lg:w-80"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={actorFilter}
              onChange={(e) => {
                setActorFilter(e.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="All">All Staff Actors</option>
              {(payload?.actors ?? []).map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className={inputClass}
              style={{ width: "auto" }}
              title="From date"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className={inputClass}
              style={{ width: "auto" }}
              title="To date"
            />
          </div>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/5">
          {loading && !payload ? (
            <div className="p-8 text-center text-sm text-gray-400">Loading audit logs from SQLite...</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">No activity logs match the active filters.</div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{log.title}</p>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{log.detail}</p>
                  <p className="text-[11px] text-gray-400 mt-1">
                    {log.timestamp} · By {log.actor}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {log.href && (
                    <Link
                      href={log.href}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Inspect
                    </Link>
                  )}
                  <StatusBadge
                    label={log.category}
                    tone={
                      log.category === "sales"
                        ? "success"
                        : log.category === "inventory"
                          ? "info"
                          : log.category === "financial"
                            ? "warning"
                            : "neutral"
                    }
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {pagination && pagination.totalPages > 1 && (
          <div className="p-4 border-t-[0.5px] border-black/5 dark:border-white/5 flex items-center justify-between text-xs text-gray-500 dark:text-slate-400">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.totalFiltered} matching event(s))
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={secondaryBtnClass}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className={secondaryBtnClass}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
