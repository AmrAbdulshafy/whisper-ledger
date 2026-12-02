import { repository } from '@/lib/data/repository';
import { saveOfflineDraft } from '@/lib/data/offline-drafts';
import { Product } from '@/lib/data/types';
import { ExtractedTransaction } from './types';

export const VOICE_APPROVAL_WORDS = [
  'موافق',
  'موافقة',
  'اعتمد',
  'اعتماد',
  'تأكيد',
  'تاكيد',
  'نفذ',
  'تنفيذ',
  'احفظ',
  'حفظ',
  'سجل',
  'تمام',
  'ماشي',
  'تم',
  'أوكي',
  'اوكي',
  'أيوة',
  'ايوه',
  'أيوا',
  'ايوا',
  'نعم',
  'آه',
  'اه',
  'أه',
  'يلا',
  'approve',
  'approved',
  'confirm',
  'yes',
  'ok',
  'done',
  'save',
];

export const VOICE_CANCEL_WORDS = [
  'إلغاء',
  'الغاء',
  'الغي',
  'لغي',
  'تراجع',
  'بلاش',
  'امسح',
  'لأ',
  'لا',
  'وقف',
  'cancel',
  'abort',
  'stop',
  'no',
];

export function isApprovalUtterance(text: string): boolean {
  const norm = text.trim().toLowerCase();
  if (!norm) return false;
  return VOICE_APPROVAL_WORDS.some((w) => norm === w || norm.includes(w));
}

export function isCancelUtterance(text: string): boolean {
  const norm = text.trim().toLowerCase();
  if (!norm) return false;
  return VOICE_CANCEL_WORDS.some((w) => norm === w || norm.startsWith(`${w} `));
}

export function buildArabicFinalSummary(tx: ExtractedTransaction): string {
  if (tx.actionSummaryAr) return tx.actionSummaryAr;
  const cur = tx.currency || 'EGP';
  if (tx.intent === 'navigate') {
    return `الانتقال إلى صفحة ${tx.targetRoute || '/dashboard'}`;
  }
  if (tx.intent === 'create_customer') {
    return `إضافة عميل جديد: ${tx.customerName || 'عميل'}${tx.customerPhone ? ` (${tx.customerPhone})` : ''}`;
  }
  if (tx.intent === 'create_product') {
    return `إضافة منتج جديد: ${tx.productName || 'منتج'} بسعر ${tx.unitPrice ?? 0} ${cur}`;
  }
  if (tx.intent === 'expense') {
    return `تسجيل مصروف: ${tx.description} بمبلغ ${tx.totalAmount ?? 0} ${cur}`;
  }
  if (tx.intent === 'stock_addition') {
    return `إضافة للمخزون: ${tx.quantity ?? 1} × ${tx.productName || 'منتج'}`;
  }
  return `فاتورة بيع: ${tx.quantity ?? 1} × ${tx.productName || tx.description} بإجمالي ${tx.totalAmount ?? 0} ${cur}`;
}

export interface VoiceUiControls {
  resolvedTheme?: 'dark' | 'light';
  setTheme?: (t: 'dark' | 'light') => void;
  setLanguage?: (l: 'ar' | 'en') => void;
  setCurrency?: (c: string) => void;
  syncOfflineDrafts?: () => Promise<void>;
}

