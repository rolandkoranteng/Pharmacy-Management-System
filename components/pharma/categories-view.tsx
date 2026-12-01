"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Layers,
  Pencil,
  Pill,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { MasterDataTabs } from "@/components/pharma/master-data-tabs";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  TabLinks,
  formatMoney,
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type CategoryRow = {
  id: string;
  name: string;
  description: string;
  active: boolean;
  medicineCount: number;
  totalMedicinesCount: number;
  totalUnits?: number;
  retailStockValue?: number;
};

type CategoriesOverviewPayload = {
  categories: CategoryRow[];
  medicinesCount: number;
  masterCounts?: {
    categories: number;
    units: number;
    dosageForms: number;
    paymentMethods: number;
  };
  summary: {
    totalCategories: number;
    activeCategories: number;
    inactiveCategories: number;
    assignedMedicines: number;
  };
  currency?: string;
};

export function CategoriesView({
  title = "Medicine Categories",
  description = "Organize your pharmacy inventory into standardized therapeutic classes.",
  tabMode = "medicines",
  masterDataTabs,
}: {
  title?: string;
  description?: string;
  tabMode?: "medicines" | "master-data";
  masterDataTabs?: React.ReactNode;
}) {
  const { db, currentUser, hydrated, refreshFromBackend } = usePharma();
  const canManage = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";
  const isAdmin = currentUser?.role === "ADMIN";

  const [payload, setPayload] = useState<CategoriesOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortBy, setSortBy] = useState<"name-asc" | "medicines-desc" | "value-desc">("name-asc");

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, status: statusFilter, sortBy };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.getCategoriesOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/medicines/categories?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load categories.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load categories.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadCategories();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadCategories]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !canManage || submitting) return;
    setErrorMsg("");
    setStatusMsg("");
    setSubmitting(true);
    try {
      const body = { name: name.trim(), description: desc.trim() || "Standard entry" };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.createCategory(body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/medicines/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to create category.");
      }
      setStatusMsg(`Category "${body.name}" saved to SQLite.`);
      setName("");
      setDesc("");
      await Promise.all([loadCategories(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create category.");
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(cat: CategoryRow) {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditDesc(cat.description);
    setErrorMsg("");
    setStatusMsg("");
  }

  async function handleSaveEdit(catId: string) {
    if (!editName.trim() || !canManage || busyId) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyId(catId);
    try {
      const body = { name: editName.trim(), description: editDesc.trim() };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.updateCategory(catId, body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/categories/${catId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to update category.");
      }
      setEditingId(null);
      setStatusMsg(`Updated category "${body.name}".`);
      await Promise.all([loadCategories(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update category.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggle(cat: CategoryRow) {
    if (!canManage || busyId) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyId(cat.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.toggleCategory(cat.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/categories/${cat.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "toggle" }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to update category status.");
      }
      setStatusMsg(`${cat.active ? "Deactivated" : "Activated"} category "${cat.name}".`);
      await Promise.all([loadCategories(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to toggle category.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(cat: CategoryRow) {
    if (!isAdmin || busyId) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyId(cat.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.deleteCategory(cat.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/categories/${cat.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete category.");
      }
      setStatusMsg(`Deleted category "${cat.name}".`);
      await Promise.all([loadCategories(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete category.");
    } finally {
      setBusyId(null);
    }
  }

  const categories = payload?.categories ?? [];
  const summary = payload?.summary;
  const cur = payload?.currency ?? db.settings.currency;

  function handleExportCsv() {
    if (!categories.length) return;
    const lines = [
      `"Name","Description","Status","Active Medicines","Stock Units","Retail Stock Value (${cur})"`,
      ...categories.map(
        (c) =>
          `"${c.name.replace(/"/g, '""')}","${(c.description || "").replace(/"/g, '""')}","${c.active ? "Active" : "Inactive"}","${c.medicineCount}","${c.totalUnits ?? 0}","${(c.retailStockValue ?? 0).toFixed(2)}"`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pharmacare-categories.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-[1200px] mx-auto">
      <PageHeader
        icon={<Tag className="h-5 w-5" />}
        title={title}
        description={description}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleExportCsv} className={secondaryBtnClass}>
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button type="button" onClick={() => void loadCategories()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        }
      />

      {tabMode === "medicines" ? (
        <TabLinks
          activeHref="/dashboard/medicines/categories"
          items={[
            { label: "All Medicines", href: "/dashboard/medicines", count: payload?.medicinesCount ?? 0 },
            { label: "Categories", href: "/dashboard/medicines/categories", count: summary?.totalCategories ?? 0 },
          ]}
        />
      ) : (
        masterDataTabs ?? <MasterDataTabs activeHref="/dashboard/master-data/categories" counts={payload?.masterCounts} />
      )}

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

      {/* Category KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard
          icon={<Layers className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Categories"
          value={(summary?.totalCategories ?? 0).toLocaleString()}
          sub={`${summary?.inactiveCategories ?? 0} inactive`}
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Active Categories"
          value={(summary?.activeCategories ?? 0).toLocaleString()}
          sub="Available in medicine forms"
        />
        <StatCard
          icon={<Pill className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Assigned Medicines"
          value={(summary?.assignedMedicines ?? 0).toLocaleString()}
          sub="Active SKUs categorized"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleAdd} className={`${panelClass} p-5 flex flex-col gap-3.5 h-fit`}>
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Add New Category</h2>
          {!canManage && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              View-only mode: Pharmacist or Admin access is required to manage categories.
            </p>
          )}
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Antibiotics"
              required
              disabled={!canManage}
              className={inputClass}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Description</label>
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Short therapeutic usage note"
              disabled={!canManage}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={!canManage || submitting} className={primaryBtnClass}>
            <Plus className="h-4 w-4" /> {submitting ? "Saving..." : "Save Category"}
          </button>
        </form>

        <div className={`${panelClass} lg:col-span-2 overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search category name or note..."
              className="sm:w-64"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                className={selectClass}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "name-asc" | "medicines-desc" | "value-desc")}
                className={selectClass}
              >
                <option value="name-asc">Sort: Name A–Z</option>
                <option value="medicines-desc">Sort: Most Medicines</option>
                <option value="value-desc">Sort: Highest Stock Value</option>
              </select>
              <span className="text-xs text-gray-400 whitespace-nowrap">{categories.length} shown</span>
            </div>
          </div>

          <div className="divide-y divide-black/5 dark:divide-white/5">
            {loading && !payload ? (
              <div className="p-8 text-center text-sm text-gray-400">Loading categories from SQLite...</div>
            ) : categories.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-400">No categories match your filters.</div>
            ) : (
              categories.map((cat) => {
                const isEditing = editingId === cat.id;
                const isBusy = busyId === cat.id;
                return (
                  <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                    {isEditing ? (
                      <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={inputClass}
                          placeholder="Category name"
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className={inputClass}
                          placeholder="Description"
                        />
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{cat.name}</p>
                          <StatusBadge label={cat.active ? "Active" : "Inactive"} tone={cat.active ? "success" : "neutral"} />
                          <span className="text-[11px] font-medium text-gray-500 dark:text-slate-400">
                            {cat.medicineCount} {cat.medicineCount === 1 ? "medicine" : "medicines"}
                            {cat.totalUnits !== undefined ? ` · ${cat.totalUnits} units` : ""}
                            {(cat.retailStockValue ?? 0) > 0 ? ` · ${formatMoney(cat.retailStockValue ?? 0, cur)}` : ""}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                          {cat.description || "Standard category"}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveEdit(cat.id)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10"
                            title="Save changes"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-white/5"
                            title="Cancel edit"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        canManage && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => startEdit(cat)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                              title="Edit category"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggle(cat)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                              title={cat.active ? "Deactivate" : "Activate"}
                            >
                              {cat.active ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(cat)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                                title={
                                  cat.totalMedicinesCount > 0
                                    ? `In use by ${cat.totalMedicinesCount} medicine(s)`
                                    : "Delete category"
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </>
                        )
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
