"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  Download,
  Package,
  Printer,
  RefreshCw,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { usePharma } from "@/components/pharma/pharma-provider";
import {
  PageHeader,
  SearchField,
  StatCard,
  StatusBadge,
  TabLinks,
  formatDateShort,
  formatMoney,
  inputClass,
  panelClass,
  secondaryBtnClass,
  selectClass,
} from "@/components/pharma/ui-kit";

type ReportKind = "sales" | "purchases" | "inventory" | "expiry" | "financial" | "customers";

type SalesReportPayload = {
  filters: {
    search: string;
    status: "All" | "Completed" | "Partial" | "Returned";
    paymentMethod: string;
    dateFrom: string;
    dateTo: string;
  };
  pharmacy: {
    pharmacyName: string;
    branchName: string;
    currency: string;
  };
  summary: {
    receiptCount: number;
    completedCount: number;
    partialCount: number;
    returnedCount: number;
    grossSales: number;
    totalDiscounts: number;
    totalTax: number;
    totalBilled: number;
    totalCollected: number;
    totalRefunded: number;
    netSalesRevenue: number;
    totalCogs: number;
    grossProfit: number;
    grossMarginPct: number;
    averageOrderValue: number;
    totalUnitsSold: number;
  };
  paymentBreakdown: Array<{
    method: string;
    count: number;
    total: number;
    collected: number;
    sharePct: number;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    receipts: number;
    revenue: number;
    discounts: number;
    units: number;
  }>;
  topMedicines: Array<{
    medicineId: string;
    name: string;
    sku: string;
    category: string;
    quantitySold: number;
    revenue: number;
    cogs: number;
    profit: number;
    marginPct: number;
  }>;
  cashierBreakdown: Array<{
    cashierName: string;
    receiptCount: number;
    totalBilled: number;
    unitsSold: number;
    averageTicket: number;
  }>;
  paymentMethods: string[];
  records: Array<{
    id: string;
    receiptNo: string;
    date: string;
    customerName: string;
    cashierName: string;
    itemCount: number;
    unitsCount: number;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    amountPaid: number;
    refundedAmount: number;
    paymentMethod: string;
    status: "Completed" | "Partial" | "Returned";
  }>;
};

type InventoryReportPayload = {
  pharmacy: {
    pharmacyName: string;
    branchName: string;
    currency: string;
    expiryAlertDays: number;
  };
  summary: {
    totalSkus: number;
    totalUnitsOnHand: number;
    sellableUnits: number;
    expiredUnits: number;
    expiringSoonUnits: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiringSkuCount: number;
    totalCostValuation: number;
    totalRetailValuation: number;
    potentialProfit: number;
    potentialMarginPct: number;
    unitsSold30d: number;
  };
  categoryBreakdown: Array<{
    category: string;
    skuCount: number;
    totalUnits: number;
    costValue: number;
    retailValue: number;
    sharePct: number;
  }>;
  categories: string[];
  items: Array<{
    id: string;
    name: string;
    genericName: string;
    sku: string;
    category: string;
    unit: string;
    reorderLevel: number;
    costPrice: number;
    sellingPrice: number;
    onHand: number;
    sellableStock: number;
    expiredStock: number;
    expiringSoonStock: number;
    activeBatchCount: number;
    nextExpiryDate: string | null;
    stockStatus: "out-of-stock" | "low-stock" | "in-stock";
    costValue: number;
    retailValue: number;
    potentialProfit: number;
    marginPct: number;
    unitsSold30d: number;
    estimatedDaysCover: number | null;
  }>;
};

type FinancialReportPayload = {
  entries: Array<{
    id: string;
    rawId: string;
    date: string;
    type: "income" | "expense";
    category: string;
    description: string;
    amount: number;
    paymentMethod: string;
    referenceId?: string;
    status: "Paid" | "Outstanding";
  }>;
  allCount: number;
  categories: string[];
  paymentMethods: string[];
  filterPaymentMethods: string[];
  paymentBreakdown: Array<{
    method: string;
    collectedInflow: number;
    settledOutflow: number;
    outstandingAmount: number;
    netSettled: number;
    transactionCount: number;
  }>;
  summary: {
    totalIncome: number;
    incomeCount: number;
    totalExpenses: number;
    expenseCount: number;
    netProfit: number;
    outstandingTotal: number;
    outstandingCount: number;
    payableOutstanding: number;
    receivableOutstanding: number;
    settledCount: number;
    paidIncome: number;
    paidExpenses: number;
  };
  profitLoss: {
    salesCount: number;
    returnsCount: number;
    grossSales: number;
    salesDiscounts: number;
    salesReturns: number;
    taxCollected: number;
    netSalesRevenue: number;
    otherIncome: number;
    totalOperatingRevenue: number;
    cogs: number;
    grossProfit: number;
    grossMarginPct: number;
    totalOperatingExpenses: number;
    netOperatingProfit: number;
    netMarginPct: number;
    stockPurchasesTotal: number;
    expenseBreakdown: Array<{ category: string; amount: number; count: number; sharePct: number }>;
  };
  dailyCashflowSeries: Array<{
    date: string;
    label: string;
    inflow: number;
    outflow: number;
    net: number;
    count: number;
  }>;
  ratios: {
    netSettledCashflow: number;
    collectionRatePct: number;
    expenseRatioPct: number;
  };
  pharmacyName: string;
  branchName: string;
  currency: string;
};

type PurchasesReportPayload = {
  pharmacy: { pharmacyName: string; branchName: string; currency: string };
  summary: {
    poCount: number;
    totalProcurementCost: number;
    totalPaid: number;
    outstandingPayables: number;
    orderedUnits: number;
    receivedUnits: number;
    fulfillmentRatePct: number;
    receivedCount: number;
    partialCount: number;
    orderedCount: number;
  };
  supplierBreakdown: Array<{
    supplierId: string;
    supplierName: string;
    poCount: number;
    totalCost: number;
    totalPaid: number;
    balanceDue: number;
    fulfillmentPct: number;
    sharePct: number;
  }>;
  topPurchasedMedicines: Array<{
    medicineId: string;
    name: string;
    sku: string;
    orderedQty: number;
    receivedQty: number;
    totalCost: number;
  }>;
  suppliers: Array<{ id: string; name: string }>;
  records: Array<{
    id: string;
    poNumber: string;
    date: string;
    supplierId: string;
    supplierName: string;
    itemCount: number;
    orderedUnits: number;
    receivedUnits: number;
    totalCost: number;
    paidAmount: number;
    balanceDue: number;
    deliveryStatus: "Ordered" | "Partial" | "Received";
    paymentStatus: "Paid" | "Pending" | "Partial";
  }>;
};

type ExpiryReportPayload = {
  pharmacy: { pharmacyName: string; branchName: string; currency: string; expiryAlertDays: number };
  summary: {
    expiryAlertDays: number;
    totalActiveBatches: number;
    flaggedBatchCount: number;
    expiredBatchCount: number;
    expiringSoonBatchCount: number;
    healthyBatchCount: number;
    expiredUnits: number;
    expiringSoonUnits: number;
    atRiskUnits: number;
    expiredCostValue: number;
    expiringCostValue: number;
    atRiskCostValue: number;
    atRiskRetailValue: number;
  };
  categoryBreakdown: Array<{ category: string; batchCount: number; units: number; costExposure: number }>;
  categories: string[];
  batches: Array<{
    id: string;
    medicineId: string;
    medicineName: string;
    sku: string;
    category: string;
    unit: string;
    batchNumber: string;
    quantity: number;
    expiryDate: string;
    daysRemaining: number;
    status: "expired" | "expiring" | "healthy";
    costValue: number;
    retailValue: number;
  }>;
};

