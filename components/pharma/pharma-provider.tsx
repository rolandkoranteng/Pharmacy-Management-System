"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { initialPharmaData } from "@/lib/pharma-data";
import type {
  AccountingEntry,
  Customer,
  MasterDataItem,
  Medicine,
  PharmaDatabase,
  PharmaSettings,
  Prescription,
  Purchase,
  Sale,
  SaleReturn,
  Supplier,
} from "@/lib/pharma-types";
import type { DesktopUser } from "@/types/pharma-api";
import { authClient } from "@/lib/auth-client";

const STORAGE_KEY = "pharmacare.db.v1";

export type ExpiryStatus = "expired" | "expiring" | "healthy";

export type StockWatchSummary = {
  lowStockCount: number;
  outOfStockCount: number;
  expiryAlertCount: number;
  expiredCount: number;
  expiringSoonCount: number;
  synced: boolean;
};

const INITIAL_STOCK_WATCH: StockWatchSummary = {
  lowStockCount: 0,
  outOfStockCount: 0,
  expiryAlertCount: 0,
  expiredCount: 0,
  expiringSoonCount: 0,
  synced: false,
};

function buildStockWatchFromDashboard(dashData: any): StockWatchSummary {
  const lowItems = Array.isArray(dashData?.lowStockItems) ? dashData.lowStockItems : [];
  const expiryItems = Array.isArray(dashData?.expiryAlerts) ? dashData.expiryAlerts : [];
  const lowStockCount =
    typeof dashData?.kpis?.lowStockCount === "number" ? dashData.kpis.lowStockCount : lowItems.length;
  const expiryAlertCount =
    typeof dashData?.kpis?.expiryAlertCount === "number" ? dashData.kpis.expiryAlertCount : expiryItems.length;
  return {
    lowStockCount,
    outOfStockCount: lowItems.filter((item: any) => Number(item?.currentStock ?? 0) <= 0).length,
    expiryAlertCount,
    expiredCount: expiryItems.filter((item: any) => item?.status === "expired").length,
    expiringSoonCount: expiryItems.filter((item: any) => item?.status === "expiring").length,
    synced: true,
  };
}

function mapDashboardNotifications(dashData: any) {
  if (!dashData) return [];
  return [
    ...(dashData.expiryAlerts ?? []).map((b: any) => ({
      id: `exp-${b.id}`,
      type: "expiry" as const,
      title: `${b.status === "expired" ? "Expired" : "Expiring Soon"}: ${b.medicineName}`,
      message: `Batch ${b.batchNumber} (${b.quantity} units) — Exp ${b.expiryDate}`,
      date: b.expiryDate,
      read: false,
      href: "/dashboard/inventory/expired",
    })),
    ...(dashData.lowStockItems ?? []).map((m: any) => ({
      id: `low-${m.id}`,
      type: "low-stock" as const,
      title: `Low Stock: ${m.name}`,
      message: `${m.currentStock} ${m.unit} remaining (reorder at ${m.reorderLevel})`,
      date: new Date().toISOString().slice(0, 10),
      read: false,
      href: "/dashboard/inventory/low-stock",
    })),
  ];
}

export function getExpiryStatus(expiryDate: string, thresholdDays = 45): ExpiryStatus {
  const now = new Date();
  const exp = new Date(expiryDate + "T00:00:00Z");
  const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "expired";
  if (diffDays <= thresholdDays) return "expiring";
  return "healthy";
}

type MasterKind = "categories" | "dosageForms" | "units" | "paymentMethods";

function unwrap<T>(res: { ok: true; data: T } | { ok: false; code: string; error: string }): T {
  if (!res.ok) {
    throw new Error(res.error || res.code);
  }
  return res.data;
}

