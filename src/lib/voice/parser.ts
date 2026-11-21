import { ExpenseCategory, PaymentMethod } from '../i18n/types';
import { ExtractedTransaction, VoiceIntent } from './types';

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const WORD_NUMBERS: Array<[RegExp, number]> = [
  [/(?:^|[\s،,.])(?:بـ?|و)?(ألفين|الفين|two thousand)(?=$|[\s،,.])/gi, 2000],
  [/(?:^|[\s،,.])(?:بـ?|و)?(ألف|الف|one thousand)(?=$|[\s،,.])/gi, 1000],
  [/(?:^|[\s،,.])(?:بـ?|و)?(خمسمية|خمسمائة|five hundred)(?=$|[\s،,.])/gi, 500],
  [/(?:^|[\s،,.])(?:بـ?|و)?(أربعمية|اربعمية|أربعمائة|four hundred)(?=$|[\s،,.])/gi, 400],
  [/(?:^|[\s،,.])(?:بـ?|و)?(ثلاثمية|تلت مية|ثلثمية|ثلاثمائة|three hundred)(?=$|[\s،,.])/gi, 300],
  [/(?:^|[\s،,.])(?:بـ?|و)?(ميتين|مئتين|two hundred)(?=$|[\s،,.])/gi, 200],
  [/(?:^|[\s،,.])(?:بـ?|و)?(مية|مائة|مئة|one hundred|hundred)(?=$|[\s،,.])/gi, 100],
  [/(?:^|[\s،,.])(عشرة|عشر|ten)(?=$|[\s،,.])/gi, 10],
  [/(?:^|[\s،,.])(تسعة|تسع|nine)(?=$|[\s،,.])/gi, 9],
  [/(?:^|[\s،,.])(ثمانية|تمانية|ثمان|eight)(?=$|[\s،,.])/gi, 8],
  [/(?:^|[\s،,.])(سبعة|سبع|seven)(?=$|[\s،,.])/gi, 7],
  [/(?:^|[\s،,.])(ستة|ست|six)(?=$|[\s،,.])/gi, 6],
  [/(?:^|[\s،,.])(خمسة|خمس|five)(?=$|[\s،,.])/gi, 5],
  [/(?:^|[\s،,.])(أربعة|اربعة|أربع|اربع|four)(?=$|[\s،,.])/gi, 4],
  [/(?:^|[\s،,.])(ثلاثة|تلاتة|ثلاث|تلات|three)(?=$|[\s،,.])/gi, 3],
  [/(?:^|[\s،,.])(اتنين|اثنين|two)(?=$|[\s،,.])/gi, 2],
  [/(?:^|[\s،,.])(واحد|واحدة|one)(?=$|[\s،,.])/gi, 1],
];

export function normalizeDigitsAndWords(input: string): string {
  let text = input.replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d] ?? d);
  for (const [pattern, num] of WORD_NUMBERS) {
    text = text.replace(pattern, ` ${num} `);
  }
  return text.replace(/\s+/g, ' ').trim();
}

