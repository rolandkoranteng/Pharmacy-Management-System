"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  SearchField,
  StatCard,
  TabLinks,
  formatDateShort,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type CustomerRow = {
  id: string;
  name: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  allergies: string;
  hasAllergy: boolean;
  notes: string;
  joinedDate: string;
  ordersCount: number;
  prescriptionsCount: number;
  totalSpend: number;
  lastVisitDate: string | null;
};

type CustomersPayload = {
  customers: CustomerRow[];
  summary: {
    totalCustomers: number;
    customersWithAllergies: number;
    repeatCustomers: number;
    totalCustomerSpend: number;
    salesCount: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
  currency: string;
};

const PAGE_SIZE = 25;

export default function CustomersPage() {
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canDelete = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";
  const [payload, setPayload] = useState<CustomersPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [query, setQuery] = useState("");
  const [allergyFilter, setAllergyFilter] = useState<"all" | "with-allergies" | "no-allergies">("all");
  const [sortBy, setSortBy] = useState<"newest" | "spend" | "orders" | "name">("newest");
  const [page, setPage] = useState(1);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search: query,
        allergyFilter,
        sortBy,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.customers.getCatalog(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          allergyFilter: filters.allergyFilter,
          sortBy: filters.sortBy,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/customers?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load customers from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load customers.");
    } finally {
      setLoading(false);
    }
  }, [query, allergyFilter, sortBy, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadCustomers();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadCustomers]);

  async function handleDelete(c: CustomerRow) {
    if (!canDelete || deletingId) return;
    const confirmed = window.confirm(
      `Delete customer "${c.name}" (${c.phone})?\n\nCustomers with existing sales or prescriptions cannot be deleted. This cannot be undone.`
    );
    if (!confirmed) return;

    setErrorMsg("");
    setStatusMsg("");
    setDeletingId(c.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.customers.delete(c.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete customer.");
      }
      setStatusMsg(`Deleted customer "${c.name}".`);
      await Promise.all([loadCustomers(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete customer.");
    } finally {
      setDeletingId(null);
    }
  }

  const customers = payload?.customers ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Users className="h-5 w-5" />}
        title="All Customers"
        description="SQLite patient profiles, allergy records, prescription counts, and purchase spend."
        actions={
          <>
            <button type="button" onClick={() => void loadCustomers()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/dashboard/customers/new" className={primaryBtnClass}>
              <Plus className="h-4 w-4" /> Add Customer
            </Link>
          </>
        }
      />

      <TabLinks
        activeHref="/dashboard/customers"
        items={[
          { label: "All Customers", href: "/dashboard/customers", count: summary?.totalCustomers ?? 0 },
          { label: "Purchase History", href: "/dashboard/customers/history", count: summary?.salesCount ?? 0 },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {statusMsg && (
        <div className="mb-6 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <p className="text-sm font-medium text-gray-800 dark:text-slate-200">{statusMsg}</p>
        </div>
      )}

      {/* Customer KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Users className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Registered Customers"
          value={(summary?.totalCustomers ?? 0).toLocaleString()}
          sub="Stored in local SQLite"
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Allergies Recorded"
          value={(summary?.customersWithAllergies ?? 0).toLocaleString()}
          sub="Profiles with drug allergies"
        />
        <StatCard
          icon={<Repeat className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Repeat Patients"
          value={(summary?.repeatCustomers ?? 0).toLocaleString()}
          sub="2 or more recorded orders"
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Customer Net Spend"
          value={formatMoney(summary?.totalCustomerSpend ?? 0, cur)}
          sub="Net of sales refunds"
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col lg:flex-row gap-3 justify-between">
          <SearchField
            value={query}
            onChange={(val) => {
              setQuery(val);
              setPage(1);
            }}
            placeholder="Search customer name, phone, email, address, or allergy..."
            className="lg:w-80"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={allergyFilter}
              onChange={(e) => {
                setAllergyFilter(e.target.value as "all" | "with-allergies" | "no-allergies");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All Allergy Profiles</option>
              <option value="with-allergies">With Recorded Allergies</option>
              <option value="no-allergies">No Known Allergies</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as "newest" | "spend" | "orders" | "name");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="newest">Sort: Newest Registered</option>
              <option value="spend">Sort: Highest Spend</option>
              <option value="orders">Sort: Most Orders</option>
              <option value="name">Sort: Name (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Customer</th>
                <th className="p-3.5">Phone</th>
                <th className="p-3.5">Allergies</th>
                <th className="p-3.5">Orders</th>
                <th className="p-3.5 text-right">Total Spend</th>
                <th className="p-3.5 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    Loading customers from SQLite...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-gray-400">
                    No customers match the active filters.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5">
                      <Link
                        href={`/dashboard/customers/${c.id}`}
                        className="font-semibold text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                      >
                        {c.name}
                      </Link>
                      <p className="text-xs text-gray-400">
                        {c.address || c.email || `Joined ${formatDateShort(c.joinedDate)}`}
                      </p>
                    </td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">
                      <p>{c.phone}</p>
                      {c.email && <p className="text-[11px] text-gray-400">{c.email}</p>}
                    </td>
                    <td
                      className={`p-3.5 text-xs font-medium ${
                        c.hasAllergy ? "text-amber-600 dark:text-amber-400" : "text-gray-400"
                      }`}
                    >
                      {c.allergies || "None known"}
                    </td>
                    <td className="p-3.5 text-xs text-gray-500">
                      <p className="font-medium text-gray-700 dark:text-slate-300 tabular-nums">
                        {c.ordersCount} {c.ordersCount === 1 ? "order" : "orders"}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        {c.lastVisitDate ? `Last: ${formatDateShort(c.lastVisitDate)}` : `${c.prescriptionsCount} Rx`}
                      </p>
                    </td>
                    <td className="p-3.5 text-right font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                      {formatMoney(c.totalSpend, cur)}
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      <div className="inline-flex items-center gap-1 justify-end">
                        <Link
                          href={`/dashboard/customers/${c.id}`}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                          title="View customer details"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/dashboard/customers/${c.id}?edit=1`}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                          title="Edit customer"
                        >
                          <Pencil className="h-4 w-4" />
                        </Link>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === c.id}
                            onClick={() => void handleDelete(c)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                            title="Delete customer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.totalFiltered > 0 && (
          <div className="px-5 py-3.5 border-t-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-gray-900 dark:text-slate-100">{showingFrom}</strong>–
              <strong className="text-gray-900 dark:text-slate-100">{showingTo}</strong> of{" "}
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> customers
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Previous
              </button>
              <span className="px-2">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/10 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-white/5"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
