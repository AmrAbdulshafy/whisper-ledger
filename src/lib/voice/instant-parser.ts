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

const EXECUTE_TRIGGERS = new Set(['نفذ', 'سجل', 'اعتمد', 'تم', 'خلص', 'خلاص', 'يلا', 'execute', 'done']);

const EGYPTIAN_NUMBER_WORDS: Record<string, number> = {
  'واحد': 1, 'واحدة': 1, 'واحده': 1,
  'اتنين': 2, 'اثنين': 2,
  'تلاتة': 3, 'تلاته': 3, 'تلات': 3, 'ثلاثة': 3, 'ثلاثه': 3,
  'أربعة': 4, 'اربعة': 4, 'اربعه': 4, 'أربع': 4, 'اربع': 4,
  'خمسة': 5, 'خمسه': 5, 'خمس': 5,
  'ستة': 6, 'سته': 6, 'ست': 6,
  'سبعة': 7, 'سبعه': 7, 'سبع': 7,
  'تمانية': 8, 'تمانيه': 8, 'ثمانية': 8, 'تمن': 8,
  'تسعة': 9, 'تسعه': 9, 'تسع': 9,
  'عشرة': 10, 'عشره': 10, 'عشر': 10,
  'عشرين': 20, 'تلاتين': 30, 'ثلاثين': 30,
  'أربعين': 40, 'اربعين': 40, 'خمسين': 50,
  'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80, 'تسعين': 90,
  'مية': 100, 'ميه': 100, 'مائة': 100,
  'ميتين': 200, 'مائتين': 200,
  'تلتمية': 300, 'تلتميه': 300, 'ربعمية': 400, 'ربعميه': 400,
  'خمسمية': 500, 'خمسميه': 500, 'ستمية': 600, 'ستميه': 600,
  'سبعمية': 700, 'سبعميه': 700, 'تمنمية': 800, 'تمنميه': 800,
  'تسعمية': 900, 'تسعميه': 900,
  'ألف': 1000, 'الف': 1000,
  'ألفين': 2000, 'الفين': 2000,
};

/**
 * Strips trailing execution trigger word (e.g. "نفذ", "سجل", "تم") so the user
 * can end a spoken command immediately without waiting 3 seconds.
 */
export function stripExecuteTrigger(text: string): { clean: string; hasTrigger: boolean } {
  const trimmed = text.trim().replace(/[.،,!؟?]+$/g, '').trim();
  if (!trimmed) return { clean: '', hasTrigger: false };
  const words = trimmed.split(/\s+/);
  const last = words[words.length - 1]?.replace(/[.،,!؟?]+$/g, '').toLowerCase() ?? '';
  if (!EXECUTE_TRIGGERS.has(last)) {
    return { clean: trimmed, hasTrigger: false };
  }
  if (words.length === 1) {
    return { clean: trimmed, hasTrigger: true };
  }
  return { clean: words.slice(0, -1).join(' ').trim(), hasTrigger: true };
}

/**
 * Converts common Egyptian colloquial spoken numbers into digits for < 2ms local parsing.
 */
export function normalizeEgyptianNumbers(text: string): string {
  const tokens = text.trim().split(/\s+/);
  const converted = tokens.map((tok) => {
    const hasBaPrefix = tok.startsWith('ب') && tok.length > 2;
    const raw = hasBaPrefix ? tok.slice(1) : tok;
    if (EGYPTIAN_NUMBER_WORDS[raw] !== undefined) {
      return hasBaPrefix ? `ب ${EGYPTIAN_NUMBER_WORDS[raw]}` : String(EGYPTIAN_NUMBER_WORDS[raw]);
    }
    if (/^ب\d+/.test(tok)) {
      return `ب ${tok.slice(1)}`;
    }
    return tok;
  });

  // Combine simple compound numbers like "2000 و 500" -> "2500" or "100 و 50" -> "150"
  const flat = converted.join(' ').split(/\s+/);
  const merged: string[] = [];
  for (let i = 0; i < flat.length; i++) {
    const cur = flat[i];
    const next = flat[i + 1];
    const after = flat[i + 2];
    if (
      /^\d+$/.test(cur) &&
      (next === 'و' || next === 'وـ') &&
      after &&
      /^\d+$/.test(after) &&
      Number(cur) >= 20 &&
      Number(after) < Number(cur)
    ) {
      merged.push(String(Number(cur) + Number(after)));
      i += 2;
      continue;
    }
    merged.push(cur);
  }
  return merged.join(' ');
}

/**
 * Ultra-fast (< 2ms) client-side parser for clear Egyptian Arabic commands
 * so navigation and straightforward sales/expenses execute without waiting for an LLM round-trip.
 */
export function tryInstantClientParse(transcript: string): ExtractedTransaction | null {
  const { clean } = stripExecuteTrigger(transcript);
  const normalizedDigits = normalizeEgyptianNumbers(clean || transcript);
  const norm = normalizedDigits.trim().toLowerCase();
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

  // 2. Instant numeric sale / expense fast-path (when digits are present or converted)
  if (/\d+/.test(norm)) {
    const det = parseVoiceTranscript(normalizedDigits);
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
