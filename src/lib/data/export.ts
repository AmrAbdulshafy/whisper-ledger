import { Expense, InventoryMovement, LedgerTransaction, OrganizationSettings, Product, Sale } from './types';

/**
 * Prepends UTF-8 Byte Order Mark (\uFEFF) so Microsoft Excel, LibreOffice,
 * and mobile spreadsheet viewers properly decode Arabic text.
 */
export function formatCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const BOM = '\uFEFF';
  const escapeCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headerLine = headers.map(escapeCell).join(',');
  const rowLines = rows.map((r) => r.map(escapeCell).join(','));
  return BOM + [headerLine, ...rowLines].join('\r\n');
}

export function downloadBlob(content: string, filename: string, mimeType = 'text/csv;charset=utf-8;'): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateProductsCsv(products: Product[]): string {
  const headers = ['ID', 'SKU', 'Name', 'Description', 'Unit', 'Cost Price', 'Selling Price', 'Current Stock', 'Min Threshold', 'Archived', 'Created At'];
  const rows = products.map((p) => [
    p.id,
    p.sku ?? '',
    p.name,
    p.description ?? '',
    p.unit,
    p.costPrice,
    p.sellingPrice,
    p.currentStock,
    p.minStockThreshold,
    p.isArchived ? 'Yes' : 'No',
    p.createdAt,
  ]);
  return formatCsv(headers, rows);
}

export function generateSalesCsv(sales: Sale[]): string {
  const headers = ['Sale ID', 'Date', 'Customer Name', 'Subtotal', 'Discount', 'Total', 'Amount Paid', 'Remaining Balance', 'Payment Method', 'Source', 'Items Summary', 'Notes'];
  const rows = sales.map((s) => [
    s.id,
    s.saleDate,
    s.customerName ?? '',
    s.subtotal,
    s.discount,
    s.total,
    s.amountPaid,
    s.remainingBalance,
    s.paymentMethod,
    s.source,
    s.items.map((i) => `${i.productName} (${i.quantity} @ ${i.unitPrice})`).join('; '),
    s.notes ?? '',
  ]);
  return formatCsv(headers, rows);
}

export function generateExpensesCsv(expenses: Expense[]): string {
  const headers = ['Expense ID', 'Date', 'Category', 'Description', 'Amount', 'Payment Method', 'Account', 'Source', 'Notes'];
  const rows = expenses.map((e) => [
    e.id,
    e.expenseDate,
    e.category,
    e.description,
    e.amount,
    e.paymentMethod,
    e.account,
    e.source,
    e.notes ?? '',
  ]);
  return formatCsv(headers, rows);
}

export function generateMovementsCsv(movements: InventoryMovement[]): string {
  const headers = ['Movement ID', 'Date', 'Product Name', 'Movement Type', 'Quantity Change', 'Previous Stock', 'New Stock', 'Notes'];
  const rows = movements.map((m) => [
    m.id,
    m.createdAt,
    m.productName ?? m.productId,
    m.movementType,
    m.quantityChange,
    m.previousStock,
    m.newStock,
    m.notes ?? '',
  ]);
  return formatCsv(headers, rows);
}

export function generateLedgerCsv(transactions: LedgerTransaction[]): string {
  const headers = ['Transaction ID', 'Date', 'Type', 'Direction', 'Amount', 'Payment Method', 'Title', 'Subtitle', 'Reference ID'];
  const rows = transactions.map((t) => [
    t.id,
    t.occurredAt,
    t.transactionType,
    t.direction,
    t.amount,
    t.paymentMethod ?? '',
    t.title,
    t.subtitle ?? '',
    t.referenceId ?? '',
  ]);
  return formatCsv(headers, rows);
}

export function generateFullBackupJson(data: {
  settings: OrganizationSettings;
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  movements: InventoryMovement[];
  transactions: LedgerTransaction[];
}): string {
  return JSON.stringify(
    {
      app: 'Whisper Ledger',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      ...data,
    },
    null,
    2
  );
}