type PharmaContextValue = {
  db: PharmaDatabase;
  stockWatch: StockWatchSummary;
  hydrated: boolean;
  isDesktop: boolean;
  currentUser: DesktopUser | null;
  refreshFromBackend: () => Promise<void>;
  refreshStockWatch: () => Promise<void>;
  logout: () => Promise<void>;
  getMedicineStock: (medicineId: string) => number;
  getMedicineBatches: (medicineId: string) => PharmaDatabase["batches"];
  createSale: (payload: {
    idempotencyKey?: string;
    customerId: string;
    customerName: string;
    items: { medicineId: string; quantity: number }[];
    discount: number;
    paymentMethod: string;
    amountPaid: number;
    prescriptionId?: string;
  }) => Promise<Sale>;
  createReturn: (payload: {
    saleId: string;
    items: { medicineId: string; medicineName: string; quantity: number; refundAmount: number }[];
    reason: string;
    restock: boolean;
  }) => Promise<SaleReturn | null>;
  addMedicine: (
    med: Omit<Medicine, "id">,
    initialBatch?: { batchNumber: string; quantity: number; expiryDate: string; supplierId: string }
  ) => Promise<Medicine>;
  updateMedicine: (id: string, patch: Partial<Medicine>) => Promise<void>;
  adjustStock: (payload: {
    medicineId: string;
    batchId: string;
    delta: number;
    reason: string;
  }) => Promise<void>;
  createPurchase: (payload: {
    supplierId: string;
    items: { medicineId: string; orderedQty: number; unitCost: number }[];
    paidAmount: number;
  }) => Promise<Purchase>;
  receivePurchase: (
    purchaseId: string,
    receivedItems: { medicineId: string; qty: number; batchNumber: string; expiryDate: string }[]
  ) => Promise<void>;
  addCustomer: (customer: Omit<Customer, "id" | "joinedDate">) => Promise<Customer>;
  addSupplier: (supplier: Omit<Supplier, "id">) => Promise<Supplier>;
  createPrescription: (rx: Omit<Prescription, "id" | "rxNumber" | "status">) => Promise<Prescription>;
  dispensePrescription: (prescriptionId: string, paymentMethod: string) => Promise<Sale | null>;
  addAccountingEntry: (entry: Omit<AccountingEntry, "id">) => Promise<void>;
  settleAccountingEntry: (entryId: string) => Promise<void>;
  addMasterItem: (kind: MasterKind, item: Omit<MasterDataItem, "id">) => Promise<void>;
  toggleMasterItem: (kind: MasterKind, id: string) => Promise<void>;
  deleteMasterItem: (kind: MasterKind, id: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateSettings: (patch: Partial<PharmaSettings>) => Promise<void>;
  importDatabase: (next: PharmaDatabase) => void;
  resetDatabase: () => void;
};

const PharmaContext = createContext<PharmaContextValue | null>(null);

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

export function PharmaProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<PharmaDatabase>(initialPharmaData);
  const [stockWatch, setStockWatch] = useState<StockWatchSummary>(INITIAL_STOCK_WATCH);
  const [hydrated, setHydrated] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [currentUser, setCurrentUser] = useState<DesktopUser | null>(null);

  const refreshFromBackend = useCallback(async () => {
    const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
    if (!api) {
      const meRes = await authClient.getCurrentUser();
      const me = meRes.ok ? meRes.data : null;
      setCurrentUser(me);
      if (me) {
        let dashData: any = null;
        let medCatalogData: any = null;
        let batchesData: any = null;
        let purchasesData: any = null;
        let customersData: any = null;
        let suppliersData: any = null;
        let prescriptionsData: any = null;
        let masterOptionsData: any[] | null = null;
        let notificationsData: any = null;
        let settingsData: any = null;
        try {
          const [dashRes, medRes, batchRes, purRes, cusRes, supRes, rxRes, optRes, notifRes, setRes] =
            await Promise.all([
              fetch("/api/dashboard?days=7", { cache: "no-store" }),
              fetch("/api/medicines?pageSize=100", { cache: "no-store" }),
              fetch("/api/inventory/batches?pageSize=100", { cache: "no-store" }),
              fetch("/api/purchases?pageSize=100", { cache: "no-store" }),
              fetch("/api/customers?pageSize=100", { cache: "no-store" }),
              fetch("/api/suppliers", { cache: "no-store" }),
              fetch("/api/prescriptions?pageSize=100", { cache: "no-store" }),
              fetch("/api/medicines/master-options", { cache: "no-store" }),
              fetch("/api/notifications", { cache: "no-store" }),
              fetch("/api/settings", { cache: "no-store" }),
            ]);
          const [dashJson, medJson, batchJson, purJson, cusJson, supJson, rxJson, optJson, notifJson, setJson] =
            await Promise.all([
              dashRes.json(),
              medRes.json(),
              batchRes.json(),
              purRes.json(),
              cusRes.json(),
              supRes.json(),
              rxRes.json(),
              optRes.json(),
              notifRes.json(),
              setRes.json(),
            ]);
          if (dashJson?.ok) dashData = dashJson.data;
          if (medJson?.ok) medCatalogData = medJson.data;
          if (batchJson?.ok) batchesData = batchJson.data;
          if (purJson?.ok) purchasesData = purJson.data;
          if (cusJson?.ok) customersData = cusJson.data;
          if (supJson?.ok) suppliersData = supJson.data;
          if (rxJson?.ok) prescriptionsData = rxJson.data;
          if (optJson?.ok && Array.isArray(optJson.data)) masterOptionsData = optJson.data;
          if (notifJson?.ok) notificationsData = notifJson.data;
          if (setJson?.ok) settingsData = setJson.data;
        } catch {
          // Ignore transient fetch errors
        }

        if (dashData) {
          setStockWatch(buildStockWatchFromDashboard(dashData));
        }

        setDb((prev) => ({
          ...prev,
          ...(medCatalogData
            ? {
                medicines: medCatalogData.medicines,
                categories: medCatalogData.categories,
              }
            : {}),
          ...(Array.isArray(batchesData?.batches)
            ? {
                batches: batchesData.batches.map((b: any) => ({
                  id: b.id,
                  medicineId: b.medicineId,
                  batchNumber: b.batchNumber,
                  quantity: b.quantity,
                  expiryDate: b.expiryDate,
                  costPrice: b.costPrice,
                  receivedDate: b.receivedDate,
                  supplierId: b.supplierId ?? "",
                })),
              }
            : {}),
          ...(masterOptionsData
            ? {
                dosageForms: masterOptionsData
                  .filter((o) => o.kind === "dosageForm")
                  .map((o) => ({ id: o.id, name: o.name, description: o.description, active: o.active })),
                units: masterOptionsData
                  .filter((o) => o.kind === "unit")
                  .map((o) => ({ id: o.id, name: o.name, description: o.description, active: o.active })),
                paymentMethods: masterOptionsData
                  .filter((o) => o.kind === "paymentMethod")
                  .map((o) => ({ id: o.id, name: o.name, description: o.description, active: o.active })),
              }
            : {}),
          ...(purchasesData
            ? {
                purchases: purchasesData.purchases,
              }
            : {}),
          ...(customersData
            ? {
                customers: customersData.customers,
              }
            : {}),
          ...(suppliersData
            ? {
                suppliers: suppliersData.suppliers,
              }
            : {}),
          ...(prescriptionsData
            ? {
                prescriptions: prescriptionsData.prescriptions,
              }
            : {}),
          ...(notificationsData?.items
            ? {
                notifications: notificationsData.items,
              }
            : dashData
              ? {
                  notifications: mapDashboardNotifications(dashData),
                }
              : {}),
          settings: {
            ...prev.settings,
            ...(dashData?.pharmacy
              ? {
                  pharmacyName: dashData.pharmacy.pharmacyName,
                  branchName: dashData.pharmacy.branchName,
                  currency: dashData.pharmacy.currency,
                  expiryAlertDays: dashData.pharmacy.expiryAlertDays,
                }
              : {}),
            ...(settingsData
              ? {
                  pharmacyName: settingsData.pharmacyName,
                  branchName: settingsData.branchName,
                  licenseNumber: settingsData.licenseNumber,
                  phone: settingsData.phone,
                  email: settingsData.email,
                  address: settingsData.address,
                  currency: settingsData.currency,
                  taxRate: settingsData.taxRate,
                  receiptHeader: settingsData.receiptHeader,
                  receiptFooter: settingsData.receiptFooter,
                  showPharmacistOnReceipt: settingsData.showPharmacistOnReceipt,
                  expiryAlertDays: settingsData.expiryAlertDays,
                  autoBackupEnabled: settingsData.autoBackupEnabled,
                  autoBackupIntervalMinutes: settingsData.autoBackupIntervalMinutes,
                  backupDirectory: settingsData.backupDirectory,
                  ownerEmail: settingsData.ownerEmail ?? prev.settings.ownerEmail,
                  ownerPhone: settingsData.ownerPhone ?? prev.settings.ownerPhone,
                  allowPartialPayments: settingsData.allowPartialPayments ?? prev.settings.allowPartialPayments,
                  notifyLowStock: settingsData.notifyLowStock ?? prev.settings.notifyLowStock,
                  notifyExpiry: settingsData.notifyExpiry ?? prev.settings.notifyExpiry,
                  sessionTimeoutMinutes: settingsData.sessionTimeoutMinutes ?? prev.settings.sessionTimeoutMinutes,
                }
              : {}),
            ownerName: me.fullName,
            ownerRole: me.role,
          },
        }));
      }
      return;
    }

    const userRes = await api.auth.getCurrentUser();
    const user = userRes.ok ? userRes.data : null;
    setCurrentUser(user);
    if (!user) return;

    const [
      medicinesRes,
      categoriesRes,
      masterRes,
      batchesRes,
      movementsRes,
      salesRes,
      returnsRes,
      purchasesRes,
      suppliersRes,
      customersRes,
      prescriptionsRes,
      ledgerRes,
      auditRes,
      settingsRes,
      notificationsRes,
      dashboardRes,
    ] = await Promise.all([
      api.medicines.getAll(),
      api.medicines.getCategories(),
      api.medicines.getMasterOptions(),
      api.inventory.getBatches(),
      api.inventory.getMovements(),
      api.sales.getAll(),
      api.sales.getReturns(),
      api.purchases.getAll(),
      api.suppliers.getAll(),
      api.customers.getAll(),
      api.prescriptions.getAll(),
      api.accounting.getLedger(),
      api.reports.getAuditLogs(),
      api.settings.get(),
      api.notifications.getAll(),
      api.reports.getDashboardOverview(7),
    ]);

    const medicines = unwrap(medicinesRes);
    const categories = unwrap(categoriesRes);
    const masterOpts = unwrap(masterRes);
    const batches = unwrap(batchesRes);
    const movements = unwrap(movementsRes);
    const sales = unwrap(salesRes);
    const returns = unwrap(returnsRes);
    const purchases = unwrap(purchasesRes);
    const suppliers = unwrap(suppliersRes);
    const customers = unwrap(customersRes);
    const prescriptions = unwrap(prescriptionsRes);
    const accounting = unwrap(ledgerRes);
    const activityLogs = unwrap(auditRes);
    const settingsRow = unwrap(settingsRes);
    const notificationsPayload = unwrap(notificationsRes);
    const dashboardOverview = dashboardRes?.ok ? dashboardRes.data : null;

    if (dashboardOverview) {
      setStockWatch(buildStockWatchFromDashboard(dashboardOverview));
    } else {
      const expiryThreshold = settingsRow.expiryAlertDays ?? 45;
      const stockByMed = new Map<string, number>();
      for (const b of batches) {
        stockByMed.set(b.medicineId, (stockByMed.get(b.medicineId) ?? 0) + Math.max(0, b.quantity));
      }
      const lowMeds = medicines.filter((m: any) => (stockByMed.get(m.id) ?? 0) <= m.reorderLevel);
      const flaggedBatches = batches.filter(
        (b: any) => b.quantity > 0 && getExpiryStatus(b.expiryDate, expiryThreshold) !== "healthy"
      );
      setStockWatch({
        lowStockCount: lowMeds.length,
        outOfStockCount: lowMeds.filter((m: any) => (stockByMed.get(m.id) ?? 0) <= 0).length,
        expiryAlertCount: flaggedBatches.length,
        expiredCount: flaggedBatches.filter(
          (b: any) => getExpiryStatus(b.expiryDate, expiryThreshold) === "expired"
        ).length,
        expiringSoonCount: flaggedBatches.filter(
          (b: any) => getExpiryStatus(b.expiryDate, expiryThreshold) === "expiring"
        ).length,
        synced: true,
      });
    }

    const generatedNotifications = notificationsPayload?.items ?? [];

    setDb((prev) => ({
      ...prev,
      medicines,
      batches,
      movements,
      sales,
      returns,
      purchases,
      suppliers,
      customers,
      prescriptions,
      accounting,
      categories,
      dosageForms: masterOpts.filter((o: any) => o.kind === "dosageForm"),
      units: masterOpts.filter((o: any) => o.kind === "unit"),
      paymentMethods: masterOpts.filter((o: any) => o.kind === "paymentMethod"),
      notifications: generatedNotifications,
      activityLogs,
      settings: {
        ...prev.settings,
        pharmacyName: settingsRow.pharmacyName,
        branchName: settingsRow.branchName,
        licenseNumber: settingsRow.licenseNumber,
        phone: settingsRow.phone,
        email: settingsRow.email,
        address: settingsRow.address,
        currency: settingsRow.currency,
        taxRate: settingsRow.taxRate,
        ownerName: user.fullName,
        ownerRole: user.role,
        receiptHeader: settingsRow.receiptHeader,
        receiptFooter: settingsRow.receiptFooter,
        showPharmacistOnReceipt: settingsRow.showPharmacistOnReceipt,
        expiryAlertDays: settingsRow.expiryAlertDays,
        autoBackupEnabled: settingsRow.autoBackupEnabled ?? prev.settings.autoBackupEnabled,
        autoBackupIntervalMinutes: settingsRow.autoBackupIntervalMinutes ?? prev.settings.autoBackupIntervalMinutes,
        backupDirectory: settingsRow.backupDirectory ?? prev.settings.backupDirectory,
        ownerEmail: settingsRow.ownerEmail ?? prev.settings.ownerEmail,
        ownerPhone: settingsRow.ownerPhone ?? prev.settings.ownerPhone,
        allowPartialPayments: settingsRow.allowPartialPayments ?? prev.settings.allowPartialPayments,
        notifyLowStock: settingsRow.notifyLowStock ?? prev.settings.notifyLowStock,
        notifyExpiry: settingsRow.notifyExpiry ?? prev.settings.notifyExpiry,
        sessionTimeoutMinutes: settingsRow.sessionTimeoutMinutes ?? prev.settings.sessionTimeoutMinutes,
      },
    }));
  }, []);

  const refreshStockWatch = useCallback(async () => {
    const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
    try {
      let dashData: any = null;
      let notificationsData: any = null;
      let settingsData: any = null;

      if (api) {
        const [dashRes, notifRes, setRes] = await Promise.all([
          api.reports.getDashboardOverview(7),
          api.notifications.getAll(),
          api.settings.get(),
        ]);
        if (dashRes.ok) dashData = dashRes.data;
        if (notifRes.ok) notificationsData = notifRes.data;
        if (setRes.ok) settingsData = setRes.data;
      } else {
        const [dashRes, notifRes, setRes] = await Promise.all([
          fetch("/api/dashboard?days=7", { cache: "no-store" }),
          fetch("/api/notifications", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
        ]);
        const [dashJson, notifJson, setJson] = await Promise.all([
          dashRes.json(),
          notifRes.json(),
          setRes.json(),
        ]);
        if (dashJson?.ok) dashData = dashJson.data;
        if (notifJson?.ok) notificationsData = notifJson.data;
        if (setJson?.ok) settingsData = setJson.data;
      }

      if (dashData) {
        setStockWatch(buildStockWatchFromDashboard(dashData));
      }

      setDb((prev) => ({
        ...prev,
        ...(notificationsData?.items
          ? { notifications: notificationsData.items }
          : dashData
            ? { notifications: mapDashboardNotifications(dashData) }
            : {}),
        settings: {
          ...prev.settings,
          ...(dashData?.pharmacy
            ? { expiryAlertDays: dashData.pharmacy.expiryAlertDays }
            : {}),
          ...(settingsData
            ? {
                expiryAlertDays: settingsData.expiryAlertDays ?? prev.settings.expiryAlertDays,
                notifyLowStock: settingsData.notifyLowStock ?? prev.settings.notifyLowStock,
                notifyExpiry: settingsData.notifyExpiry ?? prev.settings.notifyExpiry,
              }
            : {}),
        },
      }));
    } catch {
      // Ignore transient watch refresh errors
    }
  }, []);

  useEffect(() => {
    const api = typeof window !== "undefined" ? window.pharmaAPI : undefined;
    if (api) {
      setIsDesktop(true);
      refreshFromBackend()
        .catch(() => {})
        .finally(() => setHydrated(true));
      return;
    }

    (async () => {
      await refreshFromBackend().catch(() => {});
      setHydrated(true);
    })();
  }, [refreshFromBackend]);

  const persist = (updater: (prev: PharmaDatabase) => PharmaDatabase) => {
    setDb((prev) => {
      const next = updater(prev);
      if (typeof window !== "undefined" && !window.pharmaAPI) {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
      }
      return next;
    });
  };

  const value = useMemo<PharmaContextValue>(() => {
    const getMedicineBatches = (medicineId: string) =>
      db.batches
        .filter((b) => b.medicineId === medicineId)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    const getMedicineStock = (medicineId: string) =>
      db.batches
        .filter((b) => b.medicineId === medicineId)
        .reduce((sum, b) => sum + Math.max(0, b.quantity), 0);

    const createSale: PharmaContextValue["createSale"] = async (payload) => {
      if (window.pharmaAPI) {
        const created = unwrap(await window.pharmaAPI.sales.create(payload));
        await refreshFromBackend();
        return created;
      }

      const nowIso = new Date().toISOString();
      const receiptNo = `RCP-2026-${String(143 + db.sales.length).padStart(4, "0")}`;
      const saleId = makeId("sal");
      let subtotal = 0;

      const nextBatches = [...db.batches];
      const newMovements: PharmaDatabase["movements"] = [];
      const saleItems: Sale["items"] = [];

      for (const item of payload.items) {
        const med = db.medicines.find((m) => m.id === item.medicineId);
        if (!med) continue;
        let remaining = item.quantity;
        let chosenBatchId = "";
        const medBatches = nextBatches
          .filter((b) => b.medicineId === item.medicineId && b.quantity > 0)
          .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

        for (const batch of medBatches) {
          if (remaining <= 0) break;
          if (!chosenBatchId) chosenBatchId = batch.id;
          const take = Math.min(batch.quantity, remaining);
          batch.quantity -= take;
          remaining -= take;
          newMovements.push({
            id: makeId("mov"),
            medicineId: med.id,
            medicineName: med.name,
            batchNumber: batch.batchNumber,
            type: payload.prescriptionId ? "dispense" : "sale",
            quantityChange: -take,
            reason: `POS Sale ${receiptNo}`,
            date: nowIso,
            referenceId: saleId,
          });
        }

        const lineTotal = med.sellingPrice * item.quantity;
        subtotal += lineTotal;
        saleItems.push({
          medicineId: med.id,
          medicineName: med.name,
          batchId: chosenBatchId,
          quantity: item.quantity,
          unitPrice: med.sellingPrice,
          total: lineTotal,
        });
      }

      const tax = Number(((subtotal - payload.discount) * (db.settings.taxRate / 100)).toFixed(2));
      const total = Math.max(0, Number((subtotal - payload.discount + tax).toFixed(2)));
      const sale: Sale = {
        id: saleId,
        receiptNo,
        date: nowIso,
        customerId: payload.customerId,
        customerName: payload.customerName,
        items: saleItems,
        subtotal,
        discount: payload.discount,
        tax,
        total,
        paymentMethod: payload.paymentMethod,
        amountPaid: payload.amountPaid,
        status: payload.amountPaid >= total ? "Completed" : "Partial",
        prescriptionId: payload.prescriptionId,
      };

      persist((prev) => ({
        ...prev,
        batches: nextBatches,
        movements: [...newMovements, ...prev.movements],
        sales: [sale, ...prev.sales],
        accounting: [
          {
            id: makeId("acc"),
            date: nowIso.slice(0, 10),
            type: "income",
            category: "POS Sales",
            description: `Counter sale ${receiptNo} (${payload.customerName})`,
            amount: payload.amountPaid,
            paymentMethod: payload.paymentMethod,
            referenceId: saleId,
            status: payload.amountPaid >= total ? "Paid" : "Outstanding",
          },
          ...prev.accounting,
        ],
        activityLogs: [
          {
            id: makeId("act"),
            category: "sales",
            title: `POS Sale ${receiptNo} completed`,
            detail: `Sold ${saleItems.length} item(s) to ${payload.customerName} (${prev.settings.currency} ${total.toFixed(2)})`,
            timestamp: nowIso.slice(0, 16).replace("T", " "),
            actor: prev.settings.ownerName,
          },
          ...prev.activityLogs,
        ],
      }));

      return sale;
    };

    return {
      db,
      stockWatch,
      hydrated,
      isDesktop,
      currentUser,
      refreshFromBackend,
      refreshStockWatch,
      logout: async () => {
        await authClient.logout();
        setCurrentUser(null);
        setStockWatch(INITIAL_STOCK_WATCH);
      },
      getMedicineBatches,
      getMedicineStock,
      createSale,

      createReturn: async (payload) => {
        if (window.pharmaAPI) {
          const ret = unwrap(await window.pharmaAPI.sales.processReturn(payload));
          await refreshFromBackend();
          return ret;
        }

        const sale = db.sales.find((s) => s.id === payload.saleId);
        if (!sale) return null;
        const nowIso = new Date().toISOString();
        const totalRefund = payload.items.reduce((s, i) => s + i.refundAmount, 0);
        const ret: SaleReturn = {
          id: makeId("ret"),
          saleId: sale.id,
          receiptNo: sale.receiptNo,
          date: nowIso,
          customerName: sale.customerName,
          items: payload.items,
          totalRefund,
          reason: payload.reason,
          restocked: payload.restock,
        };

        persist((prev) => {
          const nextBatches = prev.batches.map((b) => ({ ...b }));
          const nextMovements = [...prev.movements];
          if (payload.restock) {
            for (const item of payload.items) {
              const targetBatch = nextBatches.find((b) => b.medicineId === item.medicineId);
              if (targetBatch) {
                targetBatch.quantity += item.quantity;
                nextMovements.unshift({
                  id: makeId("mov"),
                  medicineId: item.medicineId,
                  medicineName: item.medicineName,
                  batchNumber: targetBatch.batchNumber,
                  type: "return",
                  quantityChange: item.quantity,
                  reason: `Return on ${sale.receiptNo}`,
                  date: nowIso,
                  referenceId: ret.id,
                });
              }
            }
          }
          return {
            ...prev,
            batches: nextBatches,
            movements: nextMovements,
            returns: [ret, ...prev.returns],
            sales: prev.sales.map((s) => (s.id === sale.id ? { ...s, status: "Returned" } : s)),
            accounting: [
              {
                id: makeId("acc"),
                date: nowIso.slice(0, 10),
                type: "expense",
                category: "Sales Refunds",
                description: `Refund for ${sale.receiptNo}: ${payload.reason}`,
                amount: totalRefund,
                paymentMethod: sale.paymentMethod,
                referenceId: ret.id,
                status: "Paid",
              },
              ...prev.accounting,
            ],
            activityLogs: [
              {
                id: makeId("act"),
                category: "sales",
                title: `Return processed for ${sale.receiptNo}`,
                detail: `Refunded ${prev.settings.currency} ${totalRefund.toFixed(2)} (${payload.reason})`,
                timestamp: nowIso.slice(0, 16).replace("T", " "),
                actor: prev.settings.ownerName,
              },
              ...prev.activityLogs,
            ],
          };
        });

        return ret;
      },

      addMedicine: async (med, initialBatch) => {
        if (window.pharmaAPI) {
          const created = unwrap(
            await window.pharmaAPI.medicines.create({
              ...med,
              categoryName: med.category,
              initialBatch,
            })
          );
          await refreshFromBackend();
          return created;
        }

        const res = await fetch("/api/medicines", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...med,
            categoryName: med.category,
            initialBatch,
          }),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to create medicine.");
        }
        await refreshFromBackend();
        return json.data;
      },

      updateMedicine: async (id, patch) => {
        if (window.pharmaAPI) {
          unwrap(
            await window.pharmaAPI.medicines.update(id, {
              ...patch,
              ...(patch.category ? { categoryName: patch.category } : {}),
            })
          );
          await refreshFromBackend();
          return;
        }

        const res = await fetch(`/api/medicines/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...patch,
            ...(patch.category ? { categoryName: patch.category } : {}),
          }),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to update medicine.");
        }
        await refreshFromBackend();
      },

      adjustStock: async ({ medicineId, batchId, delta, reason }) => {
        if (window.pharmaAPI) {
          unwrap(await window.pharmaAPI.inventory.adjustStock({ medicineId, batchId, delta, reason }));
          await refreshFromBackend();
          return;
        }
        const res = await fetch("/api/inventory/adjustments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ medicineId, batchId, delta, reason }),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to adjust stock.");
        }
        await refreshFromBackend();
      },

      createPurchase: async (payload) => {
        if (window.pharmaAPI) {
          const created = unwrap(await window.pharmaAPI.purchases.create(payload));
          await refreshFromBackend();
          return created;
        }
        const res = await fetch("/api/purchases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to create purchase order.");
        }
        await refreshFromBackend();
        return json.data;
      },

      receivePurchase: async (purchaseId, receivedItems) => {
        if (window.pharmaAPI) {
          unwrap(await window.pharmaAPI.purchases.receiveStock({ purchaseId, receivedItems }));
          await refreshFromBackend();
          return;
        }
        const res = await fetch(`/api/purchases/${purchaseId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ receivedItems }),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to receive purchase stock.");
        }
        await refreshFromBackend();
      },

      addCustomer: async (customer) => {
        if (window.pharmaAPI) {
          const created = unwrap(
            await window.pharmaAPI.customers.create({
              fullName: customer.name,
              phone: customer.phone,
              email: customer.email,
              address: customer.address,
              allergies: customer.allergies,
              notes: customer.notes,
            })
          );
          await refreshFromBackend();
          return created;
        }
        const res = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: customer.name,
            phone: customer.phone,
            email: customer.email,
            address: customer.address,
            allergies: customer.allergies,
            notes: customer.notes,
          }),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to create customer.");
        }
        await refreshFromBackend();
        return json.data;
      },

      addSupplier: async (supplier) => {
        if (window.pharmaAPI) {
          const created = unwrap(await window.pharmaAPI.suppliers.create(supplier));
          await refreshFromBackend();
          return created;
        }
        const res = await fetch("/api/suppliers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(supplier),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to create supplier.");
        }
        await refreshFromBackend();
        return json.data;
      },

      createPrescription: async (rx) => {
        if (window.pharmaAPI) {
          const created = unwrap(await window.pharmaAPI.prescriptions.create(rx));
          await refreshFromBackend();
          return created;
        }
        const res = await fetch("/api/prescriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rx),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to create prescription.");
        }
        await refreshFromBackend();
        return json.data;
      },

      dispensePrescription: async (prescriptionId, paymentMethod) => {
        if (window.pharmaAPI) {
          const sale = unwrap(await window.pharmaAPI.prescriptions.dispense(prescriptionId, paymentMethod));
          await refreshFromBackend();
          return sale;
        }
        const res = await fetch(`/api/prescriptions/${prescriptionId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentMethod }),
        });
        const json = await res.json();
        if (!json?.ok) {
          throw new Error(json?.error || "Failed to dispense prescription.");
        }
        await refreshFromBackend();
        return json.data;
      },

      addAccountingEntry: async (entry) => {
        const body = {
          type: entry.type,
          title: entry.category,
          category: entry.category,
          amount: entry.amount,
          description: entry.description,
          paymentMethod: entry.paymentMethod,
          status: entry.status,
        };
        if (window.pharmaAPI) {
          unwrap(await window.pharmaAPI.accounting.createExpense(body));
          await refreshFromBackend();
          return;
        }
        const res = await fetch("/api/accounting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json?.ok) throw new Error(json?.error || "Failed to save accounting entry.");
        await refreshFromBackend();
      },

      settleAccountingEntry: async (entryId) => {
        if (window.pharmaAPI) {
          unwrap(await window.pharmaAPI.accounting.settleEntry(entryId));
          await refreshFromBackend();
          return;
        }
        const res = await fetch("/api/accounting", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ compositeId: entryId }),
        });
        const json = await res.json();
        if (!json?.ok) throw new Error(json?.error || "Failed to settle entry.");
        await refreshFromBackend();
      },

      addMasterItem: async (kind, item) => {
        if (window.pharmaAPI) {
          if (kind === "categories") {
            unwrap(await window.pharmaAPI.medicines.createCategory(item));
          } else {
            unwrap(await window.pharmaAPI.medicines.createMasterOption({ kind: kind === "dosageForms" ? "dosageForm" : kind === "units" ? "unit" : "paymentMethod", ...item }));
          }
          await refreshFromBackend();
          return;
        }
        if (kind === "categories") {
          const res = await fetch("/api/medicines/categories", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item),
          });
          const json = await res.json();
          if (!json?.ok) throw new Error(json?.error || "Failed to create category.");
          await refreshFromBackend();
          return;
        }
        const optRes = await fetch("/api/medicines/master-options", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: kind === "dosageForms" ? "dosageForm" : kind === "units" ? "unit" : "paymentMethod",
            ...item,
          }),
        });
        const optJson = await optRes.json();
        if (!optJson?.ok) throw new Error(optJson?.error || "Failed to create master option.");
        await refreshFromBackend();
      },

      toggleMasterItem: async (kind, id) => {
        if (window.pharmaAPI) {
          if (kind === "categories") {
            unwrap(await window.pharmaAPI.medicines.toggleCategory(id));
          } else {
            unwrap(await window.pharmaAPI.medicines.toggleMasterOption(id));
          }
          await refreshFromBackend();
          return;
        }
        if (kind === "categories") {
          const res = await fetch(`/api/medicines/categories/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle" }),
          });
          const json = await res.json();
          if (!json?.ok) throw new Error(json?.error || "Failed to toggle category.");
          await refreshFromBackend();
          return;
        }
        const optRes = await fetch(`/api/medicines/master-options/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "toggle" }),
        });
        const optJson = await optRes.json();
        if (!optJson?.ok) throw new Error(optJson?.error || "Failed to toggle master option.");
        await refreshFromBackend();
      },

      deleteMasterItem: async (kind, id) => {
        if (window.pharmaAPI) {
          if (kind === "categories") {
            unwrap(await window.pharmaAPI.medicines.deleteCategory(id));
          } else {
            unwrap(await window.pharmaAPI.medicines.deleteMasterOption(id));
          }
          await refreshFromBackend();
          return;
        }
        if (kind === "categories") {
          const res = await fetch(`/api/medicines/categories/${id}`, { method: "DELETE" });
          const json = await res.json();
          if (!json?.ok) throw new Error(json?.error || "Failed to delete category.");
          await refreshFromBackend();
          return;
        }
        const optRes = await fetch(`/api/medicines/master-options/${id}`, { method: "DELETE" });
        const optJson = await optRes.json();
        if (!optJson?.ok) throw new Error(optJson?.error || "Failed to delete master option.");
        await refreshFromBackend();
      },

      markNotificationRead: (id) => {
        setDb((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        }));
        if (window.pharmaAPI) {
          void window.pharmaAPI.notifications.markRead(id, true).then(() => refreshFromBackend());
          return;
        }
        void fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, read: true }),
        }).then(() => refreshFromBackend());
      },

      markAllNotificationsRead: () => {
        setDb((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => ({ ...n, read: true })),
        }));
        if (window.pharmaAPI) {
          void window.pharmaAPI.notifications.markAllRead("all").then(() => refreshFromBackend());
          return;
        }
        void fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "markAllRead", type: "all" }),
        }).then(() => refreshFromBackend());
      },

      updateSettings: async (patch) => {
        const body = {
          pharmacyName: patch.pharmacyName,
          branchName: patch.branchName,
          licenseNumber: patch.licenseNumber,
          address: patch.address,
          phone: patch.phone,
          email: patch.email,
          currency: patch.currency,
          taxRate: patch.taxRate,
          receiptHeader: patch.receiptHeader,
          receiptFooter: patch.receiptFooter,
          showPharmacistOnReceipt: patch.showPharmacistOnReceipt,
          expiryAlertDays: patch.expiryAlertDays,
          autoBackupEnabled: patch.autoBackupEnabled,
          autoBackupIntervalMinutes: patch.autoBackupIntervalMinutes,
          backupDirectory: patch.backupDirectory,
          ownerEmail: patch.ownerEmail,
          ownerPhone: patch.ownerPhone,
          allowPartialPayments: patch.allowPartialPayments,
          notifyLowStock: patch.notifyLowStock,
          notifyExpiry: patch.notifyExpiry,
          sessionTimeoutMinutes: patch.sessionTimeoutMinutes,
        };
        if (window.pharmaAPI) {
          unwrap(await window.pharmaAPI.settings.update(body));
          await refreshFromBackend();
          return;
        }
        const res = await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!json?.ok) throw new Error(json?.error || "Failed to save settings to SQLite.");
        await refreshFromBackend();
      },

      importDatabase: (next) => {
        persist(() => next);
      },

      resetDatabase: () => {
        persist(() => initialPharmaData);
      },
    };
  }, [db, stockWatch, hydrated, isDesktop, currentUser, refreshFromBackend, refreshStockWatch]);

  return <PharmaContext.Provider value={value}>{children}</PharmaContext.Provider>;
}

export function usePharma() {
  const ctx = useContext(PharmaContext);
  if (!ctx) throw new Error("usePharma must be used within PharmaProvider");
  return ctx;
}
