"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArchiveRestore,
  Bell,
  CheckCheck,
  CreditCard,
  Package,
  RefreshCw,
  X,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  panelClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type NotifFilter = "all" | "low-stock" | "expiry" | "payment";
type NotifStatus = "all" | "unread" | "read" | "dismissed";

type NotificationRow = {
  id: string;
  type: "low-stock" | "expiry" | "payment";
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  date: string;
  href: string;
  read: boolean;
  dismissed: boolean;
};

type NotificationsPayload = {
  items: NotificationRow[];
  summary: {
    total: number;
    unread: number;
    read: number;
    dismissedCount: number;
    lowStockCount: number;
    expiryCount: number;
    paymentCount: number;
    criticalCount: number;
  };
  currency: string;
};

export default function NotificationsPage() {
  const { currentUser, hydrated, refreshFromBackend } = usePharma();

  const [payload, setPayload] = useState<NotificationsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [filter, setFilter] = useState<NotifFilter>("all");
  const [statusFilter, setStatusFilter] = useState<NotifStatus>("all");
  const [search, setSearch] = useState("");

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const query = { type: filter, status: statusFilter, search };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.notifications.getAll(query);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams(query);
        const res = await fetch(`/api/notifications?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load notifications from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [filter, statusFilter, search]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadNotifications();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadNotifications]);

  async function handleMarkRead(id: string) {
    if (busyId) return;
    setBusyId(id);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.notifications.markRead(id, true);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, read: true }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to mark notification read.");
      }
      await Promise.all([loadNotifications(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update notification.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (bulkBusy) return;
    setBulkBusy(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.notifications.markAllRead(filter);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "markAllRead", type: filter }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to mark all notifications read.");
      }
      await Promise.all([loadNotifications(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update notifications.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDismiss(id: string) {
    if (busyId) return;
    setBusyId(id);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.notifications.dismiss(id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "dismiss", id }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to dismiss notification.");
      }
      await Promise.all([loadNotifications(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to dismiss notification.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestoreAll() {
    if (bulkBusy) return;
    setBulkBusy(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.notifications.restoreAll();
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restoreAll" }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to restore dismissed alerts.");
      }
      setStatusFilter("all");
      await Promise.all([loadNotifications(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to restore dismissed alerts.");
    } finally {
      setBulkBusy(false);
    }
  }

  const summary = payload?.summary;
  const items = payload?.items ?? [];

  const tabs: { id: NotifFilter; label: string; count?: number }[] = [
    { id: "all", label: "All Notifications", count: summary?.total },
    { id: "low-stock", label: "Low Stock Alerts", count: summary?.lowStockCount },
    { id: "expiry", label: "Expiry Alerts", count: summary?.expiryCount },
    { id: "payment", label: "Payment Notifications", count: summary?.paymentCount },
  ];

  return (
    <div className="max-w-[1100px] mx-auto">
      <PageHeader
        icon={<Bell className="h-5 w-5" />}
        title="Notifications"
        description="Real-time SQLite operational alerts for low stock, batch expiry, and outstanding balances."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(summary?.dismissedCount ?? 0) > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleRestoreAll()}
                className={secondaryBtnClass}
              >
                <ArchiveRestore className="h-4 w-4" /> Restore Dismissed ({summary?.dismissedCount})
              </button>
            )}
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleMarkAllRead()}
              className={secondaryBtnClass}
            >
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </button>
            <button type="button" onClick={() => void loadNotifications()} className={secondaryBtnClass}>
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
          icon={<Bell className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Active Alerts"
          value={String(summary?.total ?? 0)}
          sub={`${summary?.criticalCount ?? 0} critical`}
        />
        <StatCard
          icon={<AlertCircle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Unread Alerts"
          value={String(summary?.unread ?? 0)}
          sub={`${summary?.read ?? 0} read`}
          positive={(summary?.unread ?? 0) === 0}
        />
        <StatCard
          icon={<Package className="h-5 w-5 text-red-500" />}
          iconBg="bg-red-50 dark:bg-red-500/10"
          label="Stock & Expiry"
          value={String((summary?.lowStockCount ?? 0) + (summary?.expiryCount ?? 0))}
          sub={`${summary?.lowStockCount ?? 0} low stock · ${summary?.expiryCount ?? 0} expiry`}
          positive={false}
        />
        <StatCard
          icon={<CreditCard className="h-5 w-5 text-teal-500" />}
          iconBg="bg-teal-50 dark:bg-teal-500/10"
          label="Payment Alerts"
          value={String(summary?.paymentCount ?? 0)}
          sub="Payables, receivables & dues"
          positive={false}
        />
      </div>

      <div className="flex items-center gap-6 border-b-[0.5px] border-black/5 dark:border-white/5 mb-4 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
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
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Search alert title or details..."
            className="sm:w-72"
          />
          <div className="flex items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as NotifStatus)}
              className={selectClass}
            >
              <option value="all">Active (All)</option>
              <option value="unread">Unread Only</option>
              <option value="read">Read Only</option>
              <option value="dismissed">Dismissed ({summary?.dismissedCount ?? 0})</option>
            </select>
            <span className="text-xs text-gray-400 whitespace-nowrap">{items.length} shown</span>
          </div>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/5">
          {loading && !payload ? (
            <p className="p-8 text-sm text-gray-400 text-center">Loading alerts from SQLite...</p>
          ) : items.length === 0 ? (
            <p className="p-8 text-sm text-gray-400 text-center">No notifications match the active filters.</p>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex flex-wrap items-center justify-between gap-4 ${
                  n.read ? "" : "bg-indigo-50/40 dark:bg-indigo-500/5"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400">
                    {n.type === "expiry" ? (
                      <AlertTriangle className="h-4 w-4 text-red-500" />
                    ) : n.type === "low-stock" ? (
                      <Package className="h-4 w-4 text-amber-500" />
                    ) : (
                      <CreditCard className="h-4 w-4 text-indigo-500" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{n.title}</p>
                      {!n.read && <StatusBadge label="Unread" tone="info" />}
                      {n.severity === "critical" && <StatusBadge label="Critical" tone="danger" />}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{n.message}</p>
                    <p className="text-[11px] text-gray-400 mt-1">{n.date}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {!n.read && !n.dismissed && (
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => void handleMarkRead(n.id)}
                      className="text-xs font-medium text-gray-500 hover:text-indigo-600 cursor-pointer disabled:opacity-40"
                    >
                      Mark read
                    </button>
                  )}
                  <Link
                    href={n.href}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Inspect
                  </Link>
                  {!n.dismissed && (
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => void handleDismiss(n.id)}
                      className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                      title="Dismiss notification"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
