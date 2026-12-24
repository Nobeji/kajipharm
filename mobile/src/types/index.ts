export type Role = 'admin' | 'cashier';

export interface User {
  id: number;
  name: string;
  phone: string;
  role: Role;
}

export interface Medicine {
  id: number;
  name: string;
  generic_name?: string;
  form?: string; // tablet, capsule, syrup, etc.
  strength?: string;
  barcode?: string;
  reorder_level: number;
  is_active: boolean;
}

export interface Batch {
  id: number;
  medicine_id: number;
  batch_number: string;
  expiry_date: string; // ISO date
  buying_price: number;
  selling_price: number;
  quantity: number;
  created_at: string;
}

export interface MedicineWithBatches extends Medicine {
  batches: Batch[];
  total_quantity: number;
}

export interface MedicineSearchResult extends Medicine {
  batch: Batch; // FEFO-selected batch for POS
  total_quantity: number;
}

export type PaymentMethod = 'cash' | 'mpesa' | 'mixx' | 'airtel' | 'insurance';

export interface CartItem {
  medicine: MedicineSearchResult;
  quantity: number; // in loose units
  unitType: 'unit' | 'pack';
  packSize: number;
}

export interface SaleLineInput {
  medicine_id: number;
  batch_id: number;
  quantity: number;
  unit_price: number;
}

export interface PaymentPayload {
  method: PaymentMethod;
  amount_tendered: number;
  reference?: string;
  // for mixed payments
  split?: { method: PaymentMethod; amount: number; reference?: string }[];
}

export interface SaleReceipt {
  id: number;
  receipt_no: string;
  created_at: string;
  cashier_name: string;
  items: {
    name: string;
    strength?: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
  total: number;
  payment: PaymentPayload;
  sync_status?: 'synced' | 'pending';
}

export interface DashboardStats {
  today_sales: number;
  receipt_count: number;
  profit?: number; // admin only
  low_stock_count: number;
  expiry_alerts: Array<{
    medicine_id: number;
    medicine_name: string;
    batch_number: string;
    expiry_date: string;
    quantity: number;
    days_left: number;
  }>;
}
