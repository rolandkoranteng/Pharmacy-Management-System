export type Medicine = {
  id: string;
  name: string;
  genericName: string;
  sku: string;
  barcode: string;
  category: string;
  dosageForm: string;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  reorderLevel: number;
  requiresPrescription: boolean;
  manufacturer: string;
  description: string;
  imageUrl?: string;
};

export type StockBatch = {
  id: string;
  medicineId: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string; // YYYY-MM-DD
  costPrice: number;
  receivedDate: string;
  supplierId: string;
};

export type StockMovement = {
  id: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  type: "sale" | "purchase" | "adjustment" | "return" | "dispense";
  quantityChange: number;
  reason: string;
  date: string;
  referenceId: string;
};

export type SaleItem = {
  medicineId: string;
  medicineName: string;
  batchId: string;
  quantity: number;
  unitPrice: number;
  total: number;
};

export type Sale = {
  id: string;
  receiptNo: string;
  date: string; // ISO
  customerId: string;
  customerName: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: string;
  amountPaid: number;
  status: "Completed" | "Returned" | "Partial";
  prescriptionId?: string;
};

export type SaleReturn = {
  id: string;
  saleId: string;
  receiptNo: string;
  date: string;
  customerName: string;
  items: { medicineId: string; medicineName: string; quantity: number; refundAmount: number }[];
  totalRefund: number;
  reason: string;
  restocked: boolean;
};

export type PurchaseItem = {
  medicineId: string;
  medicineName: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  batchNumber?: string;
  expiryDate?: string;
};

export type Purchase = {
  id: string;
  poNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  status: "Ordered" | "Partial" | "Received";
  items: PurchaseItem[];
  totalCost: number;
  paidAmount: number;
  paymentStatus: "Paid" | "Pending" | "Partial";
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  allergies: string;
  notes: string;
  joinedDate: string;
};

export type Supplier = {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  licenseNo: string;
  paymentTerms: string;
};

export type PrescriptionItem = {
  medicineId: string;
  medicineName: string;
  dosage: string;
  duration: string;
  quantity: number;
  dispensed: boolean;
};

export type Prescription = {
  id: string;
  rxNumber: string;
  date: string;
  customerId: string;
  customerName: string;
  prescriberName: string;
  clinicName: string;
  diagnosis: string;
  items: PrescriptionItem[];
  status: "Pending" | "Partially Dispensed" | "Dispensed";
  notes: string;
};

export type AccountingEntry = {
  id: string;
  date: string;
  type: "income" | "expense";
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  referenceId?: string;
  status: "Paid" | "Outstanding";
};

export type MasterDataItem = {
  id: string;
  name: string;
  description: string;
  active: boolean;
};

export type AppNotification = {
  id: string;
  type: "low-stock" | "expiry" | "payment" | "system";
  title: string;
  message: string;
  date: string;
  read: boolean;
  href: string;
};

export type ActivityLog = {
  id: string;
  category: "sales" | "inventory" | "financial" | "system";
  title: string;
  detail: string;
  timestamp: string;
  actor: string;
};

export type PharmaSettings = {
  pharmacyName: string;
  branchName: string;
  licenseNumber: string;
  phone: string;
  email: string;
  address: string;
  currency: string;
  taxRate: number;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerRole: string;
  acceptedMethods: string[];
  allowPartialPayments: boolean;
  receiptHeader: string;
  receiptFooter: string;
  showPharmacistOnReceipt: boolean;
  autoPrintReceipt: boolean;
  lowStockThresholdDays: number;
  expiryAlertDays: number;
  notifyLowStock: boolean;
  notifyExpiry: boolean;
  notifyPayments: boolean;
  twoFactorEnabled: boolean;
  sessionTimeoutMinutes: number;
  autoBackupEnabled: boolean;
  autoBackupIntervalMinutes: number;
  backupDirectory: string;
};

export type PharmaDatabase = {
  medicines: Medicine[];
  batches: StockBatch[];
  movements: StockMovement[];
  sales: Sale[];
  returns: SaleReturn[];
  purchases: Purchase[];
  customers: Customer[];
  suppliers: Supplier[];
  prescriptions: Prescription[];
  accounting: AccountingEntry[];
  categories: MasterDataItem[];
  dosageForms: MasterDataItem[];
  units: MasterDataItem[];
  paymentMethods: MasterDataItem[];
  notifications: AppNotification[];
  activityLogs: ActivityLog[];
  settings: PharmaSettings;
};
