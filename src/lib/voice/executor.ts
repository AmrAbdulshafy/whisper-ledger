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

export async function executeVoiceTransaction(params: {
  tx: ExtractedTransaction;
  products?: Product[];
  selectedProductId?: string;
  isOnline: boolean;
}): Promise<{ messageAr: string }> {
  const { tx, products = [], selectedProductId, isOnline } = params;
  const idempotencyKey = `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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

  if (tx.intent === 'stock_addition') {
    const matchedProd =
      products.find((p) => p.id === selectedProductId) ||
      products.find((p) =>
        tx.productName ? p.name.toLowerCase().includes(tx.productName.toLowerCase()) : false
      );
    if (!matchedProd) {
      throw new Error('لم يتم العثور على المنتج في المخزون — اختر المنتج أولاً أو أنشئه.');
    }
    const qty = tx.quantity ?? 1;
    await repository.adjustStock(
      matchedProd.id,
      'addition',
      qty,
      tx.description || tx.rawTranscript
    );
    return { messageAr: `تم اعتماد إضافة ${qty} إلى مخزون "${matchedProd.name}" بنجاح.` };
  }

  // Default: sale
  const qty = tx.quantity ?? 1;
  const unitPrice =
    tx.unitPrice ??
    (tx.totalAmount ? Math.round((tx.totalAmount / qty) * 100) / 100 : 0);
  const total = Math.round(qty * unitPrice * 100) / 100;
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
    discount: 0,
    amountPaid: paid,
    paymentMethod: tx.paymentMethod,
    customerName: tx.customerName ?? undefined,
    notes: tx.rawTranscript,
    source: 'voice',
    idempotencyKey,
  });

  return { messageAr: `تم اعتماد وتسجيل فاتورة البيع (${total} ${tx.currency}) بنجاح.` };
}