type CustomersReportPayload = {
  pharmacy: { pharmacyName: string; branchName: string; currency: string };
  summary: {
    totalCustomers: number;
    activeBuyersCount: number;
    repeatBuyersCount: number;
    allergyFlaggedCount: number;
    registeredSpend: number;
    registeredOrdersCount: number;
    walkInSpend: number;
    walkInOrdersCount: number;
    outstandingReceivables: number;
    averageCustomerSpend: number;
  };
  records: Array<{
    id: string;
    name: string;
    phone: string;
    email: string;
    allergies: string;
    hasAllergies: boolean;
    orderCount: number;
    completedCount: number;
    partialCount: number;
    totalSpend: number;
    totalPaid: number;
    outstandingBalance: number;
    lastPurchaseDate: string | null;
    averageOrderValue: number;
  }>;
};

function downloadCsvLines(filename: string, lines: string[]) {
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsView({ kind }: { kind: ReportKind }) {
  const { db, currentUser, hydrated } = usePharma();

  const [salesReport, setSalesReport] = useState<SalesReportPayload | null>(null);
  const [inventoryReport, setInventoryReport] = useState<InventoryReportPayload | null>(null);
  const [financialReport, setFinancialReport] = useState<FinancialReportPayload | null>(null);
  const [purchasesReport, setPurchasesReport] = useState<PurchasesReportPayload | null>(null);
  const [expiryReport, setExpiryReport] = useState<ExpiryReportPayload | null>(null);
  const [customersReport, setCustomersReport] = useState<CustomersReportPayload | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Completed" | "Partial" | "Returned">("All");
  const [methodFilter, setMethodFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [categoryFilter, setCategoryFilter] = useState("All");
  const [invStatusFilter, setInvStatusFilter] = useState<
    "all" | "in-stock" | "low-stock" | "out-of-stock" | "expiring"
  >("all");
  const [invSortBy, setInvSortBy] = useState<
    "retail-desc" | "cost-desc" | "qty-asc" | "name-asc" | "turnover-desc"
  >("retail-desc");
  const [finTypeFilter, setFinTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [finStatusFilter, setFinStatusFilter] = useState<"all" | "Paid" | "Outstanding">("all");

  const [supplierFilter, setSupplierFilter] = useState("All");
  const [poDeliveryFilter, setPoDeliveryFilter] = useState<"All" | "Ordered" | "Partial" | "Received">("All");
  const [poPaymentFilter, setPoPaymentFilter] = useState<"All" | "Paid" | "Partial" | "Pending">("All");
  const [expiryStatusFilter, setExpiryStatusFilter] = useState<
    "all" | "all-flagged" | "expired" | "expiring" | "healthy"
  >("all-flagged");
  const [custSegmentFilter, setCustSegmentFilter] = useState<"all" | "repeat" | "credit-due" | "with-allergies">(
    "all"
  );
  const [custSortBy, setCustSortBy] = useState<
    "spend-desc" | "orders-desc" | "balance-desc" | "recent-desc" | "name-asc"
  >("spend-desc");

  const loadActiveReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
      if (kind === "sales") {
        const filters = { search, status: statusFilter, paymentMethod: methodFilter, dateFrom, dateTo };
        if (api) {
          const res = await api.reports.getSalesReport(filters);
          if (!res.ok) { setErrorMsg(res.error); return; }
          setSalesReport(res.data);
        } else {
          const res = await fetch(`/api/reports/sales?${new URLSearchParams(filters)}`, { cache: "no-store" });
          const json = await res.json();
          if (!json.ok) { setErrorMsg(json.error || "Failed to load sales report."); return; }
          setSalesReport(json.data);
        }
      } else if (kind === "inventory") {
        const filters = { search, category: categoryFilter, stockStatus: invStatusFilter, sortBy: invSortBy };
        if (api) {
          const res = await api.reports.getInventoryReport(filters);
          if (!res.ok) { setErrorMsg(res.error); return; }
          setInventoryReport(res.data);
        } else {
          const res = await fetch(`/api/reports/inventory?${new URLSearchParams(filters)}`, { cache: "no-store" });
          const json = await res.json();
          if (!json.ok) { setErrorMsg(json.error || "Failed to load inventory report."); return; }
          setInventoryReport(json.data);
        }
      } else if (kind === "financial") {
        const filters = {
          search,
          type: finTypeFilter,
          status: finStatusFilter,
          category: categoryFilter,
          paymentMethod: methodFilter,
          dateFrom,
          dateTo,
        };
        if (api) {
          const res = await api.reports.getFinancialReport(filters);
          if (!res.ok) { setErrorMsg(res.error); return; }
          setFinancialReport(res.data);
        } else {
          const res = await fetch(`/api/reports/financial?${new URLSearchParams(filters)}`, { cache: "no-store" });
          const json = await res.json();
          if (!json.ok) { setErrorMsg(json.error || "Failed to load financial report."); return; }
          setFinancialReport(json.data);
        }
      } else if (kind === "purchases") {
        const filters = {
          search,
          supplierId: supplierFilter,
          deliveryStatus: poDeliveryFilter,
          paymentStatus: poPaymentFilter,
          dateFrom,
          dateTo,
        };
        if (api) {
          const res = await api.reports.getPurchasesReport(filters);
          if (!res.ok) { setErrorMsg(res.error); return; }
          setPurchasesReport(res.data);
        } else {
          const res = await fetch(`/api/reports/purchases?${new URLSearchParams(filters)}`, { cache: "no-store" });
          const json = await res.json();
          if (!json.ok) { setErrorMsg(json.error || "Failed to load purchases report."); return; }
          setPurchasesReport(json.data);
        }
      } else if (kind === "expiry") {
        const filters = { search, status: expiryStatusFilter, category: categoryFilter };
        if (api) {
          const res = await api.reports.getExpiryReport(filters);
          if (!res.ok) { setErrorMsg(res.error); return; }
          setExpiryReport(res.data);
        } else {
          const res = await fetch(`/api/reports/expiry?${new URLSearchParams(filters)}`, { cache: "no-store" });
          const json = await res.json();
          if (!json.ok) { setErrorMsg(json.error || "Failed to load expiry report."); return; }
          setExpiryReport(json.data);
        }
      } else {
        const filters = { search, segment: custSegmentFilter, sortBy: custSortBy, dateFrom, dateTo };
        if (api) {
          const res = await api.reports.getCustomersReport(filters);
          if (!res.ok) { setErrorMsg(res.error); return; }
          setCustomersReport(res.data);
        } else {
          const res = await fetch(`/api/reports/customers?${new URLSearchParams(filters)}`, { cache: "no-store" });
          const json = await res.json();
          if (!json.ok) { setErrorMsg(json.error || "Failed to load customers report."); return; }
          setCustomersReport(json.data);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }, [
    kind,
    search,
    statusFilter,
    methodFilter,
    dateFrom,
    dateTo,
    categoryFilter,
    invStatusFilter,
    invSortBy,
    finTypeFilter,
    finStatusFilter,
    supplierFilter,
    poDeliveryFilter,
    poPaymentFilter,
    expiryStatusFilter,
    custSegmentFilter,
    custSortBy,
  ]);

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const t = setTimeout(() => {
      void loadActiveReport();
    }, 150);
    return () => clearTimeout(t);
  }, [hydrated, currentUser, loadActiveReport]);

  function applyPeriodPreset(preset: "all" | "today" | "7d" | "30d" | "month") {
    const now = new Date();
    const toIso = now.toISOString().slice(0, 10);
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    if (preset === "today") {
      setDateFrom(toIso);
      setDateTo(toIso);
      return;
    }
    if (preset === "month") {
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
        .toISOString()
        .slice(0, 10);
      setDateFrom(monthStart);
      setDateTo(toIso);
      return;
    }
    const days = preset === "7d" ? 6 : 29;
    setDateFrom(new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
    setDateTo(toIso);
  }

  const cur =
    (kind === "sales"
      ? salesReport?.pharmacy.currency
      : kind === "inventory"
        ? inventoryReport?.pharmacy.currency
        : kind === "financial"
          ? financialReport?.currency
          : kind === "purchases"
            ? purchasesReport?.pharmacy.currency
            : kind === "expiry"
              ? expiryReport?.pharmacy.currency
              : customersReport?.pharmacy.currency) ?? db.settings.currency;

  function exportCsv() {
    if (kind === "purchases" && purchasesReport) {
      const s = purchasesReport.summary;
      const lines: string[] = [
        `"Section","PO / Metric","Supplier","Ordered","Received","Total Cost","Paid","Balance","Status"`,
        `"Summary","Totals (${s.poCount} POs)","","${s.orderedUnits}","${s.receivedUnits}","${s.totalProcurementCost.toFixed(2)}","${s.totalPaid.toFixed(2)}","${s.outstandingPayables.toFixed(2)}","${s.fulfillmentRatePct}% fulfilled"`,
        ...purchasesReport.records.map(
          (r) =>
            `"PO","${r.poNumber}","${r.supplierName.replace(/"/g, '""')}","${r.orderedUnits}","${r.receivedUnits}","${r.totalCost.toFixed(2)}","${r.paidAmount.toFixed(2)}","${r.balanceDue.toFixed(2)}","${r.deliveryStatus} / ${r.paymentStatus}"`
        ),
      ];
      downloadCsvLines(`pharmacare-purchases-report-${dateFrom || "all"}-${dateTo || "present"}.csv`, lines);
      return;
    }

    if (kind === "expiry" && expiryReport) {
      const s = expiryReport.summary;
      const lines: string[] = [
        `"Section","Batch","Medicine","Category","Qty","Expiry Date","Days Remaining","Cost Exposure","Status"`,
        `"Summary","","Flagged ${s.flaggedBatchCount} batches","","${s.atRiskUnits}","","","${s.atRiskCostValue.toFixed(2)}","Expired ${s.expiredBatchCount} / Expiring ${s.expiringSoonBatchCount}"`,
        ...expiryReport.batches.map(
          (b) =>
            `"Batch","${b.batchNumber}","${b.medicineName.replace(/"/g, '""')}","${b.category}","${b.quantity}","${b.expiryDate}","${b.daysRemaining}","${b.costValue.toFixed(2)}","${b.status}"`
        ),
      ];
      downloadCsvLines(`pharmacare-expiry-report.csv`, lines);
      return;
    }

    if (kind === "customers" && customersReport) {
      const s = customersReport.summary;
      const lines: string[] = [
        `"Section","Name","Phone","Allergies","Orders","Total Spend","Total Paid","Outstanding","Last Purchase"`,
        `"Summary","${s.totalCustomers} registered (${s.repeatBuyersCount} repeat)","","${s.allergyFlaggedCount} flagged","${s.registeredOrdersCount}","${s.registeredSpend.toFixed(2)}","","${s.outstandingReceivables.toFixed(2)}","Walk-in ${s.walkInSpend.toFixed(2)}"`,
        ...customersReport.records.map(
          (c) =>
            `"Customer","${c.name.replace(/"/g, '""')}","${c.phone}","${c.allergies.replace(/"/g, '""')}","${c.orderCount}","${c.totalSpend.toFixed(2)}","${c.totalPaid.toFixed(2)}","${c.outstandingBalance.toFixed(2)}","${c.lastPurchaseDate ? c.lastPurchaseDate.slice(0, 10) : "—"}"`
        ),
      ];
      downloadCsvLines(`pharmacare-customers-report-${dateFrom || "all"}-${dateTo || "present"}.csv`, lines);
      return;
    }

    if (kind === "financial" && financialReport) {
      const s = financialReport.summary;
      const pl = financialReport.profitLoss;
      downloadCsvLines(`pharmacare-financial-report-${dateFrom || "all"}-${dateTo || "present"}.csv`, [
        `"Section","Date / Category","Description","Method","Status","Amount"`,
        `"Summary","","Total Ledger Inflows","","","${s.totalIncome.toFixed(2)}"`,
        `"Summary","","Total Ledger Outflows","","","${s.totalExpenses.toFixed(2)}"`,
        `"Summary","","Net Settled Cashflow","","","${financialReport.ratios.netSettledCashflow.toFixed(2)}"`,
        `"Summary","","Outstanding Balances","","","${s.outstandingTotal.toFixed(2)}"`,
        `"P&L","","Net Operating Revenue","","","${pl.totalOperatingRevenue.toFixed(2)}"`,
        `"P&L","","COGS","","","${pl.cogs.toFixed(2)}"`,
        `"P&L","","Gross Profit","","","${pl.grossProfit.toFixed(2)}"`,
        `"P&L","","Operating Expenses","","","${pl.totalOperatingExpenses.toFixed(2)}"`,
        `"P&L","","Net Operating Profit","","","${pl.netOperatingProfit.toFixed(2)}"`,
        ...financialReport.entries.map(
          (e) =>
            `"Entry","${e.date} · ${e.category.replace(/"/g, '""')}","${e.description.replace(/"/g, '""')}","${e.paymentMethod}","${e.status}","${e.type === "income" ? "" : "-"}${e.amount.toFixed(2)}"`
        ),
      ]);
      return;
    }

    if (kind === "inventory" && inventoryReport) {
      const s = inventoryReport.summary;
      downloadCsvLines(`pharmacare-inventory-report.csv`, [
        `"Section","SKU / Category","Name / Metric","Sellable","Expired","Cost Value","Retail Value","30d Sold","Status"`,
        `"Summary","","Total SKUs","","","","","","${s.totalSkus}"`,
        `"Summary","","Total Units On Hand","${s.sellableUnits}","${s.expiredUnits}","${s.totalCostValuation.toFixed(2)}","${s.totalRetailValuation.toFixed(2)}","${s.unitsSold30d}","Margin ${s.potentialMarginPct}%"`,
        ...inventoryReport.items.map(
          (item) =>
            `"Medicine","${item.sku}","${`${item.name} (${item.category})`.replace(/"/g, '""')}","${item.sellableStock}","${item.expiredStock}","${item.costValue.toFixed(2)}","${item.retailValue.toFixed(2)}","${item.unitsSold30d}","${item.stockStatus}"`
        ),
      ]);
      return;
    }

    if (kind === "sales" && salesReport) {
      const s = salesReport.summary;
      downloadCsvLines(`pharmacare-sales-report-${dateFrom || "all"}-${dateTo || "present"}.csv`, [
        `"Section","Field","Detail","Value"`,
        `"Summary","Receipts","","${s.receiptCount}"`,
        `"Summary","Net Sales Revenue","","${s.netSalesRevenue.toFixed(2)}"`,
        `"Summary","Total Collected","","${s.totalCollected.toFixed(2)}"`,
        `"Summary","Discounts","","${s.totalDiscounts.toFixed(2)}"`,
        `"Summary","Refunds","","${s.totalRefunded.toFixed(2)}"`,
        `"Summary","COGS","","${s.totalCogs.toFixed(2)}"`,
        `"Summary","Gross Profit","","${s.grossProfit.toFixed(2)}"`,
        `"Summary","Gross Margin %","","${s.grossMarginPct}%"`,
        `"Top Medicines","Name","Qty Sold","Revenue"`,
        ...salesReport.topMedicines.map(
          (m) => `"Top Medicine","${m.name.replace(/"/g, '""')}","${m.quantitySold}","${m.revenue.toFixed(2)}"`
        ),
        `"Receipts","Receipt No","Customer / Method / Status","Total"`,
        ...salesReport.records.map(
          (r) =>
            `"Receipt","${r.receiptNo}","${`${r.date.slice(0, 10)} · ${r.customerName} · ${r.paymentMethod} · ${r.status}`.replace(/"/g, '""')}","${r.total.toFixed(2)}"`
        ),
      ]);
    }
  }

  const maxDailyRevenue =
    salesReport && salesReport.dailySeries.length > 0
      ? Math.max(...salesReport.dailySeries.map((d) => d.revenue), 1)
      : 1;

  return (
    <div className="max-w-[1400px] mx-auto">
      <PageHeader
        icon={<BarChart3 className="h-5 w-5" />}
        title={`${kind.charAt(0).toUpperCase() + kind.slice(1)} Report`}
        description={
          kind === "sales"
            ? "Real-time SQLite sales performance, product margins, payment mix, and itemized receipts."
            : kind === "purchases"
              ? "SQLite supplier procurement spend, fulfillment rates, and unpaid supplier payables."
              : kind === "inventory"
                ? "SQLite stock valuation, FIFO cost vs retail margins, expiry exposure, and 30-day movement velocity."
                : kind === "expiry"
                  ? "Batch-level expiry tracking, cost exposure at risk, and FEFO stock prioritization from SQLite."
                  : kind === "financial"
                    ? "Consolidated SQLite cashflow, accrual profit & loss, payment channels, and financial ledger."
                    : "Registered patient spend, repeat visits, allergy safety flags, and credit balances from SQLite."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void loadActiveReport()} className={secondaryBtnClass}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button type="button" onClick={() => window.print()} className={secondaryBtnClass}>
              <Printer className="h-4 w-4" /> Print
            </button>
            <button type="button" onClick={exportCsv} className={secondaryBtnClass}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </div>
        }
      />

      <TabLinks
        activeHref={`/dashboard/reports/${kind}`}
        items={[
          { label: "Sales", href: "/dashboard/reports/sales" },
          { label: "Purchases", href: "/dashboard/reports/purchases" },
          { label: "Inventory", href: "/dashboard/reports/inventory" },
          { label: "Expiry", href: "/dashboard/reports/expiry" },
          { label: "Financial", href: "/dashboard/reports/financial" },
          { label: "Customers", href: "/dashboard/reports/customers" },
        ]}
      />

      {kind === "sales" ? (
        <div className="flex flex-col gap-6">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Net Sales Revenue"
              value={formatMoney(salesReport?.summary.netSalesRevenue ?? 0, cur)}
              sub={`${salesReport?.summary.receiptCount ?? 0} receipt(s) · Avg ${formatMoney(salesReport?.summary.averageOrderValue ?? 0, cur)}`}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Collected Receipts"
              value={formatMoney(salesReport?.summary.totalCollected ?? 0, cur)}
              sub={`Discounts ${formatMoney(salesReport?.summary.totalDiscounts ?? 0, cur)} · Refunds ${formatMoney(salesReport?.summary.totalRefunded ?? 0, cur)}`}
            />
            <StatCard
              icon={<BarChart3 className="h-5 w-5 text-teal-500" />}
              iconBg="bg-teal-50 dark:bg-teal-500/10"
              label="Estimated Gross Profit"
              value={formatMoney(salesReport?.summary.grossProfit ?? 0, cur)}
              sub={`COGS ${formatMoney(salesReport?.summary.totalCogs ?? 0, cur)} · ${salesReport?.summary.grossMarginPct ?? 0}% margin`}
              positive={(salesReport?.summary.grossProfit ?? 0) >= 0}
            />
            <StatCard
              icon={<Package className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Units Sold"
              value={String(salesReport?.summary.totalUnitsSold ?? 0)}
              sub={`${salesReport?.summary.completedCount ?? 0} completed · ${salesReport?.summary.partialCount ?? 0} partial · ${salesReport?.summary.returnedCount ?? 0} returned`}
            />
          </div>

          <div className={`${panelClass} p-4 flex flex-col gap-3`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    !dateFrom && !dateTo
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                  }`}
                >
                  All Time
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("today")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("7d")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("30d")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("month")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  This Month
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-gray-500 dark:text-slate-400">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
                <label className="text-xs text-gray-500 dark:text-slate-400">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search receipt, customer, cashier, or medicine..."
                className="lg:w-80"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "All" | "Completed" | "Partial" | "Returned")}
                  className={selectClass}
                >
                  <option value="All">All Statuses</option>
                  <option value="Completed">Completed</option>
                  <option value="Partial">Partial</option>
                  <option value="Returned">Returned</option>
                </select>
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="All">All Methods</option>
                  {(salesReport?.paymentMethods ?? []).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className={`${panelClass} p-5 lg:col-span-2`}>
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">
                Daily Revenue Trend (SQLite)
              </h2>
              {loading && !salesReport ? (
                <p className="text-xs text-gray-400 py-6 text-center">Loading sales trend from SQLite...</p>
              ) : (salesReport?.dailySeries.length ?? 0) === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">No sales match the selected period and filters.</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {salesReport!.dailySeries.slice(-14).map((day) => (
                    <div key={day.date} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <span className="col-span-3 sm:col-span-2 font-medium text-gray-600 dark:text-slate-300">
                        {day.label}
                      </span>
                      <div className="col-span-5 sm:col-span-6 h-2 rounded-full bg-gray-100 dark:bg-[#1e293b] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${Math.min(100, Math.max(4, (day.revenue / maxDailyRevenue) * 100))}%` }}
                        />
                      </div>
                      <span className="col-span-4 text-right font-semibold tabular-nums text-gray-900 dark:text-slate-100">
                        {formatMoney(day.revenue, cur)}{" "}
                        <span className="font-normal text-gray-400">({day.receipts})</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-6">
              <div className={`${panelClass} p-5`}>
                <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">Payment Channel Mix</h2>
                {(salesReport?.paymentBreakdown.length ?? 0) === 0 ? (
                  <p className="text-xs text-gray-400">No payment records in selection.</p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {salesReport!.paymentBreakdown.map((pm) => (
                      <div key={pm.method}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-gray-700 dark:text-slate-300">
                            {pm.method} ({pm.count})
                          </span>
                          <span className="font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                            {formatMoney(pm.total, cur)} ({pm.sharePct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 dark:bg-[#1e293b] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, Math.max(3, pm.sharePct))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={`${panelClass} p-5`}>
                <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">Cashier Performance</h2>
                {(salesReport?.cashierBreakdown.length ?? 0) === 0 ? (
                  <p className="text-xs text-gray-400">No staff sales in selection.</p>
                ) : (
                  <div className="flex flex-col gap-2.5 text-xs">
                    {salesReport!.cashierBreakdown.map((c) => (
                      <div
                        key={c.cashierName}
                        className="flex items-center justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-b-0"
                      >
                        <div>
                          <p className="font-semibold text-gray-800 dark:text-slate-200">{c.cashierName}</p>
                          <p className="text-[11px] text-gray-400">
                            {c.receiptCount} receipts · {c.unitsSold} units
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-bold text-gray-900 dark:text-slate-100">{formatMoney(c.totalBilled, cur)}</p>
                          <p className="text-[11px] text-gray-400">Avg {formatMoney(c.averageTicket, cur)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Top Selling Medicines ({salesReport?.topMedicines.length ?? 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Medicine</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5 text-right">Qty Sold</th>
                    <th className="p-3.5 text-right">Revenue</th>
                    <th className="p-3.5 text-right">COGS</th>
                    <th className="p-3.5 text-right">Gross Profit</th>
                    <th className="p-3.5 pr-5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {(salesReport?.topMedicines.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-gray-400">
                        No medicine line items match the active filters.
                      </td>
                    </tr>
                  ) : (
                    salesReport!.topMedicines.map((med) => (
                      <tr key={med.medicineId} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 font-semibold">
                          <Link
                            href={`/dashboard/medicines/${med.medicineId}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {med.name}
                          </Link>
                          <span className="block text-[11px] font-normal text-gray-400">{med.sku}</span>
                        </td>
                        <td className="p-3.5 text-gray-500 dark:text-slate-400">{med.category}</td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-gray-800 dark:text-slate-200">
                          {med.quantitySold}
                        </td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(med.revenue, cur)}
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-500">{formatMoney(med.cogs, cur)}</td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-emerald-600">
                          {formatMoney(med.profit, cur)}
                        </td>
                        <td className="p-3.5 pr-5 text-right tabular-nums text-gray-600 dark:text-slate-300">
                          {med.marginPct}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex items-center justify-between">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Sales Receipts Ledger ({salesReport?.records.length ?? 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Receipt</th>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5">Customer</th>
                    <th className="p-3.5">Cashier</th>
                    <th className="p-3.5">Method</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Units</th>
                    <th className="p-3.5 pr-5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {loading && !salesReport ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        Loading sales receipts from SQLite...
                      </td>
                    </tr>
                  ) : (salesReport?.records.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        No sales receipts match the active filters.
                      </td>
                    </tr>
                  ) : (
                    salesReport!.records.map((r) => (
                      <tr key={r.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 font-semibold">
                          <Link
                            href={`/dashboard/sales/${r.id}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {r.receiptNo}
                          </Link>
                        </td>
                        <td className="p-3.5 text-gray-500">{formatDateShort(r.date)}</td>
                        <td className="p-3.5 font-medium text-gray-800 dark:text-slate-200">{r.customerName}</td>
                        <td className="p-3.5 text-gray-500 dark:text-slate-400">{r.cashierName}</td>
                        <td className="p-3.5 text-gray-500 dark:text-slate-400">{r.paymentMethod}</td>
                        <td className="p-3.5">
                          <StatusBadge
                            label={r.status}
                            tone={r.status === "Completed" ? "success" : r.status === "Partial" ? "warning" : "danger"}
                          />
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-600 dark:text-slate-300">{r.unitsCount}</td>
                        <td className="p-3.5 pr-5 text-right font-bold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(r.total, cur)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : kind === "inventory" ? (
        <div className="flex flex-col gap-6">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={<Wallet className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Inventory Retail Value"
              value={formatMoney(inventoryReport?.summary.totalRetailValuation ?? 0, cur)}
              sub={`Cost ${formatMoney(inventoryReport?.summary.totalCostValuation ?? 0, cur)} · ${inventoryReport?.summary.potentialMarginPct ?? 0}% margin`}
            />
            <StatCard
              icon={<Package className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Total Units On Hand"
              value={String(inventoryReport?.summary.totalUnitsOnHand ?? 0)}
              sub={`${inventoryReport?.summary.sellableUnits ?? 0} sellable · ${inventoryReport?.summary.expiredUnits ?? 0} expired`}
            />
            <StatCard
              icon={<AlertCircle className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Stock & Expiry Alerts"
              value={String((inventoryReport?.summary.lowStockCount ?? 0) + (inventoryReport?.summary.outOfStockCount ?? 0))}
              sub={`${inventoryReport?.summary.lowStockCount ?? 0} low · ${inventoryReport?.summary.outOfStockCount ?? 0} out · ${inventoryReport?.summary.expiringSkuCount ?? 0} expiring`}
              positive={false}
            />
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-teal-500" />}
              iconBg="bg-teal-50 dark:bg-teal-500/10"
              label="30-Day Movement Velocity"
              value={`${inventoryReport?.summary.unitsSold30d ?? 0} units`}
              sub={`Potential profit ${formatMoney(inventoryReport?.summary.potentialProfit ?? 0, cur)}`}
            />
          </div>

          <div className={`${panelClass} p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search medicine, generic name, SKU, or category..."
              className="lg:w-80"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Categories</option>
                {(inventoryReport?.categories ?? []).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={invStatusFilter}
                onChange={(e) =>
                  setInvStatusFilter(
                    e.target.value as "all" | "in-stock" | "low-stock" | "out-of-stock" | "expiring"
                  )
                }
                className={selectClass}
              >
                <option value="all">All Stock States</option>
                <option value="in-stock">In Stock</option>
                <option value="low-stock">Low Stock</option>
                <option value="out-of-stock">Out of Stock</option>
                <option value="expiring">Expiring Soon</option>
              </select>
              <select
                value={invSortBy}
                onChange={(e) =>
                  setInvSortBy(
                    e.target.value as "retail-desc" | "cost-desc" | "qty-asc" | "name-asc" | "turnover-desc"
                  )
                }
                className={selectClass}
              >
                <option value="retail-desc">Sort: Highest Retail Value</option>
                <option value="cost-desc">Sort: Highest Cost Value</option>
                <option value="qty-asc">Sort: Lowest Stock First</option>
                <option value="turnover-desc">Sort: Fastest Moving (30d)</option>
                <option value="name-asc">Sort: Name A–Z</option>
              </select>
            </div>
          </div>

          {(inventoryReport?.categoryBreakdown.length ?? 0) > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {inventoryReport!.categoryBreakdown.map((cat) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === cat.category ? "All" : cat.category)}
                  className={`${panelClass} p-3.5 text-left transition cursor-pointer ${
                    categoryFilter === cat.category
                      ? "ring-2 ring-indigo-500 border-indigo-400/50"
                      : "hover:border-indigo-300/60 dark:hover:border-indigo-500/30"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-800 dark:text-slate-200 truncate">
                      {cat.category}
                    </span>
                    <span className="text-[11px] text-gray-400">{cat.skuCount} SKUs</span>
                  </div>
                  <p className="text-base font-bold tabular-nums text-gray-900 dark:text-slate-100">
                    {formatMoney(cat.retailValue, cur)}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-gray-500 dark:text-slate-400 tabular-nums">
                    <span>Cost {formatMoney(cat.costValue, cur)}</span>
                    <span>
                      {cat.totalUnits} units ({cat.sharePct}%)
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5 flex items-center justify-between">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Inventory Valuation & Velocity ({inventoryReport?.items.length ?? 0} SKUs)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Medicine</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5 text-right">Sellable</th>
                    <th className="p-3.5 text-right">Expired</th>
                    <th className="p-3.5 text-right">Cost Value</th>
                    <th className="p-3.5 text-right">Retail Value</th>
                    <th className="p-3.5 text-right">30d Sold</th>
                    <th className="p-3.5 pr-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {loading && !inventoryReport ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        Loading SQLite inventory valuation report...
                      </td>
                    </tr>
                  ) : (inventoryReport?.items.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        No inventory items match the active filters.
                      </td>
                    </tr>
                  ) : (
                    inventoryReport!.items.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 font-semibold">
                          <Link
                            href={`/dashboard/medicines/${item.id}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {item.name}
                          </Link>
                          <span className="block text-[11px] font-normal text-gray-400">
                            {item.sku} · {item.activeBatchCount} batch(es)
                            {item.nextExpiryDate ? ` · Next exp ${formatDateShort(item.nextExpiryDate)}` : ""}
                          </span>
                        </td>
                        <td className="p-3.5 text-gray-500 dark:text-slate-400">{item.category}</td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-gray-800 dark:text-slate-200">
                          {item.sellableStock} <span className="font-normal text-gray-400">{item.unit}</span>
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-red-500">
                          {item.expiredStock > 0 ? item.expiredStock : "—"}
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-600 dark:text-slate-300">
                          {formatMoney(item.costValue, cur)}
                        </td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(item.retailValue, cur)}
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-600 dark:text-slate-300">
                          {item.unitsSold30d}
                          {item.estimatedDaysCover !== null && (
                            <span className="block text-[10px] text-gray-400">{item.estimatedDaysCover}d cover</span>
                          )}
                        </td>
                        <td className="p-3.5 pr-5 text-right">
                          <StatusBadge
                            label={
                              item.stockStatus === "out-of-stock"
                                ? "Out of Stock"
                                : item.stockStatus === "low-stock"
                                  ? "Low Stock"
                                  : "In Stock"
                            }
                            tone={
                              item.stockStatus === "out-of-stock"
                                ? "danger"
                                : item.stockStatus === "low-stock"
                                  ? "warning"
                                  : "success"
                            }
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : kind === "financial" ? (
        <div className="flex flex-col gap-6">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Total Ledger Inflows"
              value={formatMoney(financialReport?.summary.totalIncome ?? 0, cur)}
              sub={`Collected ${formatMoney(financialReport?.summary.paidIncome ?? 0, cur)} (${financialReport?.ratios.collectionRatePct ?? 0}%)`}
            />
            <StatCard
              icon={<BarChart3 className="h-5 w-5 text-red-500" />}
              iconBg="bg-red-50 dark:bg-red-500/10"
              label="Total Ledger Outflows"
              value={formatMoney(financialReport?.summary.totalExpenses ?? 0, cur)}
              sub={`Paid ${formatMoney(financialReport?.summary.paidExpenses ?? 0, cur)} · Unpaid ${formatMoney(financialReport?.summary.outstandingTotal ?? 0, cur)}`}
              positive={false}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Accrual Net Profit"
              value={formatMoney(financialReport?.profitLoss.netOperatingProfit ?? 0, cur)}
              sub={`Gross profit ${formatMoney(financialReport?.profitLoss.grossProfit ?? 0, cur)} (${financialReport?.profitLoss.netMarginPct ?? 0}% net)`}
              positive={(financialReport?.profitLoss.netOperatingProfit ?? 0) >= 0}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-teal-500" />}
              iconBg="bg-teal-50 dark:bg-teal-500/10"
              label="Net Settled Cashflow"
              value={formatMoney(financialReport?.ratios.netSettledCashflow ?? 0, cur)}
              sub={`Payables ${formatMoney(financialReport?.summary.payableOutstanding ?? 0, cur)} · Receivables ${formatMoney(financialReport?.summary.receivableOutstanding ?? 0, cur)}`}
              positive={(financialReport?.ratios.netSettledCashflow ?? 0) >= 0}
            />
          </div>

          <div className={`${panelClass} p-4 flex flex-col gap-3`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    !dateFrom && !dateTo
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                  }`}
                >
                  All Time
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("today")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("7d")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("30d")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("month")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  This Month
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-gray-500 dark:text-slate-400">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
                <label className="text-xs text-gray-500 dark:text-slate-400">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search category, description, or method..."
                className="lg:w-72"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={finTypeFilter}
                  onChange={(e) => setFinTypeFilter(e.target.value as "all" | "income" | "expense")}
                  className={selectClass}
                >
                  <option value="all">All Types</option>
                  <option value="income">Income Only</option>
                  <option value="expense">Expenses Only</option>
                </select>
                {(financialReport?.categories.length ?? 0) > 0 && (
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className={selectClass}
                  >
                    <option value="All">All Categories</option>
                    {financialReport!.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={finStatusFilter}
                  onChange={(e) => setFinStatusFilter(e.target.value as "all" | "Paid" | "Outstanding")}
                  className={selectClass}
                >
                  <option value="all">All Statuses</option>
                  <option value="Paid">Paid</option>
                  <option value="Outstanding">Outstanding</option>
                </select>
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="All">All Methods</option>
                  {(financialReport?.filterPaymentMethods ?? []).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className={`${panelClass} p-5 lg:col-span-2`}>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                  Daily Cashflow Trend (SQLite)
                </h2>
                <Link
                  href="/dashboard/accounting/profit-loss"
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Full P&L Statement →
                </Link>
              </div>
              {loading && !financialReport ? (
                <p className="text-xs text-gray-400 py-6 text-center">Loading financial ledger from SQLite...</p>
              ) : (financialReport?.dailyCashflowSeries.length ?? 0) === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">No cashflow entries match the active filters.</p>
              ) : (
                <div className="flex flex-col gap-2.5 text-xs">
                  {financialReport!.dailyCashflowSeries.slice(-12).map((d) => (
                    <div
                      key={d.date}
                      className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-b-0"
                    >
                      <span className="font-medium text-gray-700 dark:text-slate-300 w-24">
                        {d.label} ({d.count})
                      </span>
                      <div className="flex items-center gap-4 tabular-nums">
                        <span className="text-emerald-600">+ {formatMoney(d.inflow, cur)}</span>
                        <span className="text-red-500">- {formatMoney(d.outflow, cur)}</span>
                        <span
                          className={`font-bold ${d.net >= 0 ? "text-gray-900 dark:text-slate-100" : "text-red-500"}`}
                        >
                          Net {formatMoney(d.net, cur)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-6">
              <div className={`${panelClass} p-5`}>
                <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">
                  Accrual P&L Highlights
                </h2>
                <div className="flex flex-col gap-2 text-xs">
                  <div className="flex justify-between py-1 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Net Sales Revenue</span>
                    <span className="font-semibold text-gray-900 dark:text-slate-100 tabular-nums">
                      {formatMoney(financialReport?.profitLoss.netSalesRevenue ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Cost of Goods Sold</span>
                    <span className="text-red-500 tabular-nums">
                      - {formatMoney(financialReport?.profitLoss.cogs ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Gross Profit</span>
                    <span className="font-semibold text-emerald-600 tabular-nums">
                      {formatMoney(financialReport?.profitLoss.grossProfit ?? 0, cur)} (
                      {financialReport?.profitLoss.grossMarginPct ?? 0}%)
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b-[0.5px] border-black/5 dark:border-white/5">
                    <span className="text-gray-500 dark:text-slate-400">Operating Expenses</span>
                    <span className="text-red-500 tabular-nums">
                      - {formatMoney(financialReport?.profitLoss.totalOperatingExpenses ?? 0, cur)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="font-semibold text-gray-800 dark:text-slate-200">Stock Purchases</span>
                    <span className="font-medium text-gray-700 dark:text-slate-300 tabular-nums">
                      {formatMoney(financialReport?.profitLoss.stockPurchasesTotal ?? 0, cur)}
                    </span>
                  </div>
                </div>
              </div>

              <div className={`${panelClass} p-5`}>
                <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">
                  Channel Cashflow Mix
                </h2>
                <div className="flex flex-col gap-2 text-xs">
                  {(financialReport?.paymentBreakdown ?? []).map((ch) => (
                    <div
                      key={ch.method}
                      className="flex items-center justify-between py-1 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-b-0"
                    >
                      <span className="font-medium text-gray-700 dark:text-slate-300">
                        {ch.method} ({ch.transactionCount})
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          ch.netSettled >= 0 ? "text-gray-900 dark:text-slate-100" : "text-red-500"
                        }`}
                      >
                        {formatMoney(ch.netSettled, cur)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Financial Ledger Entries ({financialReport?.entries.length ?? 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Date</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Description</th>
                    <th className="p-3.5">Method</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 pr-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {loading && !financialReport ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-gray-400">
                        Loading financial ledger from SQLite...
                      </td>
                    </tr>
                  ) : (financialReport?.entries.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-gray-400">
                        No financial ledger entries match the active filters.
                      </td>
                    </tr>
                  ) : (
                    financialReport!.entries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 text-gray-500">{formatDateShort(entry.date)}</td>
                        <td className="p-3.5 font-semibold text-gray-700 dark:text-slate-300">{entry.category}</td>
                        <td className="p-3.5 text-gray-600 dark:text-slate-400">
                          {entry.referenceId &&
                          (entry.category === "POS Sales" || entry.category === "Customer Receivable") ? (
                            <Link
                              href={`/dashboard/sales/${entry.referenceId}`}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                            >
                              {entry.description}
                            </Link>
                          ) : entry.referenceId &&
                            (entry.category === "Stock Purchases" || entry.category === "Supplier Payable") ? (
                            <Link
                              href={`/dashboard/purchases/${entry.referenceId}`}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                            >
                              {entry.description}
                            </Link>
                          ) : (
                            entry.description
                          )}
                        </td>
                        <td className="p-3.5 text-gray-500">{entry.paymentMethod}</td>
                        <td className="p-3.5">
                          <StatusBadge label={entry.status} tone={entry.status === "Paid" ? "success" : "warning"} />
                        </td>
                        <td
                          className={`p-3.5 pr-5 text-right font-bold tabular-nums ${
                            entry.type === "income" ? "text-emerald-600" : "text-red-500"
                          }`}
                        >
                          {entry.type === "income" ? "+" : "-"} {formatMoney(entry.amount, cur)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : kind === "purchases" ? (
        <div className="flex flex-col gap-6">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={<Wallet className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Total Procurement Spend"
              value={formatMoney(purchasesReport?.summary.totalProcurementCost ?? 0, cur)}
              sub={`${purchasesReport?.summary.poCount ?? 0} PO(s) · ${purchasesReport?.summary.receivedCount ?? 0} received`}
              positive={false}
            />
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Settled Supplier Payments"
              value={formatMoney(purchasesReport?.summary.totalPaid ?? 0, cur)}
              sub={`Payables balance ${formatMoney(purchasesReport?.summary.outstandingPayables ?? 0, cur)}`}
            />
            <StatCard
              icon={<Package className="h-5 w-5 text-teal-500" />}
              iconBg="bg-teal-50 dark:bg-teal-500/10"
              label="Stock Fulfillment Rate"
              value={`${purchasesReport?.summary.fulfillmentRatePct ?? 0}%`}
              sub={`${purchasesReport?.summary.receivedUnits ?? 0} / ${purchasesReport?.summary.orderedUnits ?? 0} units received`}
            />
            <StatCard
              icon={<AlertCircle className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Outstanding Payables"
              value={formatMoney(purchasesReport?.summary.outstandingPayables ?? 0, cur)}
              sub={`${purchasesReport?.summary.partialCount ?? 0} partial · ${purchasesReport?.summary.orderedCount ?? 0} ordered`}
              positive={false}
            />
          </div>

          <div className={`${panelClass} p-4 flex flex-col gap-3`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    !dateFrom && !dateTo
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                  }`}
                >
                  All Time
                </button>
                {(["today", "7d", "30d", "month"] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyPeriodPreset(preset)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                  >
                    {preset === "today" ? "Today" : preset === "7d" ? "Last 7 Days" : preset === "30d" ? "Last 30 Days" : "This Month"}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-gray-500 dark:text-slate-400">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
                <label className="text-xs text-gray-500 dark:text-slate-400">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search PO number, supplier, or medicine..."
                className="lg:w-80"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="All">All Suppliers</option>
                  {(purchasesReport?.suppliers ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={poDeliveryFilter}
                  onChange={(e) => setPoDeliveryFilter(e.target.value as "All" | "Ordered" | "Partial" | "Received")}
                  className={selectClass}
                >
                  <option value="All">All Delivery</option>
                  <option value="Ordered">Ordered</option>
                  <option value="Partial">Partial</option>
                  <option value="Received">Received</option>
                </select>
                <select
                  value={poPaymentFilter}
                  onChange={(e) => setPoPaymentFilter(e.target.value as "All" | "Paid" | "Partial" | "Pending")}
                  className={selectClass}
                >
                  <option value="All">All Payments</option>
                  <option value="Paid">Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className={`${panelClass} p-5`}>
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">Supplier Spend Share (SQLite)</h2>
              {(purchasesReport?.supplierBreakdown.length ?? 0) === 0 ? (
                <p className="text-xs text-gray-400">No supplier purchase orders match filters.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {purchasesReport!.supplierBreakdown.map((sup) => (
                    <div key={sup.supplierId}>
                      <div className="flex justify-between text-xs mb-1">
                        <Link
                          href={`/dashboard/suppliers/${sup.supplierId}`}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          {sup.supplierName} ({sup.poCount} POs)
                        </Link>
                        <span className="font-semibold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(sup.totalCost, cur)} ({sup.sharePct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-100 dark:bg-[#1e293b] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${Math.min(100, Math.max(3, sup.sharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${panelClass} p-5`}>
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm mb-3">Top Procured Medicines</h2>
              {(purchasesReport?.topPurchasedMedicines.length ?? 0) === 0 ? (
                <p className="text-xs text-gray-400">No procured medicine items match filters.</p>
              ) : (
                <div className="flex flex-col gap-2 text-xs">
                  {purchasesReport!.topPurchasedMedicines.slice(0, 8).map((m) => (
                    <div
                      key={m.medicineId}
                      className="flex items-center justify-between py-1.5 border-b-[0.5px] border-black/5 dark:border-white/5 last:border-b-0"
                    >
                      <div>
                        <Link
                          href={`/dashboard/medicines/${m.medicineId}`}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          {m.name}
                        </Link>
                        <p className="text-[11px] text-gray-400">
                          {m.receivedQty}/{m.orderedQty} units received
                        </p>
                      </div>
                      <span className="font-bold tabular-nums text-gray-900 dark:text-slate-100">
                        {formatMoney(m.totalCost, cur)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Purchase Orders Ledger ({purchasesReport?.records.length ?? 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">PO Number</th>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5">Supplier</th>
                    <th className="p-3.5 text-right">Units</th>
                    <th className="p-3.5">Delivery</th>
                    <th className="p-3.5">Payment</th>
                    <th className="p-3.5 text-right">Balance Due</th>
                    <th className="p-3.5 pr-5 text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {loading && !purchasesReport ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        Loading SQLite purchases report...
                      </td>
                    </tr>
                  ) : (purchasesReport?.records.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        No purchase orders match the active filters.
                      </td>
                    </tr>
                  ) : (
                    purchasesReport!.records.map((po) => (
                      <tr key={po.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 font-semibold">
                          <Link
                            href={`/dashboard/purchases/${po.id}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {po.poNumber}
                          </Link>
                        </td>
                        <td className="p-3.5 text-gray-500">{formatDateShort(po.date)}</td>
                        <td className="p-3.5">
                          <Link
                            href={`/dashboard/suppliers/${po.supplierId}`}
                            className="text-gray-800 dark:text-slate-200 hover:underline font-medium"
                          >
                            {po.supplierName}
                          </Link>
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-600 dark:text-slate-300">
                          {po.receivedUnits}/{po.orderedUnits}
                        </td>
                        <td className="p-3.5">
                          <StatusBadge
                            label={po.deliveryStatus}
                            tone={po.deliveryStatus === "Received" ? "success" : po.deliveryStatus === "Partial" ? "warning" : "neutral"}
                          />
                        </td>
                        <td className="p-3.5">
                          <StatusBadge
                            label={po.paymentStatus}
                            tone={po.paymentStatus === "Paid" ? "success" : po.paymentStatus === "Partial" ? "warning" : "danger"}
                          />
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-amber-600 font-medium">
                          {formatMoney(po.balanceDue, cur)}
                        </td>
                        <td className="p-3.5 pr-5 text-right font-bold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(po.totalCost, cur)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : kind === "expiry" ? (
        <div className="flex flex-col gap-6">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={<AlertCircle className="h-5 w-5 text-red-500" />}
              iconBg="bg-red-50 dark:bg-red-500/10"
              label="Expired Stock Cost"
              value={formatMoney(expiryReport?.summary.expiredCostValue ?? 0, cur)}
              sub={`${expiryReport?.summary.expiredBatchCount ?? 0} batch(es) · ${expiryReport?.summary.expiredUnits ?? 0} units`}
              positive={false}
            />
            <StatCard
              icon={<AlertCircle className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label={`Expiring Within ${expiryReport?.summary.expiryAlertDays ?? 45}d`}
              value={formatMoney(expiryReport?.summary.expiringCostValue ?? 0, cur)}
              sub={`${expiryReport?.summary.expiringSoonBatchCount ?? 0} batch(es) · ${expiryReport?.summary.expiringSoonUnits ?? 0} units`}
              positive={false}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Total At-Risk Retail Value"
              value={formatMoney(expiryReport?.summary.atRiskRetailValue ?? 0, cur)}
              sub={`Cost exposure ${formatMoney(expiryReport?.summary.atRiskCostValue ?? 0, cur)}`}
              positive={false}
            />
            <StatCard
              icon={<Package className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Healthy Active Batches"
              value={String(expiryReport?.summary.healthyBatchCount ?? 0)}
              sub={`Out of ${expiryReport?.summary.totalActiveBatches ?? 0} active batches`}
            />
          </div>

          <div className={`${panelClass} p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search medicine, SKU, batch number, or category..."
              className="lg:w-80"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={expiryStatusFilter}
                onChange={(e) =>
                  setExpiryStatusFilter(e.target.value as "all" | "all-flagged" | "expired" | "expiring" | "healthy")
                }
                className={selectClass}
              >
                <option value="all-flagged">Flagged (Expired + Expiring)</option>
                <option value="expired">Expired Only</option>
                <option value="expiring">Expiring Soon Only</option>
                <option value="healthy">Healthy Stock Only</option>
                <option value="all">All Active Batches</option>
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Categories</option>
                {(expiryReport?.categories ?? []).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Batch Expiry Schedule ({expiryReport?.batches.length ?? 0} batches)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Medicine</th>
                    <th className="p-3.5">Batch #</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Expiry Date</th>
                    <th className="p-3.5 text-right">Qty Left</th>
                    <th className="p-3.5 text-right">Cost Value</th>
                    <th className="p-3.5 text-right">Retail Value</th>
                    <th className="p-3.5 pr-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {loading && !expiryReport ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        Loading SQLite batch expiry schedule...
                      </td>
                    </tr>
                  ) : (expiryReport?.batches.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        No batches match the active filters.
                      </td>
                    </tr>
                  ) : (
                    expiryReport!.batches.map((b) => (
                      <tr key={b.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 font-semibold">
                          <Link
                            href={`/dashboard/medicines/${b.medicineId}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {b.medicineName}
                          </Link>
                          <span className="block text-[11px] font-normal text-gray-400">{b.sku}</span>
                        </td>
                        <td className="p-3.5 font-mono text-gray-700 dark:text-slate-300">{b.batchNumber}</td>
                        <td className="p-3.5 text-gray-500 dark:text-slate-400">{b.category}</td>
                        <td className="p-3.5 text-gray-600 dark:text-slate-300">
                          {formatDateShort(b.expiryDate)}{" "}
                          <span className="text-[11px] text-gray-400">
                            ({b.daysRemaining <= 0 ? `${Math.abs(b.daysRemaining)}d ago` : `${b.daysRemaining}d`})
                          </span>
                        </td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-gray-800 dark:text-slate-200">
                          {b.quantity} {b.unit}
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-600 dark:text-slate-300">
                          {formatMoney(b.costValue, cur)}
                        </td>
                        <td className="p-3.5 text-right font-semibold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(b.retailValue, cur)}
                        </td>
                        <td className="p-3.5 pr-5 text-right">
                          <StatusBadge
                            label={b.status === "expired" ? "Expired" : b.status === "expiring" ? "Expiring Soon" : "Healthy"}
                            tone={b.status === "expired" ? "danger" : b.status === "expiring" ? "warning" : "success"}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 p-4 flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
              <p className="text-sm font-medium text-red-700 dark:text-red-300">{errorMsg}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              icon={<TrendingUp className="h-5 w-5 text-indigo-500" />}
              iconBg="bg-indigo-50 dark:bg-indigo-500/10"
              label="Registered Customer Spend"
              value={formatMoney(customersReport?.summary.registeredSpend ?? 0, cur)}
              sub={`${customersReport?.summary.registeredOrdersCount ?? 0} order(s) · Avg ${formatMoney(customersReport?.summary.averageCustomerSpend ?? 0, cur)}`}
            />
            <StatCard
              icon={<Wallet className="h-5 w-5 text-emerald-500" />}
              iconBg="bg-emerald-50 dark:bg-emerald-500/10"
              label="Walk-in Sales Volume"
              value={formatMoney(customersReport?.summary.walkInSpend ?? 0, cur)}
              sub={`${customersReport?.summary.walkInOrdersCount ?? 0} walk-in receipt(s)`}
            />
            <StatCard
              icon={<BarChart3 className="h-5 w-5 text-teal-500" />}
              iconBg="bg-teal-50 dark:bg-teal-500/10"
              label="Registered Patients"
              value={String(customersReport?.summary.totalCustomers ?? 0)}
              sub={`${customersReport?.summary.repeatBuyersCount ?? 0} repeat buyers · ${customersReport?.summary.allergyFlaggedCount ?? 0} allergy flagged`}
            />
            <StatCard
              icon={<AlertCircle className="h-5 w-5 text-amber-500" />}
              iconBg="bg-amber-50 dark:bg-amber-500/10"
              label="Customer Receivables"
              value={formatMoney(customersReport?.summary.outstandingReceivables ?? 0, cur)}
              sub={`${customersReport?.summary.activeBuyersCount ?? 0} active patient accounts`}
              positive={false}
            />
          </div>

          <div className={`${panelClass} p-4 flex flex-col gap-3`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPeriodPreset("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    !dateFrom && !dateTo
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300"
                  }`}
                >
                  All Time
                </button>
                {(["today", "7d", "30d", "month"] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyPeriodPreset(preset)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 dark:bg-[#1e293b] text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                  >
                    {preset === "today" ? "Today" : preset === "7d" ? "Last 7 Days" : preset === "30d" ? "Last 30 Days" : "This Month"}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-gray-500 dark:text-slate-400">From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
                <label className="text-xs text-gray-500 dark:text-slate-400">To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className={inputClass}
                  style={{ width: "auto" }}
                />
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t-[0.5px] border-black/5 dark:border-white/5">
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search customer name, phone, email, or allergy..."
                className="lg:w-80"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={custSegmentFilter}
                  onChange={(e) =>
                    setCustSegmentFilter(e.target.value as "all" | "repeat" | "credit-due" | "with-allergies")
                  }
                  className={selectClass}
                >
                  <option value="all">All Segments</option>
                  <option value="repeat">Repeat Buyers (2+ orders)</option>
                  <option value="credit-due">With Balance Due</option>
                  <option value="with-allergies">Allergy Flagged</option>
                </select>
                <select
                  value={custSortBy}
                  onChange={(e) =>
                    setCustSortBy(
                      e.target.value as "spend-desc" | "orders-desc" | "balance-desc" | "recent-desc" | "name-asc"
                    )
                  }
                  className={selectClass}
                >
                  <option value="spend-desc">Sort: Highest Spend</option>
                  <option value="orders-desc">Sort: Most Orders</option>
                  <option value="balance-desc">Sort: Highest Balance Due</option>
                  <option value="recent-desc">Sort: Most Recent Purchase</option>
                  <option value="name-asc">Sort: Name A–Z</option>
                </select>
              </div>
            </div>
          </div>

          <div className={`${panelClass} overflow-hidden`}>
            <div className="p-4 border-b-[0.5px] border-black/5 dark:border-white/5">
              <h2 className="font-bold text-gray-900 dark:text-slate-100 text-sm">
                Customer Value & Activity ({customersReport?.records.length ?? 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b-[0.5px] border-black/5 dark:border-white/5 bg-gray-50/50 dark:bg-[#0b1120] text-xs font-semibold text-gray-500 dark:text-slate-400">
                    <th className="p-3.5 pl-5">Customer</th>
                    <th className="p-3.5">Phone</th>
                    <th className="p-3.5">Allergies</th>
                    <th className="p-3.5 text-right">Orders</th>
                    <th className="p-3.5">Last Visit</th>
                    <th className="p-3.5 text-right">Balance Due</th>
                    <th className="p-3.5 pr-5 text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 dark:divide-white/5 text-xs">
                  {loading && !customersReport ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-gray-400">
                        Loading SQLite customer analytics...
                      </td>
                    </tr>
                  ) : (customersReport?.records.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-gray-400">
                        No customers match the active filters.
                      </td>
                    </tr>
                  ) : (
                    customersReport!.records.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50/60 dark:hover:bg-[#151b2b]/60">
                        <td className="p-3.5 pl-5 font-semibold">
                          <Link
                            href={`/dashboard/customers/${c.id}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {c.name}
                          </Link>
                          {c.email && <span className="block text-[11px] font-normal text-gray-400">{c.email}</span>}
                        </td>
                        <td className="p-3.5 text-gray-600 dark:text-slate-300">{c.phone}</td>
                        <td className="p-3.5">
                          <StatusBadge label={c.allergies} tone={c.hasAllergies ? "warning" : "neutral"} />
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-gray-700 dark:text-slate-300">
                          {c.orderCount}
                        </td>
                        <td className="p-3.5 text-gray-500">
                          {c.lastPurchaseDate ? formatDateShort(c.lastPurchaseDate) : "—"}
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-amber-600 font-medium">
                          {c.outstandingBalance > 0 ? formatMoney(c.outstandingBalance, cur) : "—"}
                        </td>
                        <td className="p-3.5 pr-5 text-right font-bold tabular-nums text-gray-900 dark:text-slate-100">
                          {formatMoney(c.totalSpend, cur)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