function extractNumbers(normalized: string): number[] {
  const matches = normalized.match(/\d+(?:\.\d+)?/g);
  if (!matches) return [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

function detectCurrency(text: string): string {
  if (/(ريال|sar|riyal)/i.test(text)) return 'SAR';
  if (/(دولار|usd|dollar)/i.test(text)) return 'USD';
  return 'EGP';
}

function detectPaymentMethod(text: string): PaymentMethod {
  if (/(كاش|نقد|خزنة|cash|drawer)/i.test(text)) return 'cash';
  if (/(فيزا|بطاقة|كارت|card)/i.test(text)) return 'card';
  if (/(محفظة|فودافون|انستاباي|instapay|wallet)/i.test(text)) return 'wallet';
  if (/(بنك|تحويل|bank|transfer)/i.test(text)) return 'bank';
  if (/(آجل|عليه|شكك|credit)/i.test(text)) return 'credit';
  return 'cash';
}

function detectExpenseCategory(text: string): ExpenseCategory {
  if (/(إيجار|ايجار|rent)/i.test(text)) return 'rent';
  if (/(راتب|رواتب|مرتب|salary|salaries)/i.test(text)) return 'salaries';
  if (/(مواصلات|بنزين|أوبر|توصيل|شحن|transport|uber|fuel|delivery)/i.test(text)) return 'transportation';
  if (/(كهربا|كهرباء|مياه|نت|إنترنت|غاز|electricity|water|internet|utilities)/i.test(text)) return 'utilities';
  if (/(تسويق|إعلان|اعلان|marketing|ads)/i.test(text)) return 'marketing';
  if (/(صيانة|تصليح|maintenance|repair)/i.test(text)) return 'maintenance';
  if (/(أكل|طعام|ضيافة|قهوة|شاي|food|coffee)/i.test(text)) return 'food';
  if (/(بضاعة|مشتريات|purchases|supplies)/i.test(text)) return 'purchases';
  return 'other';
}

function detectIntent(text: string): VoiceIntent {
  if (/(بعت|بيع|مبيعات|فاتورة|sold|sale|sell)/i.test(text)) return 'sale';
  if (/(اشتريت|توريد|أضفت للمخزون|restock|bought|purchased\s+\d+\s+(boxes|cartons|pieces))/i.test(text)) {
    return 'stock_addition';
  }
  if (/(دفعت|صرفنا|صرفت|مصروف|مصاريف|paid|spent|expense|rent|electricity)/i.test(text)) {
    return 'expense';
  }
  if (/(دخللي|دخل|استلمت|حصلت|received|collected)/i.test(text)) {
    return 'sale';
  }
  return 'unknown';
}

function extractCustomerName(raw: string): string | null {
  const arMatch = raw.match(/(?:^|\s)(?:لـ|ل(?=[أاإآء-ي])|من\s+)([\u0621-\u064A]{2,20})(?=\s|$|،)/);
  if (arMatch && !/(الخزنة|البنك|الكاش|المحل|العميل|نقدي|كاش)/.test(arMatch[1])) {
    return arMatch[1].trim();
  }
  const enMatch = raw.match(/(?:to|for|from)\s+([A-Z][a-z]{1,20})/);
  if (enMatch) return enMatch[1].trim();
  return null;
}

/**
 * Deterministic multilingual parser for Egyptian Arabic, Gulf Arabic, and English.
 * Never invents financial totals with AI; uses explicit arithmetic.
 */
export function parseVoiceTranscript(rawTranscript: string): ExtractedTransaction {
  const clean = rawTranscript.trim();
  const normalized = normalizeDigitsAndWords(clean);
  const nums = extractNumbers(normalized);
  const intent = detectIntent(clean);
  const currency = detectCurrency(clean);
  const paymentMethod = detectPaymentMethod(clean);
  const today = new Date().toISOString().slice(0, 10);

  let quantity: number | null = null;
  let unitPrice: number | null = null;
  let totalAmount: number | null = null;
  let paidAmount: number | null = null;
  let remainingAmount: number | null = null;
  let expenseCategory: ExpenseCategory | null = null;
  const missingFields: string[] = [];

  if (intent === 'sale') {
    const hasUnitPriceCue = /(القطعة|الواحدة|الكرتونة|each|per|بـ|بمية|ب\s*\d+)/i.test(clean);
    const hasPaidCue = /(دفعلي|دفع|استلمت|received|paid)/i.test(clean);

    if (nums.length >= 3 && hasUnitPriceCue) {
      quantity = nums[0];
      unitPrice = nums[1];
      totalAmount = Math.round(quantity * unitPrice * 100) / 100;
      paidAmount = Math.min(nums[2], totalAmount);
      remainingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
    } else if (nums.length === 2 && hasPaidCue && !hasUnitPriceCue) {
      // e.g. "Sold three products for 500 pounds and received 300 in cash"
      if (nums[0] < 50 && nums[1] >= nums[0]) {
        quantity = nums[0];
        totalAmount = nums[1];
        unitPrice = Math.round((totalAmount / quantity) * 100) / 100;
        paidAmount = totalAmount;
        remainingAmount = 0;
      } else {
        totalAmount = nums[0];
        paidAmount = Math.min(nums[1], totalAmount);
        remainingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
      }
    } else if (nums.length >= 3 && !hasUnitPriceCue) {
      quantity = nums[0];
      totalAmount = nums[1];
      unitPrice = quantity > 0 ? Math.round((totalAmount / quantity) * 100) / 100 : totalAmount;
      paidAmount = Math.min(nums[2], totalAmount);
      remainingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
    } else if (nums.length === 2 && hasUnitPriceCue) {
      quantity = nums[0];
      unitPrice = nums[1];
      totalAmount = Math.round(quantity * unitPrice * 100) / 100;
      paidAmount = totalAmount;
      remainingAmount = 0;
    } else if (nums.length === 1) {
      quantity = 1;
      totalAmount = nums[0];
      unitPrice = nums[0];
      paidAmount = nums[0];
      remainingAmount = 0;
    } else {
      missingFields.push('totalAmount');
    }

    return {
      intent,
      transactionType: 'sale',
      productName: null,
      quantity: quantity ?? 1,
      unitPrice,
      totalAmount,
      paidAmount,
      remainingAmount,
      customerName: extractCustomerName(clean),
      expenseCategory: null,
      paymentMethod,
      currency,
      date: today,
      description: clean,
      confidence: totalAmount !== null ? 0.86 : 0.45,
      missingFields,
      rawTranscript: clean,
      extractionMode: 'deterministic',
    };
  }

  if (intent === 'expense') {
    expenseCategory = detectExpenseCategory(clean);
    totalAmount = nums[0] ?? null;
    if (totalAmount === null) missingFields.push('totalAmount');

    return {
      intent,
      transactionType: 'expense',
      productName: null,
      quantity: null,
      unitPrice: null,
      totalAmount,
      paidAmount: totalAmount,
      remainingAmount: 0,
      customerName: null,
      expenseCategory,
      paymentMethod,
      currency,
      date: today,
      description: clean,
      confidence: totalAmount !== null ? 0.88 : 0.4,
      missingFields,
      rawTranscript: clean,
      extractionMode: 'deterministic',
    };
  }

  if (intent === 'stock_addition') {
    const hasUnitPriceCue = /(الواحدة|القطعة|الكرتونة|العلبة|الكيلو|اللتر|each|per)/i.test(clean);

    if (nums.length >= 2) {
      quantity = nums[0];
      if (hasUnitPriceCue) {
        unitPrice = nums[1];
        totalAmount = Math.round(quantity * unitPrice * 100) / 100;
      } else {
        totalAmount = nums[1];
        unitPrice = quantity > 0 ? Math.round((totalAmount / quantity) * 100) / 100 : totalAmount;
      }
    } else if (nums.length === 1) {
      quantity = nums[0];
    } else {
      missingFields.push('quantity');
    }

    return {
      intent,
      transactionType: 'stock_movement',
      productName: null,
      quantity,
      unitPrice,
      totalAmount,
      paidAmount: totalAmount,
      remainingAmount: 0,
      customerName: null,
      expenseCategory: 'purchases',
      paymentMethod,
      currency,
      date: today,
      description: clean,
      confidence: quantity !== null ? 0.82 : 0.4,
      missingFields,
      rawTranscript: clean,
      extractionMode: 'deterministic',
    };
  }

  return {
    intent: 'unknown',
    transactionType: 'sale',
    productName: null,
    quantity: 1,
    unitPrice: nums[0] ?? null,
    totalAmount: nums[0] ?? null,
    paidAmount: nums[0] ?? null,
    remainingAmount: 0,
    customerName: null,
    expenseCategory: null,
    paymentMethod,
    currency,
    date: today,
    description: clean,
    confidence: 0.3,
    missingFields: ['intent'],
    rawTranscript: clean,
    extractionMode: 'deterministic',
  };
}
