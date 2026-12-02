import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseVoiceTranscript } from '@/lib/voice/parser';
import { isApprovalUtterance, isCancelUtterance } from '@/lib/voice/executor';

const requestSchema = z
  .object({
    transcript: z.string().max(2000).optional(),
    audioBase64: z.string().max(2_500_000).optional(),
    audioMimeType: z.string().max(120).optional(),
    context: z
      .object({
        productNames: z.array(z.string()).max(60).optional(),
        customerNames: z.array(z.string()).max(60).optional(),
        currentPath: z.string().optional(),
      })
      .optional(),
  })
  .refine((d) => Boolean(d.transcript?.trim() || d.audioBase64?.trim()), {
    message: 'transcript or audioBase64 is required',
  });

const ROUTE_RULES: Array<{ route: string; labelAr: string; keywords: string[] }> = [
  { route: '/sales', labelAr: 'المبيعات', keywords: ['مبيعات', 'المبيعات', 'فواتير', 'بيع', 'sales'] },
  { route: '/expenses', labelAr: 'المصروفات', keywords: ['مصروفات', 'المصروفات', 'مصاريف', 'expenses'] },
  { route: '/products', labelAr: 'المنتجات والمخزون', keywords: ['منتجات', 'المنتجات', 'مخزون', 'المخزون', 'أصناف', 'products', 'inventory'] },
  { route: '/customers', labelAr: 'العملاء', keywords: ['عملاء', 'العملاء', 'زبائن', 'customers'] },
  { route: '/movements', labelAr: 'حركات المخزون', keywords: ['حركات', 'الحركات', 'movements'] },
  { route: '/ledger', labelAr: 'دفتر الأستاذ', keywords: ['قيود', 'القيود', 'الأستاذ', 'الحسابات', 'ledger'] },
  { route: '/reports', labelAr: 'التقارير', keywords: ['تقارير', 'التقارير', 'reports'] },
  { route: '/settings', labelAr: 'الإعدادات', keywords: ['إعدادات', 'الإعدادات', 'اعدادات', 'settings'] },
  { route: '/dashboard', labelAr: 'لوحة التحكم', keywords: ['رئيسية', 'الرئيسية', 'لوحة', 'اللوحة', 'dashboard', 'home'] },
  { route: '/voice', labelAr: 'المساعد الصوتي', keywords: ['صوت', 'الصوت', 'voice'] },
];

const NAV_VERBS = ['افتح', 'افتحلي', 'روح', 'اذهب', 'انتقل', 'وديني', 'عرض', 'وريني', 'هات', 'هاتلي', 'خش', 'ادخل', 'open', 'go to', 'navigate', 'show'];

function detectDeterministicNavigation(transcript: string): { route: string; labelAr: string } | null {
  const norm = transcript.trim().toLowerCase();
  const hasNavVerb = NAV_VERBS.some((v) => norm.includes(v));
  if (!hasNavVerb) return null;
  for (const rule of ROUTE_RULES) {
    if (rule.keywords.some((k) => norm.includes(k))) {
      return { route: rule.route, labelAr: rule.labelAr };
    }
  }
  return null;
}

