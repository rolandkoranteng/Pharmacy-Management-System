"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Pill,
  Boxes,
  Truck,
  Users,
  Building2,
  FileText,
  Wallet,
  BarChart3,
  Database,
  Bell,
  History,
  Settings,
  Search,
  ChevronDown,
  ChevronRight,
  LogOut,
  User,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  X,
  Menu,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { PharmaCareLogo } from "@/components/pharma/pharmacare-logo";
import { usePharma } from "@/components/pharma/pharma-provider";
import { UpdateNotice } from "@/components/pharma/update-notice";

type NavChild = { label: string; href: string };
type NavGroup = {
  id: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  matchPrefix: string;
  badge?: number;
  children?: NavChild[];
};

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { db, stockWatch, hydrated, loadError, currentUser, refreshStockWatch, markAllNotificationsRead, logout } =
    usePharma();

  // Idle sign-out: enforce Settings → "Session timeout" on this shared counter machine.
  const logoutRef = useRef(logout);
  useEffect(() => {
    logoutRef.current = logout;
  }, [logout]);
  const sessionTimeoutMinutes = Number(db.settings.sessionTimeoutMinutes) || 0;
  useEffect(() => {
    if (!hydrated || !currentUser || sessionTimeoutMinutes <= 0) return;
    let lastActivity = Date.now();
    const markActive = () => {
      lastActivity = Date.now();
    };
    const events = ["mousemove", "mousedown", "keydown", "touchstart", "wheel", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, markActive, { passive: true }));
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity >= sessionTimeoutMinutes * 60 * 1000) {
        window.clearInterval(timer);
        // logout clears currentUser, and the effect above then redirects to the sign-in page.
        void logoutRef.current();
      }
    }, 15 * 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, markActive));
      window.clearInterval(timer);
    };
  }, [hydrated, currentUser, sessionTimeoutMinutes]);

  useEffect(() => {
    if (hydrated && !currentUser) {
      router.replace("/auth/login");
    }
  }, [hydrated, currentUser, router]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    void refreshStockWatch();
  }, [hydrated, currentUser, pathname, refreshStockWatch]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadNotifs = db.notifications.filter((n) => !n.read).length;
  const watchLowStockEnabled = db.settings.notifyLowStock;
  const watchExpiryEnabled = db.settings.notifyExpiry;
  const lowStockCount = watchLowStockEnabled ? stockWatch.lowStockCount : 0;
  const outOfStockCount = watchLowStockEnabled ? stockWatch.outOfStockCount : 0;
  const expiryAlertCount = watchExpiryEnabled ? stockWatch.expiryAlertCount : 0;
  const expiredCount = watchExpiryEnabled ? stockWatch.expiredCount : 0;
  const watchMuted = !watchLowStockEnabled && !watchExpiryEnabled;
  const hasCriticalWatch = outOfStockCount > 0 || expiredCount > 0;
  const hasAnyWatchAlert = lowStockCount > 0 || expiryAlertCount > 0;
  const watchReviewHref = watchMuted
    ? "/dashboard/settings?section=Notification+Preferences"
    : expiryAlertCount > 0
      ? "/dashboard/inventory/expired"
      : lowStockCount > 0
        ? "/dashboard/inventory/low-stock"
        : unreadNotifs > 0
          ? "/dashboard/notifications"
          : "/dashboard/inventory";
  const watchReviewLabel = watchMuted
    ? "Configure alerts"
    : hasAnyWatchAlert
      ? "Review alerts"
      : unreadNotifs > 0
        ? "Review notifications"
        : "View inventory";

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: <LayoutDashboard className="h-4 w-4" />,
        href: "/dashboard",
        matchPrefix: "/dashboard$",
      },
      {
        id: "sales",
        label: "Sales",
        icon: <ShoppingCart className="h-4 w-4" />,
        matchPrefix: "/dashboard/sales",
        children: [
          { label: "New Sale (POS)", href: "/dashboard/sales/pos" },
          { label: "Sales History", href: "/dashboard/sales" },
          { label: "Returns", href: "/dashboard/sales/returns" },
        ],
      },
      {
        id: "medicines",
        label: "Medicines",
        icon: <Pill className="h-4 w-4" />,
        matchPrefix: "/dashboard/medicines",
        children: [
          { label: "All Medicines", href: "/dashboard/medicines" },
          { label: "Categories", href: "/dashboard/medicines/categories" },
        ],
      },
      {
        id: "inventory",
        label: "Inventory",
        icon: <Boxes className="h-4 w-4" />,
        matchPrefix: "/dashboard/inventory",
        children: [
          { label: "Stock Overview", href: "/dashboard/inventory" },
          { label: "Batches", href: "/dashboard/inventory/batches" },
          { label: "Adjustments", href: "/dashboard/inventory/adjustments" },
        ],
      },
      {
        id: "purchases",
        label: "Purchases",
        icon: <Truck className="h-4 w-4" />,
        matchPrefix: "/dashboard/purchases",
        children: [
          { label: "All Purchases", href: "/dashboard/purchases" },
          { label: "New Purchase", href: "/dashboard/purchases/new" },
        ],
      },
      {
        id: "customers",
        label: "Customers",
        icon: <Users className="h-4 w-4" />,
        matchPrefix: "/dashboard/customers",
        children: [
          { label: "All Customers", href: "/dashboard/customers" },
          { label: "Purchase History", href: "/dashboard/customers/history" },
        ],
      },
      {
        id: "suppliers",
        label: "Suppliers",
        icon: <Building2 className="h-4 w-4" />,
        matchPrefix: "/dashboard/suppliers",
        children: [
          { label: "All Suppliers", href: "/dashboard/suppliers" },
          { label: "Purchase History", href: "/dashboard/suppliers/history" },
        ],
      },
      {
        id: "prescriptions",
        label: "Prescriptions",
        icon: <FileText className="h-4 w-4" />,
        matchPrefix: "/dashboard/prescriptions",
        children: [
          { label: "All Prescriptions", href: "/dashboard/prescriptions" },
          { label: "Dispensing", href: "/dashboard/prescriptions/dispensing" },
        ],
      },
      {
        id: "accounting",
        label: "Accounting",
        icon: <Wallet className="h-4 w-4" />,
        matchPrefix: "/dashboard/accounting",
        children: [
          { label: "Overview", href: "/dashboard/accounting" },
          { label: "Income", href: "/dashboard/accounting/income" },
          { label: "Expenses", href: "/dashboard/accounting/expenses" },
          { label: "Payments", href: "/dashboard/accounting/payments" },
        ],
      },
      {
        id: "reports",
        label: "Reports",
        icon: <BarChart3 className="h-4 w-4" />,
        matchPrefix: "/dashboard/reports",
        children: [
          { label: "Sales", href: "/dashboard/reports/sales" },
          { label: "Inventory", href: "/dashboard/reports/inventory" },
          { label: "Financial", href: "/dashboard/reports/financial" },
        ],
      },
      {
        id: "master-data",
        label: "Master Data",
        icon: <Database className="h-4 w-4" />,
        matchPrefix: "/dashboard/master-data",
        children: [
          { label: "Categories", href: "/dashboard/master-data/categories" },
          { label: "Units", href: "/dashboard/master-data/units" },
          { label: "Dosage Forms", href: "/dashboard/master-data/dosage-forms" },
        ],
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: <Bell className="h-4 w-4" />,
        href: "/dashboard/notifications",
        matchPrefix: "/dashboard/notifications",
        badge: unreadNotifs,
      },
      {
        id: "activity-logs",
        label: "Activity Logs",
        icon: <History className="h-4 w-4" />,
        href: "/dashboard/activity-logs",
        matchPrefix: "/dashboard/activity-logs",
      },
      {
        id: "settings",
        label: "Settings",
        icon: <Settings className="h-4 w-4" />,
        href: "/dashboard/settings",
        matchPrefix: "/dashboard/settings",
      },
    ],
    [unreadNotifs]
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    sales: true,
    medicines: false,
    inventory: false,
  });

  useEffect(() => {
    const activeGroup = navGroups.find(
      (g) => g.children && pathname?.startsWith(g.matchPrefix)
    );
    if (activeGroup) {
      setOpenGroups((prev) => ({ ...prev, [activeGroup.id]: true }));
    }
  }, [pathname, navGroups]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const quickSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = navGroups.flatMap((g) =>
      g.children
        ? g.children.map((c) => ({ label: `${g.label} · ${c.label}`, href: c.href, kind: "Page" }))
        : g.href
          ? [{ label: g.label, href: g.href, kind: "Page" }]
          : []
    );
    const meds = db.medicines.map((m) => ({
      label: `${m.name} (${m.sku})`,
      href: `/dashboard/medicines/${m.id}`,
      kind: "Medicine",
    }));
    const customers = db.customers.map((c) => ({
      label: `${c.name} · ${c.phone}`,
      href: `/dashboard/customers/${c.id}`,
      kind: "Customer",
    }));
    const all = [...pages, ...meds, ...customers];
    if (!q) return all.slice(0, 8);
    return all.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 10);
  }, [searchQuery, navGroups, db.medicines, db.customers]);

  const ownerInitials = db.settings.ownerName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sidebarContent = (
    <aside className="w-[240px] flex-shrink-0 flex flex-col bg-white dark:bg-[#0f1117] border-r-[0.5px] border-black/5 dark:border-white/5 h-screen sticky top-0 overflow-hidden">
      {/* Brand */}
      <div className="px-5 py-4 border-b-[0.5px] border-black/5 dark:border-white/5 shrink-0">
        <Link href="/dashboard" className="inline-flex" onClick={() => setSidebarOpen(false)}>
          <PharmaCareLogo size="md" />
        </Link>
      </div>

      {/* Expandable Nav */}
      <nav className="flex-1 min-h-0 px-3 py-4 flex flex-col gap-1 overflow-y-auto overscroll-contain">
        {navGroups.map((group) => {
          const isDirectActive =
            group.href === "/dashboard"
              ? pathname === "/dashboard"
              : group.href
                ? pathname?.startsWith(group.href)
                : false;

          const isGroupActive = group.children ? pathname?.startsWith(group.matchPrefix) : isDirectActive;
          const isOpen = !!openGroups[group.id];

          if (group.href && !group.children) {
            return (
              <Link
                key={group.id}
                href={group.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  isDirectActive
                    ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-[#1e293b] hover:text-gray-800 dark:hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={isDirectActive ? "text-indigo-500" : "text-gray-400 dark:text-slate-500"}>
                    {group.icon}
                  </span>
                  {group.label}
                </span>
                {typeof group.badge === "number" && group.badge > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500 text-white">
                    {group.badge}
                  </span>
                )}
              </Link>
            );
          }

          return (
            <div key={group.id} className="flex flex-col">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  isGroupActive
                    ? "bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-[#1e293b] hover:text-gray-800 dark:hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={isGroupActive ? "text-indigo-500" : "text-gray-400 dark:text-slate-500"}>
                    {group.icon}
                  </span>
                  {group.label}
                </span>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                )}
              </button>

              {isOpen && group.children && (
                <div className="ml-6 pl-3 mt-1 mb-1 border-l border-black/10 dark:border-white/10 flex flex-col gap-0.5">
                  {group.children.map((child) => {
                    const childActive = pathname === child.href;
                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={() => setSidebarOpen(false)}
                        className={`px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                          childActive
                            ? "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                            : "text-gray-500 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-200 hover:bg-gray-50 dark:hover:bg-[#151b2b]"
                        }`}
                      >
                        {child.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Stock & Expiry Watch Banner (Stackly card style) */}
      <div className="px-3 pb-4 pt-3 shrink-0 border-t-[0.5px] border-black/5 dark:border-white/5">
        <div
          className={`px-3.5 py-3 rounded-xl border-[0.5px] transition-colors ${
            !stockWatch.synced || watchMuted
              ? "bg-gray-50 dark:bg-[#151b2b] border-black/10 dark:border-white/10"
              : hasCriticalWatch
                ? "bg-red-50/90 dark:bg-red-500/10 border-red-200/80 dark:border-red-500/20"
                : hasAnyWatchAlert
                  ? "bg-indigo-50 dark:bg-indigo-500/10 border-indigo-100 dark:border-indigo-500/20"
                  : "bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20"
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">Stock & Expiry Watch</p>
            {!stockWatch.synced || watchMuted ? (
              <Bell className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
            ) : hasAnyWatchAlert ? (
              <AlertTriangle
                className={`h-3.5 w-3.5 ${hasCriticalWatch ? "text-red-500" : "text-amber-500"}`}
              />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            )}
          </div>

          {!stockWatch.synced ? (
            <p className="text-[11px] text-gray-500 dark:text-slate-400 mb-2.5">
              Syncing alerts from SQLite...
            </p>
          ) : watchMuted ? (
            <p className="text-[11px] text-gray-500 dark:text-slate-400 mb-2.5">
              Low stock & expiry watches muted in Settings
            </p>
          ) : (
            <div className="text-[11px] text-gray-600 dark:text-slate-300 mb-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <Link
                href="/dashboard/inventory/low-stock"
                onClick={() => setSidebarOpen(false)}
                className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline transition-colors"
              >
                {watchLowStockEnabled ? `${lowStockCount} low stock` : "low stock muted"}
              </Link>
              <span className="text-gray-400">·</span>
              <Link
                href="/dashboard/inventory/expired"
                onClick={() => setSidebarOpen(false)}
                className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline transition-colors"
                title={`Expiry lead window: ${db.settings.expiryAlertDays} days`}
              >
                {watchExpiryEnabled ? `${expiryAlertCount} expiring/expired` : "expiry muted"}
              </Link>
            </div>
          )}

          <Link
            href={watchReviewHref}
            onClick={() => setSidebarOpen(false)}
            className={`text-[11px] font-semibold flex items-center gap-1 hover:gap-2 transition-all ${
              watchMuted
                ? "text-gray-600 dark:text-slate-300"
                : hasCriticalWatch
                  ? "text-red-600 dark:text-red-400"
                  : !hasAnyWatchAlert && stockWatch.synced
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-indigo-600 dark:text-indigo-400"
            }`}
          >
            {watchReviewLabel} <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-[#151b2b] font-sans">
      {/* Desktop sidebar */}
      <div className="hidden md:flex relative z-20 shadow-sm">{sidebarContent}</div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 w-[240px] shadow-2xl h-full flex flex-col overflow-hidden bg-white dark:bg-[#0f1117]">
            {sidebarContent}
            <button
              onClick={() => setSidebarOpen(false)}
              className="absolute top-4 right-3 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top bar */}
        <header className="bg-white dark:bg-[#0f1117] border-b-[0.5px] border-black/5 dark:border-white/5 px-4 md:px-8 h-16 flex items-center gap-4 sticky top-0 z-30 shrink-0">
          <button
            className="md:hidden text-gray-500 dark:text-slate-400 hover:text-gray-700 p-2 -ml-2 rounded-lg hover:bg-gray-100 dark:hover:bg-[#1e293b] transition-colors"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Search trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex-1 max-w-xl relative hidden sm:flex items-center pl-10 pr-16 h-10 text-sm bg-gray-50 dark:bg-[#151b2b] border-[0.5px] border-black/5 dark:border-white/5 rounded-xl text-gray-400 dark:text-slate-500 text-left hover:border-indigo-400/60 transition-all cursor-pointer"
          >
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 dark:text-slate-500 pointer-events-none" />
            <span>Search medicines, customers, or pages...</span>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 dark:text-slate-500 bg-white dark:bg-[#0f1117] border-[0.5px] border-black/5 dark:border-white/5 shadow-sm px-1.5 py-0.5 rounded-md font-mono">
              Ctrl K
            </span>
          </button>

          <div className="flex-1 sm:hidden flex justify-end">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:hover:bg-[#1e293b] text-gray-500 dark:text-slate-400 transition-colors"
            >
              <Search className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <Link
              href="/dashboard/sales/pos"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl transition-colors shadow-sm"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Open POS
            </Link>

            <ThemeToggle />

            {/* Bell popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setProfileOpen(false);
                }}
                className="relative w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:hover:bg-[#1e293b] text-gray-500 dark:text-slate-400 transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadNotifs > 0 && (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 border-2 border-white dark:border-[#0f1117] rounded-full" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-[#0f1117] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-xs font-bold text-gray-900 dark:text-slate-100">
                      Alerts ({unreadNotifs} unread)
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
                    {db.notifications.slice(0, 4).map((n) => (
                      <Link
                        key={n.id}
                        href={n.href}
                        onClick={() => setNotifOpen(false)}
                        className={`p-2 rounded-lg text-left transition-colors ${
                          n.read
                            ? "hover:bg-gray-50 dark:hover:bg-[#151b2b]"
                            : "bg-indigo-50/60 dark:bg-indigo-500/10 hover:bg-indigo-50"
                        }`}
                      >
                        <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">{n.title}</p>
                        <p className="text-[11px] text-gray-500 dark:text-slate-400 line-clamp-2 mt-0.5">{n.message}</p>
                      </Link>
                    ))}
                  </div>
                  <Link
                    href="/dashboard/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="mt-2 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5 text-center block text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    View all notifications
                  </Link>
                </div>
              )}
            </div>

            <div className="w-px h-6 bg-gray-200 dark:bg-white/10 hidden sm:block mx-0.5" />

            {/* Owner profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 hover:bg-gray-50 dark:hover:bg-[#151b2b] rounded-xl px-2 py-1.5 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shadow-sm ring-2 ring-white dark:ring-[#0f1117]">
                  {ownerInitials}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-gray-800 dark:text-slate-200 leading-tight">
                    {currentUser?.fullName ?? db.settings.ownerName}
                  </p>
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    {currentUser?.role ?? "Owner"}
                  </p>
                </div>
                <ChevronDown className="h-4 w-4 text-gray-400 dark:text-slate-500 hidden sm:block ml-0.5" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-[#0f1117] border-[0.5px] border-black/10 dark:border-white/10 rounded-xl shadow-xl p-1.5 z-50">
                  <Link
                    href="/dashboard/settings?section=Owner+Profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-[#151b2b]"
                  >
                    <User className="w-3.5 h-3.5 text-gray-400" /> Owner Profile
                  </Link>
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-[#151b2b]"
                  >
                    <Settings className="w-3.5 h-3.5 text-gray-400" /> Pharmacy Settings
                  </Link>
                  <div className="my-1 border-t-[0.5px] border-black/5 dark:border-white/5" />
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      await logout();
                      router.push("/auth/login");
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable main content */}
        <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 md:py-8 relative bg-gray-50/50 dark:bg-[#0b1120]">
          {loadError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Some data could not be loaded from the database.</p>
                <p className="mt-0.5 opacity-90">
                  Figures on this screen may be incomplete. Reload the page, or restart PharmaCare if it keeps happening. ({loadError})
                </p>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      <UpdateNotice />

      {/* Ctrl+K Quick Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/40 backdrop-blur-sm"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#0f1117] border-[0.5px] border-black/10 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b-[0.5px] border-black/5 dark:border-white/5">
              <Search className="w-4 h-4 text-gray-400" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to a page, medicine, or customer..."
                className="flex-1 bg-transparent text-sm text-gray-900 dark:text-slate-100 outline-none placeholder:text-gray-400"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs text-gray-400 hover:text-gray-600 px-1.5 py-0.5 rounded border border-black/10 dark:border-white/10"
              >
                ESC
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 flex flex-col gap-0.5">
              {quickSearchResults.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-6">No matching results found.</p>
              ) : (
                quickSearchResults.map((res, idx) => (
                  <button
                    key={`${res.href}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(res.href);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                  >
                    <span className="text-sm text-gray-800 dark:text-slate-200 font-medium">{res.label}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-[#1e293b] text-gray-500 dark:text-slate-400">
                      {res.kind}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-[#0b1120]" />}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}
