import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { parseVoiceTranscript } from '@/lib/voice/parser';
import { isApprovalUtterance, isCancelUtterance } from '@/lib/voice/executor';
import { getConfiguredGeminiModels } from '@/lib/voice/models';

const MAX_AUDIO_BASE64_CHARS = 1_400_000; // ~1 MB decoded cap
const MAX_AUDIO_DURATION_SECONDS = 15;

const requestSchema = z
  .object({
    organizationId: z.string().uuid().optional(),
    transcript: z.string().max(2000).optional(),
    audioBase64: z.string().optional(),
    audioMimeType: z.string().max(120).optional(),
    audioDurationSeconds: z.number().nonnegative().max(MAX_AUDIO_DURATION_SECONDS).optional(),
    context: z
      .object({
        productNames: z.array(z.string()).max(60).optional(),
        customerNames: z.array(z.string()).max(60).optional(),
        products: z
          .array(
            z.object({
              name: z.string(),
              price: z.number().optional(),
              stock: z.number().optional(),
            })
          )
          .max(40)
          .optional(),
        customers: z
          .array(
            z.object({
              name: z.string(),
              balance: z.number().optional(),
            })
          )
          .max(40)
          .optional(),
        recentSales: z
          .array(
            z.object({
              customer: z.string().nullable().optional(),
              total: z.number(),
              date: z.string().optional(),
            })
          )
          .max(8)
          .optional(),
        recentExpenses: z
          .array(
            z.object({
              desc: z.string(),
              amount: z.number(),
              category: z.string().optional(),
            })
          )
          .max(8)
          .optional(),
        currentPath: z.string().optional(),
        currency: z.string().optional(),
        theme: z.string().optional(),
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

const agentActionSchema = z.object({
  intent: z.enum([
    'sale',
    'expense',
    'update_expense',
    'void_sale',
    'void_expense',
    'void_last_sale',
    'void_last_expense',
    'stock_addition',
    'stock_deduction',
    'stock_set',
    'create_customer',
    'update_customer',
    'delete_customer',
    'create_product',
    'update_product',
    'delete_product',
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
  newName: z.string().nullable().default(null),
  quantity: z.number().positive().nullable().default(null),
  targetStock: z.number().nonnegative().nullable().default(null),
  minStockThreshold: z.number().nonnegative().nullable().default(null),
  unitPrice: z.number().nonnegative().nullable().default(null),
  costPrice: z.number().nonnegative().nullable().default(null),
  discount: z.number().nonnegative().nullable().default(null),
  totalAmount: z.number().nonnegative().nullable().default(null),
  paidAmount: z.number().nonnegative().nullable().default(null),
  customerName: z.string().nullable().default(null),
  customerPhone: z.string().nullable().default(null),
  customerEmail: z.string().nullable().default(null),
  customerAddress: z.string().nullable().default(null),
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
  targetTheme: z.enum(['dark', 'light', 'toggle']).nullable().default(null),
  targetLanguage: z.enum(['ar', 'en']).nullable().default(null),
  businessName: z.string().nullable().default(null),
  queryMetric: z
    .enum(['sales_today', 'expenses_today', 'profit_today', 'stock_level', 'debts', 'low_stock', 'overview'])
    .nullable()
    .default(null),
});

const aiAgentResponseSchema = z.object({
  heardText: z.string().nullable().default(null),
  replyAr: z.string().nullable().default(null),
  confidence: z.number().min(0).max(1).default(0.9),
  actions: z.array(agentActionSchema).min(1).max(5),
});

export async function POST(req: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'خدمة المصادقة غير مهيأة' }, { status: 503 });
    }

    const { data: authData, error: authErr } = await supabase.auth.getUser();
    if (authErr || !authData?.user) {
      return NextResponse.json({ error: 'يجب تسجيل الدخول أولاً' }, { status: 401 });
    }
    const userId = authData.user.id;

    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات الأمر الصوتي غير صالحة' }, { status: 400 });
    }

    if (parsed.data.audioBase64 && parsed.data.audioBase64.length > MAX_AUDIO_BASE64_CHARS) {
      return NextResponse.json({ error: 'حجم الملف الصوتي يتجاوز الحد المسموح (1 MB)' }, { status: 413 });
    }

    const requestedOrgId =
      parsed.data.organizationId || req.headers.get('x-organization-id')?.trim() || null;

    const { data: memberships, error: memErr } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId)
      .eq('status', 'active');

    if (memErr) {
      return NextResponse.json({ error: 'تعذر التحقق من عضوية المنشأة' }, { status: 500 });
    }

    const orgIds = (memberships ?? []).map((m) => String(m.organization_id));
    if (orgIds.length === 0) {
      return NextResponse.json({ error: 'لا توجد عضوية منشأة نشطة لهذا المستخدم' }, { status: 403 });
    }

    if (requestedOrgId && !orgIds.includes(requestedOrgId)) {
      return NextResponse.json({ error: 'غير مصرح بالوصول إلى هذه المنشأة' }, { status: 403 });
    }

    const resolvedOrgId = requestedOrgId || orgIds[0];
    const userLimit = Number(process.env.VOICE_RATE_LIMIT_USER_PER_MIN || 20);
    const orgLimit = Number(process.env.VOICE_RATE_LIMIT_ORG_PER_MIN || 120);

    const { data: rateResult, error: rateErr } = await supabase.rpc('check_voice_rate_limit', {
      p_organization_id: resolvedOrgId,
      p_user_limit: userLimit,
      p_org_limit: orgLimit,
      p_window_seconds: 60,
    });

    if (rateErr) {
      return NextResponse.json({ error: 'تعذر التحقق من حد الاستخدام الصوتي' }, { status: 500 });
    }
    if (rateResult && rateResult.allowed === false) {
      return NextResponse.json({ error: 'تم تجاوز الحد المسموح للطلبات الصوتية، حاول بعد دقيقة' }, { status: 429 });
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
    const candidateModels = getConfiguredGeminiModels();
    if (!apiKey || candidateModels.length === 0) {
      if (audioBase64) {
        return NextResponse.json({ error: 'نموذج الذكاء الاصطناعي غير مهيأ' }, { status: 503 });
      }
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }
    const liveStateLines: string[] = [];
    if (context?.products?.length) {
      liveStateLines.push(`Products(name,price,stock): ${JSON.stringify(context.products)}`);
    } else if (context?.productNames?.length) {
      liveStateLines.push(`Products: ${JSON.stringify(context.productNames)}`);
    }
    if (context?.customers?.length) {
      liveStateLines.push(`Customers(name,balance): ${JSON.stringify(context.customers)}`);
    } else if (context?.customerNames?.length) {
      liveStateLines.push(`Customers: ${JSON.stringify(context.customerNames)}`);
    }
    if (context?.recentSales?.length) {
      liveStateLines.push(`RecentSales: ${JSON.stringify(context.recentSales)}`);
    }
    if (context?.recentExpenses?.length) {
      liveStateLines.push(`RecentExpenses: ${JSON.stringify(context.recentExpenses)}`);
    }
    if (context?.currentPath || context?.currency || context?.theme) {
      liveStateLines.push(`AppState: path=${context.currentPath || '/'}, currency=${context.currency || 'EGP'}, theme=${context.theme || 'dark'}`);
    }
    const catalogHint = liveStateLines.length ? `\nLIVE STORE CONTEXT:\n${liveStateLines.join('\n')}` : '';

    const prompt = `You are "جن" (Jinn), a hyper-intelligent Egyptian Colloquial Arabic (عامية مصرية) AI Agent with FULL CRUD control over Whisper Ledger ERP.
${audioBase64 ? 'Listen directly to the attached Egyptian Arabic audio. Transcribe clean command in "heardText" (strip "يا جن"/"جن" and trailing "نفذ"/"سجل"/"تم"). If silent/noise/unclear, return actions=[{"intent":"unknown"}], heardText="", confidence=0.' : `Command: """${transcript}"""`}
Understand Egyptian slang, spoken numbers (اتنين=2, ميتين=200, خمسمية=500, ألف ونص=1500, باكو/تلات تلاف=3000), compound multi-step commands ("ضيف عميل كذا وبعتله كذا وبعدين افتح كذا" => multiple items in actions[]), and mixed Arabic/English names.${catalogHint}

Return ONLY valid JSON:
{"heardText":string|null,"replyAr":string,"confidence":number,"actions":[{"intent":"sale|expense|update_expense|void_sale|void_expense|void_last_sale|void_last_expense|stock_addition|stock_deduction|stock_set|create_customer|update_customer|delete_customer|create_product|update_product|delete_product|query_summary|toggle_theme|change_language|update_settings|sync_data|navigate|approve|cancel|unknown","targetRoute":"/dashboard|/sales|/products|/customers|/movements|/expenses|/ledger|/reports|/settings|/voice|null","productName":string|null,"newName":string|null,"quantity":number|null,"targetStock":number|null,"minStockThreshold":number|null,"unitPrice":number|null,"costPrice":number|null,"discount":number|null,"totalAmount":number|null,"paidAmount":number|null,"customerName":string|null,"customerPhone":string|null,"customerEmail":string|null,"customerAddress":string|null,"expenseCategory":"rent|salaries|transportation|utilities|purchases|marketing|maintenance|food|other"|null,"paymentMethod":"cash|card|wallet|bank|credit|other","currency":"EGP|SAR|USD","description":string,"actionSummaryAr":string,"targetTheme":"dark|light|toggle|null","targetLanguage":"ar|en|null","businessName":string|null,"queryMetric":"sales_today|expenses_today|profit_today|stock_level|debts|low_stock|overview|null"}]}

Full-System Agent Rules:
- ADD: "sale" (use unitPrice from LIVE STORE CONTEXT if user didn't say price; support discount, credit/آجل/شكك=>paidAmount=0, wallet/فودافون كاش, bank/انستا باي, card/فيزا, partial payment), "expense", "create_product", "create_customer", "stock_addition".
- EDIT: "update_product" (productName + newName/unitPrice/costPrice/minStockThreshold), "update_customer" (customerName + newName/customerPhone/customerEmail/customerAddress), "update_expense" (description/totalAmount/expenseCategory), "stock_set" ("خلي مخزون X يبقى 10" => targetStock=10), "stock_deduction" ("خصم/تالف").
- DELETE / VOID: "delete_product" ("امسح/احذف منتج X"), "delete_customer" ("امسح/احذف عميل X"), "void_sale" (void matching customer/amount or latest if unspecified), "void_last_sale" ("الغي آخر فاتورة"), "void_expense" (matching description/amount), "void_last_expense" ("الغي آخر مصروف").
- QUERY: "query_summary" (sales_today, expenses_today, profit_today, stock_level, debts, low_stock, overview).
- SYSTEM / UI: "toggle_theme", "change_language", "update_settings" (businessName, currency), "sync_data", "navigate".
- Write "replyAr" in smart, friendly Egyptian Arabic summarizing what you are executing.`;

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
          signal: AbortSignal.timeout(audioBase64 ? 9500 : 4000),
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
              maxOutputTokens: 450,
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
      if (audioBase64) {
        return NextResponse.json({ error: 'تعذر تحليل الصوت عبر الذكاء الاصطناعي' }, { status: 502 });
      }
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      if (audioBase64) {
        return NextResponse.json({ error: 'لم يرد الذكاء الاصطناعي بنتيجة' }, { status: 502 });
      }
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }

    const cleanedJson = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const validated = aiAgentResponseSchema.safeParse(JSON.parse(cleanedJson));
    if (!validated.success) {
      return NextResponse.json(parseVoiceTranscript(transcript || ''));
    }

    const { heardText, replyAr, confidence, actions } = validated.data;
    const cleanHeard = heardText || transcript;
    const today = new Date().toISOString().slice(0, 10);

    const mapAction = (v: z.infer<typeof agentActionSchema>) => {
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
        v.intent === 'expense' || v.intent === 'update_expense' || v.intent === 'void_expense' || v.intent === 'void_last_expense'
          ? 'expense'
          : v.intent === 'stock_addition' || v.intent === 'stock_deduction' || v.intent === 'stock_set'
            ? 'stock_movement'
            : v.intent === 'create_customer' || v.intent === 'update_customer' || v.intent === 'delete_customer'
              ? 'customer'
              : v.intent === 'create_product' || v.intent === 'update_product' || v.intent === 'delete_product'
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

      return {
        intent: v.intent,
        transactionType: txType,
        targetRoute: v.targetRoute,
        productName: v.productName,
        newName: v.newName,
        quantity: v.quantity,
        targetStock: v.targetStock,
        minStockThreshold: v.minStockThreshold,
        unitPrice: v.unitPrice,
        costPrice: v.costPrice,
        discount: v.discount,
        totalAmount: total,
        paidAmount: paid,
        remainingAmount: remaining,
        customerName: v.customerName,
        customerPhone: v.customerPhone,
        customerEmail: v.customerEmail,
        customerAddress: v.customerAddress,
        expenseCategory: v.expenseCategory,
        paymentMethod: v.paymentMethod,
        currency: v.currency,
        date: today,
        description: v.description || cleanHeard,
        actionSummaryAr: v.actionSummaryAr,
        targetTheme: v.targetTheme,
        targetLanguage: v.targetLanguage,
        businessName: v.businessName,
        queryMetric: v.queryMetric,
        confidence,
        missingFields: [],
        rawTranscript: cleanHeard,
        extractionMode: 'ai' as const,
      };
    };

    const mappedActions = actions.map(mapAction);
    const primary = mappedActions[0];
    return NextResponse.json({
      ...primary,
      actions: mappedActions,
      replyAr,
    });
  } catch {
    return NextResponse.json({ error: 'تعذر معالجة الأمر الصوتي' }, { status: 500 });
  }
}
