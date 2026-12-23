import { registerIpc } from "./helper";
import { SupplierService } from "../services/suppliers.service";
import { CustomerService } from "../services/customers.service";
import { PrescriptionService } from "../services/prescriptions.service";
import { ExpenseService } from "../services/expenses.service";
import { ReportService } from "../services/reports.service";
import { SettingsService } from "../services/settings.service";
import { NotificationService } from "../services/notifications.service";

export function registerOperationsIpc(): void {
  registerIpc("suppliers:getAll", () => SupplierService.getAll());
  registerIpc("suppliers:getCatalog", (query?: unknown) => SupplierService.getCatalog(query));
  registerIpc("suppliers:getPurchaseHistory", (query?: unknown) => SupplierService.getPurchaseHistory(query));
  registerIpc("suppliers:getById", (id: string) => SupplierService.getById(id));
  registerIpc("suppliers:create", (input: unknown) => SupplierService.create(input));
  registerIpc("suppliers:update", (id: string, input: unknown) => SupplierService.update(id, input));
  registerIpc("suppliers:delete", (id: string) => SupplierService.delete(id));

  registerIpc("customers:getAll", () => CustomerService.getAll());
  registerIpc("customers:getCatalog", (query?: unknown) => CustomerService.getCatalog(query));
  registerIpc("customers:getPurchaseHistory", (query?: unknown) => CustomerService.getPurchaseHistory(query));
  registerIpc("customers:getById", (id: string) => CustomerService.getById(id));
  registerIpc("customers:create", (input: unknown) => CustomerService.create(input));
  registerIpc("customers:update", (id: string, input: unknown) => CustomerService.update(id, input));
  registerIpc("customers:delete", (id: string) => CustomerService.delete(id));

  registerIpc("prescriptions:getAll", () => PrescriptionService.getAll());
  registerIpc("prescriptions:getCatalog", (query?: unknown) => PrescriptionService.getCatalog(query));
  registerIpc("prescriptions:getDispensingHistory", (query?: unknown) =>
    PrescriptionService.getDispensingHistory(query)
  );
  registerIpc("prescriptions:getById", (id: string) => PrescriptionService.getById(id));
  registerIpc("prescriptions:create", (input: unknown) => PrescriptionService.create(input));
  registerIpc("prescriptions:dispense", (id: string, paymentMethod: string) =>
    PrescriptionService.dispense(id, paymentMethod)
  );

  registerIpc("accounting:getLedger", () => ExpenseService.getAccountingLedger());
  registerIpc("accounting:getOverview", (query?: unknown) => ExpenseService.getAccountingOverview(query));
  registerIpc("accounting:createExpense", (input: unknown) => ExpenseService.create(input));
  registerIpc("accounting:settleEntry", (compositeId: string, options?: unknown) =>
    ExpenseService.settleEntry(compositeId, options as Parameters<typeof ExpenseService.settleEntry>[1])
  );
  registerIpc("accounting:deleteExpense", (compositeId: string) => ExpenseService.deleteExpense(compositeId));
  registerIpc("accounting:setOpeningBalances", (input: unknown) => ExpenseService.setOpeningBalances(input));
  registerIpc("accounting:transferFunds", (input: unknown) => ExpenseService.transferFunds(input));
  registerIpc("accounting:closeCashDay", (input: unknown) => ExpenseService.closeCashDay(input));
  registerIpc("accounting:adjustBalance", (input: unknown) => ExpenseService.adjustBalance(input));
  registerIpc("accounting:updateCashDrawerSettings", (input: unknown) => ExpenseService.updateCashDrawerSettings(input));

  registerIpc("reports:getDashboardStats", () => ReportService.getDashboardStats());
  registerIpc("reports:getDashboardOverview", (query?: unknown) => ReportService.getDashboardOverview(query));
  registerIpc("reports:getSalesReport", (query?: unknown) => ReportService.getSalesReport(query));
  registerIpc("reports:getInventoryReport", (query?: unknown) => ReportService.getInventoryReport(query));
  registerIpc("reports:getFinancialReport", (query?: unknown) => ReportService.getFinancialReport(query));
  registerIpc("reports:getPurchasesReport", (query?: unknown) => ReportService.getPurchasesReport(query));
  registerIpc("reports:getExpiryReport", (query?: unknown) => ReportService.getExpiryReport(query));
  registerIpc("reports:getCustomersReport", (query?: unknown) => ReportService.getCustomersReport(query));
  registerIpc("reports:getAuditLogs", () => ReportService.getAuditLogs());
  registerIpc("reports:getActivityLogsOverview", (query?: unknown) => ReportService.getActivityLogsOverview(query));

  registerIpc("settings:get", () => SettingsService.get());
  registerIpc("settings:update", (input: unknown) => SettingsService.update(input));

  registerIpc("notifications:getAll", (query?: unknown) => NotificationService.getAll(query));
  registerIpc("notifications:markRead", (key: string, read?: boolean) => NotificationService.markRead(key, read));
  registerIpc("notifications:markAllRead", (type?: "all" | "low-stock" | "expiry" | "payment") =>
    NotificationService.markAllRead(type)
  );
  registerIpc("notifications:dismiss", (key: string) => NotificationService.dismiss(key));
  registerIpc("notifications:restoreAll", () => NotificationService.restoreAll());
}
