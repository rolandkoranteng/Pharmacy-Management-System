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
    adminPassword = updatedPassword;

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
    expect(amox.stockRetailValue).toBeCloseTo(amox.sellableStock * amox.sellingPrice, 2);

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

    // A balance owed needs a registered customer for every payment method, not just Cash
    await expect(
      SalesService.createSale({
        customerName: "Walk-in",
        items: [{ medicineId, quantity: 1 }],
        discount: 0,
        paymentMethod: "Mobile Money",
        amountPaid: 1,
      })
    ).rejects.toMatchObject({ code: "INSUFFICIENT_PAYMENT" });

    // Create a partial POS sale via Mobile Money for a registered customer -> creates rec: receivable
    const creditCustomer = await CustomerService.create({ fullName: "Credit Patient", phone: "0241112222" });
    const partialSale = await SalesService.createSale({
      customerId: creditCustomer.id,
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
    expect(unitsOverview.summary.totalOptions).toBeGreaterThanOrEqual(18);
    expect(unitsOverview.options.some((u) => u.name === "Piece")).toBe(true);
    expect(unitsOverview.options.some((u) => u.name === "Bottle")).toBe(true);
    expect(unitsOverview.options.some((u) => u.name === "Vial")).toBe(true);
    expect(unitsOverview.masterCounts.dosageForms).toBeGreaterThanOrEqual(15);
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

  it("45. Allows creating and updating medicines with custom category, dosage form, and unit of measurement", async () => {
    const firstCustom = await MedicineService.create({
      name: "Nicotine Transdermal 14mg",
      genericName: "Nicotine",
      categoryName: "  Dermatology  ",
      dosageForm: "  Patch ",
      unit: " Box (50s) ",
      costPrice: 25,
      sellingPrice: 40,
      reorderLevel: 5,
    });

    expect(firstCustom.category).toBe("Dermatology");
    expect(firstCustom.dosageForm).toBe("Patch");
    expect(firstCustom.unit).toBe("Box (50s)");

    const categoriesAfterCreate = await MedicineService.getCategoriesOverview({});
    const dermCats = categoriesAfterCreate.categories.filter(
      (c) => c.name.toLowerCase() === "dermatology"
    );
    expect(dermCats).toHaveLength(1);
    expect(dermCats[0].medicineCount).toBeGreaterThanOrEqual(1);

    const dosageAfterCreate = await MedicineService.getMasterOptionsOverview({ kind: "dosageForm" });
    expect(dosageAfterCreate.options.filter((o) => o.name.toLowerCase() === "patch")).toHaveLength(1);

    const unitsAfterCreate = await MedicineService.getMasterOptionsOverview({ kind: "unit" });
    expect(unitsAfterCreate.options.filter((o) => o.name.toLowerCase() === "box (50s)")).toHaveLength(1);

    // Reusing the custom values with different casing reuses the canonical entries without duplicates
    const secondCustom = await MedicineService.create({
      name: "Lidocaine Patch 5%",
      genericName: "Lidocaine",
      categoryName: "dermatology",
      dosageForm: "patch",
      unit: "box (50s)",
      costPrice: 30,
      sellingPrice: 48,
      reorderLevel: 5,
    });

    expect(secondCustom.category).toBe("Dermatology");
    expect(secondCustom.dosageForm).toBe("Patch");
    expect(secondCustom.unit).toBe("Box (50s)");

    const categoriesAfterReuse = await MedicineService.getCategoriesOverview({});
    expect(categoriesAfterReuse.categories.filter((c) => c.name.toLowerCase() === "dermatology")).toHaveLength(1);

    // Updating a medicine with new custom category, dosage form, and unit registers those too
    const updatedCustom = await MedicineService.update(firstCustom.id, {
      categoryName: "Ophthalmology",
      dosageForm: "Eye Implant",
      unit: "Sterile Pack",
    });

    expect(updatedCustom.category).toBe("Ophthalmology");
    expect(updatedCustom.dosageForm).toBe("Eye Implant");
    expect(updatedCustom.unit).toBe("Sterile Pack");

    const categoriesAfterUpdate = await MedicineService.getCategoriesOverview({});
    expect(categoriesAfterUpdate.categories.some((c) => c.name === "Ophthalmology")).toBe(true);
    const dosageAfterUpdate = await MedicineService.getMasterOptionsOverview({ kind: "dosageForm" });
    expect(dosageAfterUpdate.options.some((o) => o.name === "Eye Implant")).toBe(true);
    const unitsAfterUpdate = await MedicineService.getMasterOptionsOverview({ kind: "unit" });
    expect(unitsAfterUpdate.options.some((o) => o.name === "Sterile Pack")).toBe(true);
  });

  it("46. Auto-generates unique SKUs cleanly on blank input and guards against duplicate SKU or barcode", async () => {
    const medA = await MedicineService.create({
      name: "Zinc Sulphate 20mg",
      genericName: "Zinc Sulphate",
      sku: "",
      barcode: "8901112223334",
      categoryName: "Vitamins & Supplements",
      dosageForm: "Tablet",
      unit: "Strip",
      costPrice: 5,
      sellingPrice: 10,
    });
    const medB = await MedicineService.create({
      name: "ORS Sachet Lemon",
      genericName: "Oral Rehydration Salts",
      sku: "",
      categoryName: "Gastrointestinal",
      dosageForm: "Oral Powder",
      unit: "Sachet",
      costPrice: 2,
      sellingPrice: 5,
    });

    expect(medA.sku).toMatch(/^MED-/);
    expect(medB.sku).toMatch(/^MED-/);
    expect(medA.sku).not.toBe(medB.sku);

    await expect(
      MedicineService.create({
        name: "Duplicate SKU Item",
        genericName: "Test",
        sku: medA.sku,
        categoryName: "Analgesics",
        dosageForm: "Tablet",
        unit: "Strip",
        costPrice: 5,
        sellingPrice: 10,
      })
    ).rejects.toMatchObject({ code: "DUPLICATE_SKU" });

    await expect(
      MedicineService.create({
        name: "Duplicate Barcode Item",
        genericName: "Test",
        barcode: "8901112223334",
        categoryName: "Analgesics",
        dosageForm: "Tablet",
        unit: "Strip",
        costPrice: 5,
        sellingPrice: 10,
      })
    ).rejects.toMatchObject({ code: "DUPLICATE_BARCODE" });

    // Blank sku during update must preserve existing SKU rather than writing ""
    const preserved = await MedicineService.update(medB.id, { sku: "", name: "ORS Sachet Orange" });
    expect(preserved.sku).toBe(medB.sku);

    await expect(MedicineService.update(medB.id, { sku: medA.sku })).rejects.toMatchObject({
      code: "DUPLICATE_SKU",
    });

    // Archived medicine SKU still triggers clear DUPLICATE_SKU guidance
    await MedicineService.archive(medA.id);
    await expect(
      MedicineService.create({
        name: "Reuse Archived SKU",
        genericName: "Test",
        sku: medA.sku,
        categoryName: "Analgesics",
        dosageForm: "Tablet",
        unit: "Strip",
        costPrice: 5,
        sellingPrice: 10,
      })
    ).rejects.toMatchObject({ code: "DUPLICATE_SKU" });
  });

  it("47. Filters archived medicines, restores them, and permanently deletes unused medicines to free SKUs", async () => {
    const tempMed = await MedicineService.create({
      name: "Temporary Sample Item",
      genericName: "Sample",
      sku: "MED-TEMP-9001",
      categoryName: "Analgesics",
      dosageForm: "Tablet",
      unit: "Strip",
      costPrice: 4,
      sellingPrice: 8,
      initialBatch: {
        batchNumber: "TMP-B1",
        quantity: 12,
        expiryDate: "2028-06-01",
      },
    });

    await MedicineService.archive(tempMed.id);

    const archivedCat = await MedicineService.getCatalog({ status: "archived", search: "MED-TEMP-9001" });
    expect(archivedCat.medicines.some((m) => m.id === tempMed.id && m.isActive === false)).toBe(true);
    expect(archivedCat.summary.archivedMedicines).toBeGreaterThanOrEqual(1);

    await MedicineService.restore(tempMed.id);
    const activeCat = await MedicineService.getCatalog({ status: "active", search: "MED-TEMP-9001" });
    expect(activeCat.medicines.some((m) => m.id === tempMed.id && m.isActive === true)).toBe(true);

    // Permanent deletion removes unused medicine + batches/movements and frees its SKU
    const deleted = await MedicineService.deletePermanent(tempMed.id);
    expect(deleted).toEqual({ ok: true, id: tempMed.id });

    const recreatedWithFreedSku = await MedicineService.create({
      name: "Replacement Item Using Freed SKU",
      genericName: "Replacement",
      sku: "MED-TEMP-9001",
      categoryName: "Analgesics",
      dosageForm: "Tablet",
      unit: "Strip",
      costPrice: 6,
      sellingPrice: 12,
    });
    expect(recreatedWithFreedSku.sku).toBe("MED-TEMP-9001");

    // Medicine with historical sales/purchases/prescriptions must be protected from hard delete
    await expect(MedicineService.deletePermanent(medicineId)).rejects.toMatchObject({
      code: "MEDICINE_IN_USE",
    });
  });

  it("48. Stores and serves offline medicine images in SQLite across catalog, details, POS, updates, and removal", async () => {
    const sampleDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const updatedDataUrl =
      "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

    const created = await MedicineService.create({
      name: "Photo Med Cough Syrup",
      genericName: "Dextromethorphan",
      categoryName: "Respiratory",
      dosageForm: "Syrup",
      unit: "Bottle",
      costPrice: 12,
      sellingPrice: 20,
      imageUrl: sampleDataUrl,
    });

    expect(created.imageUrl).toBe(sampleDataUrl);

    const catalog = await MedicineService.getCatalog({ search: "Photo Med Cough Syrup" });
    expect(catalog.medicines.find((m) => m.id === created.id)?.imageUrl).toBe(sampleDataUrl);

    const pos = await SalesService.getPosCatalog();
    expect(pos.medicines.find((m) => m.id === created.id)?.imageUrl).toBe(sampleDataUrl);

    const updated = await MedicineService.update(created.id, { imageUrl: updatedDataUrl });
    expect(updated.imageUrl).toBe(updatedDataUrl);

    const cleared = await MedicineService.update(created.id, { imageUrl: "" });
    expect(cleared.imageUrl).toBe("");

    await expect(
      MedicineService.create({
        name: "Invalid Image Med",
        genericName: "Test",
        categoryName: "Analgesics",
        dosageForm: "Tablet",
        unit: "Strip",
        costPrice: 5,
        sellingPrice: 10,
        imageUrl: "https://example.com/not-offline.png",
      })
    ).rejects.toThrow(/valid image file/i);
  });

  it("49. Updates and safely deletes customers and suppliers with in-use guards", async () => {
    const tempCustomer = await CustomerService.create({
      fullName: "Temporary Patient",
      phone: "0200-000-001",
      allergies: "None known",
    });
    const updatedCustomer = await CustomerService.update(tempCustomer.id, {
      fullName: "Temporary Patient Updated",
      allergies: "Sulfa",
      notes: "Verified edit",
    });
    expect(updatedCustomer.fullName).toBe("Temporary Patient Updated");
    expect(updatedCustomer.allergies).toBe("Sulfa");

    const deletedCustomer = await CustomerService.delete(tempCustomer.id);
    expect(deletedCustomer).toEqual({ ok: true, id: tempCustomer.id });
    await expect(CustomerService.getById(tempCustomer.id)).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Customer linked to sales or prescriptions cannot be deleted
    const custCatalog = await CustomerService.getCatalog({});
    const linkedCustomer = custCatalog.customers.find((c) => c.ordersCount > 0 || c.prescriptionsCount > 0);
    expect(linkedCustomer).toBeDefined();
    await expect(CustomerService.delete(linkedCustomer!.id)).rejects.toMatchObject({
      code: "CUSTOMER_IN_USE",
    });

    const tempSupplier = await SupplierService.create({
      name: "Temp Pharma Wholesaler",
      contactPerson: "Kwaku Mensah",
      phone: "0240-111-222",
      paymentTerms: "Cash on Delivery",
    });
    const updatedSupplier = await SupplierService.update(tempSupplier.id, {
      name: "Temp Pharma Wholesaler Ltd",
      paymentTerms: "Net 15 Days",
    });
    expect(updatedSupplier.name).toBe("Temp Pharma Wholesaler Ltd");
    expect(updatedSupplier.paymentTerms).toBe("Net 15 Days");

    const deletedSupplier = await SupplierService.delete(tempSupplier.id);
    expect(deletedSupplier).toEqual({ ok: true, id: tempSupplier.id });
    await expect(SupplierService.getById(tempSupplier.id)).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Supplier with existing purchase orders cannot be deleted
    await expect(SupplierService.delete(supplierId)).rejects.toMatchObject({
      code: "SUPPLIER_IN_USE",
    });
  });

  it("50. Supports partial Cash credit sales for registered customers while enforcing Walk-in & Settings guards", async () => {
    await SettingsService.update({ allowPartialPayments: true });

    const creditCust = await CustomerService.create({
      fullName: "Kofi Credit Tester",
      phone: "0551-904-332",
    });

    // Registered customer Cash partial payment creates a Partial sale and Customer Receivable
    const partialCashSale = await SalesService.createSale({
      customerId: creditCust.id,
      customerName: creditCust.fullName,
      items: [{ medicineId, quantity: 2 }],
      discount: 0,
      paymentMethod: "Cash",
      amountPaid: 20,
    });
    expect(partialCashSale.status).toBe("Partial");
    expect(partialCashSale.amountPaid).toBe(20);
    expect(partialCashSale.change).toBe(0);
    expect(partialCashSale.total).toBeGreaterThan(20);

    const receivables = await ExpenseService.getAccountingOverview({ status: "Outstanding" });
    expect(receivables.entries.some((e) => e.id === `rec:${partialCashSale.id}`)).toBe(true);

    // Walk-in Cash underpayment must still be blocked
    await expect(
      SalesService.createSale({
        customerId: null,
        customerName: "Walk-in Customer",
        items: [{ medicineId, quantity: 1 }],
        discount: 0,
        paymentMethod: "Cash",
        amountPaid: 5,
      })
    ).rejects.toMatchObject({ code: "INSUFFICIENT_PAYMENT" });

    // When allowPartialPayments is disabled in Settings, even registered customer partial sales are blocked
    await SettingsService.update({ allowPartialPayments: false });
    await expect(
      SalesService.createSale({
        customerId: creditCust.id,
        customerName: creditCust.fullName,
        items: [{ medicineId, quantity: 1 }],
        discount: 0,
        paymentMethod: "Cash",
        amountPaid: 5,
      })
    ).rejects.toMatchObject({ code: "INSUFFICIENT_PAYMENT" });

    // Cleanly settle & restore setting
    await ExpenseService.settleEntry(`rec:${partialCashSale.id}`, { paymentMethod: "Cash" });
    await SettingsService.update({ allowPartialPayments: true });
  });

  it("51. Sets opening account balances and transfers funds without distorting Profit & Loss", async () => {
    const before = await ExpenseService.getAccountingOverview({});
    const cashBefore = before.paymentBreakdown.find((c) => c.method === "Cash")!.netSettled;
    const bankBefore = before.paymentBreakdown.find((c) => c.method === "Bank Transfer")!.netSettled;
    const profitBefore = before.profitLoss.netOperatingProfit;
    const otherIncomeBefore = before.profitLoss.otherIncome;
    const totalIncomeBefore = before.summary.totalIncome;
    const totalExpBefore = before.summary.totalExpenses;

    await ExpenseService.setOpeningBalances({
      balances: [
        { paymentMethod: "Cash", amount: 500 },
        { paymentMethod: "Bank Transfer", amount: 10000 },
      ],
      note: "Existing branch float",
    });

    // Updating opening balance replaces rather than duplicates
    await ExpenseService.setOpeningBalances({
      balances: [
        { paymentMethod: "Cash", amount: 600 },
        { paymentMethod: "Bank Transfer", amount: 10000 },
      ],
      note: "Updated branch float",
    });

    const afterOpen = await ExpenseService.getAccountingOverview({});
    const cashOpen = afterOpen.paymentBreakdown.find((c) => c.method === "Cash")!;
    const bankOpen = afterOpen.paymentBreakdown.find((c) => c.method === "Bank Transfer")!;

    expect(cashOpen.openingBalance).toBe(600);
    expect(cashOpen.netSettled).toBeCloseTo(cashBefore + 600, 2);
    expect(bankOpen.openingBalance).toBe(10000);
    expect(bankOpen.netSettled).toBeCloseTo(bankBefore + 10000, 2);
    expect(afterOpen.profitLoss.otherIncome).toBe(otherIncomeBefore);
    expect(afterOpen.profitLoss.netOperatingProfit).toBe(profitBefore);
    expect(afterOpen.summary.totalIncome).toBe(totalIncomeBefore);

    // Transfer 250 from Cash to Bank Transfer
    const xfer = await ExpenseService.transferFunds({
      fromMethod: "Cash",
      toMethod: "Bank Transfer",
      amount: 250,
      note: "Cash till deposit",
    });

    const afterTransfer = await ExpenseService.getAccountingOverview({});
    const cashAfter = afterTransfer.paymentBreakdown.find((c) => c.method === "Cash")!;
    const bankAfter = afterTransfer.paymentBreakdown.find((c) => c.method === "Bank Transfer")!;

    expect(cashAfter.netSettled).toBeCloseTo(cashOpen.netSettled - 250, 2);
    expect(bankAfter.netSettled).toBeCloseTo(bankOpen.netSettled + 250, 2);
    expect(afterTransfer.summary.totalAccountBalance).toBeCloseTo(afterOpen.summary.totalAccountBalance, 2);
    expect(afterTransfer.profitLoss.netOperatingProfit).toBe(profitBefore);
    expect(afterTransfer.summary.totalExpenses).toBe(totalExpBefore);

    // Paired transfer outflow cannot be partially deleted
    await expect(ExpenseService.deleteExpense(`exp:${xfer.outflowId}`)).rejects.toMatchObject({
      code: "IMMUTABLE_ENTRY",
    });
  });
  // ---------------------------------------------------------------------------------------------
  // Regression tests for the December 2026 review fixes (money, stock, prescriptions, auth, backup)
  // ---------------------------------------------------------------------------------------------

  async function regressionSetup(label: string, opts: { requiresPrescription?: boolean; qty?: number } = {}) {
    const admin = await AuthenticationService.login({ username: "admin", password: adminPassword });
    const med = await MedicineService.create(
      {
        name: `Regression ${label}`,
        genericName: `Generic ${label}`,
        categoryName: "Antibiotics",
        dosageForm: "Tablet",
        costPrice: 5,
        sellingPrice: 10,
        requiresPrescription: opts.requiresPrescription ?? false,
        initialBatch: { batchNumber: `REG-${label}`, quantity: opts.qty ?? 100, expiryDate: "2030-01-01" },
      },
      admin
    );
    return { admin, med };
  }

  async function stockOf(medId: string): Promise<number> {
    const prisma = await getPrisma();
    const batches = await prisma.medicineBatch.findMany({ where: { medicineId: medId } });
    return batches.reduce((s, b) => s + b.quantity, 0);
  }

  it("52. Blocks cashiers from selling prescription-only medicines and from large or invalid discounts", async () => {
    const { admin, med } = await regressionSetup("RX52", { requiresPrescription: true });
    const otc = (await regressionSetup("OTC52")).med;
    const cashier = await AuthenticationService.createUser(
      { fullName: "Regression Cashier", username: "regcashier52", password: "Password123", role: "CASHIER" },
      admin
    );

    await expect(
      SalesService.createSale(
        { customerName: "Walk-in", items: [{ medicineId: med.id, quantity: 1 }], discount: 0, paymentMethod: "Cash", amountPaid: 10 },
        cashier
      )
    ).rejects.toMatchObject({ code: "PRESCRIPTION_REQUIRED" });

    // Cashier discount cap (10%) on a 100.00 cart: 10 allowed, 10.01 refused
    const ok = await SalesService.createSale(
      { customerName: "Walk-in", items: [{ medicineId: otc.id, quantity: 10 }], discount: 10, paymentMethod: "Cash", amountPaid: 90 },
      cashier
    );
    expect(ok.total).toBe(90);
    await expect(
      SalesService.createSale(
        { customerName: "Walk-in", items: [{ medicineId: otc.id, quantity: 10 }], discount: 10.01, paymentMethod: "Cash", amountPaid: 100 },
        cashier
      )
    ).rejects.toMatchObject({ code: "DISCOUNT_NOT_ALLOWED" });

    // Nobody can discount more than the subtotal
    await expect(
      SalesService.createSale(
        { customerName: "Walk-in", items: [{ medicineId: otc.id, quantity: 1 }], discount: 50, paymentMethod: "Cash", amountPaid: 0 },
        admin
      )
    ).rejects.toMatchObject({ code: "INVALID_DISCOUNT" });

    // A pharmacist/admin may sell it on professional judgement, and it is audit-logged
    const sale = await SalesService.createSale(
      { customerName: "Walk-in", items: [{ medicineId: med.id, quantity: 1 }], discount: 0, paymentMethod: "Cash", amountPaid: 10 },
      admin
    );
    const prisma = await getPrisma();
    const audit = await prisma.auditLog.findFirst({ where: { action: "RX_ONLY_WITHOUT_PRESCRIPTION", entityId: sale.id } });
    expect(audit).not.toBeNull();
  });

  it("53. Computes refunds on the server (discount and tax apportioned) and credits unpaid balances first", async () => {
    const { admin, med } = await regressionSetup("RET53");
    await SettingsService.update({ taxRate: 10 }, admin);
    try {
      // 10 x 10.00 = 100.00, discount 20 -> 80.00, tax 10% -> 88.00 total: each unit is worth 8.80
      const customer = await CustomerService.create({ fullName: "Return Customer", phone: "0249990053" }, admin);
      const paid = await SalesService.createSale(
        { customerId: customer.id, customerName: "Return Customer", items: [{ medicineId: med.id, quantity: 10 }], discount: 20, paymentMethod: "Cash", amountPaid: 88 },
        admin
      );
      expect(paid.total).toBe(88);
      // Client asks for 88 back for one unit: server ignores it and refunds the unit's value
      const ret1 = await SalesService.processReturn(
        { saleId: paid.id, items: [{ medicineId: med.id, medicineName: med.name, quantity: 1, refundAmount: 88 }], reason: "Damaged", restock: true },
        admin
      );
      expect(ret1.totalRefund).toBe(8.8);
      expect(ret1.cashRefund).toBe(8.8);
      // Returning the remaining 9 gives back exactly what is left, with no rounding drift
      const ret2 = await SalesService.processReturn(
        { saleId: paid.id, items: [{ medicineId: med.id, medicineName: med.name, quantity: 9 }], reason: "Recall", restock: true },
        admin
      );
      expect(Number((ret1.totalRefund + ret2.totalRefund).toFixed(2))).toBe(88);
      expect((await SalesService.getById(paid.id, admin)).status).toBe("Returned");

      // Part-paid credit sale: 88.00 total, 30.00 paid, 58.00 owed. Returning 5 units (44.00) only
      // cancels debt; no cash goes back.
      const credit = await SalesService.createSale(
        { customerId: customer.id, customerName: "Return Customer", items: [{ medicineId: med.id, quantity: 10 }], discount: 20, paymentMethod: "Mobile Money", amountPaid: 30 },
        admin
      );
      expect(credit.status).toBe("Partial");
      const ret3 = await SalesService.processReturn(
        { saleId: credit.id, items: [{ medicineId: med.id, medicineName: med.name, quantity: 5 }], reason: "Changed mind", restock: true },
        admin
      );
      expect(ret3.totalRefund).toBe(44);
      expect(ret3.creditApplied).toBe(44);
      expect(ret3.cashRefund).toBe(0);
      const ledger = await ExpenseService.getAccountingLedger(admin);
      expect(ledger.find((e) => e.id === `rec:${credit.id}`)?.amount).toBe(14); // 58 - 44
      expect(ledger.some((e) => e.category === "Sales Refunds" && e.description.includes(credit.receiptNo))).toBe(false);

      // Returning the other 5 (44.00): 14.00 clears the rest of the debt, 30.00 goes back in cash
      const ret4 = await SalesService.processReturn(
        { saleId: credit.id, items: [{ medicineId: med.id, medicineName: med.name, quantity: 5 }], reason: "Changed mind", restock: true },
        admin
      );
      expect(ret4.creditApplied).toBe(14);
      expect(ret4.cashRefund).toBe(30);
      const after = await ExpenseService.getAccountingLedger(admin);
      expect(after.some((e) => e.id === `rec:${credit.id}`)).toBe(false);
    } finally {
      await SettingsService.update({ taxRate: 0 }, admin);
    }
  });

  it("54. Dispenses prescriptions with tax charged in full, atomically, and only once under double-clicks", async () => {
    const { admin, med } = await regressionSetup("RX54", { requiresPrescription: true });
    await SettingsService.update({ taxRate: 3 }, admin);
    try {
      const rx = await PrescriptionService.create(
        { customerName: "Walk-in Patient", prescriberName: "Dr. Mensah", items: [{ medicineId: med.id, dosage: "1x3", quantity: 2 }] },
        admin
      );
      const sale = await PrescriptionService.dispense(rx.id, "Cash", admin);
      expect(sale.total).toBe(20.6);
      expect(sale.status).toBe("Completed");
      expect((await PrescriptionService.getById(rx.id, admin)).status).toBe("Dispensed");
      await expect(PrescriptionService.dispense(rx.id, "Cash", admin)).rejects.toMatchObject({ code: "ALREADY_DISPENSED" });
    } finally {
      await SettingsService.update({ taxRate: 0 }, admin);
    }

    const rx2 = await PrescriptionService.create(
      { customerName: "Double Click", prescriberName: "Dr. Owusu", items: [{ medicineId: med.id, dosage: "1x3", quantity: 3 }] },
      admin
    );
    const before = await stockOf(med.id);
    const results = await Promise.allSettled([
      PrescriptionService.dispense(rx2.id, "Cash", admin),
      PrescriptionService.dispense(rx2.id, "Cash", admin),
    ]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    const prisma = await getPrisma();
    expect(await prisma.sale.count({ where: { prescriptionId: rx2.id } })).toBe(1);
    expect(before - (await stockOf(med.id))).toBe(3);
  });

  it("55. Records deposits on part-paid sales and purchases as Paid, with only the balance Outstanding", async () => {
    const { admin, med } = await regressionSetup("PAY55");
    const customer = await CustomerService.create({ fullName: "Deposit Customer", phone: "0249990055" }, admin);
    const sale = await SalesService.createSale(
      { customerId: customer.id, customerName: "Deposit Customer", items: [{ medicineId: med.id, quantity: 10 }], discount: 0, paymentMethod: "Mobile Money", amountPaid: 30 },
      admin
    );
    const supplier = await SupplierService.create({ name: "Deposit Supplier", contactPerson: "Ama", phone: "0300000055" }, admin);
    const po = await PurchaseService.create(
      { supplierId: supplier.id, items: [{ medicineId: med.id, orderedQty: 10, unitCost: 10 }], paidAmount: 40, paymentMethod: "Cash" },
      admin
    );
    const ledger = await ExpenseService.getAccountingLedger(admin);
    const saleRows = ledger.filter((e) => e.referenceId === sale.id);
    expect(saleRows.find((e) => e.category === "POS Sales")).toMatchObject({ amount: 30, status: "Paid" });
    expect(saleRows.find((e) => e.category === "Customer Receivable")).toMatchObject({ amount: 70, status: "Outstanding" });
    const poRows = ledger.filter((e) => e.referenceId === po.id);
    expect(poRows.find((e) => e.category === "Stock Purchases")).toMatchObject({ amount: 40, status: "Paid" });
    expect(poRows.find((e) => e.category === "Supplier Payable")).toMatchObject({ amount: 60, status: "Outstanding" });
  });

  it("56. Validates received stock: no expired or invalid dates, no silent expiry rewrites, duplicate PO lines", async () => {
    const { admin, med } = await regressionSetup("RCV56");
    const supplier = await SupplierService.create({ name: "Receiving Supplier", contactPerson: "Kojo", phone: "0300000056" }, admin);
    const po = await PurchaseService.create(
      {
        supplierId: supplier.id,
        items: [
          { medicineId: med.id, orderedQty: 5, unitCost: 4 },
          { medicineId: med.id, orderedQty: 5, unitCost: 4 },
        ],
        paidAmount: 0,
      },
      admin
    );
    const receive = (batchNumber: string, expiryDate: string, qty = 1) =>
      PurchaseService.receiveStock({ purchaseId: po.id, receivedItems: [{ medicineId: med.id, qty, batchNumber, expiryDate }] }, admin);

    await expect(receive("OLD56", "2020-01-01")).rejects.toMatchObject({ code: "EXPIRED_ON_RECEIPT" });
    await expect(receive("BAD56", "not-a-date")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    // The opening batch REG-RCV56 exists with expiry 2030-01-01: a different expiry must be refused
    await expect(receive("REG-RCV56", "2031-06-30")).rejects.toMatchObject({ code: "BATCH_EXPIRY_MISMATCH" });

    // Receiving all 10 units fills both duplicate lines and completes the order
    const before = await stockOf(med.id);
    const received = await receive("NEW56", "2031-06-30", 10);
    expect(received.status).toBe("Received");
    expect(received.receivedUnits).toBe(10);
    expect((await stockOf(med.id)) - before).toBe(10);
  });

  it("57. Locks an account after repeated failed sign-ins; browser sign-ins never replace the desktop session", async () => {
    const admin = await AuthenticationService.login({ username: "admin", password: adminPassword });
    await AuthenticationService.createUser(
      { fullName: "Lockout User", username: "lockout57", password: "Password123", role: "PHARMACIST" },
      admin
    );
    for (let i = 0; i < 5; i++) {
      await expect(AuthenticationService.login({ username: "lockout57", password: "wrong-password" })).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
      });
    }
    // Even the right password is refused while locked
    await expect(AuthenticationService.login({ username: "lockout57", password: "Password123" })).rejects.toMatchObject({
      code: "ACCOUNT_LOCKED",
    });

    // A web (HTTP) login must not change the desktop app's current session
    expect(AuthenticationService.getSession()?.username).toBe("admin");
    await AuthenticationService.createUser(
      { fullName: "Web User", username: "webuser57", password: "Password123", role: "CASHIER" },
      admin
    );
    const web = await AuthenticationService.login({ username: "webuser57", password: "Password123" }, { desktop: false });
    expect(web.sessionToken).toBeTruthy();
    expect(AuthenticationService.getSession()?.username).toBe("admin");
  });

  it("58. Prunes old automatic backups but never manual ones", async () => {
    const admin = await AuthenticationService.login({ username: "admin", password: adminPassword });
    const dir = path.join(tempRoot, "prune-test");
    fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < 60; i++) {
      const stamp = new Date(Date.UTC(2025, 0, 1, 0, i)).toISOString().replace(/[:.]/g, "-");
      fs.writeFileSync(path.join(dir, `pharmacare-auto-${stamp}.db`), "old");
    }
    fs.writeFileSync(path.join(dir, "pharmacare-backup-2025-01-01T00-00-00-000Z.db"), "manual");
    await BackupService.createBackup(dir, true);
    const files = fs.readdirSync(dir);
    expect(files.filter((f) => f.startsWith("pharmacare-auto-")).length).toBe(48);
    expect(files).toContain("pharmacare-backup-2025-01-01T00-00-00-000Z.db");
    // The newest (just created) auto backup survives
    const backups = await BackupService.listBackups(dir, admin);
    expect(backups.some((b) => b.fileName.startsWith("pharmacare-auto-2026") || b.fileName.startsWith(`pharmacare-auto-${new Date().getFullYear()}`))).toBe(true);
  });

  it("59. Sells one medicine by the tablet, strip and box, buys it by the box, and returns per sold line", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const prisma = await getPrisma();

    const med = await MedicineService.create({
      name: "Paracetamol 500mg (packs)",
      genericName: "Paracetamol",
      categoryName: "Analgesics",
      dosageForm: "Tablet",
      unit: "Tablet",
      costPrice: 0.1,
      sellingPrice: 0.2,
      sellUnits: [
        { name: "Box", baseQuantity: 100, sellingPrice: 12 },
        { name: "Strip", baseQuantity: 10, sellingPrice: 1.5 },
      ],
      initialBatch: { batchNumber: "PCM-A", quantity: 15, expiryDate: "2027-06-01" },
    });
    expect(med.sellUnits.map((u) => `${u.name}:${u.baseQuantity}:${u.sellingPrice}`)).toEqual([
      "Strip:10:1.5",
      "Box:100:12",
    ]);
    const strip = med.sellUnits.find((u) => u.name === "Strip")!;
    const box = med.sellUnits.find((u) => u.name === "Box")!;

    // A pack may not reuse the base unit's name or repeat another pack.
    await expect(
      MedicineService.update(med.id, { sellUnits: [{ name: "Tablet", baseQuantity: 5, sellingPrice: 1 }] })
    ).rejects.toThrow(/same name as the base unit/i);
    await expect(
      MedicineService.update(med.id, {
        sellUnits: [
          { name: "Strip", baseQuantity: 10, sellingPrice: 1.5 },
          { name: "strip", baseQuantity: 20, sellingPrice: 3 },
        ],
      })
    ).rejects.toThrow(/more than once/i);

    // Buy 1 box at GH₵ 8.00: stock goes up by 100 tablets at 8 pesewas each.
    const po = await PurchaseService.create({
      supplierId,
      items: [{ medicineId: med.id, sellUnitId: box.id, orderedQty: 1, unitCost: 8 }],
    });
    expect(po.items[0]).toMatchObject({ unitName: "Box", unitSize: 100, orderedQty: 1, unitCost: 8 });
    expect(po.totalCost).toBe(8);
    await PurchaseService.receiveStock({
      purchaseId: po.id,
      receivedItems: [{ medicineId: med.id, qty: 1, batchNumber: "PCM-B", expiryDate: "2028-01-01" }],
    });
    const batchB = await prisma.medicineBatch.findFirstOrThrow({ where: { medicineId: med.id, batchNumber: "PCM-B" } });
    expect(batchB.quantity).toBe(100);
    expect(batchB.costPrice).toBe(8);

    // 2 strips (20 tablets: 15 from PCM-A, 5 from PCM-B) and 3 loose tablets.
    const sale = await SalesService.createSale({
      items: [
        { medicineId: med.id, quantity: 2, sellUnitId: strip.id },
        { medicineId: med.id, quantity: 3 },
      ],
      paymentMethod: "Cash",
      amountPaid: 100,
    });
    expect(sale.subtotal).toBe(3.6);
    const stripLine = sale.items.find((i) => i.unitName === "Strip")!;
    const tabletLine = sale.items.find((i) => i.unitName === "Tablet")!;
    expect(stripLine).toMatchObject({ quantity: 2, baseQuantity: 20, unitPrice: 1.5, total: 3 });
    expect(tabletLine).toMatchObject({ quantity: 3, baseQuantity: 3, unitPrice: 0.2, total: 0.6 });
    expect(sale.items).toHaveLength(2);

    const rows = await prisma.saleItem.findMany({ where: { saleId: sale.id } });
    expect(rows.reduce((s, r) => s + r.subtotal, 0)).toBe(360);
    expect(rows.reduce((s, r) => s + r.quantity, 0)).toBe(23);
    const stockAfterSale = await prisma.medicineBatch.findMany({ where: { medicineId: med.id }, orderBy: { batchNumber: "asc" } });
    expect(stockAfterSale.map((b) => b.quantity)).toEqual([0, 92]);

    // Not enough stock for 10 strips (100 tablets); the message shows stock in packs.
    await expect(
      SalesService.createSale({
        items: [{ medicineId: med.id, quantity: 10, sellUnitId: strip.id }],
        paymentMethod: "Cash",
        amountPaid: 100,
      })
    ).rejects.toThrow(/Available: 9 Strip \+ 2 Tablet/);

    // Returns are listed and processed per sold line.
    const eligible = (await SalesService.getReturnsData({})).eligibleSales.find((s) => s.id === sale.id)!;
    expect(eligible.items.map((i) => `${i.unitName}:${i.returnableQty}`).sort()).toEqual(["Strip:2", "Tablet:3"]);
    const ret = await SalesService.processReturn({
      saleId: sale.id,
      items: [{ medicineId: med.id, medicineName: med.name, unitName: "Strip", unitSize: 10, quantity: 1 }],
      reason: "Sealed strip returned",
      restock: true,
    });
    const ratio = sale.total / sale.subtotal;
    expect(ret.totalRefund).toBeCloseTo(Math.round(150 * ratio) / 100, 2);
    expect(ret.items[0]).toMatchObject({ unitName: "Strip", unitSize: 10, quantity: 1 });
    const totalStock = (await prisma.medicineBatch.findMany({ where: { medicineId: med.id } })).reduce((s, b) => s + b.quantity, 0);
    expect(totalStock).toBe(102);

    await expect(
      SalesService.processReturn({
        saleId: sale.id,
        items: [{ medicineId: med.id, medicineName: med.name, unitName: "Strip", unitSize: 10, quantity: 2 }],
        reason: "Too many",
        restock: true,
      })
    ).rejects.toThrow(/only 1 Strip remain returnable/);

    // A pack that was removed from the medicine can no longer be sold.
    await MedicineService.update(med.id, { sellUnits: [{ id: box.id, name: "Box", baseQuantity: 100, sellingPrice: 12 }] });
    await expect(
      SalesService.createSale({
        items: [{ medicineId: med.id, quantity: 1, sellUnitId: strip.id }],
        paymentMethod: "Cash",
        amountPaid: 100,
      })
    ).rejects.toThrow(/no longer available/i);
  });

  it("60. Splits a medicine stocked by the strip into tablets and keeps past sales, returns and stock consistent", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const prisma = await getPrisma();

    const med = await MedicineService.create({
      name: "Ibuprofen 400mg (split)",
      genericName: "Ibuprofen",
      categoryName: "Analgesics",
      dosageForm: "Tablet",
      unit: "Strip",
      costPrice: 2,
      sellingPrice: 3,
      reorderLevel: 5,
      initialBatch: { batchNumber: "IBU-A", quantity: 10, expiryDate: "2028-03-01" },
    });
    const before = await SalesService.createSale({
      items: [{ medicineId: med.id, quantity: 2 }],
      paymentMethod: "Cash",
      amountPaid: 100,
    });
    expect(before.items[0]).toMatchObject({ unitName: "Strip", quantity: 2, unitPrice: 3, total: 6 });

    await expect(
      MedicineService.changeBaseUnit(med.id, { newUnit: "Strip", perCurrentUnit: 10, newSellingPrice: 0.4 })
    ).rejects.toThrow(/different/i);

    const split = await MedicineService.changeBaseUnit(med.id, {
      newUnit: "Tablet",
      perCurrentUnit: 10,
      newSellingPrice: 0.4,
    });
    expect(split).toMatchObject({ unit: "Tablet", sellingPrice: 0.4, costPrice: 0.2, reorderLevel: 50 });
    expect(split.sellUnits).toEqual([expect.objectContaining({ name: "Strip", baseQuantity: 10, sellingPrice: 3 })]);
    expect(split.batches[0]).toMatchObject({ quantity: 80, costPrice: 0.2 });

    // The earlier receipt still reads "2 Strip at 3.00".
    const receipt = await SalesService.getById(before.id);
    expect(receipt.items[0]).toMatchObject({ unitName: "Strip", quantity: 2, baseQuantity: 20, unitPrice: 3, total: 6 });

    // Returning a strip from that earlier sale puts 10 tablets back.
    await SalesService.processReturn({
      saleId: before.id,
      items: [{ medicineId: med.id, medicineName: med.name, unitName: "Strip", unitSize: 10, quantity: 1 }],
      reason: "Sealed strip returned",
      restock: true,
    });
    let batch = await prisma.medicineBatch.findFirstOrThrow({ where: { medicineId: med.id } });
    expect(batch.quantity).toBe(90);

    // Now loose tablets and strips can both be sold.
    const strip = split.sellUnits[0];
    const after = await SalesService.createSale({
      items: [
        { medicineId: med.id, quantity: 5 },
        { medicineId: med.id, quantity: 1, sellUnitId: strip.id },
      ],
      paymentMethod: "Cash",
      amountPaid: 100,
    });
    expect(after.subtotal).toBe(5);
    batch = await prisma.medicineBatch.findFirstOrThrow({ where: { medicineId: med.id } });
    expect(batch.quantity).toBe(75);

    // Stock movements were rescaled too, so history matches the batch.
    const movements = await prisma.stockMovement.findMany({ where: { medicineId: med.id }, orderBy: { createdAt: "asc" } });
    expect(movements.reduce((s, m) => s + m.quantity, 0)).toBe(75);
  });

  it("61. Keeps dashboard cashflow, P&L returns, customer spend and unit names correct", async () => {
    const admin = await AuthenticationService.login({ username: "admin", password: adminPassword });
    const prisma = await getPrisma();

    // Opening balances, transfers between accounts and unpaid entries do not move the dashboard cashflow.
    const cashflow = async () => (await ReportService.getDashboardOverview({ all: true })).kpis.cashflowBalance;
    const start = await cashflow();
    await ExpenseService.setOpeningBalances({ balances: [{ paymentMethod: "Cash", amount: 500 }], note: "Float" });
    await ExpenseService.transferFunds({ fromMethod: "Cash", toMethod: "Mobile Money", amount: 100 });
    await ExpenseService.create({ type: "expense", title: "Rent", category: "Rent", amount: 50, status: "Outstanding" });
    expect(await cashflow()).toBeCloseTo(start, 2);
    await ExpenseService.create({ type: "income", title: "Consult", category: "Consultation", amount: 20, status: "Paid" });
    expect(await cashflow()).toBeCloseTo(start + 20, 2);

    // A refund is taken off revenue without its tax, and restocked packs credit COGS by their base units.
    await SettingsService.update({ taxRate: 10 }, admin);
    try {
      const customer = await CustomerService.create({ fullName: "Refund Patient", phone: "0245556666" });
      const med = await MedicineService.create({
        name: "Amoxicillin 250mg (packs)",
        genericName: "Amoxicillin",
        categoryName: "Analgesics",
        dosageForm: "Capsule",
        unit: "Capsule",
        costPrice: 0.3,
        sellingPrice: 0.5,
        sellUnits: [{ name: "Blister", baseQuantity: 10, sellingPrice: 4 }],
        initialBatch: { batchNumber: "AMX-A", quantity: 50, expiryDate: "2028-06-01" },
      });
      const blister = med.sellUnits[0];
      const sale = await SalesService.createSale({
        customerId: customer.id,
        items: [{ medicineId: med.id, quantity: 2, sellUnitId: blister.id }],
        paymentMethod: "Cash",
        amountPaid: 100,
      });
      expect(sale.subtotal).toBe(8);
      expect(sale.total).toBeCloseTo(8.8, 2);

      const before = (await ExpenseService.getAccountingOverview({})).profitLoss;
      const ret = await SalesService.processReturn({
        saleId: sale.id,
        items: [{ medicineId: med.id, medicineName: med.name, unitName: "Blister", unitSize: 10, quantity: 1 }],
        reason: "Unopened blister",
        restock: true,
      });
      expect(ret.totalRefund).toBeCloseTo(4.4, 2);
      const after = (await ExpenseService.getAccountingOverview({})).profitLoss;
      expect(after.salesReturns - before.salesReturns).toBeCloseTo(4, 2);
      expect(after.restockedCogsCredit - before.restockedCogsCredit).toBeCloseTo(3, 2);

      // The customers report counts what the customer kept, not what was first charged.
      const report = await ReportService.getCustomersReport({ search: "Refund Patient" });
      const row = report.records.find((r) => r.id === customer.id)!;
      expect(row.totalSpend).toBeCloseTo(4.4, 2);

      // A unit used only as a pack counts as in use, and renaming it renames the pack.
      const unitOption = await prisma.masterOption.findFirstOrThrow({ where: { kind: "unit", name: "Blister" } });
      const renamed = await MedicineService.updateMasterOption(unitOption.id, { name: "Blister Pack" });
      expect(renamed.usageCount).toBeGreaterThanOrEqual(1);
      const packs = await prisma.medicineSellUnit.findMany({ where: { medicineId: med.id } });
      expect(packs.map((p) => p.name)).toEqual(["Blister Pack"]);
    } finally {
      await SettingsService.update({ taxRate: 0 }, admin);
    }

    // The movements screen can filter prescription dispensing.
    const dispensed = await InventoryService.getMovementsCatalog({ type: "dispense", pageSize: 100 });
    expect(dispensed.movements.length).toBeGreaterThan(0);
    expect(dispensed.movements.every((m) => m.type === "dispense")).toBe(true);
  });

  it("62. Auto-generates batch numbers, edits batches from the medicine form, and adjusts a medicine with no batches", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });

    // Opening stock without a batch number gets a generated one.
    const med = await MedicineService.create({
      name: "Batchless Paracetamol", genericName: "Paracetamol", categoryName: "Antibiotics", dosageForm: "Tablet",
      unit: "Strip", costPrice: 2, sellingPrice: 3, initialBatch: { quantity: 10, expiryDate: "2029-01-31" },
    });
    expect(med.batches).toHaveLength(1);
    expect(med.batches[0].batchNumber).toMatch(/^B\d{8}$/);

    // Edit the batch number, expiry and quantity, and add a new batch, from the medicine form.
    const b = med.batches[0];
    await MedicineService.update(med.id, {
      batches: [
        { id: b.id, batchNumber: "PCM-001", expiryDate: "2029-06-30", quantity: 7, originalQuantity: 10 },
        { batchNumber: "", expiryDate: "2030-01-31", quantity: 5 },
      ],
      stockReason: "Recount",
    });
    const edited = await MedicineService.getById(med.id);
    expect(edited.batches.map((x) => [x.batchNumber, x.expiryDate, x.quantity])).toEqual([
      ["PCM-001", "2029-06-30", 7],
      [expect.stringMatching(/^B\d{8}$/), "2030-01-31", 5],
    ]);
    expect(edited.name).toBe("Batchless Paracetamol");
    const moves = (await InventoryService.getMovements()).filter((m) => m.medicineId === med.id && m.type === "adjustment");
    expect(moves.map((m) => m.quantityChange).sort()).toEqual([-3, 5]);

    // A stale quantity (stock changed since the form was opened) is refused; duplicate batch numbers too.
    await expect(
      MedicineService.update(med.id, { batches: [{ id: b.id, batchNumber: "PCM-001", expiryDate: "2029-06-30", quantity: 1, originalQuantity: 10 }] })
    ).rejects.toThrow(/changed/i);
    await expect(
      MedicineService.update(med.id, { batches: [{ id: edited.batches[1].id, batchNumber: "PCM-001", expiryDate: "2030-01-31", quantity: 5 }] })
    ).rejects.toThrow(/already exists/i);

    // A medicine with no batches is listed for adjustment and can receive stock as a new batch.
    const empty = await MedicineService.create({
      name: "Empty Ointment", genericName: "Ointment", categoryName: "Antibiotics", dosageForm: "Cream",
      unit: "Tube", costPrice: 4, sellingPrice: 6,
    });
    const adj = await InventoryService.getAdjustmentsData();
    expect(adj.medicines.some((m) => m.id === empty.id && m.batches.length === 0)).toBe(true);
    await expect(
      InventoryService.adjustStock({ medicineId: empty.id, newBatch: { expiryDate: "2029-01-01" }, delta: -2, reason: "Bad" })
    ).rejects.toThrow(/increase/i);
    await InventoryService.adjustStock({ medicineId: empty.id, newBatch: { expiryDate: "2029-03-31" }, delta: 12, reason: "Found stock" });
    const filled = await MedicineService.getById(empty.id);
    expect(filled.batches).toHaveLength(1);
    expect(filled.batches[0].quantity).toBe(12);
    expect(filled.batches[0].costPrice).toBe(4);
  });

  it("63. Requires an expiry date unless the medicine is marked as not expiring; such stock is sold last and never flagged", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const sup = await SupplierService.create({ name: "Supplies Depot", contactPerson: "Ama", phone: "+233 20 000 0063" });

    // A forgotten expiry date is rejected everywhere stock is added for an ordinary medicine.
    await expect(
      MedicineService.create({
        name: "Forgot Expiry Syrup", genericName: "Test", categoryName: "Antibiotics", dosageForm: "Syrup",
        unit: "Bottle", costPrice: 5, sellingPrice: 8, initialBatch: { quantity: 4, expiryDate: "" },
      })
    ).rejects.toThrow(/expiry date/i);
    const drug = await MedicineService.create({
      name: "Expiring Drops", genericName: "Drops", categoryName: "Antibiotics", dosageForm: "Drops",
      unit: "Bottle", costPrice: 5, sellingPrice: 8,
    });
    await expect(
      InventoryService.adjustStock({ medicineId: drug.id, newBatch: { expiryDate: "" }, delta: 3, reason: "Found" })
    ).rejects.toThrow(/expiry date/i);
    await expect(
      MedicineService.update(drug.id, { batches: [{ batchNumber: "", expiryDate: "", quantity: 3 }] })
    ).rejects.toThrow(/expiry date/i);
    const drugPo = await PurchaseService.create({ supplierId: sup.id, items: [{ medicineId: drug.id, orderedQty: 2, unitCost: 5 }], paidAmount: 10 });
    await expect(
      PurchaseService.receiveStock({ purchaseId: drugPo.id, receivedItems: [{ medicineId: drug.id, qty: 2, batchNumber: "DRP-1", expiryDate: "" }] })
    ).rejects.toThrow(/expiry date/i);
    expect((await MedicineService.getById(drug.id)).batches).toHaveLength(0);

    // A product marked "does not expire" takes stock with no expiry date (any date sent is ignored).
    const med = await MedicineService.create({
      name: "Crepe Bandage 10cm", genericName: "Bandage", categoryName: "Medical Supplies", dosageForm: "Bandage",
      unit: "Piece", costPrice: 3, sellingPrice: 5, noExpiry: true, initialBatch: { quantity: 6, expiryDate: "" },
    });
    expect(med.noExpiry).toBe(true);
    expect(med.batches[0].expiryDate).toBe("");
    await InventoryService.adjustStock({ medicineId: med.id, newBatch: { batchNumber: "BND-2", expiryDate: "2030-01-31" }, delta: 4, reason: "Found" });
    const both = await MedicineService.getById(med.id);
    expect(both.batches.map((b) => b.expiryDate)).toEqual(["", ""]);
    const catalog = (await MedicineService.getAll()).find((m) => m.id === med.id)!;
    expect(catalog.sellableStock).toBe(10);
    expect(catalog.nextExpiryDate).toBeNull();

    // Never flagged as expiring or expired; shown with no date and no days remaining.
    const expiring = await InventoryService.getExpiringOverview({ days: 365 });
    expect(expiring.items.some((i) => i.medicineId === med.id)).toBe(false);
    const batches = await InventoryService.getBatchesCatalog({ search: "Crepe Bandage", pageSize: 100 });
    expect(batches.batches.every((b) => b.expiryDate === "" && b.status === "healthy" && b.daysUntilExpiry === null)).toBe(true);
    const report = await ReportService.getExpiryReport({ status: "all" });
    const reported = report.batches.find((b) => b.medicineId === med.id);
    expect(reported?.status).toBe("healthy");
    expect(reported?.daysRemaining).toBeNull();

    const po = await PurchaseService.create({ supplierId: sup.id, items: [{ medicineId: med.id, orderedQty: 3, unitCost: 3 }], paidAmount: 9 });
    await PurchaseService.receiveStock({ purchaseId: po.id, receivedItems: [{ medicineId: med.id, qty: 3, batchNumber: "BND-PO", expiryDate: "" }] });
    const received = (await MedicineService.getById(med.id)).batches.find((b) => b.batchNumber === "BND-PO")!;
    expect(received.expiryDate).toBe("");

    // Unmarking "does not expire" is refused while stock on hand has no expiry date...
    await expect(MedicineService.update(med.id, { noExpiry: false })).rejects.toThrow(/expiry dates/i);
    // ...and allowed once every batch is given a real date in the same save.
    const current = await MedicineService.getById(med.id);
    await MedicineService.update(med.id, {
      noExpiry: false,
      batches: current.batches.map((b) => ({ id: b.id, batchNumber: b.batchNumber, expiryDate: "2031-05-31", quantity: b.quantity })),
    });
    const dated = await MedicineService.getById(med.id);
    expect(dated.noExpiry).toBe(false);
    expect(dated.batches.every((b) => b.expiryDate === "2031-05-31")).toBe(true);
  });

  it("64. Locks the stock unit once stock exists, values stock the same everywhere, and restocks partial returns into the right batches", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const med = await MedicineService.create({
      name: "Two Batch Tabs", genericName: "Tabs", categoryName: "Analgesics", dosageForm: "Tablet",
      unit: "Strip", costPrice: 2, sellingPrice: 4, initialBatch: { batchNumber: "TB-A", quantity: 3, expiryDate: "2029-01-31" },
    });
    await InventoryService.adjustStock({ medicineId: med.id, newBatch: { batchNumber: "TB-B", expiryDate: "2030-01-31" }, delta: 5, reason: "Found" });

    // Relabelling the unit would turn 8 Strips into 8 Tablets: refused once stock exists.
    await expect(MedicineService.update(med.id, { unit: "Tablet" })).rejects.toThrow(/cannot be changed/i);
    await MedicineService.update(med.id, { unit: "Strip", name: "Two Batch Tabs" }); // same unit is fine
    const fresh = await MedicineService.create({
      name: "Unit Free Caps", genericName: "Caps", categoryName: "Analgesics", dosageForm: "Capsule", unit: "Strip", costPrice: 1, sellingPrice: 2,
    });
    expect((await MedicineService.update(fresh.id, { unit: "Box" })).unit).toBe("Box"); // no stock or history yet

    // After a price change, every screen values the stock at today's price.
    await MedicineService.update(med.id, { sellingPrice: 6 });
    const inv = (await InventoryService.getStockOverview({ search: "Two Batch Tabs" })).items.find((i) => i.id === med.id)!;
    const cat = (await MedicineService.getAll()).find((m) => m.id === med.id)!;
    expect(inv.stockRetailValue).toBe(48);
    expect(cat.sellableStock * cat.sellingPrice).toBe(48);
    const report = await ReportService.getInventoryReport({ search: "Two Batch Tabs" });
    expect(report.items.find((i) => i.id === med.id)?.retailValue).toBe(48);

    // Sell 5 (3 from TB-A, 2 from TB-B), then return 2 and 3: each batch gets back exactly what it gave.
    const sale = await SalesService.createSale({
      customerName: "Walk-in", items: [{ medicineId: med.id, quantity: 5 }], discount: 0, paymentMethod: "Cash", amountPaid: 30,
    });
    for (const qty of [2, 3]) {
      await SalesService.processReturn({
        saleId: sale.id, items: [{ medicineId: med.id, medicineName: med.name, quantity: qty }], reason: "Unopened", restock: true,
      });
    }
    const after = await MedicineService.getById(med.id);
    expect(after.batches.map((b) => [b.batchNumber, b.quantity])).toEqual([["TB-A", 3], ["TB-B", 5]]);
  });

  it("65. Account balances follow the date filter: closing balance at period end, money in/out for the period only", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const ymd = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
    const allTime = await ExpenseService.getAccountingOverview({});
    const cash = (o: typeof allTime) => o.paymentBreakdown.find((c) => c.method === "Cash")!;
    expect(cash(allTime).transactionCount).toBeGreaterThan(0);

    // A period after today: nothing moved in it, it starts and ends at today's balance.
    const future = await ExpenseService.getAccountingOverview({ dateFrom: ymd(10), dateTo: ymd(20) });
    expect(cash(future).transactionCount).toBe(0);
    expect(cash(future).collectedInflow).toBe(0);
    expect(cash(future).settledOutflow).toBe(0);
    expect(cash(future).startBalance).toBeCloseTo(cash(allTime).netSettled, 2);
    expect(cash(future).netSettled).toBeCloseTo(cash(allTime).netSettled, 2);

    // A period ending before today: no balance yet (all test data is dated today).
    const past = await ExpenseService.getAccountingOverview({ dateFrom: ymd(-20), dateTo: ymd(-10) });
    expect(cash(past).transactionCount).toBe(0);
    expect(cash(past).netSettled).toBe(0);

    // Today only: the same movements as all time (everything happened today), starting from zero.
    const today = await ExpenseService.getAccountingOverview({ dateFrom: ymd(0), dateTo: ymd(0) });
    expect(cash(today).startBalance).toBe(0);
    expect(cash(today).transactionCount).toBe(cash(allTime).transactionCount);
    expect(cash(today).netSettled).toBeCloseTo(cash(allTime).netSettled, 2);
  });

  it("66. Daily cash drawer: Cash starts at zero each day, closes automatically, and records counted shortages", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const prisma = await getPrisma();
    const ymd = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
    const cash = (o: Awaited<ReturnType<typeof ExpenseService.getAccountingOverview>>) =>
      o.paymentBreakdown.find((c) => c.method === "Cash")! as (typeof o.paymentBreakdown)[number] & {
        drawerMode?: boolean; takenOut?: number; shortage?: number;
      };

    // Fresh installs start the daily drawer straight away.
    const initial = await ExpenseService.getAccountingOverview({});
    expect(initial.cashDrawer.enabled).toBe(true);
    expect(cash(initial).drawerMode).toBe(true);

    // Start the drawer 3 days ago and put a cash income on 2 days ago: it was taken out at that night's close.
    await prisma.pharmacySettings.update({ where: { id: "default" }, data: { cashDrawerResetSince: ymd(-3), cashDrawerFloat: 0 } });
    const income = await ExpenseService.create({ type: "income", title: "BP checks", category: "Clinical Services", amount: 120, paymentMethod: "Cash", status: "Paid" });
    const incomeId = String((income as { id?: string }).id ?? "").replace(/^(pay|exp):/, "");
    const moved = await prisma.payment.updateMany({ where: { id: incomeId }, data: { createdAt: new Date(`${ymd(-2)}T10:00:00.000Z`) } });
    expect(moved.count).toBe(1);

    const twoDaysAgo = await ExpenseService.getAccountingOverview({ dateFrom: ymd(-2), dateTo: ymd(-2) });
    expect(cash(twoDaysAgo).collectedInflow).toBe(120);
    expect(cash(twoDaysAgo).takenOut).toBe(120);
    expect(cash(twoDaysAgo).netSettled).toBe(0);

    // Today: everything taken in today is still in the drawer.
    const todayView = await ExpenseService.getAccountingOverview({ dateFrom: ymd(0), dateTo: ymd(0) });
    const todayDay = todayView.cashDrawer.today!;
    expect(todayDay.closed).toBe(false);
    expect(cash(todayView).startBalance).toBe(0);
    expect(cash(todayView).netSettled).toBeCloseTo(todayDay.expected, 2);

    // Close today by hand: counted 10 less than expected, leave 5 as float.
    await ExpenseService.closeCashDay({ date: ymd(0), counted: todayDay.expected - 10, floatLeft: 5, note: "Short at close" });
    const closed = await ExpenseService.getAccountingOverview({ dateFrom: ymd(0), dateTo: ymd(0) });
    expect(cash(closed).shortage).toBeCloseTo(10, 2);
    expect(cash(closed).netSettled).toBe(5);
    expect(cash(closed).takenOut).toBeCloseTo(todayDay.expected - 10 - 5, 2);

    // Other accounts keep running balances.
    expect(closed.paymentBreakdown.filter((c) => c.method !== "Cash").every((c) => !(c as { drawerMode?: boolean }).drawerMode)).toBe(true);

    // Validation and permissions: no future days, no days before the drawer began; cashiers may close, not change settings.
    await expect(ExpenseService.closeCashDay({ date: ymd(1), floatLeft: 0 })).rejects.toThrow(/future/i);
    await expect(ExpenseService.closeCashDay({ date: ymd(-10), floatLeft: 0 })).rejects.toThrow(/started/i);
    await AuthenticationService.login({ username: "cashier1", password: "CashierPassword!23" });
    await ExpenseService.closeCashDay({ date: ymd(0), counted: null, floatLeft: 0 });
    await expect(ExpenseService.updateCashDrawerSettings({ enabled: false, defaultFloat: 0 })).rejects.toThrow(/not permitted/i);
    await AuthenticationService.login({ username: "admin", password: adminPassword });

    // Turning it off brings back the running balance; turning it on again starts from today.
    await ExpenseService.updateCashDrawerSettings({ enabled: false, defaultFloat: 0 });
    const off = await ExpenseService.getAccountingOverview({});
    expect(off.cashDrawer.enabled).toBe(false);
    expect(cash(off).drawerMode).toBeUndefined();
    const on = await ExpenseService.updateCashDrawerSettings({ enabled: true, defaultFloat: 20 });
    expect(on.since).toBe(ymd(0));
  });

  it("67. Adjust Balance: matches an account to its real balance, and only charges and interest touch Profit & Loss", async () => {
    await AuthenticationService.login({ username: "admin", password: adminPassword });
    const card = async (method: string) =>
      (await ExpenseService.getAccountingOverview({})).paymentBreakdown.find((c) => c.method === method)!;
    const pl = async () => (await ExpenseService.getAccountingOverview({})).profitLoss;

    const bank0 = (await card("Bank Transfer")).currentBalance;
    const pl0 = await pl();

    // Owner put 500 into the bank: balance up, Profit & Loss unchanged.
    const dep = await ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0 + 500, reason: "owner-deposit", note: "Capital" });
    expect(dep.difference).toBe(500);
    expect((await card("Bank Transfer")).currentBalance).toBeCloseTo(bank0 + 500, 2);
    const pl1 = await pl();
    expect(pl1.otherIncome).toBeCloseTo(pl0.otherIncome, 2);
    expect(pl1.totalOperatingExpenses).toBeCloseTo(pl0.totalOperatingExpenses, 2);

    // Owner took 200 out: balance down, Profit & Loss unchanged.
    await ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0 + 300, reason: "owner-withdrawal" });
    expect((await card("Bank Transfer")).currentBalance).toBeCloseTo(bank0 + 300, 2);
    expect((await pl()).totalOperatingExpenses).toBeCloseTo(pl0.totalOperatingExpenses, 2);

    // Bank charges of 15 are an expense; interest of 4 is income.
    await ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0 + 285, reason: "charges" });
    await ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0 + 289, reason: "interest" });
    const pl2 = await pl();
    expect(pl2.totalOperatingExpenses).toBeCloseTo(pl0.totalOperatingExpenses + 15, 2);
    expect(pl2.otherIncome).toBeCloseTo(pl0.otherIncome + 4, 2);
    expect((await card("Bank Transfer")).currentBalance).toBeCloseTo(bank0 + 289, 2);

    // A correction works either way and stays out of Profit & Loss.
    await ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0 + 280, reason: "correction", note: "Unknown" });
    expect((await card("Bank Transfer")).currentBalance).toBeCloseTo(bank0 + 280, 2);
    expect((await pl()).totalOperatingExpenses).toBeCloseTo(pl0.totalOperatingExpenses + 15, 2);

    // Wrong direction, no difference, and cashiers are refused.
    await expect(
      ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0, reason: "owner-deposit" })
    ).rejects.toThrow(/lower/i);
    await expect(
      ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: bank0 + 280, reason: "correction" })
    ).rejects.toThrow(/nothing to adjust/i);
    await AuthenticationService.login({ username: "cashier1", password: "CashierPassword!23" });
    await expect(
      ExpenseService.adjustBalance({ paymentMethod: "Bank Transfer", actualBalance: 1, reason: "correction" })
    ).rejects.toThrow(/not permitted/i);
    await AuthenticationService.login({ username: "admin", password: adminPassword });

    // With the daily drawer, adjusting Cash sets today's drawer.
    const cashNow = (await card("Cash")).currentBalance;
    await ExpenseService.adjustBalance({ paymentMethod: "Cash", actualBalance: cashNow + 50, reason: "owner-deposit", note: "Change for the till" });
    expect((await card("Cash")).currentBalance).toBeCloseTo(cashNow + 50, 2);

    // Owner money moved is not business cash flow in the financial report.
    const fin = await ReportService.getFinancialReport({});
    const today = new Date().toISOString().slice(0, 10);
    const todayFlow = fin.dailyCashflowSeries.find((d) => d.date === today);
    const ownerRows = fin.entries.filter((e) => e.category === "Owner Deposit" || e.category === "Owner Withdrawal");
    expect(ownerRows.length).toBeGreaterThan(0);
    const withoutOwner = fin.entries.filter(
      (e) => e.date === today && !["Owner Deposit", "Owner Withdrawal", "Balance Correction", "Opening Balance", "Account Transfer"].includes(e.category)
    );
    expect(todayFlow?.count ?? 0).toBe(withoutOwner.length);
  });
});
