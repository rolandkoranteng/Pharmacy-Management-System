"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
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
  inputClass,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type MasterOptionKind = "unit" | "dosageForm" | "paymentMethod";

type MasterOptionRow = {
  id: string;
  kind: MasterOptionKind;
  name: string;
  description: string;
  active: boolean;
  usageCount: number;
};

type MasterOptionsOverviewPayload = {
  kind: MasterOptionKind;
  options: MasterOptionRow[];
  masterCounts: {
    categories: number;
    units: number;
    dosageForms: number;
    paymentMethods: number;
  };
  summary: {
    totalOptions: number;
    activeOptions: number;
    inactiveOptions: number;
    inUseOptions: number;
  };
};

export function MasterDataView({
  kind,
  title,
  description,
  icon,
  tabs,
}: {
  kind: "dosageForms" | "units" | "paymentMethods";
  title: string;
  description: string;
  icon: React.ReactNode;
  tabs?: React.ReactNode;
}) {
  const { currentUser, hydrated, refreshFromBackend } = usePharma();
  const canManage = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";
  const isAdmin = currentUser?.role === "ADMIN";

  const apiKind: MasterOptionKind =
    kind === "dosageForms" ? "dosageForm" : kind === "units" ? "unit" : "paymentMethod";
  const activeHref =
    kind === "dosageForms"
      ? "/dashboard/master-data/dosage-forms"
      : kind === "units"
        ? "/dashboard/master-data/units"
        : "/dashboard/master-data/payment-methods";

  const [payload, setPayload] = useState<MasterOptionsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const loadOptions = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { kind: apiKind, search, status: statusFilter };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.getMasterOptionsOverview(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams(filters);
        const res = await fetch(`/api/medicines/master-options?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load master options from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load master options.");
    } finally {
      setLoading(false);
    }
  }, [apiKind, search, statusFilter]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadOptions();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadOptions]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !canManage || submitting) return;
    setErrorMsg("");
    setStatusMsg("");
    setSubmitting(true);
    try {
      const body = { kind: apiKind, name: name.trim(), description: desc.trim() || "Standard entry" };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.createMasterOption(body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch("/api/medicines/master-options", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to save entry.");
      }
      setStatusMsg(`Saved "${body.name}" to SQLite.`);
      setName("");
      setDesc("");
      await Promise.all([loadOptions(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create entry.");
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: MasterOptionRow) {
    setEditingId(item.id);
    setEditName(item.name);
    setEditDesc(item.description);
    setErrorMsg("");
    setStatusMsg("");
  }

  async function handleSaveEdit(id: string) {
    if (!editName.trim() || !canManage || busyId) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyId(id);
    try {
      const body = { name: editName.trim(), description: editDesc.trim() };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.updateMasterOption(id, body);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/master-options/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to update entry.");
      }
      setEditingId(null);
      setStatusMsg(`Updated "${body.name}" in SQLite.`);
      await Promise.all([loadOptions(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update entry.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggle(item: MasterOptionRow) {
    if (!canManage || busyId) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyId(item.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.toggleMasterOption(item.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/master-options/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "toggle" }),
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to toggle status.");
      }
      setStatusMsg(`${item.active ? "Deactivated" : "Activated"} "${item.name}".`);
      await Promise.all([loadOptions(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: MasterOptionRow) {
    if (!isAdmin || busyId) return;
    setErrorMsg("");
    setStatusMsg("");
    setBusyId(item.id);
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.medicines.deleteMasterOption(item.id);
        if (!res.ok) throw new Error(res.error);
      } else {
        const res = await fetch(`/api/medicines/master-options/${item.id}`, { method: "DELETE" });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Failed to delete entry.");
      }
      setStatusMsg(`Deleted "${item.name}" from SQLite.`);
      await Promise.all([loadOptions(), refreshFromBackend()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete entry.");
    } finally {
      setBusyId(null);
    }
  }

  const options = payload?.options ?? [];
  const summary = payload?.summary;

  function handleExportCsv() {
    if (!options.length) return;
    const lines = [
      `"Name","Description","Status","Usage Count"`,
      ...options.map(
        (o) =>
          `"${o.name.replace(/"/g, '""')}","${(o.description || "").replace(/"/g, '""')}","${o.active ? "Active" : "Inactive"}","${o.usageCount}"`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmacare-${kind}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-[1200px] mx-auto">
      <PageHeader
        icon={icon}
        title={title}
        description={description}
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleExportCsv} className={secondaryBtnClass}>
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button type="button" onClick={() => void loadOptions()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        }
      />

      {payload ? <MasterDataTabs activeHref={activeHref} counts={payload.masterCounts} /> : tabs}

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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard
          icon={<Layers className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label={`Total ${title}`}
          value={(summary?.totalOptions ?? 0).toLocaleString()}
          sub={`${summary?.inactiveOptions ?? 0} inactive`}
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Active Options"
          value={(summary?.activeOptions ?? 0).toLocaleString()}
          sub="Available in workflows"
        />
        <StatCard
          icon={<Check className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="In Use in SQLite"
          value={(summary?.inUseOptions ?? 0).toLocaleString()}
          sub="Referenced by branch records"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={(e) => void handleAdd(e)} className={`${panelClass} p-5 flex flex-col gap-3.5 h-fit`}>
          <h2 className="font-bold text-gray-900 dark:text-slate-100">Add New Entry</h2>
          {!canManage && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              View-only mode: Pharmacist or Admin access is required to manage master options.
            </p>
          )}
          <div>
            <label className="text-xs font-medium text-gray-600 dark:text-slate-400 mb-1 block">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Enter ${title.toLowerCase()} name`}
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
              placeholder="Short usage note"
              disabled={!canManage}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={!canManage || submitting} className={primaryBtnClass}>
            <Plus className="h-4 w-4" /> {submitting ? "Saving..." : "Save Entry"}
          </button>
        </form>

        <div className={`${panelClass} lg:col-span-2 overflow-hidden`}>
          <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search option name or note..."
              className="sm:w-64"
            />
            <div className="flex items-center gap-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                className={selectClass}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
              <span className="text-xs text-gray-400 whitespace-nowrap">{options.length} shown</span>
            </div>
          </div>

          <div className="divide-y divide-black/5 dark:divide-white/5">
            {loading && !payload ? (
              <div className="p-8 text-center text-sm text-gray-400">Loading {title.toLowerCase()} from SQLite...</div>
            ) : options.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-400">No entries match your filters.</div>
            ) : (
              options.map((item) => {
                const isEditing = editingId === item.id;
                const isBusy = busyId === item.id;
                return (
                  <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                    {isEditing ? (
                      <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={inputClass}
                          placeholder="Name"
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
                          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{item.name}</p>
                          <StatusBadge
                            label={item.active ? "Active" : "Inactive"}
                            tone={item.active ? "success" : "neutral"}
                          />
                          <span className="text-[11px] font-medium text-gray-500 dark:text-slate-400">
                            {item.usageCount} {item.usageCount === 1 ? "record" : "records"}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                          {item.description || "Standard entry"}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveEdit(item.id)}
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
                              onClick={() => startEdit(item)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                              title="Edit entry"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggle(item)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                              title={item.active ? "Deactivate" : "Activate"}
                            >
                              {item.active ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(item)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40"
                                title={
                                  item.usageCount > 0
                                    ? `Referenced by ${item.usageCount} record(s)`
                                    : "Delete entry"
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
