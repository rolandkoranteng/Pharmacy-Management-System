"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Pill,
  Plus,
  RefreshCw,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import { DateRangeFilter } from "@/components/pharma/date-range-filter";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  TabLinks,
  formatDateShort,
  formatMoney,
  panelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type PrescriptionRow = {
  id: string;
  rxNumber: string;
  date: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  prescriberName: string;
  clinicName: string;
  diagnosis: string;
  notes: string;
  status: "Pending" | "Partially Dispensed" | "Dispensed";
  itemCount: number;
  totalUnits: number;
  dispensedItemsCount: number;
  estimatedValue: number;
  linkedSaleId: string | null;
  linkedReceiptNo: string | null;
};

type PrescriptionsPayload = {
  prescriptions: PrescriptionRow[];
  summary: {
    totalPrescriptions: number;
    pendingCount: number;
    partialCount: number;
    dispensedCount: number;
    totalPrescribedUnits: number;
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

export default function PrescriptionsPage() {
  const { db, currentUser, hydrated } = usePharma();
  const canCreate = currentUser?.role === "ADMIN" || currentUser?.role === "PHARMACIST";

  const [payload, setPayload] = useState<PrescriptionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Pending" | "Partially Dispensed" | "Dispensed">("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadPrescriptions = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = {
        search,
        status: statusFilter,
        dateFrom,
        dateTo,
        page,
        pageSize: PAGE_SIZE,
      };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.prescriptions.getCatalog(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          status: filters.status,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/prescriptions?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load prescriptions from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load prescriptions.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadPrescriptions();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadPrescriptions]);

  const prescriptions = payload?.prescriptions ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<FileText className="h-5 w-5" />}
        title="All Prescriptions"
        description="Track SQLite patient prescriptions, prescribers, dosage instructions, and dispensing status."
        actions={
          <>
            <button type="button" onClick={() => void loadPrescriptions()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            {canCreate && (
              <Link href="/dashboard/prescriptions/new" className={primaryBtnClass}>
                <Plus className="h-4 w-4" /> New Prescription
              </Link>
            )}
          </>
        }
      />

      <TabLinks
        activeHref="/dashboard/prescriptions"
        items={[
          { label: "All Prescriptions", href: "/dashboard/prescriptions", count: summary?.totalPrescriptions ?? 0 },
          { label: "Dispensing History", href: "/dashboard/prescriptions/dispensing" },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Prescription KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<FileText className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Total Prescriptions"
          value={(summary?.totalPrescriptions ?? 0).toLocaleString()}
          sub="Recorded clinical orders"
        />
        <StatCard
          icon={<Clock className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Pending Dispense"
          value={(summary?.pendingCount ?? 0).toLocaleString()}
          sub={`${summary?.partialCount ?? 0} partially dispensed`}
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Dispensed"
          value={(summary?.dispensedCount ?? 0).toLocaleString()}
          sub="Completed & billed"
        />
        <StatCard
          icon={<Pill className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Prescribed Units"
          value={(summary?.totalPrescribedUnits ?? 0).toLocaleString()}
          sub="Total units ordered"
        />
      </div>

      <div className={`${panelClass} overflow-hidden`}>
        <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex flex-col gap-3">
          <DateRangeFilter
            dateFrom={dateFrom}
            dateTo={dateTo}
            onChange={(from, to) => {
              setDateFrom(from);
              setDateTo(to);
              setPage(1);
            }}
          />
          <div className="flex flex-col sm:flex-row gap-3 justify-between pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
            <SearchField
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search Rx number, patient, prescriber, clinic, or medicine..."
              className="sm:w-96"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "All" | "Pending" | "Partially Dispensed" | "Dispensed");
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Partially Dispensed">Partially Dispensed</option>
              <option value="Dispensed">Dispensed</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                <th className="p-3.5 pl-5">Rx Number</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Patient</th>
                <th className="p-3.5">Prescriber / Clinic</th>
                <th className="p-3.5">Diagnosis & Items</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5 text-sm">
              {loading && !payload ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    Loading prescriptions from SQLite...
                  </td>
                </tr>
              ) : prescriptions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-sm text-gray-400">
                    No prescriptions match the active filters.
                  </td>
                </tr>
              ) : (
                prescriptions.map((rx) => (
                  <tr key={rx.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                    <td className="p-3.5 pl-5 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      <Link href={`/dashboard/prescriptions/${rx.id}`} className="hover:underline">
                        {rx.rxNumber}
                      </Link>
                      {rx.linkedSaleId && rx.linkedReceiptNo && (
                        <p className="text-[11px] font-normal text-gray-400 mt-0.5">
                          <Link href={`/dashboard/sales/${rx.linkedSaleId}`} className="hover:underline">
                            {rx.linkedReceiptNo}
                          </Link>
                        </p>
                      )}
                    </td>
                    <td className="p-3.5 text-xs text-gray-500">{formatDateShort(rx.date)}</td>
                    <td className="p-3.5">
                      {rx.customerId ? (
                        <Link
                          href={`/dashboard/customers/${rx.customerId}`}
                          className="font-medium text-gray-900 dark:text-slate-100 hover:text-indigo-600 hover:underline"
                        >
                          {rx.customerName}
                        </Link>
                      ) : (
                        <span className="font-medium text-gray-900 dark:text-slate-100">{rx.customerName}</span>
                      )}
                      {rx.customerPhone && <p className="text-xs text-gray-400">{rx.customerPhone}</p>}
                    </td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">
                      {rx.prescriberName}
                      <span className="block text-gray-400">{rx.clinicName || "—"}</span>
                    </td>
                    <td className="p-3.5 text-xs text-gray-600 dark:text-slate-300">
                      <p>{rx.diagnosis || "General Rx"}</p>
                      <p className="text-[11px] text-gray-400">
                        {rx.itemCount} item(s) · {rx.totalUnits} unit(s) · {formatMoney(rx.estimatedValue, cur)}
                      </p>
                    </td>
                    <td className="p-3.5">
                      <StatusBadge
                        label={rx.status}
                        tone={
                          rx.status === "Dispensed"
                            ? "success"
                            : rx.status === "Partially Dispensed"
                              ? "info"
                              : "warning"
                        }
                      />
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      <Link
                        href={`/dashboard/prescriptions/${rx.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" /> {rx.status === "Dispensed" ? "View" : "Dispense"}
                      </Link>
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
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> prescriptions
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
