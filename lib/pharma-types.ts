/** A larger pack a medicine is also sold in, e.g. Strip = 10 tablets. */
export type SellUnit = {
  id: string;
  name: string;
  /** Base units (Medicine.unit) in one pack. */
  baseQuantity: number;
  sellingPrice: number;
};

/** A pack as entered on the medicine form; new packs have no id yet. */
export type SellUnitDraft = Omit<SellUnit, "id"> & { id?: string };

export type Medicine = {
  id: string;
  name: string;
  genericName: string;
  sku: string;
  barcode: string;
  category: string;
  dosageForm: string;
  /** Base unit: stock, cost/selling price and reorder level are counted per this unit. */
  unit: string;
  costPrice: number;
  sellingPrice: number;
  reorderLevel: number;
  requiresPrescription: boolean;
  /** The product does not expire (e.g. supplies): its batches carry no expiry date. */
  noExpiry?: boolean;
  manufacturer: string;
  description: string;
  imageUrl?: string;
  sellUnits?: SellUnit[];
};

/** Medicine fields sent when creating or updating a medicine. */
export type MedicineInput = Omit<Medicine, "id" | "sellUnits"> & { sellUnits?: SellUnitDraft[] };

/** A stock batch as edited on the medicine form. No id: a new batch. Blank batch number: kept or generated. */
export type BatchEdit = {
  id?: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  originalQuantity?: number;
};

/** Fields sent when updating a medicine; quantity changes in `batches` are logged with `stockReason`. */
export type MedicineUpdateInput = Partial<MedicineInput> & { batches?: BatchEdit[]; stockReason?: string };

export type StockBatch = {
  id: string;
  medicineId: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string; // YYYY-MM-DD, or "" when the item does not expire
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
  /** Unit the customer bought in, e.g. "Strip". */
  unitName?: string;
  /** Base units in one unitName. */
  unitSize?: number;
  /** In unitName. */
  quantity: number;
  baseQuantity?: number;
  /** Price per unitName. */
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
  items: {
    medicineId: string;
    medicineName: string;
    unitName?: string;
    unitSize?: number;
    quantity: number;
    refundAmount: number;
  }[];
  totalRefund: number;
  reason: string;
  restocked: boolean;
};

export type PurchaseItem = {
  medicineId: string;
  medicineName: string;
  /** Unit ordered in, e.g. "Box". Quantities and unitCost are per this unit. */
  unitName?: string;
  unitSize?: number;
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
