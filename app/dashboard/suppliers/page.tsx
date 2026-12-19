"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  SearchField,
  StatCard,
  TabLinks,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type SupplierCardRow = {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  licenseNo: string;
  paymentTerms: string;
  ordersCount: number;
  batchesCount: number;
  totalOrdered: number;
  totalPaid: number;
  outstandingBalance: number;
};

type SuppliersPayload = {
  suppliers: SupplierCardRow[];
  paymentTermsOptions: string[];
  summary: {
    totalSuppliers: number;
    activeSuppliers: number;
    totalOrderedSpend: number;
    outstandingPayables: number;
    purchasesCount: number;
  };
  currency: string;
};

export default function SuppliersPage() {
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canCreate = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<SuppliersPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [search, setSearch] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("All");
  const [sortBy, setSortBy] = useState<"newest" | "spend" | "orders" | "name">("newest");

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, paymentTerms, sortBy };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.suppliers.getCatalog(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/suppliers?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load suppliers from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load suppliers.");
    } finally {
      setLoading(false);
    }
  }, [search, paymentTerms, sortBy]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadSuppliers();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadSuppliers]);

  async function handleDelete(sup: SupplierCardRow) {
    if (!canCreate || deletingId) return;
    const confirmed = window.confirm(
      `Delete supplier "${sup.name}"?\n\nSuppliers with existing purchase orders cannot be deleted. This cannot be undone.`
    );
    if (!confirmed) return;

    setErrorMsg("");
    setStatusMsg("");
    setDeletingId(sup.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.suppliers.delete(sup.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/suppliers/${sup.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete supplier.");
      }
      setStatusMsg(`Deleted supplier "${sup.name}".`);
      await Promise.all([loadSuppliers(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete supplier.");
    } finally {
      setDeletingId(null);
    }
  }

  const suppliers = payload?.suppliers ?? [];
  const paymentTermsOptions = payload?.paymentTermsOptions ?? [];
  const summary = payload?.summary;
  const cur = payload?.currency ?? db.settings.currency;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Building2 className="h-5 w-5" />}
        title="All Suppliers"
        description="SQLite wholesale pharmaceutical distributors, FDA licenses, payables, and payment terms."
        actions={
          <>
            <button type="button" onClick={() => void loadSuppliers()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canCreate && (
              <Link href="/dashboard/suppliers/new" className={primaryBtnClass}>
                <Plus className="h-4 w-4" /> Add Supplier
              </Link>
            )}
          </>
        }
      />

      <TabLinks
        activeHref="/dashboard/suppliers"
        items={[
          { label: "All Suppliers", href: "/dashboard/suppliers", count: summary?.totalSuppliers ?? 0 },
          { label: "Purchase History", href: "/dashboard/suppliers/history", count: summary?.purchasesCount ?? 0 },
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

      {/* Supplier KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Building2 className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Registered Suppliers"
          value={(summary?.totalSuppliers ?? 0).toLocaleString()}
          sub={`${summary?.activeSuppliers ?? 0} with orders or batches`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Total Procurement Volume"
          value={formatMoney(summary?.totalOrderedSpend ?? 0, cur)}
          sub="Cumulative purchase orders"
        />
        <StatCard
          icon={<AlertCircle className="h-5 w-5 text-rose-500" />}
          iconBg="bg-rose-50 dark:bg-rose-500/10"
          label="Outstanding Payables"
          value={formatMoney(summary?.outstandingPayables ?? 0, cur)}
          sub="Unsettled supplier balances"
        />
        <StatCard
          icon={<ShoppingBag className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Total Purchase Orders"
          value={(summary?.purchasesCount ?? 0).toLocaleString()}
          sub="Across all wholesalers"
        />
      </div>

      {/* Filter bar */}
      <div className={`${panelClass} p-4 mb-6 flex flex-col lg:flex-row gap-3 justify-between`}>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search supplier name, contact, phone, email, or license..."
          className="lg:w-96"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={paymentTerms}
            onChange={(e) => setPaymentTerms(e.target.value)}
            className={selectClass}
          >
            <option value="All">All Payment Terms</option>
            {paymentTermsOptions.map((term) => (
              <option key={term} value={term}>
                {term}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "spend" | "orders" | "name")}
            className={selectClass}
          >
            <option value="newest">Sort: Newest Registered</option>
            <option value="spend">Sort: Highest Volume</option>
            <option value="orders">Sort: Most Orders</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </div>
      </div>

      {loading && !payload ? (
        <div className={`${panelClass} p-10 text-center text-sm text-gray-400`}>
          Loading suppliers from SQLite...
        </div>
      ) : suppliers.length === 0 ? (
        <div className={`${panelClass} p-10 text-center text-sm text-gray-400`}>
          No suppliers match the active filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {suppliers.map((sup) => (
            <div key={sup.id} className={`${panelClass} p-5 flex flex-col justify-between`}>
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-slate-100">{sup.name}</h3>
                    <p className="text-xs text-gray-400 font-mono">{sup.licenseNo || "No license recorded"}</p>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                    {sup.paymentTerms}
                  </span>
                </div>
                <p className="text-xs text-gray-600 dark:text-slate-300 mt-2">Contact: {sup.contactPerson}</p>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  {sup.phone}
                  {sup.email ? ` · ${sup.email}` : ""}
                </p>
                {sup.address && <p className="text-xs text-gray-400 mt-1">{sup.address}</p>}
              </div>

              <div className="mt-4 pt-3 border-t-[0.5px] border-black/5 dark:border-white/5 flex items-center justify-between text-xs gap-2">
                <div>
                  <span className="text-gray-500">
                    {sup.ordersCount} order(s) · {formatMoney(sup.totalOrdered, cur)}
                  </span>
                  {sup.outstandingBalance > 0 && (
                    <p className="text-[11px] text-rose-500">
                      Balance due: {formatMoney(sup.outstandingBalance, cur)}
                    </p>
                  )}
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  <Link
                    href={`/dashboard/suppliers/${sup.id}`}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                    title="View supplier details"
                  >
                    <Eye className="h-4 w-4" />
                  </Link>
                  {canCreate && (
                    <>
                      <Link
                        href={`/dashboard/suppliers/${sup.id}?edit=1`}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                        title="Edit supplier"
                      >
                        <Pencil className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        disabled={deletingId === sup.id}
                        onClick={() => void handleDelete(sup)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                        title="Delete supplier"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
