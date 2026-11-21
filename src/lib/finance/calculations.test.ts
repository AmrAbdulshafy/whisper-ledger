import { describe, expect, it } from 'vitest';
import {
  calculateLineTotal,
  calculateNetCashMovement,
  calculateSale,
  calculateStockValue,
  FinancialValidationError,
  validateExpenseAmount,
} from './calculations';

describe('Financial Calculation Engine', () => {
  it('avoids floating point drift on decimal quantities and prices', () => {
    expect(calculateLineTotal(3, 19.99)).toBe(59.97);
    expect(calculateLineTotal(0.1, 0.2)).toBe(0.02);
    expect(calculateLineTotal(2.5, 40)).toBe(100);
  });

  it('calculates sale totals, discount, paid, and remaining balance accurately', () => {
    const result = calculateSale({
      items: [
        { productName: 'Item A', quantity: 3, unitPrice: 100, availableStock: 10 },
        { productName: 'Item B', quantity: 2, unitPrice: 25.5, availableStock: 5 },
      ],
      discount: 11,
      amountPaid: 200,
    });

    expect(result.subtotal).toBe(351);
    expect(result.discount).toBe(11);
    expect(result.total).toBe(340);
    expect(result.amountPaid).toBe(200);
    expect(result.remainingBalance).toBe(140);
  });

  it('rejects empty items', () => {
    expect(() =>
      calculateSale({ items: [], discount: 0, amountPaid: 0 })
    ).toThrow(FinancialValidationError);
  });

  it('rejects non-positive quantities and negative prices', () => {
    expect(() => calculateLineTotal(0, 10)).toThrow(FinancialValidationError);
    expect(() => calculateLineTotal(-2, 10)).toThrow(FinancialValidationError);
    expect(() => calculateLineTotal(1, -5)).toThrow(FinancialValidationError);
  });

  it('rejects discount exceeding subtotal', () => {
    expect(() =>
      calculateSale({
        items: [{ productName: 'Item A', quantity: 1, unitPrice: 100 }],
        discount: 120,
        amountPaid: 0,
      })
    ).toThrow(FinancialValidationError);
  });

  it('rejects paid amount exceeding total', () => {
    expect(() =>
      calculateSale({
        items: [{ productName: 'Item A', quantity: 1, unitPrice: 100 }],
        discount: 0,
        amountPaid: 150,
      })
    ).toThrow(FinancialValidationError);
  });

  it('rejects insufficient stock unless allowNegativeStock is true', () => {
    expect(() =>
      calculateSale({
        items: [
          {
            productName: 'Coffee',
            quantity: 6,
            unitPrice: 50,
            availableStock: 4,
            allowNegativeStock: false,
          },
        ],
        discount: 0,
        amountPaid: 300,
      })
    ).toThrow(FinancialValidationError);

    const allowed = calculateSale({
      items: [
        {
          productName: 'Coffee',
          quantity: 6,
          unitPrice: 50,
          availableStock: 4,
          allowNegativeStock: true,
        },
      ],
      discount: 0,
      amountPaid: 300,
    });
    expect(allowed.total).toBe(300);
  });

  it('validates expense amounts and computes net cash movement and stock value', () => {
    expect(validateExpenseAmount(500.25)).toBe(500.25);
    expect(() => validateExpenseAmount(0)).toThrow(FinancialValidationError);
    expect(() => validateExpenseAmount(-10)).toThrow(FinancialValidationError);

    expect(calculateNetCashMovement(2000, 500.75)).toBe(1499.25);
    expect(
      calculateStockValue([
        { currentStock: 10, costPrice: 40, isArchived: false },
        { currentStock: 5, costPrice: 100, isArchived: true },
        { currentStock: 2, costPrice: 15.5, isArchived: false },
      ])
    ).toBe(431);
  });
});
