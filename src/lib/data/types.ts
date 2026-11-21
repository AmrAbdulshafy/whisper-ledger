import { ExpenseCategory, Language, PaymentMethod, ThemeMode, VoiceLocale } from '../i18n/types';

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
  movementType: 'addition' | 'reduction' | 'adjustment' | 'sale_deduction' | 'initial';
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
  createdAt: string;
}

export interface LedgerTransaction {
  id: string;
  transactionType: 'sale' | 'expense' | 'stock_movement' | 'payment';
  direction: 'in' | 'out' | 'neutral';
  amount: number;
  paymentMethod: PaymentMethod | null;
  referenceId: string | null;
  title: string;
  subtitle: string | null;
  occurredAt: string;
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