const aiOutputSchema = z.object({
  intent: z.enum([
    'sale',
    'expense',
    'stock_addition',
    'stock_deduction',
    'create_customer',
    'update_customer',
    'create_product',
    'update_product',
    'void_last_sale',
    'void_last_expense',
    'query_summary',
    'toggle_theme',
    'change_language',
    'update_settings',
    'sync_data',
    'navigate',
    'approve',
    'cancel',
    'unknown',
  ]),
  targetRoute: z.string().nullable().default(null),
  productName: z.string().nullable().default(null),
  quantity: z.number().positive().nullable().default(null),
  unitPrice: z.number().nonnegative().nullable().default(null),
  costPrice: z.number().nonnegative().nullable().default(null),
  discount: z.number().nonnegative().nullable().default(null),
  totalAmount: z.number().nonnegative().nullable().default(null),
  paidAmount: z.number().nonnegative().nullable().default(null),
  customerName: z.string().nullable().default(null),
  customerPhone: z.string().nullable().default(null),
  expenseCategory: z
    .enum([
      'rent',
      'salaries',
      'transportation',
      'utilities',
      'purchases',
      'marketing',
      'maintenance',
      'food',
      'other',
    ])
    .nullable()
    .default(null),
  paymentMethod: z
    .enum(['cash', 'card', 'wallet', 'bank', 'credit', 'other'])
    .default('cash'),
  currency: z.string().default('EGP'),
  description: z.string().default(''),
  actionSummaryAr: z.string().nullable().default(null),
  heardText: z.string().nullable().default(null),
  targetTheme: z.enum(['dark', 'light', 'toggle']).nullable().default(null),
  targetLanguage: z.enum(['ar', 'en']).nullable().default(null),
  businessName: z.string().nullable().default(null),
  queryMetric: z
    .enum(['sales_today', 'expenses_today', 'profit_today', 'stock_level', 'debts', 'overview'])
    .nullable()
    .default(null),
  confidence: z.number().min(0).max(1).default(0.85),
  missingFields: z.array(z.string()).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات الأمر الصوتي غير صالحة' }, { status: 400 });
    }

    const rawTranscript = (parsed.data.transcript || '').trim();
    const transcript = rawTranscript.replace(/^(يا\s*جن|ياجن|يا\s*چن|جن)\s+/i, '').trim();
    const { audioBase64, audioMimeType, context } = parsed.data;

    // Fast-path for text voice approval / cancellation / navigation
    if (transcript && isApprovalUtterance(transcript)) {
      return NextResponse.json({
        intent: 'approve',
        transactionType: 'control',
        targetRoute: null,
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
        description: transcript,
        actionSummaryAr: 'اعتماد وتنفيذ المعاملة',
        confidence: 1,
        missingFields: [],
        rawTranscript: transcript,
        extractionMode: 'deterministic',
      });
    }

    if (isCancelUtterance(transcript)) {
      return NextResponse.json({
        intent: 'cancel',
        transactionType: 'control',
        targetRoute: null,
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
        description: transcript,
        actionSummaryAr: 'إلغاء العملية',
        confidence: 1,
        missingFields: [],
        rawTranscript: transcript,
        extractionMode: 'deterministic',
      });
    }

    const navHit = transcript ? detectDeterministicNavigation(transcript) : null;
    if (navHit) {
      return NextResponse.json({
        intent: 'navigate',
        transactionType: 'navigation',
        targetRoute: navHit.route,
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
        description: navHit.labelAr,
        actionSummaryAr: `الانتقال إلى صفحة ${navHit.labelAr}`,
        confidence: 0.98,
        missingFields: [],
        rawTranscript: transcript,
        extractionMode: 'deterministic',
      });
    }

    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }

    const candidateModels = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
    const catalogHint =
      context?.productNames?.length || context?.customerNames?.length
        ? `\nKnown store products: ${JSON.stringify(context.productNames ?? [])}\nKnown store customers: ${JSON.stringify(context.customerNames ?? [])}\nMatch any product or customer name to the closest known item/customer above.`
        : '';
    const prompt = `You are "جن" (Jinn), an ultra-fast Egyptian Colloquial Arabic (عامية مصرية) ERP assistant with FULL control over Whisper Ledger.
${audioBase64 ? 'Listen directly to the attached Egyptian Arabic audio. Put the clean spoken Arabic command in "heardText" (strip wake words "يا جن"/"جن" and trailing triggers "نفذ"/"سجل"/"تم"). If silent/noise/unclear, return intent="unknown", heardText="", confidence=0.' : `Command: """${transcript}"""`}
Understand Egyptian slang, spoken numbers (اتنين=2, ميتين=200, خمسمية=500, ألف ونص=1500, باكو/تلات تلاف=3000), and mixed Arabic/English words.${catalogHint}
Return ONLY valid JSON:
{"intent":"sale|expense|stock_addition|stock_deduction|create_customer|update_customer|create_product|update_product|void_last_sale|void_last_expense|query_summary|toggle_theme|change_language|update_settings|sync_data|navigate|approve|cancel|unknown","targetRoute":"/dashboard|/sales|/products|/customers|/movements|/expenses|/ledger|/reports|/settings|/voice|null","productName":string|null,"quantity":number|null,"unitPrice":number|null,"costPrice":number|null,"discount":number|null,"totalAmount":number|null,"paidAmount":number|null,"customerName":string|null,"customerPhone":string|null,"expenseCategory":"rent|salaries|transportation|utilities|purchases|marketing|maintenance|food|other"|null,"paymentMethod":"cash|card|wallet|bank|credit|other","currency":"EGP|SAR|USD","description":string,"actionSummaryAr":string,"heardText":string|null,"targetTheme":"dark|light|toggle|null","targetLanguage":"ar|en|null","businessName":string|null,"queryMetric":"sales_today|expenses_today|profit_today|stock_level|debts|overview|null","confidence":number,"missingFields":string[]}

Egyptian Arabic full-system rules:
- Sales ("بعت", "طلعت فاتورة", "عملت أوردر", "حاسبني"): intent="sale". Support discount ("وعملتله خصم كذا" => discount). Credit ("شكك/آجل/ع النوتة/مدفعش") => paymentMethod="credit", paidAmount=0. Wallet ("فودافون كاش") => "wallet". Instapay/bank ("انستا باي/تحويل") => "bank". Card ("فيزا/كارت") => "card". Partial ("دفع كذا والباقي عليه") => set paidAmount.
- Void/Cancel last ("الغي آخر فاتورة", "امسح آخر بيعة", "رجع الفاتورة"): intent="void_last_sale". ("الغي آخر مصروف", "امسح آخر مصروف"): intent="void_last_expense".
- Expenses ("صرفت", "دفعت إيجار/كهرباء/مواصلات/بنزين/غدا/مرتب"): intent="expense".
- Stock ("زودت المخزون/جالي بضاعة/دخلت المخزن"): intent="stock_addition". ("خصم من المخزون/تالف/عجز/طلع من المخزن"): intent="stock_deduction".
- Products ("ضيف صنف/منتج جديد"): intent="create_product". ("عدل سعر [منتج] لـ [سعر]" / "غيّر سعر"): intent="update_product".
- Customers ("ضيف عميل/زبون"): intent="create_customer". ("عدل رقم [عميل]"): intent="update_customer".
- Business Queries ("بعت بكام النهاردة", "مبيعات اليوم كام"): intent="query_summary", queryMetric="sales_today". ("مصاريف النهاردة كام"): queryMetric="expenses_today". ("كسبت كام النهاردة", "الأرباح"): queryMetric="profit_today". ("فاضل كام من [منتج]", "مخزون [منتج]"): queryMetric="stock_level". ("مين عليه فلوس", "الآجل كام"): queryMetric="debts". ("ملخص اليوم", "التقرير السريع"): queryMetric="overview".
- UI & Settings ("شغل الدارك مود/الوضع الليلي"): intent="toggle_theme", targetTheme="dark". ("شغل اللايت مود/الوضع الفاتح"): targetTheme="light". ("اقلب المظهر"): targetTheme="toggle". ("حول إنجليزي"): intent="change_language", targetLanguage="en". ("رجع عربي"): targetLanguage="ar". ("غيّر اسم المحل لـ...", "خلي العملة ريال/دولار/جنيه"): intent="update_settings". ("زامن البيانات"): intent="sync_data".
- Navigation ("افتح/وديني/وريني/خش على..."): intent="navigate" with targetRoute.
- Always write concise Arabic actionSummaryAr.`;

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (audioBase64) {
      const cleanMime = (audioMimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
      parts.push({
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      });
    }

    let data: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null = null;
    for (const model of candidateModels) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(audioBase64 ? 5500 : 3500),
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0,
              maxOutputTokens: 240,
            },
          }),
        }
      );
      if (response.ok) {
        data = await response.json();
        break;
      }
      if (response.status !== 503 && response.status !== 429 && response.status < 500) {
        break;
      }
    }

    if (!data) {
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }

    const validated = aiOutputSchema.safeParse(JSON.parse(rawText));
    if (!validated.success) {
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }

    const v = validated.data;
    const rawTotal =
      v.quantity && v.unitPrice !== null
        ? Math.round(v.quantity * v.unitPrice * 100) / 100
        : v.totalAmount;
    const discount = v.discount ?? 0;
    const total = rawTotal !== null ? Math.max(0, Math.round((rawTotal - discount) * 100) / 100) : null;
    const paid = total !== null && v.paidAmount !== null ? Math.min(v.paidAmount, total) : v.paidAmount;
    const remaining =
      total !== null && paid !== null ? Math.max(0, Math.round((total - paid) * 100) / 100) : null;

    const txType =
      v.intent === 'expense' || v.intent === 'void_last_expense'
        ? 'expense'
        : v.intent === 'stock_addition' || v.intent === 'stock_deduction'
          ? 'stock_movement'
          : v.intent === 'create_customer' || v.intent === 'update_customer'
            ? 'customer'
            : v.intent === 'create_product' || v.intent === 'update_product'
              ? 'product'
              : v.intent === 'navigate'
                ? 'navigation'
                : v.intent === 'query_summary'
                  ? 'query'
                  : v.intent === 'toggle_theme' || v.intent === 'change_language' || v.intent === 'update_settings' || v.intent === 'sync_data'
                    ? 'settings'
                    : v.intent === 'approve' || v.intent === 'cancel'
                      ? 'control'
                      : 'sale';

    return NextResponse.json({
      intent: v.intent,
      transactionType: txType,
      targetRoute: v.targetRoute,
      productName: v.productName,
      quantity: v.quantity,
      unitPrice: v.unitPrice,
      costPrice: v.costPrice,
      discount: v.discount,
      totalAmount: total,
      paidAmount: paid,
      remainingAmount: remaining,
      customerName: v.customerName,
      customerPhone: v.customerPhone,
      expenseCategory: v.expenseCategory,
      paymentMethod: v.paymentMethod,
      currency: v.currency,
      date: new Date().toISOString().slice(0, 10),
      description: v.description || v.heardText || transcript,
      actionSummaryAr: v.actionSummaryAr,
      targetTheme: v.targetTheme,
      targetLanguage: v.targetLanguage,
      businessName: v.businessName,
      queryMetric: v.queryMetric,
      confidence: v.confidence,
      missingFields: v.missingFields,
      rawTranscript: v.heardText || transcript,
      extractionMode: 'ai',
    });
  } catch {
    return NextResponse.json({ error: 'تعذر معالجة الأمر الصوتي' }, { status: 500 });
  }
}
