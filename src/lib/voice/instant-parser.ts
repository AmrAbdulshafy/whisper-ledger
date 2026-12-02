import { parseVoiceTranscript } from './parser';
import { ExtractedTransaction } from './types';

const ROUTE_MAP: Array<{ route: string; labelAr: string; keywords: string[] }> = [
  { route: '/sales', labelAr: 'المبيعات', keywords: ['مبيعات', 'المبيعات', 'فواتير', 'sales'] },
  { route: '/expenses', labelAr: 'المصروفات', keywords: ['مصروفات', 'المصروفات', 'مصاريف', 'المصاريف', 'expenses'] },
  { route: '/products', labelAr: 'المنتجات والمخزون', keywords: ['منتجات', 'المنتجات', 'مخزون', 'المخزون', 'أصناف', 'products', 'inventory'] },
  { route: '/customers', labelAr: 'العملاء', keywords: ['عملاء', 'العملاء', 'زبائن', 'customers'] },
  { route: '/movements', labelAr: 'حركات المخزون', keywords: ['حركات', 'الحركات', 'movements'] },
  { route: '/ledger', labelAr: 'دفتر الأستاذ', keywords: ['قيود', 'القيود', 'الأستاذ', 'الحسابات', 'ledger'] },
  { route: '/reports', labelAr: 'التقارير', keywords: ['تقارير', 'التقارير', 'reports'] },
  { route: '/settings', labelAr: 'الإعدادات', keywords: ['إعدادات', 'الإعدادات', 'اعدادات', 'settings'] },
  { route: '/dashboard', labelAr: 'لوحة التحكم', keywords: ['رئيسية', 'الرئيسية', 'لوحة', 'اللوحة', 'dashboard', 'home'] },
  { route: '/voice', labelAr: 'المساعد الصوتي', keywords: ['صوت', 'الصوت', 'فويس', 'voice'] },
];

const NAV_VERBS = ['افتح', 'افتحلي', 'روح', 'اذهب', 'انتقل', 'وديني', 'عرض', 'وريني', 'هات', 'هاتلي', 'خش', 'ادخل', 'open', 'go to', 'navigate', 'show'];

/**
 * Ultra-fast (< 2ms) client-side parser for clear Egyptian Arabic commands
 * so navigation and straightforward sales/expenses execute without waiting for an LLM round-trip.
 */
export function tryInstantClientParse(transcript: string): ExtractedTransaction | null {
  const norm = transcript.trim().toLowerCase();
  if (!norm) return null;

  // 1. Instant navigation (with verb OR exact page name)
  const hasNavVerb = NAV_VERBS.some((v) => norm.includes(v));
  const wordCount = norm.split(/\s+/).length;
  for (const r of ROUTE_MAP) {
    if (
      (hasNavVerb && r.keywords.some((k) => norm.includes(k))) ||
      (wordCount <= 2 && r.keywords.some((k) => norm === k || norm === `صفحة ${k}`))
    ) {
      return {
        intent: 'navigate',
        transactionType: 'navigation',
        targetRoute: r.route,
        productName: null,
        quantity: null,
        unitPrice: null,
        totalAmount: null,
        paidAmount: null,
        remainingAmount: null,
        customerName: null,
        expenseCategory: null,
        paymentMethod: 'cash',
        currency: 'EGP',
        date: new Date().toISOString().slice(0, 10),
        description: r.labelAr,
        actionSummaryAr: `الانتقال إلى ${r.labelAr}`,
        confidence: 0.99,
        missingFields: [],
        rawTranscript: transcript,
        extractionMode: 'deterministic',
      };
    }
  }

  // 2. Instant numeric sale / expense fast-path (when digits are already in transcript)
  if (/\d+/.test(norm)) {
    const det = parseVoiceTranscript(transcript);
    if ((det.intent === 'sale' || det.intent === 'expense') && (det.totalAmount ?? 0) > 0 && det.confidence >= 0.75) {
      return {
        ...det,
        actionSummaryAr:
          det.intent === 'expense'
            ? `مصروف: ${det.description} (${det.totalAmount} ${det.currency})`
            : `بيعة: ${det.quantity ?? 1} × ${det.productName || det.description} (${det.totalAmount} ${det.currency})`,
      };
    }
  }

  return null;
}
