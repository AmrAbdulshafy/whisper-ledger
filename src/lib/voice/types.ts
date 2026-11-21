import { ExpenseCategory, PaymentMethod } from '../i18n/types';

export type VoiceIntent = 'sale' | 'expense' | 'stock_addition' | 'unknown';

export interface ExtractedTransaction {
  intent: VoiceIntent;
  transactionType: 'sale' | 'expense' | 'stock_movement';
  productName: string | null;
  quantity: number | null;
  unitPrice: number | null;
  totalAmount: number | null;
  paidAmount: number | null;
  remainingAmount: number | null;
  customerName: string | null;
  expenseCategory: ExpenseCategory | null;
  paymentMethod: PaymentMethod;
  currency: string;
  date: string;
  description: string;
  confidence: number;
  missingFields: string[];
  rawTranscript: string;
  extractionMode: 'ai' | 'deterministic';
}
