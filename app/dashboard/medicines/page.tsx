"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Eye,
  Package,
  Pencil,
  Pill,
  Plus,
  RefreshCw,
  RotateCcw,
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

type CatalogMedicine = {
  id: string;
  name: string;
  genericName: string;
  brandName: string;
  sku: string;
  barcode: string;
  categoryId: string;
  category: string;
  dosageForm: string;
  unit: string;
  strength: string;
  costPrice: number;
  sellingPrice: number;
  reorderLevel: number;
  requiresPrescription: boolean;
  manufacturer: string;
  description: string;
  imageUrl?: string;
  isActive: boolean;
  totalStock: number;
  sellableStock: number;
  expiredStock: number;
  batchCount: number;
  nextExpiryDate: string | null;
};

type CatalogPayload = {
  medicines: CatalogMedicine[];
  categories: Array<{ id: string; name: string; description: string; active: boolean }>;
  summary: {
    totalMedicines: number;
    archivedMedicines: number;
    categoriesCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    rxCount: number;
    totalUnits: number;
    retailStockValue: number;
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

export default function MedicinesPage() {
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canEdit = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<CatalogPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [stockStatus, setStockStatus] = useState<"all" | "in-stock" | "low-stock" | "out-of-stock">("all");
  const [prescription, setPrescription] = useState<"all" | "rx" | "otc">("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");
  const [page, setPage] = useState(1);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search: query,
        category,
        stockStatus,
        prescription,
        status: statusFilter,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.getCatalog(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          category: filters.category,
          stockStatus: filters.stockStatus,
          prescription: filters.prescription,
          status: filters.status,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/medicines?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load medicines from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load medicines catalog.");
    } finally {
      setLoading(false);
    }
  }, [query, category, stockStatus, prescription, statusFilter, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadCatalog();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadCatalog]);

  async function handleArchive(med: CatalogMedicine) {
    if (!canEdit || archivingId) return;
    setErrorMsg("");
    setStatusMsg("");
    setArchivingId(med.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.archive(med.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/${med.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to archive medicine.");
      }
      setStatusMsg(`Archived "${med.name}" (${med.sku}) from active catalog.`);
      await Promise.all([loadCatalog(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to archive medicine.");
    } finally {
      setArchivingId(null);
    }
  }

  async function handleRestore(med: CatalogMedicine) {
    if (!canEdit || archivingId) return;
    setErrorMsg("");
    setStatusMsg("");
    setArchivingId(med.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.restore(med.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/${med.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restore" }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to restore medicine.");
      }
      setStatusMsg(`Restored "${med.name}" (${med.sku}) back to active catalog.`);
      await Promise.all([loadCatalog(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to restore medicine.");
    } finally {
      setArchivingId(null);
    }
  }

  async function handleDeletePermanent(med: CatalogMedicine) {
    if (!canEdit || archivingId) return;
    const confirmed = window.confirm(
      `Permanently delete "${med.name}" (${med.sku})?\n\nThis will remove the medicine, its stock batches, and stock movement records permanently and free its SKU. This cannot be undone.`
    );
    if (!confirmed) return;

    setErrorMsg("");
    setStatusMsg("");
    setArchivingId(med.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.deletePermanent(med.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/${med.id}?permanent=true`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to permanently delete medicine.");
      }
      setStatusMsg(`Permanently deleted "${med.name}" (${med.sku}).`);
      await Promise.all([loadCatalog(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to permanently delete medicine.");
    } finally {
      setArchivingId(null);
    }
  }

  const medicines = payload?.medicines ?? [];
  const categories = payload?.categories ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<Pill className="h-5 w-5" />}
        title="All Medicines"
        description="Manage live SQLite medicine catalog, selling prices, prescription flags, and reorder levels."
        actions={
          <>
            <button type="button" onClick={() => void loadCatalog()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canEdit && (
              <Link href="/dashboard/medicines/new" className={primaryBtnClass}>
                <Plus className="h-4 w-4" /> Add New Medicine
              </Link>
            )}
          </>
        }
      />

      <TabLinks
        activeHref="/dashboard/medicines"
        items={[
          { label: "All Medicines", href: "/dashboard/medicines", count: summary?.totalMedicines ?? 0 },
          { label: "Categories", href: "/dashboard/medicines/categories", count: summary?.categoriesCount ?? 0 },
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

      {/* Catalog KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Pill className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Active Medicines"
          value={(summary?.totalMedicines ?? 0).toLocaleString()}
          sub={`${summary?.rxCount ?? 0} Rx · ${(summary?.totalMedicines ?? 0) - (summary?.rxCount ?? 0)} OTC`}
        />
        <StatCard
          icon={<Package className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Total Stock Units"
          value={(summary?.totalUnits ?? 0).toLocaleString()}
          sub={`Across ${summary?.categoriesCount ?? 0} categories`}
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Low Stock Items"
          value={(summary?.lowStockCount ?? 0).toLocaleString()}
          sub={`${summary?.outOfStockCount ?? 0} out of stock`}
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Sellable Retail Value"
          value={formatMoney(summary?.retailStockValue ?? 0, cur)}
          sub="Excludes expired stock"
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
            placeholder="Search name, generic, brand, SKU, or barcode..."
            className="lg:w-80"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={stockStatus}
              onChange={(e) => {
                setStockStatus(e.target.value as "all" | "in-stock" | "low-stock" | "out-of-stock");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All Stock Levels</option>
              <option value="in-stock">Healthy Stock</option>
              <option value="low-stock">Low Stock</option>
              <option value="out-of-stock">Out of Stock</option>
            </select>

            <select
              value={prescription}
              onChange={(e) => {
                setPrescription(e.target.value as "all" | "rx" | "otc");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All Types (Rx & OTC)</option>
              <option value="rx">Prescription Only (Rx)</option>
              <option value="otc">Over-the-Counter (OTC)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "active" | "archived" | "all");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="active">Active Medicines</option>
              <option value="archived">
                Archived ({summary?.archivedMedicines ?? 0})
              </option>
              <option value="all">All (Active & Archived)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Medicine</th>
                <th className="p-3.5">SKU</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Form & Unit</th>
                <th className="p-3.5">Stock</th>
                <th className="p-3.5 text-right">Price</th>
                <th className="p-3.5 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    Loading medicines catalog from SQLite...
                  </td>
                </tr>
              ) : medicines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    No medicines match the active filters.
                  </td>
                </tr>
              ) : (
                medicines.map((med) => {
                  const isLow = med.totalStock <= med.reorderLevel;
                  return (
                    <tr key={med.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                      <td className="p-3.5 pl-5">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-lg border-[0.5px] border-black/10 dark:border-white/10 bg-gray-50 dark:bg-[#151b2b] overflow-hidden flex items-center justify-center shrink-0">
                            {med.imageUrl ? (
                              <img
                                src={med.imageUrl}
                                alt={med.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Pill className="h-4 w-4 text-gray-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/dashboard/medicines/${med.id}`}
                                className="font-semibold text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                              >
                                {med.name}
                              </Link>
                              {med.requiresPrescription && (
                                <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                                  Rx
                                </span>
                              )}
                              {!med.isActive && (
                                <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                                  Archived
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-400">
                              {med.genericName}
                              {med.strength ? ` · ${med.strength}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 font-mono text-xs text-gray-500">{med.sku}</td>
                      <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">{med.category}</td>
                      <td className="p-3.5 text-xs text-gray-500 dark:text-slate-400">
                        {med.dosageForm} · {med.unit}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`text-sm font-semibold tabular-nums ${
                            isLow
                              ? "text-red-600 dark:text-red-400"
                              : "text-gray-900 dark:text-slate-100"
                          }`}
                        >
                          {med.totalStock} left
                        </span>
                        {med.expiredStock > 0 && (
                          <p className="text-[11px] text-gray-400">{med.expiredStock} expired</p>
                        )}
                      </td>
                      <td className="p-3.5 text-right font-semibold text-gray-900 dark:text-slate-100">
                        {formatMoney(med.sellingPrice, cur)}
                      </td>
                      <td className="p-3.5 pr-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/dashboard/medicines/${med.id}`}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                            title="View details"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          {canEdit && (
                            <>
                              {med.isActive ? (
                                <>
                                  <Link
                                    href={`/dashboard/medicines/${med.id}/edit`}
                                    className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                                    title="Edit"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Link>
                                  <button
                                    type="button"
                                    disabled={archivingId === med.id}
                                    onClick={() => void handleArchive(med)}
                                    className="p-1.5 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 disabled:opacity-40"
                                    title="Archive medicine"
                                  >
                                    <Archive className="h-4 w-4" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={archivingId === med.id}
                                  onClick={() => void handleRestore(med)}
                                  className="p-1.5 rounded-lg text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 disabled:opacity-40"
                                  title="Restore medicine"
                                >
                                  <RotateCcw className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={archivingId === med.id}
                                onClick={() => void handleDeletePermanent(med)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                                title="Delete permanently"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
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
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> medicines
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
