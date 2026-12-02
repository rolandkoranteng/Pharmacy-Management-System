import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disconnectPrisma, getPrisma, resolveDatabasePath } from "../electron/database/prisma";
import { initializeDatabase } from "../electron/database/initialize";
import { AuthenticationService } from "../electron/services/auth.service";
import { MedicineService } from "../electron/services/medicines.service";
import { InventoryService } from "../electron/services/inventory.service";
import { SalesService } from "../electron/services/sales.service";
import { PurchaseService } from "../electron/services/purchases.service";
import { SupplierService } from "../electron/services/suppliers.service";
import { CustomerService } from "../electron/services/customers.service";
import { PrescriptionService } from "../electron/services/prescriptions.service";
import { ExpenseService } from "../electron/services/expenses.service";
import { BackupService } from "../electron/services/backup.service";
import { SettingsService } from "../electron/services/settings.service";
import { ReportService } from "../electron/services/reports.service";
import { NotificationService } from "../electron/services/notifications.service";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pharmacare-test-"));

beforeAll(async () => {
  process.env.PHARMACARE_APPDATA_DIR = tempRoot;
  delete process.env.PHARMACARE_DB_PATH;
  await initializeDatabase();
});

afterAll(async () => {
  BackupService.stopAutoBackupScheduler();
  await disconnectPrisma();
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

describe("PharmaCare Offline Backend Integration Suite", () => {
  let adminPassword = "AdminPassword!23";
  let medicineId = "";
  let expiredMedId = "";
  let supplierId = "";

  it("1. Initializes SQLite database in AppData directory and creates baseline data", async () => {
    const dbPath = resolveDatabasePath();
    expect(dbPath.startsWith(tempRoot)).toBe(true);
    expect(fs.existsSync(dbPath)).toBe(true);

    const prisma = await getPrisma();
    const settings = await prisma.pharmacySettings.findUnique({ where: { id: "default" } });
    expect(settings).not.toBeNull();
    expect(await prisma.category.count()).toBeGreaterThan(0);
  });

  it("2. Authenticates initial admin with Argon2id and enforces RBAC roles", async () => {
    const setupStatus = await AuthenticationService.getSetupStatus();
    expect(setupStatus.needsSetup).toBe(true);

    const admin = await AuthenticationService.setupInitialAdmin({
      fullName: "Roland Koranteng",
      username: "admin",
      password: adminPassword,
      pharmacyName: "PharmaCare Test Branch",
    });
    expect(admin.role).toBe("ADMIN");

    await expect(
      AuthenticationService.setupInitialAdmin({
        fullName: "Duplicate",
        username: "admin2",
        password: "Password123",
      })
    ).rejects.toThrow(/already exists/i);

    await AuthenticationService.logout();
    expect(AuthenticationService.getSession()).toBeNull();

    await expect(
      AuthenticationService.login({ username: "admin", password: "wrong-password" })
    ).rejects.toThrow(/invalid/i);

    const loggedIn = await AuthenticationService.login({ username: "admin", password: adminPassword });
    expect(loggedIn.username).toBe("admin");

    // Create Cashier & Pharmacist accounts
    await AuthenticationService.createUser({
      fullName: "Cashier User",
      username: "cashier1",
      password: "CashierPassword!23",
      role: "CASHIER",
    });
    await AuthenticationService.createUser({
      fullName: "Pharmacist User",
      username: "pharm1",
      password: "PharmPassword!23",
      role: "PHARMACIST",
    });

    // Test Cashier role restrictions
    await AuthenticationService.login({ username: "cashier1", password: "CashierPassword!23" });
    await expect(
      MedicineService.create({
        name: "Unauthorized Med",
        genericName: "Test",
        dosageForm: "Tablet",
        costPrice: 5,
        sellingPrice: 10,
      })
    ).rejects.toThrow(/not permitted/i);

    await expect(SettingsService.update({ pharmacyName: "Hacked" })).rejects.toThrow(/not permitted/i);

    // Test Pharmacist allowed medicine creation, denied settings update
    await AuthenticationService.login({ username: "pharm1", password: "PharmPassword!23" });
    await expect(SettingsService.update({ pharmacyName: "Blocked" })).rejects.toThrow(/not permitted/i);

    // Switch back to Admin
    await AuthenticationService.login({ username: "admin", password: adminPassword });
  });

  it("3. Creates and retrieves medicines with integer pesewas precision and opening batches", async () => {
    const med = await MedicineService.create({
      name: "Amoxicillin 500mg",
      genericName: "Amoxicillin Trihydrate",
      categoryName: "Antibiotics",
      dosageForm: "Capsule",
      unit: "Strip (10s)",
      costPrice: 18.5,
      sellingPrice: 28.75,
      reorderLevel: 15,
      requiresPrescription: true,
      initialBatch: {
        batchNumber: "AMX-LATE",
        quantity: 20,
        expiryDate: "2028-10-01",
      },
    });
    medicineId = med.id;
    expect(med.costPrice).toBe(18.5);
    expect(med.sellingPrice).toBe(28.75);

    const list = await MedicineService.getAll();
    expect(list.some((m) => m.id === medicineId && m.totalStock === 20)).toBe(true);
  });

  it("4. Supports stock adjustments and records stock movements", async () => {
    const med = await MedicineService.getById(medicineId);
    const batchId = med.batches[0].id;

    await InventoryService.adjustStock({
      medicineId,
      batchId,
      delta: -3,
      reason: "Damaged strip removed",
    });

    const refreshed = await MedicineService.getById(medicineId);
    expect(refreshed.batches[0].quantity).toBe(17);

    const movements = await InventoryService.getMovements();
    expect(movements.some((m) => m.medicineId === medicineId && m.quantityChange === -3)).toBe(true);
  });

  it("5. Records supplier purchases and receives earlier-expiring batch for FEFO testing", async () => {
    const sup = await SupplierService.create({
      name: "Kinapharma Wholesale",
      contactPerson: "Samuel Owusu",
      phone: "+233 30 222 8900",
    });
    supplierId = sup.id;

    const po = await PurchaseService.create({
      supplierId,
      items: [{ medicineId, orderedQty: 10, unitCost: 18.5 }],
      paidAmount: 185,
    });
    expect(po.paymentStatus).toBe("Paid");

    await PurchaseService.receiveStock({
      purchaseId: po.id,
      receivedItems: [
        {
          medicineId,
          qty: 10,
          batchNumber: "AMX-SOON",
          expiryDate: "2027-03-15",
        },
      ],
    });

    const refreshed = await MedicineService.getById(medicineId);
    expect(refreshed.batches.length).toBe(2);
  });

  it("6. Enforces FEFO batch deduction, cash change calculation, and idempotent checkout", async () => {
    // 5 units * 28.75 = 143.75; cash tendered = 200 -> change = 56.25
    const sale = await SalesService.createSale({
      idempotencyKey: "sale-key-001",
      customerName: "Ama Mensah",
      items: [{ medicineId, quantity: 5 }],
      discount: 0,
      paymentMethod: "Cash",
      amountPaid: 200,
    });

    expect(sale.total).toBe(143.75);
    expect(sale.change).toBe(56.25);
    expect(sale.receiptNo).toMatch(/^RCP-/);

    // Duplicate idempotencyKey returns existing sale without deducting stock again
    const dupSale = await SalesService.createSale({
      idempotencyKey: "sale-key-001",
      customerName: "Ama Mensah",
      items: [{ medicineId, quantity: 5 }],
      discount: 0,
      paymentMethod: "Cash",
      amountPaid: 200,
    });
    expect(dupSale.id).toBe(sale.id);

    // Verify FEFO deducted from AMX-SOON (2027-03-15) first: 10 - 5 = 5, AMX-LATE stays 17
    const med = await MedicineService.getById(medicineId);
    const soonBatch = med.batches.find((b) => b.batchNumber === "AMX-SOON");
    const lateBatch = med.batches.find((b) => b.batchNumber === "AMX-LATE");
    expect(soonBatch?.quantity).toBe(5);
    expect(lateBatch?.quantity).toBe(17);

    // Insufficient cash rejected
    await expect(
      SalesService.createSale({
        customerName: "Short Cash",
        items: [{ medicineId, quantity: 1 }],
        discount: 0,
        paymentMethod: "Cash",
        amountPaid: 10,
      })
    ).rejects.toThrow(/less than total/i);
  });

  it("7. Prevents selling expired batches", async () => {
    const expMed = await MedicineService.create({
      name: "Expired Syrup",
      genericName: "Test Syrup",
      categoryName: "Respiratory",
      dosageForm: "Syrup",
      costPrice: 10,
      sellingPrice: 15,
      initialBatch: {
        batchNumber: "EXP-2020",
        quantity: 12,
        expiryDate: "2020-01-01",
      },
    });
    expiredMedId = expMed.id;

    await expect(
      SalesService.createSale({
        customerName: "Walk-in",
        items: [{ medicineId: expiredMedId, quantity: 1 }],
        discount: 0,
        paymentMethod: "Cash",
        amountPaid: 20,
      })
    ).rejects.toThrow(/expired/i);
  });

  it("8. Persists data across database restart without overwriting", async () => {
    await disconnectPrisma();
    const reinit = await initializeDatabase();
    expect(reinit.appliedMigrations.length).toBe(0);

    const logged = await AuthenticationService.login({ username: "admin", password: adminPassword });
    expect(logged.username).toBe("admin");

    const meds = await MedicineService.getAll();
    expect(meds.some((m) => m.id === medicineId)).toBe(true);
  });

  it("9. Creates WAL-safe backup, validates it, and restores cleanly with safety backup", async () => {
    const backupDir = path.join(tempRoot, "usb-backup");
    const backup = await BackupService.createBackup(backupDir);
    expect(fs.existsSync(backup.filePath)).toBe(true);

    const validation = await BackupService.validateBackup(backup.filePath);
    expect(validation.valid).toBe(true);

    // Mutate DB after backup
    const postBackupMed = await MedicineService.create({
      name: "Post Backup Temporary Med",
      genericName: "Temp",
      categoryName: "Analgesics",
      dosageForm: "Tablet",
      costPrice: 2,
      sellingPrice: 4,
    });
    expect((await MedicineService.getAll()).some((m) => m.id === postBackupMed.id)).toBe(true);

    // Restore pre-mutation backup
    const restored = await BackupService.restoreBackup(backup.filePath);
    expect(fs.existsSync(restored.safetyBackupPath)).toBe(true);

    const afterRestoreMeds = await MedicineService.getAll();
    expect(afterRestoreMeds.some((m) => m.id === postBackupMed.id)).toBe(false);
    expect(afterRestoreMeds.some((m) => m.id === medicineId)).toBe(true);
  });

  it("10. Supports persistent DB sessions, offline recovery keys, and password reset tokens", async () => {
    const loginRes = await AuthenticationService.login({
      username: "admin",
      password: adminPassword,
      rememberMe: true,
    });
    expect(loginRes.sessionToken).toBeTruthy();

    // Verify token lookup & persisted desktop session restoration
    const byToken = await AuthenticationService.getSessionByToken(loginRes.sessionToken);
    expect(byToken?.username).toBe("admin");

    AuthenticationService.setSession(null);
    const restored = await AuthenticationService.restorePersistedSession();
    expect(restored?.username).toBe("admin");

    // Regenerate offline recovery key & verify password reset flow
    const { recoveryKey } = await AuthenticationService.regenerateRecoveryKey();
    expect(recoveryKey).toMatch(/^PC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    await expect(
      AuthenticationService.requestPasswordReset({ username: "admin", recoveryKey: "PC-0000-0000-0000" })
    ).rejects.toThrow(/invalid/i);

    const resetReq = await AuthenticationService.requestPasswordReset({
      username: "admin",
      recoveryKey,
    });
    expect(resetReq.resetToken).toBeTruthy();

    const updatedPassword = "NewAdminPassword!99";
    await AuthenticationService.resetPasswordWithToken({
      username: "admin",
      token: resetReq.resetToken,
      newPassword: updatedPassword,
    });

    // Reusing consumed token must fail
    await expect(
      AuthenticationService.resetPasswordWithToken({
        username: "admin",
        token: resetReq.resetToken,
        newPassword: "AnotherPassword!99",
      })
    ).rejects.toThrow(/invalid/i);

    // Old session should be invalidated after password reset
    const oldSession = await AuthenticationService.getSessionByToken(loginRes.sessionToken);
    expect(oldSession).toBeNull();

    // New password authenticates cleanly
    const relogged = await AuthenticationService.login({
      username: "admin",
      password: updatedPassword,
      rememberMe: false,
    });
    expect(relogged.username).toBe("admin");

    await AuthenticationService.logout(relogged.sessionToken);
    expect(await AuthenticationService.getSessionByToken(relogged.sessionToken)).toBeNull();
  });

  it("11. Aggregates real-time dashboard overview KPIs, chart series, and alerts from SQLite", async () => {
    const logged = await AuthenticationService.login({
      username: "admin",
      password: "NewAdminPassword!99",
    });

    const overview7 = await ReportService.getDashboardOverview(7, logged);
    expect(overview7.days).toBe(7);
    expect(overview7.dailySeries.length).toBe(7);
    expect(overview7.kpis.receiptCount).toBeGreaterThanOrEqual(1);
    expect(overview7.kpis.periodSales).toBeGreaterThan(0);
    expect(overview7.recentTransactions.length).toBeGreaterThanOrEqual(1);
    expect(overview7.expiryAlerts.some((a) => a.status === "expired")).toBe(true);

    const overview30 = await ReportService.getDashboardOverview(30);
    expect(overview30.days).toBe(30);
    expect(overview30.dailySeries.length).toBe(30);

    const todayIso = new Date().toISOString().slice(0, 10);
    const overviewToday = await ReportService.getDashboardOverview({ dateFrom: todayIso, dateTo: todayIso });
    expect(overviewToday.period.granularity).toBe("hourly");
    expect(overviewToday.dailySeries.length).toBe(24);
    expect(overviewToday.kpis.periodReceiptCount).toBeGreaterThanOrEqual(1);

    const overviewAll = await ReportService.getDashboardOverview({ all: true });
    expect(overviewAll.period.isAllTime).toBe(true);
    expect(overviewAll.kpis.periodSales).toBe(overviewAll.kpis.totalSales);
  });

  it("12. Loads live POS catalog with sellable vs expired stock and persists POS checkout", async () => {
    const catalog = await SalesService.getPosCatalog();
    expect(catalog.paymentMethods.some((p) => p.name === "Cash")).toBe(true);
    const activeMed = catalog.medicines.find((m) => m.id === medicineId);
    const expMed = catalog.medicines.find((m) => m.id === expiredMedId);
    expect(activeMed?.sellableStock).toBeGreaterThan(0);
    expect(expMed?.sellableStock).toBe(0);
    expect(expMed?.expiredStock).toBe(12);

    const posSale = await SalesService.createSale({
      idempotencyKey: "pos-ui-order-1",
      customerName: "Walk-in Customer",
      items: [{ medicineId, quantity: 2 }],
      discount: 1.5,
      paymentMethod: "Cash",
      amountPaid: 60,
    });
    expect(posSale.total).toBe(56);
    expect(posSale.change).toBe(4);

    const fetchedReceipt = await SalesService.getById(posSale.id);
    expect(fetchedReceipt.receiptNo).toBe(posSale.receiptNo);
    expect(fetchedReceipt.items[0].quantity).toBe(2);
  });

  it("13. Filters Sales History from SQLite and updates totals after return", async () => {
    const allHistory = await SalesService.getSalesHistory({ page: 1, pageSize: 10 });
    expect(allHistory.summary.totalCount).toBeGreaterThanOrEqual(2);
    expect(allHistory.summary.completedCount).toBeGreaterThanOrEqual(2);
    expect(allHistory.summary.netRevenue).toBeGreaterThan(0);

    const searchRes = await SalesService.getSalesHistory({ search: "Ama Mensah" });
    expect(searchRes.sales.length).toBe(1);
    expect(searchRes.sales[0].customerName).toBe("Ama Mensah");

    const target = allHistory.sales.find((s) => s.customerName === "Walk-in Customer")!;
    const subtotalFactor = target.subtotal > 0 ? target.total / target.subtotal : 1;
    await SalesService.processReturn({
      saleId: target.id,
      items: target.items.map((it) => ({
        medicineId: it.medicineId,
        medicineName: it.medicineName,
        quantity: it.quantity,
        refundAmount: Number((it.total * subtotalFactor).toFixed(2)),
      })),
      reason: "Test full refund",
      restock: true,
    });

    const returnedFilter = await SalesService.getSalesHistory({ status: "Returned" });
    expect(returnedFilter.summary.returnedCount).toBe(1);
    expect(returnedFilter.returnsCount).toBe(1);
    expect(returnedFilter.sales[0].id).toBe(target.id);
  });

  it("14. Supports partial itemized returns, prevents over-returning, and tracks refund KPIs", async () => {
    const initialData = await SalesService.getReturnsData();
    const amaSale = initialData.eligibleSales.find((s) => s.customerName === "Ama Mensah")!;
    expect(amaSale).toBeDefined();
    expect(amaSale.items[0].returnableQty).toBe(5);

    const medItem = amaSale.items[0];
    // Partial return of 1 unit out of 5
    const partialRet = await SalesService.processReturn({
      saleId: amaSale.id,
      items: [
        {
          medicineId: medItem.medicineId,
          medicineName: medItem.medicineName,
          quantity: 1,
          refundAmount: medItem.unitPrice,
        },
      ],
      reason: "Partial pack return",
      restock: true,
    });
    expect(partialRet.totalRefund).toBe(medItem.unitPrice);

    // Remaining returnable quantity should now be 4
    const afterPartial = await SalesService.getReturnsData();
    const amaAfter = afterPartial.eligibleSales.find((s) => s.id === amaSale.id)!;
    expect(amaAfter.items[0].returnableQty).toBe(4);
    expect(afterPartial.summary.restockedUnits).toBeGreaterThanOrEqual(3);

    // Over-return (trying 5 when only 4 remain) must be rejected
    await expect(
      SalesService.processReturn({
        saleId: amaSale.id,
        items: [
          {
            medicineId: medItem.medicineId,
            medicineName: medItem.medicineName,
            quantity: 5,
            refundAmount: medItem.unitPrice * 5,
          },
        ],
        reason: "Invalid over-return",
        restock: false,
      })
    ).rejects.toThrow(/remain returnable/i);

    // Return remaining 4 units -> sale becomes fully Returned and leaves eligibleSales
    await SalesService.processReturn({
      saleId: amaSale.id,
      items: [
        {
          medicineId: medItem.medicineId,
          medicineName: medItem.medicineName,
          quantity: 4,
          refundAmount: Number((medItem.unitPrice * 4).toFixed(2)),
        },
      ],
      reason: "Returned remaining units",
      restock: false,
    });

    const finalData = await SalesService.getReturnsData({ restocked: "written-off" });
    expect(finalData.eligibleSales.some((s) => s.id === amaSale.id)).toBe(false);
    expect(finalData.summary.writtenOffCount).toBe(1);
    expect(finalData.returns.length).toBe(1);
  });

  it("15. Filters Medicines catalog from SQLite and supports soft-archiving", async () => {
    // Add a low-stock OTC medicine for filter verification
    const lowStockOtc = await MedicineService.create({
      name: "Zincovit Drops",
      genericName: "Multivitamin Drops",
      sku: "VIT-ZINC-01",
      categoryName: "Vitamins & Supplements",
      dosageForm: "Syrup",
      unit: "Bottle (100ml)",
      costPrice: 12,
      sellingPrice: 18,
      reorderLevel: 15,
      requiresPrescription: false,
      initialBatch: {
        batchNumber: "B-ZINC-1",
        quantity: 6,
        expiryDate: "2028-06-30",
      },
    });

    const fullCatalog = await MedicineService.getCatalog();
    expect(fullCatalog.summary.totalMedicines).toBeGreaterThanOrEqual(3);
    expect(fullCatalog.summary.lowStockCount).toBeGreaterThanOrEqual(1);
    expect(fullCatalog.summary.retailStockValue).toBeGreaterThan(0);

    const lowFiltered = await MedicineService.getCatalog({ stockStatus: "low-stock", prescription: "otc" });
    expect(lowFiltered.medicines.some((m) => m.id === lowStockOtc.id)).toBe(true);
    expect(lowFiltered.medicines.some((m) => m.id === medicineId)).toBe(false);

    const searchRes = await MedicineService.getCatalog({ search: "VIT-ZINC-01" });
    expect(searchRes.medicines.length).toBe(1);
    expect(searchRes.medicines[0].totalStock).toBe(6);

    // Archive hides the medicine from active catalog while preserving historical integrity
    await MedicineService.archive(lowStockOtc.id);
    const afterArchive = await MedicineService.getCatalog({ search: "VIT-ZINC-01" });
    expect(afterArchive.medicines.length).toBe(0);
  });

  it("16. Manages medicine categories in SQLite with duplicate and in-use guards", async () => {
    const overview = await MedicineService.getCategoriesOverview();
    expect(overview.summary.totalCategories).toBeGreaterThanOrEqual(4);
    const inUseCategory = overview.categories.find((c) => c.totalMedicinesCount > 0)!;
    expect(inUseCategory).toBeDefined();

    // Deleting a category assigned to medicines must fail cleanly
    await expect(MedicineService.deleteCategory(inUseCategory.id)).rejects.toThrow(/assigned/i);

    // Duplicate category name (case-insensitive) must be rejected
    await expect(
      MedicineService.createCategory({ name: "analgesics", description: "Duplicate" })
    ).rejects.toThrow(/already exists/i);

    // Create, edit, toggle, filter, and delete an unused category
    const dermatology = await MedicineService.createCategory({
      name: "Dermatology",
      description: "Topical creams and ointments",
    });
    const updated = await MedicineService.updateCategory(dermatology.id, {
      name: "Dermatologicals",
      description: "Topical creams, gels, and ointments",
    });
    expect(updated.name).toBe("Dermatologicals");

    const toggled = await MedicineService.toggleCategory(dermatology.id);
    expect(toggled.active).toBe(false);

    const inactiveList = await MedicineService.getCategoriesOverview({ status: "inactive" });
    expect(inactiveList.categories.some((c) => c.id === dermatology.id)).toBe(true);

    const deleted = await MedicineService.deleteCategory(dermatology.id);
    expect(deleted.ok).toBe(true);
  });

  it("17. Aggregates real-time Stock Overview valuations, statuses, and filters from SQLite", async () => {
    const overview = await InventoryService.getStockOverview();
    expect(overview.summary.totalSkus).toBeGreaterThanOrEqual(2);
    expect(overview.summary.totalUnits).toBeGreaterThan(0);
    expect(overview.summary.totalCostValuation).toBeGreaterThan(0);
    expect(overview.tabCounts.batchesCount).toBeGreaterThan(0);
    expect(overview.tabCounts.movementsCount).toBeGreaterThan(0);

    const amox = overview.items.find((i) => i.id === medicineId)!;
    expect(amox).toBeDefined();
    expect(amox.stockStatus).toBe("in-stock");
    expect(amox.stockCostValue).toBeGreaterThan(0);

    const lowOrOut = await InventoryService.getStockOverview({ status: "low-stock" });
    expect(lowOrOut.items.every((i) => i.onHand <= i.reorderLevel)).toBe(true);

    const searchAmox = await InventoryService.getStockOverview({ search: "Amox" });
    expect(searchAmox.items.some((i) => i.id === medicineId)).toBe(true);
  });

  it("18. Lists Stock Batches in FEFO order with expiry classification and filters from SQLite", async () => {
    const catalog = await InventoryService.getBatchesCatalog();
    expect(catalog.summary.totalBatches).toBeGreaterThanOrEqual(3);
    expect(catalog.summary.expiredBatches).toBeGreaterThanOrEqual(1);
    expect(catalog.summary.healthyBatches).toBeGreaterThanOrEqual(1);

    // FEFO ascending expiry ordering check
    for (let i = 1; i < catalog.batches.length; i++) {
      expect(catalog.batches[i].expiryDate >= catalog.batches[i - 1].expiryDate).toBe(true);
    }

    const expiredOnly = await InventoryService.getBatchesCatalog({ status: "expired" });
    expect(expiredOnly.batches.length).toBeGreaterThanOrEqual(1);
    expect(expiredOnly.batches.every((b) => b.status === "expired")).toBe(true);

    const searchSoon = await InventoryService.getBatchesCatalog({ search: "AMX-SOON" });
    expect(searchSoon.batches.length).toBe(1);
    expect(searchSoon.batches[0].supplierName).toBe("Kinapharma Wholesale");
  });

  it("19. Tracks Stock Adjustments history, positive/negative KPIs, and direction filters from SQLite", async () => {
    const initialAdj = await InventoryService.getAdjustmentsData();
    const amoxMed = initialAdj.medicines.find((m) => m.id === medicineId)!;
    expect(amoxMed).toBeDefined();
    const targetBatch = amoxMed.batches[0];

    await InventoryService.adjustStock({
      medicineId: amoxMed.id,
      batchId: targetBatch.id,
      delta: 2,
      reason: "Found intact blister pack on recount",
    });

    // Reject deducting more than available in the batch
    await expect(
      InventoryService.adjustStock({
        medicineId: amoxMed.id,
        batchId: targetBatch.id,
        delta: -(targetBatch.quantity + 50),
        reason: "Invalid over-deduction",
      })
    ).rejects.toThrow(/Cannot deduct/i);

    const updated = await InventoryService.getAdjustmentsData({ direction: "increase", search: "blister" });
    expect(updated.summary.totalAdjustments).toBeGreaterThanOrEqual(2);
    expect(updated.summary.unitsAdded).toBeGreaterThanOrEqual(2);
    expect(updated.summary.unitsDeducted).toBeGreaterThanOrEqual(3);
    expect(updated.adjustments.length).toBe(1);
    expect(updated.adjustments[0].newQuantity).toBe(targetBatch.quantity + 2);
  });

  it("20. Powers Low Stock, Expiring/Expired write-off, and Movement History from SQLite", async () => {
    const lowStock = await InventoryService.getLowStockOverview();
    expect(lowStock.items.every((i) => i.currentStock <= i.reorderLevel)).toBe(true);

    const expiringBefore = await InventoryService.getExpiringOverview({ status: "expired" });
    expect(expiringBefore.summary.expiredCount).toBeGreaterThanOrEqual(1);
    const expiredBatch = expiringBefore.items[0];
    expect(expiredBatch).toBeDefined();

    // Write off expired batch cleanly via adjustStock
    await InventoryService.adjustStock({
      medicineId: expiredBatch.medicineId,
      batchId: expiredBatch.id,
      delta: -expiredBatch.quantity,
      reason: "Expired batch write-off",
    });

    const expiringAfter = await InventoryService.getExpiringOverview({ status: "expired" });
    expect(expiringAfter.items.some((b) => b.id === expiredBatch.id)).toBe(false);

    const movements = await InventoryService.getMovementsCatalog({ type: "adjustment", search: "write-off" });
    expect(movements.movements.length).toBe(1);
    expect(movements.movements[0].quantityChange).toBe(-expiredBatch.quantity);
    expect(movements.summary.totalMovements).toBeGreaterThanOrEqual(5);
  });

  it("21. Filters Purchase Orders from SQLite with payables and delivery status KPIs", async () => {
    const unpaidPo = await PurchaseService.create({
      supplierId,
      items: [{ medicineId, orderedQty: 4, unitCost: 20 }],
      paidAmount: 25,
    });
    expect(unpaidPo.paymentStatus).toBe("Partial");
    expect(unpaidPo.balanceDue).toBe(55);

    const catalog = await PurchaseService.getCatalog({ deliveryStatus: "Ordered", paymentStatus: "Partial" });
    expect(catalog.purchases.some((p) => p.id === unpaidPo.id)).toBe(true);
    expect(catalog.summary.outstandingPayables).toBeGreaterThanOrEqual(55);
    expect(catalog.summary.pendingDeliveries).toBeGreaterThanOrEqual(1);

    const searchBySupplier = await PurchaseService.getCatalog({ search: "Kinapharma" });
    expect(searchBySupplier.purchases.length).toBeGreaterThanOrEqual(2);
  });

  it("22. Loads New Purchase form data and validates overpayment & medicine checks against SQLite", async () => {
    const formData = await PurchaseService.getFormData();
    expect(formData.suppliers.some((s) => s.id === supplierId)).toBe(true);
    expect(formData.medicines.some((m) => m.id === medicineId)).toBe(true);
    expect(formData.paymentMethods.length).toBeGreaterThan(0);

    await expect(
      PurchaseService.create({
        supplierId,
        items: [{ medicineId, orderedQty: 2, unitCost: 15 }],
        paidAmount: 50,
        paymentMethod: "Cash",
      })
    ).rejects.toThrow(/cannot exceed order total/i);

    await expect(
      PurchaseService.create({
        supplierId,
        items: [{ medicineId: "non-existent-med", orderedQty: 2, unitCost: 15 }],
        paidAmount: 0,
      })
    ).rejects.toThrow(/unavailable or archived/i);

    const cashPo = await PurchaseService.create({
      supplierId,
      items: [{ medicineId, orderedQty: 2, unitCost: 15 }],
      paidAmount: 30,
      paymentMethod: "Cash",
    });
    expect(cashPo.paymentStatus).toBe("Paid");
    expect(cashPo.balanceDue).toBe(0);
  });

  it("23. Filters Customers catalog from SQLite with net spend, allergies, and updates", async () => {
    const kofi = await CustomerService.create({
      fullName: "Kofi Boateng",
      phone: "+233 24 555 0199",
      email: "kofi@example.com",
      address: "Osu, Accra",
      allergies: "Sulfa drugs",
      notes: "Prefers evening pickup",
    });

    const yaw = await CustomerService.create({
      fullName: "Yaw Asante",
      phone: "+233 20 777 8899",
      allergies: "None known",
    });

    // Record a sale linked to Kofi so spend & order count populate in SQLite
    await SalesService.createSale({
      customerId: kofi.id,
      customerName: kofi.fullName,
      items: [{ medicineId, quantity: 1 }],
      discount: 0,
      paymentMethod: "Cash",
      amountPaid: 30,
    });

    const updated = await CustomerService.update(kofi.id, {
      address: "Cantonments, Accra",
    });
    expect(updated.address).toBe("Cantonments, Accra");
    expect(updated.sales.length).toBe(1);

    const allergyFiltered = await CustomerService.getCatalog({
      allergyFilter: "with-allergies",
      sortBy: "spend",
    });
    expect(allergyFiltered.customers.some((c) => c.id === kofi.id)).toBe(true);
    expect(allergyFiltered.customers.some((c) => c.id === yaw.id)).toBe(false);
    const kofiRow = allergyFiltered.customers.find((c) => c.id === kofi.id)!;
    expect(kofiRow.ordersCount).toBe(1);
    expect(kofiRow.totalSpend).toBe(28.75);
    expect(allergyFiltered.summary.customersWithAllergies).toBeGreaterThanOrEqual(1);
  });

  it("24. Filters Customer Purchase History by registered vs walk-in, status, and search from SQLite", async () => {
    const allHistory = await CustomerService.getPurchaseHistory();
    expect(allHistory.summary.totalTransactions).toBeGreaterThanOrEqual(3);
    expect(allHistory.summary.registeredCustomerOrders).toBeGreaterThanOrEqual(1);
    expect(allHistory.summary.walkInOrders).toBeGreaterThanOrEqual(2);
    expect(allHistory.summary.customersCount).toBeGreaterThanOrEqual(2);

    const registeredOnly = await CustomerService.getPurchaseHistory({
      customerType: "registered",
      search: "Kofi",
    });
    expect(registeredOnly.records.length).toBe(1);
    expect(registeredOnly.records[0].isRegistered).toBe(true);
    expect(registeredOnly.records[0].customerName).toBe("Kofi Boateng");
    expect(registeredOnly.records[0].netTotal).toBe(28.75);

    const walkInReturned = await CustomerService.getPurchaseHistory({
      customerType: "walk-in",
      status: "Returned",
    });
    expect(walkInReturned.records.length).toBeGreaterThanOrEqual(1);
    expect(walkInReturned.records.every((r) => !r.isRegistered && r.status === "Returned")).toBe(true);
  });

  it("25. Aggregates Suppliers catalog with procurement volume, payables, updates, and filters from SQLite", async () => {
    const newSup = await SupplierService.create({
      name: "Tobinco Pharma Ltd",
      contactPerson: "Adwoa Mensah",
      phone: "+233 30 777 1212",
      email: "orders@tobinco.example",
      licenseNo: "FDA-WH-2026-09",
      paymentTerms: "Cash on Delivery",
    });

    const updatedSup = await SupplierService.update(newSup.id, {
      address: "Spintex Road, Accra",
    });
    expect(updatedSup.address).toBe("Spintex Road, Accra");
    expect(updatedSup.licenseNo).toBe("FDA-WH-2026-09");
    expect(updatedSup.paymentTerms).toBe("Cash on Delivery");

    const catalog = await SupplierService.getCatalog({ sortBy: "spend" });
    expect(catalog.summary.totalSuppliers).toBeGreaterThanOrEqual(2);
    expect(catalog.summary.totalOrderedSpend).toBeGreaterThan(0);
    expect(catalog.summary.outstandingPayables).toBeGreaterThanOrEqual(55);
    expect(catalog.paymentTermsOptions).toContain("Cash on Delivery");

    const kinapharma = catalog.suppliers.find((s) => s.id === supplierId)!;
    expect(kinapharma.ordersCount).toBeGreaterThanOrEqual(3);
    expect(kinapharma.outstandingBalance).toBeGreaterThanOrEqual(55);

    const detail = await SupplierService.getById(supplierId);
    expect(detail.purchases.length).toBeGreaterThanOrEqual(3);

    const codOnly = await SupplierService.getCatalog({ paymentTerms: "Cash on Delivery" });
    expect(codOnly.suppliers.length).toBe(1);
    expect(codOnly.suppliers[0].id).toBe(newSup.id);
  });

  it("26. Filters Supplier Purchase History by supplier, delivery, and payment status from SQLite", async () => {
    const allHistory = await SupplierService.getPurchaseHistory();
    expect(allHistory.summary.totalOrders).toBeGreaterThanOrEqual(3);
    expect(allHistory.summary.totalProcurementValue).toBeGreaterThan(0);
    expect(allHistory.summary.totalPaidAmount).toBeGreaterThan(0);
    expect(allHistory.summary.outstandingPayables).toBeGreaterThanOrEqual(55);

    const partialFiltered = await SupplierService.getPurchaseHistory({
      supplierId,
      deliveryStatus: "Ordered",
      paymentStatus: "Partial",
    });
    expect(partialFiltered.records.length).toBeGreaterThanOrEqual(1);
    expect(
      partialFiltered.records.every(
        (r) => r.supplierId === supplierId && r.status === "Ordered" && r.paymentStatus === "Partial"
      )
    ).toBe(true);

    const receivedFiltered = await SupplierService.getPurchaseHistory({
      deliveryStatus: "Received",
      search: "Amoxicillin",
    });
    expect(receivedFiltered.records.length).toBeGreaterThanOrEqual(1);
    expect(receivedFiltered.records.every((r) => r.status === "Received")).toBe(true);
  });

  it("27. Lists Prescriptions from SQLite with status filtering, dispensing, and linked receipt tracking", async () => {
    const rx = await PrescriptionService.create({
      customerName: "Akosua Frimpong",
      prescriberName: "Dr. Mensah",
      clinicName: "Korle-Bu Clinic",
      diagnosis: "Upper respiratory infection",
      notes: "Take with food",
      items: [
        {
          medicineId,
          dosage: "500mg TID",
          duration: "5 days",
          quantity: 1,
        },
      ],
    });
    expect(rx.status).toBe("Pending");

    const pendingCatalog = await PrescriptionService.getCatalog({ status: "Pending", search: "Akosua" });
    expect(pendingCatalog.prescriptions.length).toBe(1);
    expect(pendingCatalog.summary.pendingCount).toBeGreaterThanOrEqual(1);

    const dispensedSale = await PrescriptionService.dispense(rx.id, "Mobile Money");
    expect(dispensedSale.receiptNo).toMatch(/^RCP-/);

    const updatedRx = await PrescriptionService.getById(rx.id);
    expect(updatedRx.status).toBe("Dispensed");
    expect(updatedRx.linkedSaleId).toBe(dispensedSale.id);

    const dispensedCatalog = await PrescriptionService.getCatalog({ status: "Dispensed", search: "Korle-Bu" });
    expect(dispensedCatalog.prescriptions.some((p) => p.id === rx.id && p.linkedReceiptNo === dispensedSale.receiptNo)).toBe(true);
  });

  it("28. Loads batch-level Dispensing History from SQLite linked to dispensed prescriptions", async () => {
    const history = await PrescriptionService.getDispensingHistory({ search: "Akosua" });
    expect(history.summary.totalDispensingEvents).toBeGreaterThanOrEqual(1);
    expect(history.summary.dispensedPrescriptionsCount).toBeGreaterThanOrEqual(1);
    expect(history.summary.totalUnitsDispensed).toBeGreaterThanOrEqual(1);
    expect(history.summary.totalDispensedValue).toBeGreaterThanOrEqual(28.75);

    expect(history.records.length).toBe(1);
    expect(history.records[0].patientName).toBe("Akosua Frimpong");
    expect(history.records[0].quantityDispensed).toBe(1);
    expect(history.records[0].batchNumber).toBeTruthy();
  });

  it("29. Aggregates Financial Overview, manual income/expenses, and payable settlement in SQLite", async () => {
    const manualIncome = await ExpenseService.create({
      type: "income",
      title: "Consultation Fee",
      category: "Clinical Services",
      amount: 45,
      description: "BP check & counseling",
      paymentMethod: "Cash",
      status: "Paid",
    });

    const unpaidExp = await ExpenseService.create({
      type: "expense",
      title: "Generator Fuel",
      category: "Utilities & Cold Chain",
      amount: 120,
      description: "Diesel refill",
      paymentMethod: "Cash",
      status: "Outstanding",
    });

    const beforeSettle = await ExpenseService.getAccountingOverview({ status: "Outstanding" });
    expect(beforeSettle.entries.some((e) => e.id === `exp:${unpaidExp.id}`)).toBe(true);
    expect(beforeSettle.entries.some((e) => e.id.startsWith("bal:"))).toBe(true);
    expect(beforeSettle.summary.totalIncome).toBeGreaterThanOrEqual(45);
    expect(beforeSettle.summary.outstandingTotal).toBeGreaterThanOrEqual(120);

    await ExpenseService.settleEntry(`exp:${unpaidExp.id}`);
    const afterSettle = await ExpenseService.getAccountingOverview({ type: "income", search: "BP check" });
    expect(afterSettle.entries.some((e) => e.id === `pay:${manualIncome.id}` && e.category === "Clinical Services")).toBe(true);
    expect(afterSettle.filterPaymentMethods).not.toContain("Payable");
  });

  it("30. Filters Expenses by category and enforces safe deletion of manual operating expenses", async () => {
    const tempExpense = await ExpenseService.create({
      type: "expense",
      title: "Temporary Cold Chain Filter",
      category: "Utilities & Cold Chain",
      amount: 42.5,
      description: "Replacement probe",
      paymentMethod: "Cash",
      status: "Paid",
    });
    const otherExpense = await ExpenseService.create({
      type: "expense",
      title: "Packaging Labels",
      category: "Supplies & Packaging",
      amount: 18,
      description: "Thermal labels",
      paymentMethod: "Bank",
      status: "Paid",
    });

    const filtered = await ExpenseService.getAccountingOverview({
      type: "expense",
      category: "Utilities & Cold Chain",
    });
    expect(filtered.categories).toContain("Utilities & Cold Chain");
    expect(filtered.categories).toContain("Supplies & Packaging");
    expect(filtered.entries.some((e) => e.id === `exp:${tempExpense.id}`)).toBe(true);
    expect(filtered.entries.some((e) => e.id === `exp:${otherExpense.id}`)).toBe(false);

    const incomeList = await ExpenseService.getAccountingOverview({ type: "income" });
    const payEntry = incomeList.entries.find((e) => e.id.startsWith("pay:"));
    expect(payEntry).toBeDefined();
    await expect(ExpenseService.deleteExpense(payEntry!.id)).rejects.toMatchObject({
      code: "IMMUTABLE_ENTRY",
    });

    const deleted = await ExpenseService.deleteExpense(`exp:${tempExpense.id}`);
    expect(deleted).toEqual({ ok: true, id: `exp:${tempExpense.id}` });

    const afterDelete = await ExpenseService.getAccountingOverview({
      type: "expense",
      category: "Utilities & Cold Chain",
    });
    expect(afterDelete.entries.some((e) => e.id === `exp:${tempExpense.id}`)).toBe(false);
  });

  it("31. Tracks channel breakdown, customer receivables, and partial/full settlements on Payments", async () => {
    // Create a supplier PO with zero initial payment -> creates bal: payable
    const creditPo = await PurchaseService.create({
      supplierId,
      items: [{ medicineId, orderedQty: 2, unitCost: 20 }],
      paidAmount: 0,
      paymentMethod: "Bank Transfer",
    });
    expect(creditPo.paymentStatus).toBe("Pending");

    // Create a partial POS sale via Mobile Money -> creates rec: receivable
    const partialSale = await SalesService.createSale({
      customerName: "Credit Patient",
      items: [{ medicineId, quantity: 2 }],
      discount: 0,
      paymentMethod: "Mobile Money",
      amountPaid: 20,
    });
    expect(partialSale.status).toBe("Partial");
    const saleBalance = Number((partialSale.total - partialSale.amountPaid).toFixed(2));
    expect(saleBalance).toBeGreaterThan(0);

    const before = await ExpenseService.getAccountingOverview({ status: "Outstanding" });
    expect(before.entries.some((e) => e.id === `bal:${creditPo.id}` && e.category === "Supplier Payable")).toBe(true);
    expect(before.entries.some((e) => e.id === `rec:${partialSale.id}` && e.category === "Customer Receivable")).toBe(true);
    expect(before.summary.payableOutstanding).toBeGreaterThanOrEqual(40);
    expect(before.summary.receivableOutstanding).toBeGreaterThanOrEqual(saleBalance);
    expect(before.paymentBreakdown.some((ch) => ch.method === "Cash")).toBe(true);

    // Over-payment must be rejected
    await expect(
      ExpenseService.settleEntry(`bal:${creditPo.id}`, { paymentMethod: "Cash", amount: 9999 })
    ).rejects.toMatchObject({ code: "INVALID_PAYMENT_AMOUNT" });

    // Partial settlement on supplier payable (15 of 40) via Cash
    const partPoRes = await ExpenseService.settleEntry(`bal:${creditPo.id}`, {
      paymentMethod: "Cash",
      amount: 15,
      reference: "CASH-VOUCHER-15",
    });
    expect(partPoRes.status).toBe("Partial");
    expect(partPoRes.remainingBalance).toBe(25);
    expect((await PurchaseService.getById(creditPo.id)).paymentStatus).toBe("Partial");

    // Final settlement on supplier payable (remaining 25) via Mobile Money
    const finalPoRes = await ExpenseService.settleEntry(`bal:${creditPo.id}`, {
      paymentMethod: "Mobile Money",
    });
    expect(finalPoRes.status).toBe("Paid");
    expect(finalPoRes.remainingBalance).toBe(0);
    expect((await PurchaseService.getById(creditPo.id)).paymentStatus).toBe("Paid");

    // Full settlement on customer receivable via Card
    const recRes = await ExpenseService.settleEntry(`rec:${partialSale.id}`, {
      paymentMethod: "Card",
      reference: "POS-CARD-FINAL",
    });
    expect(recRes.status).toBe("Paid");
    expect(recRes.remainingBalance).toBe(0);
    const updatedSale = await SalesService.getById(partialSale.id);
    expect(updatedSale.status).toBe("Completed");
    expect(updatedSale.amountPaid).toBe(updatedSale.total);

    const after = await ExpenseService.getAccountingOverview({ status: "Outstanding" });
    expect(after.entries.some((e) => e.id === `bal:${creditPo.id}`)).toBe(false);
    expect(after.entries.some((e) => e.id === `rec:${partialSale.id}`)).toBe(false);
  });

  it("32. Computes Profit & Loss COGS, margins, expense categories, and date filtering from SQLite", async () => {
    const overview = await ExpenseService.getAccountingOverview();
    const pl = overview.profitLoss;

    expect(pl.salesCount).toBeGreaterThanOrEqual(3);
    expect(pl.returnsCount).toBeGreaterThanOrEqual(1);
    expect(pl.grossSales).toBeGreaterThan(0);
    expect(pl.salesReturns).toBeGreaterThan(0);
    expect(pl.cogs).toBeGreaterThan(0);
    expect(pl.restockedCogsCredit).toBeGreaterThan(0);

    // Accrual P&L identity checks
    expect(pl.netSalesRevenue).toBeCloseTo(pl.grossSales - pl.salesDiscounts - pl.salesReturns, 2);
    expect(pl.totalOperatingRevenue).toBeCloseTo(pl.netSalesRevenue + pl.otherIncome, 2);
    expect(pl.cogs).toBeCloseTo(Math.max(0, pl.grossCogs - pl.restockedCogsCredit), 2);
    expect(pl.grossProfit).toBeCloseTo(pl.totalOperatingRevenue - pl.cogs, 2);
    expect(pl.netOperatingProfit).toBeCloseTo(pl.grossProfit - pl.totalOperatingExpenses, 2);

    // Sales Refunds are deducted under returns, not double-counted in operating expenses
    expect(pl.expenseBreakdown.some((e) => e.category === "Sales Refunds")).toBe(false);
    expect(pl.expenseBreakdown.some((e) => e.category === "Utilities & Cold Chain")).toBe(true);

    // Date range filter narrows both ledger and accrual P&L statement
    const emptyPeriod = await ExpenseService.getAccountingOverview({
      dateFrom: "2099-01-01",
      dateTo: "2099-12-31",
    });
    expect(emptyPeriod.entries.length).toBe(0);
    expect(emptyPeriod.profitLoss.totalOperatingRevenue).toBe(0);
    expect(emptyPeriod.profitLoss.cogs).toBe(0);
    expect(emptyPeriod.profitLoss.totalOperatingExpenses).toBe(0);
    expect(emptyPeriod.profitLoss.netOperatingProfit).toBe(0);
  });

  it("33. Generates SQLite Sales Report analytics, product margins, channel splits, and filters", async () => {
    const full = await ReportService.getSalesReport();
    expect(full.summary.receiptCount).toBeGreaterThanOrEqual(4);
    expect(full.summary.totalBilled).toBeGreaterThan(0);
    expect(full.summary.netSalesRevenue).toBeCloseTo(
      full.summary.totalBilled - full.summary.totalRefunded,
      2
    );
    expect(full.summary.grossProfit).toBeCloseTo(
      full.summary.netSalesRevenue - full.summary.totalCogs,
      2
    );
    expect(full.summary.totalUnitsSold).toBeGreaterThanOrEqual(4);

    expect(full.paymentBreakdown.length).toBeGreaterThanOrEqual(1);
    expect(full.dailySeries.length).toBeGreaterThanOrEqual(1);
    expect(full.topMedicines.some((m) => m.medicineId === medicineId && m.quantitySold > 0)).toBe(true);
    expect(full.cashierBreakdown.length).toBeGreaterThanOrEqual(1);
    expect(full.records.length).toBe(full.summary.receiptCount);

    // Payment method + search filtering in SQLite
    const momoFiltered = await ReportService.getSalesReport({
      paymentMethod: "Mobile Money",
      search: "Credit Patient",
    });
    expect(momoFiltered.records.length).toBe(1);
    expect(momoFiltered.records[0].customerName).toBe("Credit Patient");
    expect(momoFiltered.records[0].paymentMethod).toBe("Mobile Money");

    // Date range filter
    const futureEmpty = await ReportService.getSalesReport({
      dateFrom: "2099-01-01",
      dateTo: "2099-12-31",
    });
    expect(futureEmpty.summary.receiptCount).toBe(0);
    expect(futureEmpty.records.length).toBe(0);
    expect(futureEmpty.topMedicines.length).toBe(0);
  });

  it("34. Generates SQLite Inventory Report valuation, 30d velocity, category mix, and filters", async () => {
    const full = await ReportService.getInventoryReport();
    expect(full.summary.totalSkus).toBeGreaterThanOrEqual(2);
    expect(full.summary.totalUnitsOnHand).toBeGreaterThan(0);
    expect(full.summary.totalRetailValuation).toBeGreaterThan(full.summary.totalCostValuation);
    expect(full.summary.potentialProfit).toBeCloseTo(
      full.summary.totalRetailValuation - full.summary.totalCostValuation,
      2
    );
    expect(full.summary.unitsSold30d).toBeGreaterThanOrEqual(4);
    expect(full.categoryBreakdown.length).toBeGreaterThanOrEqual(2);
    expect(full.items.length).toBe(full.summary.totalSkus);

    const lowFiltered = await ReportService.getInventoryReport({
      stockStatus: "out-of-stock",
      sortBy: "name-asc",
    });
    expect(lowFiltered.items.some((i) => i.id === expiredMedId)).toBe(true);
    expect(lowFiltered.items.every((i) => i.stockStatus === "out-of-stock")).toBe(true);

    const searchRes = await ReportService.getInventoryReport({ search: "Amox", sortBy: "turnover-desc" });
    expect(searchRes.items.some((i) => i.id === medicineId && i.unitsSold30d > 0)).toBe(true);
  });

  it("35. Generates SQLite Financial Report cashflow series, ratios, P&L highlights, and filters", async () => {
    const report = await ReportService.getFinancialReport();
    expect(report.entries.length).toBeGreaterThanOrEqual(5);
    expect(report.dailyCashflowSeries.length).toBeGreaterThanOrEqual(1);
    expect(report.ratios.netSettledCashflow).toBeCloseTo(
      report.summary.paidIncome - report.summary.paidExpenses,
      2
    );
    expect(report.ratios.collectionRatePct).toBeGreaterThan(0);
    expect(report.profitLoss.grossProfit).toBeCloseTo(
      report.profitLoss.totalOperatingRevenue - report.profitLoss.cogs,
      2
    );

    const expensesOnly = await ReportService.getFinancialReport({
      type: "expense",
      category: "Utilities & Cold Chain",
    });
    expect(expensesOnly.entries.length).toBeGreaterThanOrEqual(1);
    expect(expensesOnly.entries.every((e) => e.type === "expense" && e.category === "Utilities & Cold Chain")).toBe(
      true
    );

    const emptyPeriod = await ReportService.getFinancialReport({
      dateFrom: "2099-01-01",
      dateTo: "2099-12-31",
    });
    expect(emptyPeriod.entries.length).toBe(0);
    expect(emptyPeriod.dailyCashflowSeries.length).toBe(0);
    expect(emptyPeriod.ratios.netSettledCashflow).toBe(0);
  });

  it("36. Generates SQLite Purchases Report procurement totals, fulfillment rates, and filters", async () => {
    const full = await ReportService.getPurchasesReport();
    expect(full.summary.poCount).toBeGreaterThanOrEqual(2);
    expect(full.summary.totalProcurementCost).toBeGreaterThan(0);
    expect(full.summary.totalPaid).toBeGreaterThan(0);
    expect(full.supplierBreakdown.some((s) => s.supplierId === supplierId)).toBe(true);
    expect(full.topPurchasedMedicines.some((m) => m.medicineId === medicineId)).toBe(true);
    expect(full.records.length).toBe(full.summary.poCount);

    const receivedOnly = await ReportService.getPurchasesReport({
      supplierId,
      deliveryStatus: "Received",
    });
    expect(receivedOnly.records.length).toBeGreaterThanOrEqual(1);
    expect(receivedOnly.records.every((r) => r.deliveryStatus === "Received" && r.supplierId === supplierId)).toBe(true);
  });

  it("37. Generates SQLite Expiry Report risk exposure, batch counts, and status filters", async () => {
    const expiredSample = await MedicineService.create({
      name: "Expired Audit Drops",
      genericName: "Test Drops",
      categoryName: "Respiratory",
      dosageForm: "Drops",
      costPrice: 10,
      sellingPrice: 15,
      initialBatch: {
        batchNumber: "EXP-RPT-1",
        quantity: 4,
        expiryDate: "2020-01-01",
      },
    });
    const soonIso = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const soonSample = await MedicineService.create({
      name: "Expiring Soon Tablet",
      genericName: "Test Tablet",
      categoryName: "Analgesics",
      dosageForm: "Tablet",
      costPrice: 5,
      sellingPrice: 9,
      initialBatch: {
        batchNumber: "SOON-RPT-1",
        quantity: 6,
        expiryDate: soonIso,
      },
    });

    const flagged = await ReportService.getExpiryReport({ status: "all-flagged" });
    expect(flagged.summary.expiredBatchCount).toBeGreaterThanOrEqual(1);
    expect(flagged.summary.expiringSoonBatchCount).toBeGreaterThanOrEqual(1);
    expect(flagged.summary.expiredCostValue).toBeGreaterThanOrEqual(40);
    expect(flagged.summary.expiringCostValue).toBeGreaterThanOrEqual(30);
    expect(flagged.batches.some((b) => b.medicineId === expiredSample.id && b.status === "expired")).toBe(true);
    expect(flagged.batches.some((b) => b.medicineId === soonSample.id && b.status === "expiring")).toBe(true);

    const healthyOnly = await ReportService.getExpiryReport({ status: "healthy" });
    expect(healthyOnly.batches.length).toBeGreaterThanOrEqual(1);
    expect(healthyOnly.batches.every((b) => b.status === "healthy")).toBe(true);
  });

  it("38. Generates SQLite Customers Report spend rankings, walk-in totals, and segments", async () => {
    const full = await ReportService.getCustomersReport({ sortBy: "spend-desc" });
    expect(full.summary.totalCustomers).toBeGreaterThanOrEqual(1);
    expect(full.summary.walkInOrdersCount).toBeGreaterThanOrEqual(1);
    expect(full.summary.walkInSpend).toBeGreaterThan(0);
    expect(full.records.length).toBe(full.summary.totalCustomers);

    const futureEmpty = await ReportService.getCustomersReport({
      dateFrom: "2099-01-01",
      dateTo: "2099-12-31",
    });
    expect(futureEmpty.summary.registeredOrdersCount).toBe(0);
    expect(futureEmpty.summary.walkInOrdersCount).toBe(0);
  });

  it("39. Enriches Master Data Categories overview with live SQLite masterCounts, stock valuation, and sort", async () => {
    const byValue = await MedicineService.getCategoriesOverview({ sortBy: "value-desc" });
    expect(byValue.masterCounts.categories).toBe(byValue.summary.totalCategories);
    expect(byValue.masterCounts.units).toBeGreaterThanOrEqual(1);
    expect(byValue.masterCounts.dosageForms).toBeGreaterThanOrEqual(1);
    expect(byValue.masterCounts.paymentMethods).toBeGreaterThanOrEqual(1);
    expect(byValue.categories.length).toBeGreaterThanOrEqual(2);
    expect(byValue.categories[0].retailStockValue).toBeGreaterThanOrEqual(byValue.categories[1].retailStockValue);
    expect(byValue.categories.some((c) => c.totalUnits > 0)).toBe(true);

    const byMeds = await MedicineService.getCategoriesOverview({ sortBy: "medicines-desc" });
    expect(byMeds.categories[0].medicineCount).toBeGreaterThanOrEqual(byMeds.categories[1].medicineCount);
  });

  it("40. Manages Units, Dosage Forms, and Payment Methods in SQLite with duplicate and in-use guards", async () => {
    const unitsOverview = await MedicineService.getMasterOptionsOverview({ kind: "unit" });
    expect(unitsOverview.summary.totalOptions).toBeGreaterThanOrEqual(1);
    expect(unitsOverview.masterCounts.categories).toBeGreaterThanOrEqual(4);

    const payOverview = await MedicineService.getMasterOptionsOverview({ kind: "paymentMethod" });
    const cashMethod = payOverview.options.find((o) => o.name === "Cash")!;
    expect(cashMethod).toBeDefined();
    expect(cashMethod.usageCount).toBeGreaterThan(0);

    // Deleting an in-use payment method must fail cleanly
    await expect(MedicineService.deleteMasterOption(cashMethod.id)).rejects.toMatchObject({
      code: "MASTER_OPTION_IN_USE",
    });

    // Duplicate master option (case-insensitive) must be rejected
    await expect(
      MedicineService.createMasterOption({ kind: "paymentMethod", name: "cash", description: "Dup" })
    ).rejects.toMatchObject({ code: "DUPLICATE_MASTER_OPTION" });

    // Full CRUD lifecycle on a dosage form option
    const createdForm = await MedicineService.createMasterOption({
      kind: "dosageForm",
      name: "Inhaler",
      description: "Metered-dose respiratory spray",
    });
    const updatedForm = await MedicineService.updateMasterOption(createdForm.id, {
      name: "MDI Inhaler",
      description: "Metered-dose inhaler canister",
    });
    expect(updatedForm.name).toBe("MDI Inhaler");

    const toggledForm = await MedicineService.toggleMasterOption(createdForm.id);
    expect(toggledForm.active).toBe(false);

    const inactiveForms = await MedicineService.getMasterOptionsOverview({
      kind: "dosageForm",
      status: "inactive",
      search: "MDI",
    });
    expect(inactiveForms.options.some((o) => o.id === createdForm.id)).toBe(true);

    const deletedForm = await MedicineService.deleteMasterOption(createdForm.id);
    expect(deletedForm).toEqual({ ok: true, id: createdForm.id });
  });

  it("41. Generates low-stock, expiry, and payment notifications and persists read/dismiss state in SQLite", async () => {
    const dueExp = await ExpenseService.create({
      type: "expense",
      title: "Water Utility Bill",
      category: "Utilities & Cold Chain",
      amount: 85,
      description: "Monthly branch water",
      paymentMethod: "Cash",
      status: "Outstanding",
    });

    const initial = await NotificationService.getAll();
    expect(initial.summary.total).toBeGreaterThanOrEqual(3);
    expect(initial.summary.expiryCount).toBeGreaterThanOrEqual(1);
    expect(initial.summary.lowStockCount).toBeGreaterThanOrEqual(1);
    expect(initial.summary.paymentCount).toBeGreaterThanOrEqual(1);
    const payNotifId = `pay-exp-${dueExp.id}`;
    expect(initial.items.some((n) => n.id === payNotifId && !n.read)).toBe(true);

    // Mark single notification read and verify SQLite persistence
    await NotificationService.markRead(payNotifId, true);
    const unreadPayment = await NotificationService.getAll({ type: "payment", status: "unread" });
    expect(unreadPayment.items.some((n) => n.id === payNotifId)).toBe(false);

    // Dismiss notification, verify it moves to dismissed, then restore
    await NotificationService.dismiss(payNotifId);
    const dismissedView = await NotificationService.getAll({ status: "dismissed" });
    expect(dismissedView.items.some((n) => n.id === payNotifId)).toBe(true);

    await NotificationService.restoreAll();
    const afterRestore = await NotificationService.getAll({ type: "payment" });
    expect(afterRestore.items.some((n) => n.id === payNotifId)).toBe(true);

    // Bulk mark all read
    await NotificationService.markAllRead("all");
    const afterAllRead = await NotificationService.getAll();
    expect(afterAllRead.summary.unread).toBe(0);
  });

  it("42. Paginates and filters SQLite Activity Logs by category, actor, search, and date", async () => {
    const overview = await ReportService.getActivityLogsOverview({ page: 1, pageSize: 10 });
    expect(overview.summary.totalLogs).toBeGreaterThanOrEqual(10);
    expect(overview.summary.salesCount).toBeGreaterThanOrEqual(1);
    expect(overview.summary.inventoryCount).toBeGreaterThanOrEqual(1);
    expect(overview.summary.financialCount).toBeGreaterThanOrEqual(1);
    expect(overview.actors.length).toBeGreaterThanOrEqual(1);
    expect(overview.logs.length).toBeLessThanOrEqual(10);
    expect(overview.pagination.totalFiltered).toBe(overview.summary.totalLogs);

    const salesOnly = await ReportService.getActivityLogsOverview({ category: "sales", pageSize: 50 });
    expect(salesOnly.logs.length).toBe(overview.summary.salesCount);
    expect(salesOnly.logs.every((l) => l.category === "sales")).toBe(true);
    expect(salesOnly.logs.some((l) => l.entity === "Sale" && Boolean(l.href?.startsWith("/dashboard/sales/")))).toBe(
      true
    );

    const finSearch = await ReportService.getActivityLogsOverview({
      category: "financial",
      search: "Water Utility Bill",
    });
    expect(finSearch.logs.length).toBeGreaterThanOrEqual(1);

    const futureEmpty = await ReportService.getActivityLogsOverview({
      dateFrom: "2099-01-01",
      dateTo: "2099-12-31",
    });
    expect(futureEmpty.logs.length).toBe(0);
    expect(futureEmpty.summary.totalLogs).toBe(0);
  });

  it("43. Persists core and extended PharmacySettings, toggles alert rules, and manages staff roles in SQLite", async () => {
    const initial = await SettingsService.get();
    expect(initial.pharmacyName).toBeTruthy();
    expect(initial.allowPartialPayments).toBe(true);
    expect(initial.notifyLowStock).toBe(true);
    expect(initial.notifyExpiry).toBe(true);
    expect(initial.sessionTimeoutMinutes).toBe(30);

    const updated = await SettingsService.update({
      pharmacyName: "PharmaCare East Legon Flagship",
      taxRate: 2.5,
      ownerEmail: "lead@pharmacare.gh",
      ownerPhone: "+233 24 000 1111",
      allowPartialPayments: false,
      notifyLowStock: false,
      notifyExpiry: false,
      sessionTimeoutMinutes: 45,
      autoBackupEnabled: false,
      autoBackupIntervalMinutes: 120,
    });
    expect(updated.pharmacyName).toBe("PharmaCare East Legon Flagship");
    expect(updated.taxRate).toBe(2.5);
    expect(updated.ownerEmail).toBe("lead@pharmacare.gh");
    expect(updated.allowPartialPayments).toBe(false);
    expect(updated.notifyLowStock).toBe(false);
    expect(updated.notifyExpiry).toBe(false);
    expect(updated.sessionTimeoutMinutes).toBe(45);
    expect(updated.autoBackupEnabled).toBe(false);
    expect(updated.autoBackupIntervalMinutes).toBe(120);

    // Notification toggles filter live SQLite alerts cleanly
    const alertsSuppressed = await NotificationService.getAll();
    expect(alertsSuppressed.summary.lowStockCount).toBe(0);
    expect(alertsSuppressed.summary.expiryCount).toBe(0);

    await SettingsService.update({ notifyLowStock: true, notifyExpiry: true, taxRate: 0 });
    const alertsRestored = await NotificationService.getAll();
    expect(alertsRestored.summary.lowStockCount).toBeGreaterThanOrEqual(1);
    expect(alertsRestored.summary.expiryCount).toBeGreaterThanOrEqual(1);

    // Non-admin user cannot mutate global settings
    const staffUsers = await AuthenticationService.listUsers();
    const cashier = staffUsers.find((u) => u.role === "CASHIER");
    if (cashier) {
      await expect(SettingsService.update({ pharmacyName: "Blocked" }, cashier)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
  });

  it("44. Filters purchases, supplier/customer history, movements, prescriptions, dispensing, and returns by date range", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const pastDate = "2020-01-01";

    const [
      purchasesToday,
      purchasesPast,
      supplierHistToday,
      supplierHistPast,
      customerHistToday,
      customerHistPast,
      movementsToday,
      movementsPast,
      rxToday,
      rxPast,
      dispToday,
      dispPast,
      returnsToday,
      returnsPast,
    ] = await Promise.all([
      PurchaseService.getCatalog({ dateFrom: today, dateTo: today }),
      PurchaseService.getCatalog({ dateFrom: pastDate, dateTo: pastDate }),
      SupplierService.getPurchaseHistory({ dateFrom: today, dateTo: today }),
      SupplierService.getPurchaseHistory({ dateFrom: pastDate, dateTo: pastDate }),
      CustomerService.getPurchaseHistory({ dateFrom: today, dateTo: today }),
      CustomerService.getPurchaseHistory({ dateFrom: pastDate, dateTo: pastDate }),
      InventoryService.getMovementsCatalog({ dateFrom: today, dateTo: today }),
      InventoryService.getMovementsCatalog({ dateFrom: pastDate, dateTo: pastDate }),
      PrescriptionService.getCatalog({ dateFrom: today, dateTo: today }),
      PrescriptionService.getCatalog({ dateFrom: pastDate, dateTo: pastDate }),
      PrescriptionService.getDispensingHistory({ dateFrom: today, dateTo: today }),
      PrescriptionService.getDispensingHistory({ dateFrom: pastDate, dateTo: pastDate }),
      SalesService.getReturnsData({ dateFrom: today, dateTo: today }),
      SalesService.getReturnsData({ dateFrom: pastDate, dateTo: pastDate }),
    ]);

    expect(purchasesToday.purchases.length).toBeGreaterThanOrEqual(1);
    expect(purchasesPast.purchases.length).toBe(0);

    expect(supplierHistToday.records.length).toBeGreaterThanOrEqual(1);
    expect(supplierHistPast.records.length).toBe(0);

    expect(customerHistToday.records.length).toBeGreaterThanOrEqual(1);
    expect(customerHistPast.records.length).toBe(0);

    expect(movementsToday.movements.length).toBeGreaterThanOrEqual(1);
    expect(movementsPast.movements.length).toBe(0);

    expect(rxToday.prescriptions.length).toBeGreaterThanOrEqual(1);
    expect(rxPast.prescriptions.length).toBe(0);

    expect(dispToday.records.length).toBeGreaterThanOrEqual(1);
    expect(dispPast.records.length).toBe(0);

    expect(returnsToday.returns.length).toBeGreaterThanOrEqual(1);
    expect(returnsPast.returns.length).toBe(0);
  });
});
