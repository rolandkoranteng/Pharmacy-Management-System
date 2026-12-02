"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  PackageCheck,
  RefreshCw,
  Wallet,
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
  secondaryBtnClass,
} from "@/components/pharma/ui-kit";

type DispensingRow = {
  id: string;
  prescriptionId: string;
  rxNumber: string;
  saleId: string;
  receiptNo: string;
  date: string;
  patientName: string;
  prescriberName: string;
  clinicName: string;
  medicineId: string;
  medicineName: string;
  sku: string;
  unit: string;
  batchNumber: string;
  quantityDispensed: number;
  lineTotal: number;
  dispensedBy: string;
};

type DispensingPayload = {
  records: DispensingRow[];
  summary: {
    totalDispensingEvents: number;
    dispensedPrescriptionsCount: number;
    totalUnitsDispensed: number;
    totalDispensedValue: number;
    prescriptionsCount: number;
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

export default function DispensingHistoryPage() {
  const { db, currentUser, hydrated } = usePharma();
  const [payload, setPayload] = useState<DispensingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const loadDispensing = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const filters = { search, dateFrom, dateTo, page, pageSize: PAGE_SIZE };
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (api) {
        const res = await api.prescriptions.getDispensingHistory(filters);
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        setPayload(res.data);
      } else {
        const params = new URLSearchParams({
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          page: String(filters.page),
          pageSize: String(filters.pageSize),
        });
        const res = await fetch(`/api/prescriptions/dispensing?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (!json.ok) {
          setErrorMsg(json.error || "Failed to load dispensing history from SQLite.");
          return;
        }
        setPayload(json.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load dispensing history.");
    } finally {
      setLoading(false);
    }
  }, [search, dateFrom, dateTo, page]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadDispensing();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadDispensing]);

  const records = payload?.records ?? [];
  const summary = payload?.summary;
  const pagination = payload?.pagination;
  const cur = payload?.currency ?? db.settings.currency;

  const showingFrom = pagination && pagination.totalFiltered > 0 ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const showingTo = pagination ? Math.min(pagination.totalFiltered, pagination.page * pagination.pageSize) : 0;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<FileText className="h-5 w-5" />}
        title="Dispensing History"
        description="Log of all SQLite prescription-linked medicines dispensed from branch batches."
        actions={
          <button type="button" onClick={() => void loadDispensing()} className={secondaryBtnClass}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        }
      />

      <TabLinks
        activeHref="/dashboard/prescriptions/dispensing"
        items={[
          { label: "All Prescriptions", href: "/dashboard/prescriptions", count: summary?.prescriptionsCount ?? 0 },
          { label: "Dispensing History", href: "/dashboard/prescriptions/dispensing", count: summary?.totalDispensingEvents ?? 0 },
        ]}
      />

      {errorMsg && (
        <div className="mb-6 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
        </div>
      )}

      {/* Dispensing KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<PackageCheck className="h-5 w-5 text-indigo-500" />}
          iconBg="bg-indigo-50 dark:bg-indigo-500/10"
          label="Dispensed Batch Lines"
          value={(summary?.totalDispensingEvents ?? 0).toLocaleString()}
          sub="FEFO batch deductions"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
          iconBg="bg-emerald-50 dark:bg-emerald-500/10"
          label="Dispensed Prescriptions"
          value={(summary?.dispensedPrescriptionsCount ?? 0).toLocaleString()}
          sub="Linked Rx orders fulfilled"
        />
        <StatCard
          icon={<FileText className="h-5 w-5 text-amber-500" />}
          iconBg="bg-amber-50 dark:bg-amber-500/10"
          label="Total Units Dispensed"
          value={(summary?.totalUnitsDispensed ?? 0).toLocaleString()}
          sub="Across fulfilled Rx orders"
        />
        <StatCard
          icon={<Wallet className="h-5 w-5 text-sky-500" />}
          iconBg="bg-sky-50 dark:bg-sky-500/10"
          label="Dispensed Rx Revenue"
          value={formatMoney(summary?.totalDispensedValue ?? 0, cur)}
          sub="Billed prescription items"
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
            <SearchField
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search medicine, Rx number, receipt, patient, batch, or staff..."
              className="sm:w-96"
            />
            <span className="text-xs text-gray-400">
              {pagination?.totalFiltered ?? 0} dispensing record(s)
            </span>
          </div>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/5">
          {loading && !payload ? (
            <div className="p-8 text-center text-sm text-gray-400">
              Loading dispensing history from SQLite...
            </div>
          ) : records.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">
              No prescription dispensing records match your filters.
            </div>
          ) : (
            records.map((m) => (
              <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/dashboard/medicines/${m.medicineId}`}
                      className="text-sm font-semibold text-gray-900 dark:text-slate-100 hover:text-indigo-600"
                    >
                      {m.medicineName}
                    </Link>
                    <span className="font-mono text-xs text-gray-400">{m.sku}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                    <Link
                      href={`/dashboard/prescriptions/${m.prescriptionId}`}
                      className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {m.rxNumber}
                    </Link>{" "}
                    · Patient: {m.patientName} · Batch <span className="font-mono">{m.batchNumber}</span> ·{" "}
                    {m.dispensedBy} · {formatDateShort(m.date)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                    {formatMoney(m.lineTotal, cur)}
                  </span>
                  <StatusBadge label={`${m.quantityDispensed} ${m.unit} dispensed`} tone="success" />
                  <Link
                    href={`/dashboard/sales/${m.saleId}`}
                    className="font-mono text-xs font-semibold text-gray-500 hover:text-indigo-600 hover:underline"
                  >
                    {m.receiptNo}
                  </Link>
                  <Link
                    href={`/dashboard/prescriptions/${m.prescriptionId}`}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    View Rx
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        {pagination && pagination.totalFiltered > 0 && (
          <div className="px-5 py-3.5 border-t-[0.5px] border-black/5 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 dark:text-slate-400">
            <span>
              Showing <strong className="text-gray-900 dark:text-slate-100">{showingFrom}</strong>–
              <strong className="text-gray-900 dark:text-slate-100">{showingTo}</strong> of{" "}
              <strong className="text-gray-900 dark:text-slate-100">{pagination.totalFiltered}</strong> records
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
