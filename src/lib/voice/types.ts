import { ExpenseCategory, PaymentMethod } from '../i18n/types';

export type VoiceIntent =
  | 'sale'
  | 'expense'
  | 'stock_addition'
  | 'stock_deduction'
  | 'create_customer'
  | 'update_customer'
  | 'create_product'
  | 'update_product'
  | 'void_last_sale'
  | 'void_last_expense'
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
  quantity: number | null;
  unitPrice: number | null;
  costPrice?: number | null;
  discount?: number | null;
  totalAmount: number | null;
  paidAmount: number | null;
  remainingAmount: number | null;
  customerName: string | null;
  customerPhone?: string | null;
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
}
