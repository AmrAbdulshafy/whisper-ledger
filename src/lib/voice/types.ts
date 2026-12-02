import { ExpenseCategory, PaymentMethod } from '../i18n/types';

export type VoiceIntent =
  | 'sale'
  | 'expense'
  | 'stock_addition'
  | 'create_customer'
  | 'create_product'
  | 'navigate'
  | 'approve'
  | 'cancel'
  | 'unknown';

export interface ExtractedTransaction {
  intent: VoiceIntent;
  transactionType: 'sale' | 'expense' | 'stock_movement' | 'customer' | 'product' | 'navigation' | 'control';
  targetRoute?: string | null;
  productName: string | null;
  quantity: number | null;
  unitPrice: number | null;
  costPrice?: number | null;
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
  confidence: number;
  missingFields: string[];
  rawTranscript: string;
  extractionMode: 'ai' | 'deterministic';
}
