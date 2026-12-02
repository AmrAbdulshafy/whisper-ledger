import { ExpenseCategory, PaymentMethod } from '../i18n/types';

export type VoiceIntent =
  | 'sale'
  | 'expense'
  | 'update_expense'
  | 'void_sale'
  | 'void_expense'
  | 'void_last_sale'
  | 'void_last_expense'
  | 'stock_addition'
  | 'stock_deduction'
  | 'stock_set'
  | 'create_customer'
  | 'update_customer'
  | 'delete_customer'
  | 'create_product'
  | 'update_product'
  | 'delete_product'
  | 'query_summary'
  | 'toggle_theme'
  | 'change_language'
  | 'update_settings'
  | 'sync_data'
  | 'navigate'
  | 'approve'
  | 'cancel'
  | 'unknown';

export type QueryMetric =
  | 'sales_today'
  | 'expenses_today'
  | 'profit_today'
  | 'stock_level'
  | 'debts'
  | 'low_stock'
  | 'overview';

export interface ExtractedTransaction {
  intent: VoiceIntent;
  transactionType:
    | 'sale'
    | 'expense'
    | 'stock_movement'
    | 'customer'
    | 'product'
    | 'navigation'
    | 'query'
    | 'settings'
    | 'control';
  targetRoute?: string | null;
  productName: string | null;
  newName?: string | null;
  quantity: number | null;
  targetStock?: number | null;
  minStockThreshold?: number | null;
  unitPrice: number | null;
  costPrice?: number | null;
  discount?: number | null;
  totalAmount: number | null;
  paidAmount: number | null;
  remainingAmount: number | null;
  customerName: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  expenseCategory: ExpenseCategory | null;
  paymentMethod: PaymentMethod;
  currency: string;
  date: string;
  description: string;
  actionSummaryAr?: string | null;
  targetTheme?: 'dark' | 'light' | 'toggle' | null;
  targetLanguage?: 'ar' | 'en' | null;
  businessName?: string | null;
  queryMetric?: QueryMetric | null;
  confidence: number;
  missingFields: string[];
  rawTranscript: string;
  extractionMode: 'ai' | 'deterministic';
  /** Multi-step AI Agent plan (optional, 1..5 sequential actions) */
  actions?: ExtractedTransaction[];
  replyAr?: string | null;
}
