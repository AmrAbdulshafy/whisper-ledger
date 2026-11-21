import { describe, expect, it } from 'vitest';
import {
  formatCsv,
  generateExpensesCsv,
  generateFullBackupJson,
  generateLedgerCsv,
  generateProductsCsv,
  generateSalesCsv,
} from './export';
import { Expense, LedgerTransaction, Product, Sale } from './types';

describe('Data Export & Backup Engine', () => {
  it('adds UTF-8 Byte Order Mark and escapes special characters', () => {
    const csv = formatCsv(['Name', 'Notes'], [['بن برازيلي, ممتاز', 'قال: "أريد كيسين"']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"بن برازيلي, ممتاز"');
    expect(csv).toContain('"قال: ""أريد كيسين"""');
  });

  it('generates products CSV accurately', () => {
    const products: Product[] = [
      {
        id: 'prod-1',
        organizationId: 'org-1',
        sku: 'SKU-1',
        name: 'شاي فاخر',
        description: 'علبة 100 جرام',
        unit: 'piece',
        costPrice: 40,
        sellingPrice: 65,
        currentStock: 15,
        minStockThreshold: 5,
        isArchived: false,
        createdAt: '2026-11-21T00:00:00Z',
        updatedAt: '2026-11-21T00:00:00Z',
      },
    ];
    const csv = generateProductsCsv(products);
    expect(csv).toContain('"شاي فاخر"');
    expect(csv).toContain('"65"');
    expect(csv).toContain('"15"');
  });

  it('generates sales CSV with item summaries', () => {
    const sales: Sale[] = [
      {
        id: 'sale-1',
        customerName: 'أحمد',
        subtotal: 200,
        discount: 20,
        total: 180,
        amountPaid: 100,
        remainingBalance: 80,
        paymentMethod: 'cash',
        saleDate: '2026-11-21T01:00:00Z',
        notes: 'ملاحظة',
        source: 'voice',
        status: 'active',
        createdAt: '2026-11-21T01:00:00Z',
        items: [{ id: 'si-1', productId: 'p1', productName: 'قهوة', quantity: 2, unitPrice: 100, lineTotal: 200 }],
      },
    ];
    const csv = generateSalesCsv(sales);
    expect(csv).toContain('"أحمد"');
    expect(csv).toContain('"180"');
    expect(csv).toContain('"قهوة (2 @ 100)"');
  });

  it('generates expenses CSV accurately', () => {
    const expenses: Expense[] = [
      {
        id: 'exp-1',
        amount: 350,
        category: 'utilities',
        description: 'فاتورة كهرباء المحل',
        paymentMethod: 'cash',
        account: 'cash_drawer',
        expenseDate: '2026-11-21T02:00:00Z',
        notes: null,
        source: 'voice',
        status: 'active',
        createdAt: '2026-11-21T02:00:00Z',
      },
    ];
    const csv = generateExpensesCsv(expenses);
    expect(csv).toContain('"فاتورة كهرباء المحل"');
    expect(csv).toContain('"350"');
    expect(csv).toContain('"utilities"');
  });

  it('generates ledger CSV accurately', () => {
    const transactions: LedgerTransaction[] = [
      {
        id: 'tx-1',
        transactionType: 'sale',
        direction: 'in',
        amount: 180,
        paymentMethod: 'cash',
        referenceId: null,
        title: 'بيع - أحمد',
        subtitle: null,
        occurredAt: '2026-11-21T01:00:00Z',
      },
    ];
    const csv = generateLedgerCsv(transactions);
    expect(csv).toContain('"بيع - أحمد"');
    expect(csv).toContain('"180"');
    expect(csv).toContain('"in"');
  });

  it('generates full JSON backup with valid structure', () => {
    const json = generateFullBackupJson({
      settings: {
        organizationId: 'org-1',
        organizationName: 'Test Org',
        currency: 'EGP',
        allowNegativeStock: false,
        voiceLocale: 'ar-EG',
        language: 'ar',
        theme: 'dark',
      },
      products: [],
      sales: [],
      expenses: [],
      movements: [],
      transactions: [],
    });
    const parsed = JSON.parse(json);
    expect(parsed.app).toBe('Whisper Ledger');
    expect(parsed.settings.organizationName).toBe('Test Org');
  });
});
