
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

export type VoiceTransactionType =
  | 'sale'
  | 'expense'
  | 'stock_movement'
  | 'customer'
  | 'product'
  | 'navigation'
  | 'query'
  | 'settings'
  | 'control';

export type VoiceExtractionMode = 'ai' | 'deterministic';

export type VoiceTargetTheme = 'dark' | 'light' | 'toggle';

export type VoiceTargetLanguage = 'ar' | 'en';

/**
 * Represents one extracted voice action.
 *
 * This type must never contain another actions array.
 * Multi-action plans are represented by VoiceAgentPlan.
 */
export interface ExtractedTransaction {
  intent: VoiceIntent;

  transactionType: VoiceTransactionType;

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

  targetTheme?: VoiceTargetTheme | null;
  targetLanguage?: VoiceTargetLanguage | null;

  businessName?: string | null;

  queryMetric?: QueryMetric | null;

  confidence: number;

  missingFields: string[];

  rawTranscript: string;

  extractionMode: VoiceExtractionMode;
}

/**
 * Represents a multi-step voice agent plan.
 *
 * Each action is independent and executed sequentially.
 * Maximum supported actions: 5.
 */
export interface VoiceAgentPlan {
  actions: ExtractedTransaction[];

  replyAr?: string | null;

  heardText?: string | null;

  confidence?: number;
}

/**
 * API response returned by the voice extraction endpoint.
 *
 * The primary action fields are retained for compatibility
 * with existing consumers that expect a single ExtractedTransaction.
 */
export interface VoiceAgentResponse extends ExtractedTransaction {
  actions: ExtractedTransaction[];

  replyAr?: string | null;

  heardText?: string | null;
}

/**
 * Type guard for validating a non-empty agent plan.
 */
export function isValidVoiceAgentPlan(
  value: unknown
): value is VoiceAgentPlan {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<VoiceAgentPlan>;

  return (
    Array.isArray(candidate.actions) &&
    candidate.actions.length >= 1 &&
    candidate.actions.length <= 5
  );
}
