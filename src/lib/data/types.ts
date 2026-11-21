import { ExpenseCategory, Language, PaymentMethod, ThemeMode, VoiceLocale } from '../i18n/types';
import { OrganizationMember, OrganizationRole } from '../rbac/types';

export type ProductUnit = 'piece' | 'box' | 'carton' | 'kg' | 'gram' | 'liter' | 'meter' | 'custom';

export interface Product {
  id: string;
  organizationId: string;
  sku: string | null;
  name: string;
  description: string | null;
  unit: ProductUnit;
  costPrice: number;
  sellingPrice: number;
  currentStock: number;
  minStockThreshold: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productName?: string;
  movementType: 'addition' | 'reduction' | 'adjustment' | 'sale_deduction' | 'sale_void_reversal' | 'initial';
  quantityChange: number;
  previousStock: number;
  newStock: number;
  notes: string | null;
  createdAt: string;
}

export interface SaleItem {
  id: string;
  productId: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  customerName: string | null;
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  remainingBalance: number;
  paymentMethod: PaymentMethod;
  saleDate: string;
  notes: string | null;
  source: 'manual' | 'voice';
  items: SaleItem[];
  status: 'active' | 'voided';
  voidedAt?: string | null;
  voidReason?: string | null;
  voidedBy?: string | null;
  createdAt: string;
}

export interface Expense {
  id: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  paymentMethod: PaymentMethod;
  account: string;
  expenseDate: string;
  notes: string | null;
  source: 'manual' | 'voice';
  status: 'active' | 'voided';
  voidedAt?: string | null;
  voidReason?: string | null;
  voidedBy?: string | null;
  createdAt: string;
}

export interface Customer {
  id: string;
  organizationId: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isArchived: boolean;
  totalPurchases: number;
  outstandingBalance: number;
  lastTransactionDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerTransaction {
  id: string;
  transactionType: 'sale' | 'expense' | 'stock_movement' | 'payment' | 'sale_void' | 'expense_void';
  direction: 'in' | 'out' | 'neutral';
  amount: number;
  paymentMethod: PaymentMethod | null;
  referenceId: string | null;
  title: string;
  subtitle: string | null;
  occurredAt: string;
}

export interface AuditLog {
  id: string;
  organizationId: string;
  userId: string;
  userEmail?: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface OrganizationSettings {
  organizationId: string;
  organizationName: string;
  currency: string;
  allowNegativeStock: boolean;
  voiceLocale: VoiceLocale;
  language: Language;
  theme: ThemeMode;
}

export interface CreateProductInput {
  sku?: string;
  name: string;
  description?: string;
  unit: ProductUnit;
  costPrice: number;
  sellingPrice: number;
  currentStock: number;
  minStockThreshold: number;
}

export interface UpdateProductInput {
  sku?: string;
  name?: string;
  description?: string;
  unit?: ProductUnit;
  costPrice?: number;
  sellingPrice?: number;
  minStockThreshold?: number;
  isArchived?: boolean;
}

export interface CreateSaleInput {
  items: Array<{
    productId?: string | null;
    productName: string;
    quantity: number;
    unitPrice: number;
  }>;
  discount: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  customerName?: string;
  notes?: string;
  saleDate?: string;
  source?: 'manual' | 'voice';
  idempotencyKey?: string;
}

export interface CreateExpenseInput {
  amount: number;
  category: ExpenseCategory;
  description: string;
  paymentMethod: PaymentMethod;
  account: string;
  expenseDate?: string;
  notes?: string;
  source?: 'manual' | 'voice';
  idempotencyKey?: string;
}

export interface UpdateExpenseInput {
  amount?: number;
  category?: ExpenseCategory;
  description?: string;
  paymentMethod?: PaymentMethod;
  account?: string;
  expenseDate?: string;
  notes?: string;
}

export interface CreateCustomerInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface UpdateCustomerInput {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  isArchived?: boolean;
}

export interface AdjustStockInput {
  productId: string;
  movementType: 'addition' | 'reduction' | 'adjustment';
  quantityChange: number;
  reason: string;
  notes?: string;
}

export type { OrganizationMember, OrganizationRole };
