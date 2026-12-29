export type IpcResponse<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; error: string };

export type DesktopUserRole = "ADMIN" | "PHARMACIST" | "CASHIER";

export type DesktopUser = {
  id: string;
  fullName: string;
  username: string;
  role: DesktopUserRole;
  isActive: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
};

export type DesktopUpdateStatus = { currentVersion: string; readyVersion: string | null };

export interface PharmaDesktopAPI {
  auth: {
    getSetupStatus: () => Promise<IpcResponse<{ needsSetup: boolean; userCount: number }>>;
    setupInitialAdmin: (input: {
      fullName: string;
      username: string;
      password: string;
      pharmacyName?: string;
      rememberMe?: boolean;
    }) => Promise<IpcResponse<DesktopUser & { recoveryKey: string }>>;
    login: (input: {
      username: string;
      password: string;
      rememberMe?: boolean;
    }) => Promise<IpcResponse<DesktopUser>>;
    logout: () => Promise<IpcResponse<{ ok: true }>>;
    getCurrentUser: () => Promise<IpcResponse<DesktopUser | null>>;
    requestPasswordReset: (input: {
      username: string;
      recoveryKey: string;
    }) => Promise<IpcResponse<{ resetToken: string; username: string }>>;
    resetPassword: (input: {
      username: string;
      token: string;
      newPassword: string;
    }) => Promise<IpcResponse<{ ok: true }>>;
    regenerateRecoveryKey: () => Promise<IpcResponse<{ recoveryKey: string }>>;
    listUsers: () => Promise<IpcResponse<DesktopUser[]>>;
    createUser: (input: {
      fullName: string;
      username: string;
      password: string;
      role: DesktopUserRole;
    }) => Promise<IpcResponse<DesktopUser & { recoveryKey: string }>>;
    toggleUserActive: (userId: string) => Promise<IpcResponse<DesktopUser>>;
    changePassword: (input: { currentPassword: string; newPassword: string }) => Promise<IpcResponse<{ ok: true }>>;
  };
  medicines: {
    getAll: () => Promise<IpcResponse<any[]>>;
    getCatalog: (query?: {
      search?: string;
      category?: string;
      stockStatus?: "all" | "in-stock" | "low-stock" | "out-of-stock";
      prescription?: "all" | "rx" | "otc";
      status?: "active" | "archived" | "all";
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getById: (id: string) => Promise<IpcResponse<any>>;
    create: (input: unknown) => Promise<IpcResponse<any>>;
    update: (id: string, input: unknown) => Promise<IpcResponse<any>>;
    changeBaseUnit: (
      id: string,
      input: { newUnit: string; perCurrentUnit: number; newSellingPrice: number }
    ) => Promise<IpcResponse<any>>;
    archive: (id: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
    restore: (id: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
    deletePermanent: (id: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
    getCategories: () => Promise<IpcResponse<any[]>>;
    getCategoriesOverview: (query?: {
      search?: string;
      status?: "all" | "active" | "inactive";
      sortBy?: "name-asc" | "medicines-desc" | "value-desc";
    }) => Promise<IpcResponse<any>>;
    createCategory: (input: { name: string; description?: string }) => Promise<IpcResponse<any>>;
    updateCategory: (
      id: string,
      input: { name?: string; description?: string; active?: boolean }
    ) => Promise<IpcResponse<any>>;
    toggleCategory: (id: string) => Promise<IpcResponse<any>>;
    deleteCategory: (id: string) => Promise<IpcResponse<any>>;
    getMasterOptions: (kind?: string) => Promise<IpcResponse<any[]>>;
    getMasterOptionsOverview: (query?: {
      kind: "unit" | "dosageForm" | "paymentMethod";
      search?: string;
      status?: "all" | "active" | "inactive";
    }) => Promise<IpcResponse<any>>;
    createMasterOption: (input: { kind: string; name: string; description?: string }) => Promise<IpcResponse<any>>;
    updateMasterOption: (
      id: string,
      input: { name?: string; description?: string; active?: boolean }
    ) => Promise<IpcResponse<any>>;
    toggleMasterOption: (id: string) => Promise<IpcResponse<any>>;
    deleteMasterOption: (id: string) => Promise<IpcResponse<any>>;
  };
  inventory: {
    getStockOverview: (query?: {
      search?: string;
      category?: string;
      status?: "all" | "in-stock" | "low-stock" | "out-of-stock";
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getBatchesCatalog: (query?: {
      search?: string;
      status?: "all" | "healthy" | "expiring" | "expired" | "depleted";
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getBatches: () => Promise<IpcResponse<any[]>>;
    getLowStock: () => Promise<IpcResponse<any[]>>;
    getLowStockOverview: (query?: {
      search?: string;
      category?: string;
      severity?: "all" | "out-of-stock" | "low-only";
    }) => Promise<IpcResponse<any>>;
    getExpiringOrExpired: (days?: number) => Promise<IpcResponse<any[]>>;
    getExpiringOverview: (query?: {
      search?: string;
      status?: "all" | "expired" | "expiring";
      days?: number;
    }) => Promise<IpcResponse<any>>;
    getAdjustmentsData: (query?: {
      search?: string;
      direction?: "all" | "increase" | "decrease";
    }) => Promise<IpcResponse<any>>;
    adjustStock: (input: {
      medicineId: string;
      batchId?: string;
      newBatch?: { batchNumber?: string; expiryDate: string };
      delta: number;
      reason: string;
    }) => Promise<IpcResponse<any>>;
    getMovements: () => Promise<IpcResponse<any[]>>;
    getMovementsCatalog: (query?: {
      search?: string;
      type?: "all" | "sale" | "dispense" | "purchase" | "adjustment" | "return";
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
  };
  sales: {
    getPosCatalog: () => Promise<IpcResponse<any>>;
    getHistory: (query?: {
      search?: string;
      status?: "All" | "Completed" | "Partial" | "Returned";
      paymentMethod?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getAll: () => Promise<IpcResponse<any[]>>;
    getById: (id: string) => Promise<IpcResponse<any>>;
    create: (input: unknown) => Promise<IpcResponse<any>>;
    processReturn: (input: unknown) => Promise<IpcResponse<any>>;
    getReturns: () => Promise<IpcResponse<any[]>>;
    getReturnsData: (query?: {
      search?: string;
      restocked?: "all" | "restocked" | "written-off";
      dateFrom?: string;
      dateTo?: string;
    }) => Promise<IpcResponse<any>>;
  };
  purchases: {
    getAll: () => Promise<IpcResponse<any[]>>;
    getCatalog: (query?: {
      search?: string;
      deliveryStatus?: "All" | "Ordered" | "Partial" | "Received";
      paymentStatus?: "All" | "Paid" | "Partial" | "Pending";
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getFormData: () => Promise<IpcResponse<any>>;
    getById: (id: string) => Promise<IpcResponse<any>>;
    create: (input: unknown) => Promise<IpcResponse<any>>;
    receiveStock: (input: unknown) => Promise<IpcResponse<any>>;
  };
  suppliers: {
    getAll: () => Promise<IpcResponse<any[]>>;
    getCatalog: (query?: {
      search?: string;
      paymentTerms?: string;
      sortBy?: "newest" | "spend" | "orders" | "name";
    }) => Promise<IpcResponse<any>>;
    getPurchaseHistory: (query?: {
      search?: string;
      supplierId?: string;
      deliveryStatus?: "All" | "Ordered" | "Partial" | "Received";
      paymentStatus?: "All" | "Paid" | "Partial" | "Pending";
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getById: (id: string) => Promise<IpcResponse<any>>;
    create: (input: unknown) => Promise<IpcResponse<any>>;
    update: (id: string, input: unknown) => Promise<IpcResponse<any>>;
    delete: (id: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
  };
  customers: {
    getAll: () => Promise<IpcResponse<any[]>>;
    getCatalog: (query?: {
      search?: string;
      allergyFilter?: "all" | "with-allergies" | "no-allergies";
      sortBy?: "newest" | "spend" | "orders" | "name";
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getPurchaseHistory: (query?: {
      search?: string;
      customerType?: "all" | "registered" | "walk-in";
      status?: "All" | "Completed" | "Partial" | "Returned";
      paymentMethod?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getById: (id: string) => Promise<IpcResponse<any>>;
    create: (input: unknown) => Promise<IpcResponse<any>>;
    update: (id: string, input: unknown) => Promise<IpcResponse<any>>;
    delete: (id: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
  };
  prescriptions: {
    getAll: () => Promise<IpcResponse<any[]>>;
    getCatalog: (query?: {
      search?: string;
      status?: "All" | "Pending" | "Partially Dispensed" | "Dispensed";
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getDispensingHistory: (query?: {
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
    getById: (id: string) => Promise<IpcResponse<any>>;
    create: (input: unknown) => Promise<IpcResponse<any>>;
    dispense: (id: string, paymentMethod: string) => Promise<IpcResponse<any>>;
  };
  accounting: {
    getLedger: () => Promise<IpcResponse<any[]>>;
    getOverview: (query?: {
      search?: string;
      type?: "all" | "income" | "expense";
      status?: "all" | "Paid" | "Outstanding";
      category?: string;
      paymentMethod?: string;
      dateFrom?: string;
      dateTo?: string;
    }) => Promise<IpcResponse<any>>;
    createExpense: (input: unknown) => Promise<IpcResponse<any>>;
    settleEntry: (
      compositeId: string,
      options?: { paymentMethod?: string; amount?: number; reference?: string }
    ) => Promise<
      IpcResponse<{ ok: true; settledAmount?: number; remainingBalance?: number; status?: string }>
    >;
    deleteExpense: (compositeId: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
    setOpeningBalances: (input: {
      balances: Array<{ paymentMethod: string; amount: number }>;
      note?: string;
    }) => Promise<IpcResponse<{ ok: true }>>;
    transferFunds: (input: {
      fromMethod: string;
      toMethod: string;
      amount: number;
      note?: string;
    }) => Promise<IpcResponse<{ ok: true; outflowId: string; inflowId: string }>>;
    closeCashDay: (input: {
      date: string;
      counted?: number | null;
      floatLeft: number;
      note?: string;
    }) => Promise<IpcResponse<{ date: string; counted: number | null; floatLeft: number }>>;
    adjustBalance: (input: {
      paymentMethod: string;
      actualBalance: number;
      reason: "owner-deposit" | "owner-withdrawal" | "charges" | "interest" | "correction";
      note?: string;
    }) => Promise<
      IpcResponse<{
        id: string;
        paymentMethod: string;
        previousBalance: number;
        newBalance: number;
        difference: number;
        category: string;
      }>
    >;
    updateCashDrawerSettings: (input: {
      enabled: boolean;
      defaultFloat: number;
    }) => Promise<IpcResponse<{ enabled: boolean; since: string | null; defaultFloat: number }>>;
  };
  reports: {
    getDashboardStats: () => Promise<IpcResponse<any>>;
    getDashboardOverview: (
      query?: number | { days?: number; dateFrom?: string; dateTo?: string; all?: boolean }
    ) => Promise<IpcResponse<any>>;
    getSalesReport: (query?: {
      search?: string;
      status?: "All" | "Completed" | "Partial" | "Returned";
      paymentMethod?: string;
      dateFrom?: string;
      dateTo?: string;
    }) => Promise<IpcResponse<any>>;
    getInventoryReport: (query?: {
      search?: string;
      category?: string;
      stockStatus?: "all" | "in-stock" | "low-stock" | "out-of-stock" | "expiring";
      sortBy?: "retail-desc" | "cost-desc" | "qty-asc" | "name-asc" | "turnover-desc";
    }) => Promise<IpcResponse<any>>;
    getFinancialReport: (query?: {
      search?: string;
      type?: "all" | "income" | "expense";
      status?: "all" | "Paid" | "Outstanding";
      category?: string;
      paymentMethod?: string;
      dateFrom?: string;
      dateTo?: string;
    }) => Promise<IpcResponse<any>>;
    getPurchasesReport: (query?: {
      search?: string;
      supplierId?: string;
      deliveryStatus?: "All" | "Ordered" | "Partial" | "Received";
      paymentStatus?: "All" | "Paid" | "Partial" | "Pending";
      dateFrom?: string;
      dateTo?: string;
    }) => Promise<IpcResponse<any>>;
    getExpiryReport: (query?: {
      search?: string;
      status?: "all" | "all-flagged" | "expired" | "expiring" | "healthy";
      category?: string;
    }) => Promise<IpcResponse<any>>;
    getCustomersReport: (query?: {
      search?: string;
      segment?: "all" | "repeat" | "credit-due" | "with-allergies";
      sortBy?: "spend-desc" | "orders-desc" | "balance-desc" | "recent-desc" | "name-asc";
      dateFrom?: string;
      dateTo?: string;
    }) => Promise<IpcResponse<any>>;
    getAuditLogs: () => Promise<IpcResponse<any[]>>;
    getActivityLogsOverview: (query?: {
      search?: string;
      category?: "all" | "sales" | "inventory" | "financial" | "system";
      actor?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    }) => Promise<IpcResponse<any>>;
  };
  settings: {
    get: () => Promise<IpcResponse<any>>;
    update: (input: unknown) => Promise<IpcResponse<any>>;
  };
  notifications: {
    getAll: (query?: {
      type?: "all" | "low-stock" | "expiry" | "payment";
      status?: "all" | "unread" | "read" | "dismissed";
      search?: string;
    }) => Promise<IpcResponse<any>>;
    markRead: (key: string, read?: boolean) => Promise<IpcResponse<{ ok: true; id: string; read: boolean }>>;
    markAllRead: (type?: "all" | "low-stock" | "expiry" | "payment") => Promise<IpcResponse<{ ok: true; count: number }>>;
    dismiss: (key: string) => Promise<IpcResponse<{ ok: true; id: string }>>;
    restoreAll: () => Promise<IpcResponse<{ ok: true }>>;
  };
  backup: {
    getPaths: () => Promise<IpcResponse<{ databasePath: string; defaultBackupDir: string }>>;
    create: (targetDir?: string) => Promise<IpcResponse<{ filePath: string; fileName: string; sizeBytes: number; createdAt: string }>>;
    list: (targetDir?: string) => Promise<IpcResponse<any[]>>;
    validate: (filePath: string) => Promise<IpcResponse<{ valid: boolean; reason?: string }>>;
    restore: (filePath: string) => Promise<IpcResponse<{ restoredFrom: string; safetyBackupPath: string }>>;
    chooseDirectory: () => Promise<IpcResponse<string | null>>;
    chooseFile: () => Promise<IpcResponse<string | null>>;
  };
  updates: {
    getStatus: () => Promise<IpcResponse<DesktopUpdateStatus>>;
    install: () => Promise<IpcResponse<{ ok: true }>>;
    onReady: (callback: (status: DesktopUpdateStatus) => void) => () => void;
  };
}

declare global {
  interface Window {
    pharmaAPI?: PharmaDesktopAPI;
  }
}
