export interface SaleLineInput {
  productId?: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  availableStock?: number | null;
  allowNegativeStock?: boolean;
}

export interface SaleCalculationInput {
  items: SaleLineInput[];
  discount: number;
  amountPaid: number;
}

export interface CalculatedLineItem {
  productId?: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface SaleCalculationResult {
  items: CalculatedLineItem[];
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  remainingBalance: number;
}

export class FinancialValidationError extends Error {
  constructor(
    public readonly code:
      | 'EMPTY_ITEMS'
      | 'INVALID_QUANTITY'
      | 'NEGATIVE_PRICE'
      | 'INVALID_DISCOUNT'
      | 'INVALID_PAID_AMOUNT'
      | 'INSUFFICIENT_STOCK'
      | 'INVALID_EXPENSE_AMOUNT',
    message: string
  ) {
    super(message);
    this.name = 'FinancialValidationError';
  }
}

/**
 * Converts a decimal number to integer minor units (e.g. piasters / cents)
 * to eliminate IEEE-754 floating-point drift in monetary arithmetic.
 */
export function toMinorUnits(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('Monetary value must be finite');
  }
  return Math.round((value + Number.EPSILON) * 100);
}

/**
 * Converts integer minor units back to a 2-decimal number.
 */
export function fromMinorUnits(minor: number): number {
  return Math.round(minor) / 100;
}

/**
 * Multiplies quantity (up to 3 decimals) by unit price (2 decimals) safely.
 */
export function calculateLineTotal(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new FinancialValidationError('INVALID_QUANTITY', 'Quantity must be greater than zero');
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new FinancialValidationError('NEGATIVE_PRICE', 'Unit price cannot be negative');
  }
  const qtyMilli = Math.round(quantity * 1000);
  const priceMinor = toMinorUnits(unitPrice);
  const totalMinor = Math.round((qtyMilli * priceMinor) / 1000);
  return fromMinorUnits(totalMinor);
}

/**
 * Deterministically calculates and validates a complete sale transaction.
 */
export function calculateSale(input: SaleCalculationInput): SaleCalculationResult {
  if (!input.items || input.items.length === 0) {
    throw new FinancialValidationError('EMPTY_ITEMS', 'At least one item is required');
  }

  let subtotalMinor = 0;
  const calculatedItems: CalculatedLineItem[] = [];

  for (const item of input.items) {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new FinancialValidationError('INVALID_QUANTITY', `Invalid quantity for ${item.productName}`);
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new FinancialValidationError('NEGATIVE_PRICE', `Negative price for ${item.productName}`);
    }
    if (
      item.availableStock !== undefined &&
      item.availableStock !== null &&
      !item.allowNegativeStock &&
      item.quantity > item.availableStock
    ) {
      throw new FinancialValidationError(
        'INSUFFICIENT_STOCK',
        `Insufficient stock for ${item.productName}: requested ${item.quantity}, available ${item.availableStock}`
      );
    }

    const lineTotal = calculateLineTotal(item.quantity, item.unitPrice);
    subtotalMinor += toMinorUnits(lineTotal);

    calculatedItems.push({
      productId: item.productId ?? null,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: fromMinorUnits(toMinorUnits(item.unitPrice)),
      lineTotal,
    });
  }

  const discountMinor = toMinorUnits(input.discount ?? 0);
  if (discountMinor < 0 || discountMinor > subtotalMinor) {
    throw new FinancialValidationError(
      'INVALID_DISCOUNT',
      'Discount must be between 0 and subtotal'
    );
  }

  const totalMinor = subtotalMinor - discountMinor;
  const paidMinor = toMinorUnits(input.amountPaid ?? 0);

  if (paidMinor < 0 || paidMinor > totalMinor) {
    throw new FinancialValidationError(
      'INVALID_PAID_AMOUNT',
      'Paid amount must be between 0 and total'
    );
  }

  const remainingMinor = totalMinor - paidMinor;

  return {
    items: calculatedItems,
    subtotal: fromMinorUnits(subtotalMinor),
    discount: fromMinorUnits(discountMinor),
    total: fromMinorUnits(totalMinor),
    amountPaid: fromMinorUnits(paidMinor),
    remainingBalance: fromMinorUnits(remainingMinor),
  };
}

export function validateExpenseAmount(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new FinancialValidationError('INVALID_EXPENSE_AMOUNT', 'Expense amount must be positive');
  }
  return fromMinorUnits(toMinorUnits(amount));
}

export function calculateNetCashMovement(cashCollected: number, totalExpenses: number): number {
  return fromMinorUnits(toMinorUnits(cashCollected) - toMinorUnits(totalExpenses));
}

export function calculateStockValue(
  products: Array<{ currentStock: number; costPrice: number; isArchived?: boolean }>
): number {
  let totalMinor = 0;
  for (const p of products) {
    if (p.isArchived) continue;
    if (p.currentStock <= 0 || p.costPrice <= 0) continue;
    totalMinor += toMinorUnits(calculateLineTotal(p.currentStock, p.costPrice));
  }
  return fromMinorUnits(totalMinor);
}
