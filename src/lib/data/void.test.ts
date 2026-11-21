import { beforeEach, describe, expect, it } from 'vitest';

// Polyfill localStorage & window for Node test environment
if (typeof globalThis.localStorage === 'undefined') {
  let store: Record<string, string> = {};
  globalThis.localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    length: 0,
    key: () => null,
  };
}
if (typeof globalThis.window === 'undefined') {
  (globalThis as unknown as { window: unknown }).window = globalThis;
}

import { demoStore } from './demo-store';

describe('Safe Financial Voids & Reversals', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('safely voids a sale, returns stock to inventory, and logs reversal in ledger', () => {
    // 1. Initial product stock
    const products = demoStore.listProducts();
    const prod = products[0];
    const initialStock = prod.currentStock;

    // 2. Create a sale with 2 items
    const sale = demoStore.createSale({
      items: [{ productId: prod.id, productName: prod.name, quantity: 2, unitPrice: prod.sellingPrice }],
      discount: 0,
      amountPaid: 100,
      paymentMethod: 'cash',
      customerName: 'تجربة الإلغاء',
    });

    const stockAfterSale = demoStore.getProduct(prod.id)!.currentStock;
    expect(stockAfterSale).toBe(initialStock - 2);

    // 3. Void the sale
    demoStore.voidSale(sale.id, 'إرجاع العميل للطلب');

    // 4. Verify sale status is voided
    const voidedSale = demoStore.getSale(sale.id)!;
    expect(voidedSale.status).toBe('voided');
    expect(voidedSale.voidReason).toBe('إرجاع العميل للطلب');

    // 5. Verify product stock was reversed back
    const stockAfterVoid = demoStore.getProduct(prod.id)!.currentStock;
    expect(stockAfterVoid).toBe(initialStock);

    // 6. Verify compensating ledger transaction was logged
    const txs = demoStore.listTransactions();
    const voidTx = txs.find((t) => t.referenceId === sale.id && t.transactionType === 'sale_void');
    expect(voidTx).toBeDefined();
    expect(voidTx?.direction).toBe('out');
    expect(voidTx?.amount).toBe(100);
  });

  it('safely voids an expense and writes a reversing refund entry to ledger', () => {
    const expense = demoStore.createExpense({
      amount: 250,
      category: 'utilities',
      description: 'فاتورة انترنت زائدة',
      paymentMethod: 'cash',
      account: 'الخزنة',
    });

    demoStore.voidExpense(expense.id, 'تم استرداد المبلغ من مزود الخدمة');

    const expenses = demoStore.listExpenses();
    const voided = expenses.find((e) => e.id === expense.id)!;
    expect(voided.status).toBe('voided');
    expect(voided.voidReason).toBe('تم استرداد المبلغ من مزود الخدمة');

    const txs = demoStore.listTransactions();
    const voidTx = txs.find((t) => t.referenceId === expense.id && t.transactionType === 'expense_void');
    expect(voidTx).toBeDefined();
    expect(voidTx?.direction).toBe('in');
    expect(voidTx?.amount).toBe(250);
  });

  it('prevents voiding the same sale twice', () => {
    const products = demoStore.listProducts();
    const sale = demoStore.createSale({
      items: [{ productId: products[0].id, productName: products[0].name, quantity: 1, unitPrice: 50 }],
      discount: 0,
      amountPaid: 50,
      paymentMethod: 'cash',
    });

    demoStore.voidSale(sale.id, 'First void');
    expect(() => demoStore.voidSale(sale.id, 'Second void')).toThrow('Sale is already voided');
  });
});