export async function executeVoiceTransaction(params: {
  tx: ExtractedTransaction;
  products?: Product[];
  selectedProductId?: string;
  isOnline: boolean;
  ui?: VoiceUiControls;
}): Promise<{ messageAr: string }> {
  const { tx, products = [], selectedProductId, isOnline, ui } = params;
  const idempotencyKey = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (tx.intent === 'toggle_theme') {
    const next =
      tx.targetTheme === 'dark' || tx.targetTheme === 'light'
        ? tx.targetTheme
        : ui?.resolvedTheme === 'dark'
          ? 'light'
          : 'dark';
    ui?.setTheme?.(next);
    return { messageAr: next === 'dark' ? 'تم تفعيل الوضع الليلي (الداكن).' : 'تم تفعيل الوضع الفاتح.' };
  }

  if (tx.intent === 'change_language') {
    const lang = tx.targetLanguage === 'en' ? 'en' : 'ar';
    ui?.setLanguage?.(lang);
    return { messageAr: lang === 'en' ? 'تم تحويل اللغة إلى الإنجليزية.' : 'تم تحويل اللغة إلى العربية.' };
  }

  if (tx.intent === 'update_settings') {
    const patch: { businessName?: string; currency?: string } = {};
    if (tx.businessName) patch.businessName = tx.businessName;
    if (tx.currency) {
      patch.currency = tx.currency;
      ui?.setCurrency?.(tx.currency);
    }
    await repository.updateSettings(patch);
    return { messageAr: tx.actionSummaryAr || 'تم تحديث إعدادات النشاط بنجاح.' };
  }

  if (tx.intent === 'sync_data') {
    if (ui?.syncOfflineDrafts) {
      await ui.syncOfflineDrafts();
    } else {
      await repository.syncPendingDrafts();
    }
    return { messageAr: 'تمت مزامنة البيانات والمسودات بنجاح.' };
  }

  if (tx.intent === 'query_summary') {
    const today = new Date().toISOString().slice(0, 10);
    const metric = tx.queryMetric || 'overview';
    if (metric === 'stock_level' || metric === 'low_stock') {
      const list = products.length ? products : await repository.listProducts();
      if (metric === 'low_stock') {
        const low = list.filter((p) => p.currentStock <= p.minStockThreshold);
        if (low.length === 0) return { messageAr: 'كل الأصناف مخزونها ممتاز ولا يوجد نواقص حاليًا.' };
        return {
          messageAr: `النواقص (${low.length}): ${low.slice(0, 4).map((p) => `${p.name} (${p.currentStock})`).join(' | ')}`,
        };
      }
      const matched = tx.productName
        ? list.find((p) => p.name.toLowerCase().includes(tx.productName!.toLowerCase()))
        : null;
      if (matched) {
        return { messageAr: `مخزون "${matched.name}": ${matched.currentStock} وحدة (السعر ${matched.sellingPrice} ${tx.currency}).` };
      }
      const low = list.filter((p) => p.currentStock <= p.minStockThreshold);
      return {
        messageAr: `عدد الأصناف: ${list.length} صنف${low.length ? `، منها ${low.length} أصناف وصلت للحد الأدنى.` : '.'}`,
      };
    }
    if (metric === 'debts') {
      const customers = await repository.listCustomers();
      const debtors = customers.filter((c) => c.outstandingBalance > 0);
      const totalDebt = debtors.reduce((s, c) => s + c.outstandingBalance, 0);
      if (debtors.length === 0) return { messageAr: 'لا توجد مديونيات مستحقة على العملاء حاليًا.' };
      const top = debtors.slice(0, 3).map((c) => `${c.name}: ${c.outstandingBalance}`).join(' | ');
      return { messageAr: `إجمالي الآجل على العملاء: ${totalDebt} ${tx.currency} (${top}).` };
    }
    const [sales, expenses] = await Promise.all([repository.listSales(), repository.listExpenses()]);
    const todaySales = sales
      .filter((s) => s.status === 'active' && s.saleDate.slice(0, 10) === today)
      .reduce((acc, s) => acc + s.total, 0);
    const todayExpenses = expenses
      .filter((e) => e.status === 'active' && e.expenseDate.slice(0, 10) === today)
      .reduce((acc, e) => acc + e.amount, 0);
    if (metric === 'sales_today') {
      return { messageAr: `مبيعات النهاردة: ${todaySales} ${tx.currency}.` };
    }
    if (metric === 'expenses_today') {
      return { messageAr: `مصروفات النهاردة: ${todayExpenses} ${tx.currency}.` };
    }
    if (metric === 'profit_today') {
      return { messageAr: `صافي النهاردة: ${todaySales - todayExpenses} ${tx.currency} (مبيعات ${todaySales} - مصروفات ${todayExpenses}).` };
    }
    return {
      messageAr: `ملخص النهاردة: المبيعات ${todaySales} ${tx.currency} | المصروفات ${todayExpenses} ${tx.currency} | الصافي ${todaySales - todayExpenses} ${tx.currency}.`,
    };
  }

  if (tx.intent === 'void_last_sale' || tx.intent === 'void_sale') {
    const sales = await repository.listSales();
    const active = sales.filter((s) => s.status === 'active');
    const target =
      (tx.customerName
        ? active.find((s) => (s.customerName || '').toLowerCase().includes(tx.customerName!.toLowerCase()))
        : null) ||
      (tx.totalAmount ? active.find((s) => s.total === tx.totalAmount) : null) ||
      active[0];
    if (!target) throw new Error('لا توجد فاتورة بيع مطابقة لإلغائها.');
    await repository.voidSale(target.id, 'إلغاء صوتي عبر جن');
    return { messageAr: `تم إلغاء وحذف فاتورة البيع (${target.total} ${tx.currency}) وعكس المخزون.` };
  }

  if (tx.intent === 'void_last_expense' || tx.intent === 'void_expense') {
    const expenses = await repository.listExpenses();
    const active = expenses.filter((e) => e.status === 'active');
    const target =
      (tx.description
        ? active.find((e) => e.description.toLowerCase().includes(tx.description.toLowerCase()))
        : null) ||
      (tx.totalAmount ? active.find((e) => e.amount === tx.totalAmount) : null) ||
      active[0];
    if (!target) throw new Error('لا يوجد مصروف مطابق لحذفه.');
    await repository.voidExpense(target.id, 'حذف صوتي عبر جن');
    return { messageAr: `تم إلغاء وحذف المصروف "${target.description}" (${target.amount} ${tx.currency}).` };
  }

  if (tx.intent === 'update_expense') {
    const expenses = await repository.listExpenses();
    const active = expenses.filter((e) => e.status === 'active');
    const target =
      (tx.description
        ? active.find((e) => e.description.toLowerCase().includes(tx.description.toLowerCase()))
        : null) || active[0];
    if (!target) throw new Error('لا يوجد مصروف لتعديله.');
    await repository.updateExpense(target.id, {
      amount: tx.totalAmount ?? undefined,
      category: tx.expenseCategory ?? undefined,
      description: tx.newName || undefined,
    });
    return { messageAr: `تم تعديل المصروف "${tx.newName || target.description}" بنجاح.` };
  }

  if (!isOnline && (tx.intent === 'sale' || tx.intent === 'expense')) {
    await saveOfflineDraft({
      id: idempotencyKey,
      kind: tx.intent === 'expense' ? 'expense' : 'sale',
      payload: tx as unknown as Record<string, unknown>,
      createdAt: new Date().toISOString(),
    });
    return { messageAr: 'تم حفظ المعاملة كمسودة محلية وسيتم مزامنتها عند الاتصال.' };
  }

  if (tx.intent === 'expense') {
    const amount = tx.totalAmount ?? 0;
    if (amount <= 0) throw new Error('يجب أن يكون مبلغ المصروف أكبر من صفر');
    await repository.createExpense({
      amount,
      category: tx.expenseCategory ?? 'other',
      description: tx.description || tx.rawTranscript,
      paymentMethod: tx.paymentMethod,
      account: tx.paymentMethod === 'cash' ? 'cash_drawer' : 'bank',
      source: 'voice',
      idempotencyKey,
    });
    return { messageAr: `تم اعتماد وتسجيل المصروف (${amount} ${tx.currency}) بنجاح.` };
  }

  if (tx.intent === 'create_customer') {
    const name = (tx.customerName || tx.description || '').trim();
    if (!name) throw new Error('اسم العميل مطلوب');
    await repository.createCustomer({
      name,
      phone: tx.customerPhone || undefined,
      notes: tx.rawTranscript,
    });
    return { messageAr: `تم اعتماد وإضافة العميل "${name}" بنجاح.` };
  }

  if (tx.intent === 'update_customer') {
    const customers = await repository.listCustomers();
    const matched = tx.customerName
      ? customers.find((c) => c.name.toLowerCase().includes(tx.customerName!.toLowerCase()))
      : null;
    if (!matched) throw new Error('لم يتم العثور على العميل المطلوب تعديله.');
    await repository.updateCustomer(matched.id, {
      name: tx.newName ?? undefined,
      phone: tx.customerPhone ?? undefined,
      email: tx.customerEmail ?? undefined,
      address: tx.customerAddress ?? undefined,
    });
    return { messageAr: `تم تحديث بيانات العميل "${tx.newName || matched.name}" بنجاح.` };
  }

  if (tx.intent === 'delete_customer') {
    const customers = await repository.listCustomers();
    const matched = tx.customerName
      ? customers.find((c) => c.name.toLowerCase().includes(tx.customerName!.toLowerCase()))
      : null;
    if (!matched) throw new Error('لم يتم العثور على العميل المطلوب حذفه.');
    await repository.archiveCustomer(matched.id);
    return { messageAr: `تم حذف وأرشفة العميل "${matched.name}" بنجاح.` };
  }

  if (tx.intent === 'create_product') {
    const name = (tx.productName || tx.description || '').trim();
    if (!name) throw new Error('اسم المنتج مطلوب');
    await repository.createProduct({
      name,
      sellingPrice: tx.unitPrice ?? tx.totalAmount ?? 0,
      costPrice: tx.costPrice ?? 0,
      currentStock: tx.quantity ?? 0,
      minStockThreshold: 5,
      unit: 'piece',
    });
    return { messageAr: `تم اعتماد وإضافة المنتج "${name}" بنجاح.` };
  }

  if (tx.intent === 'update_product') {
    const list = products.length ? products : await repository.listProducts();
    const matchedProd =
      list.find((p) => p.id === selectedProductId) ||
      list.find((p) =>
        tx.productName ? p.name.toLowerCase().includes(tx.productName.toLowerCase()) : false
      );
    if (!matchedProd) throw new Error('لم يتم العثور على المنتج المطلوب تعديله.');
    const nextPrice = tx.unitPrice ?? tx.totalAmount ?? undefined;
    await repository.updateProduct(matchedProd.id, {
      name: tx.newName ?? undefined,
      sellingPrice: nextPrice,
      costPrice: tx.costPrice ?? undefined,
      minStockThreshold: tx.minStockThreshold ?? undefined,
    });
    return {
      messageAr: `تم تعديل المنتج "${tx.newName || matchedProd.name}"${nextPrice !== undefined ? ` (السعر ${nextPrice} ${tx.currency})` : ''} بنجاح.`,
    };
  }

  if (tx.intent === 'delete_product') {
    const list = products.length ? products : await repository.listProducts();
    const matchedProd =
      list.find((p) => p.id === selectedProductId) ||
      list.find((p) =>
        tx.productName ? p.name.toLowerCase().includes(tx.productName.toLowerCase()) : false
      );
    if (!matchedProd) throw new Error('لم يتم العثور على المنتج المطلوب حذفه.');
    await repository.archiveProduct(matchedProd.id);
    return { messageAr: `تم حذف وأرشفة المنتج "${matchedProd.name}" بنجاح.` };
  }

  if (tx.intent === 'stock_addition' || tx.intent === 'stock_deduction' || tx.intent === 'stock_set') {
    const list = products.length ? products : await repository.listProducts();
    const matchedProd =
      list.find((p) => p.id === selectedProductId) ||
      list.find((p) =>
        tx.productName ? p.name.toLowerCase().includes(tx.productName.toLowerCase()) : false
      );
    if (!matchedProd) {
      throw new Error('لم يتم العثور على المنتج في المخزون — اختر المنتج أولاً أو أنشئه.');
    }
    if (tx.intent === 'stock_set' && tx.targetStock !== null && tx.targetStock !== undefined) {
      const delta = tx.targetStock - matchedProd.currentStock;
      if (delta === 0) return { messageAr: `مخزون "${matchedProd.name}" بالفعل ${tx.targetStock}.` };
      await repository.adjustStock(
        matchedProd.id,
        delta > 0 ? 'addition' : 'reduction',
        Math.abs(delta),
        tx.description || tx.rawTranscript
      );
      return { messageAr: `تم ضبط مخزون "${matchedProd.name}" ليصبح ${tx.targetStock} وحدة.` };
    }
    const qty = tx.quantity ?? 1;
    const mode = tx.intent === 'stock_deduction' ? 'reduction' : 'addition';
    await repository.adjustStock(
      matchedProd.id,
      mode,
      qty,
      tx.description || tx.rawTranscript
    );
    return {
      messageAr:
        mode === 'reduction'
          ? `تم خصم ${qty} من مخزون "${matchedProd.name}" بنجاح.`
          : `تم اعتماد إضافة ${qty} إلى مخزون "${matchedProd.name}" بنجاح.`,
    };
  }

  // Default: sale
  const qty = tx.quantity ?? 1;
  const unitPrice =
    tx.unitPrice ??
    (tx.totalAmount ? Math.round((tx.totalAmount / qty) * 100) / 100 : 0);
  const discount = tx.discount ?? 0;
  const subtotal = Math.round(qty * unitPrice * 100) / 100;
  const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
  if (total <= 0) throw new Error('يرجى تحديد سعر أو مبلغ صالح لعملية البيع');
  const paid = Math.min(tx.paidAmount ?? total, total);

  const matchedProd =
    products.find((p) => p.id === selectedProductId) ||
    products.find((p) =>
      tx.productName ? p.name.toLowerCase().includes(tx.productName.toLowerCase()) : false
    );

  await repository.createSale({
    items: [
      {
        productId: matchedProd?.id ?? null,
        productName: matchedProd?.name ?? tx.productName ?? tx.description.slice(0, 40),
        quantity: qty,
        unitPrice,
      },
    ],
    discount,
    amountPaid: paid,
    paymentMethod: tx.paymentMethod,
    customerName: tx.customerName ?? undefined,
    notes: tx.rawTranscript,
    source: 'voice',
    idempotencyKey,
  });

  return { messageAr: `تم اعتماد وتسجيل فاتورة البيع (${total} ${tx.currency}) بنجاح.` };
}

export async function executeAgentPlan(params: {
  tx: ExtractedTransaction;
  products?: Product[];
  selectedProductId?: string;
  isOnline: boolean;
  ui?: VoiceUiControls;
  navigate?: (route: string) => void;
}): Promise<{ messages: string[]; combinedMessageAr: string }> {
  const steps = params.tx.actions && params.tx.actions.length > 0 ? params.tx.actions : [params.tx];
  const messages: string[] = [];

  for (const step of steps) {
    if (step.intent === 'unknown' || step.intent === 'approve' || step.intent === 'cancel') {
      continue;
    }
    if (step.intent === 'navigate' && step.targetRoute) {
      params.navigate?.(step.targetRoute);
      messages.push(step.actionSummaryAr || `تم الانتقال إلى ${step.targetRoute}`);
      continue;
    }
    const res = await executeVoiceTransaction({
      tx: step,
      products: params.products,
      selectedProductId: params.selectedProductId,
      isOnline: params.isOnline,
      ui: params.ui,
    });
    messages.push(res.messageAr);
  }

  return {
    messages,
    combinedMessageAr: messages.join(' • ') || params.tx.replyAr || 'تم التنفيذ بنجاح.',
  };
}
