import { describe, expect, it } from 'vitest';
import { parseVoiceTranscript } from './parser';

describe('Voice Transaction Deterministic Parser', () => {
  it('parses Egyptian Arabic sale with partial payment', () => {
    const res = parseVoiceTranscript('بعت لأحمد ٣ قطع، القطعة بمية جنيه، دفعلي ٢٠٠ والباقي عليه.');
    expect(res.intent).toBe('sale');
    expect(res.quantity).toBe(3);
    expect(res.unitPrice).toBe(100);
    expect(res.totalAmount).toBe(300);
    expect(res.paidAmount).toBe(200);
    expect(res.remainingAmount).toBe(100);
    expect(res.customerName).toBe('أحمد');
  });

  it('parses Egyptian Arabic utility expense', () => {
    const res = parseVoiceTranscript('دفعت ٥٠٠ جنيه كهربا من الخزنة.');
    expect(res.intent).toBe('expense');
    expect(res.totalAmount).toBe(500);
    expect(res.expenseCategory).toBe('utilities');
    expect(res.paymentMethod).toBe('cash');
  });

  it('parses Egyptian Arabic stock purchase', () => {
    const res = parseVoiceTranscript('اشتريت ١٠ كراتين، الكرتونة بـ ٤٠ جنيه.');
    expect(res.intent).toBe('stock_addition');
    expect(res.quantity).toBe(10);
    expect(res.unitPrice).toBe(40);
    expect(res.totalAmount).toBe(400);
  });

  it('parses Gulf Arabic sale', () => {
    const res = parseVoiceTranscript('سجل مبيعات خمس قطع، القطعة بمية ريال، واستلمت ثلاثمية.');
    expect(res.intent).toBe('sale');
    expect(res.quantity).toBe(5);
    expect(res.unitPrice).toBe(100);
    expect(res.totalAmount).toBe(500);
    expect(res.paidAmount).toBe(300);
    expect(res.remainingAmount).toBe(200);
    expect(res.currency).toBe('SAR');
  });

  it('parses Phase 4 exact Egyptian Arabic examples: stock purchase and electricity bill', () => {
    const stockRes = parseVoiceTranscript('اشتريت ٥ كراتين ب ١٥٠٠ جنيه');
    expect(stockRes.intent).toBe('stock_addition');
    expect(stockRes.quantity).toBe(5);
    expect(stockRes.totalAmount).toBe(1500);

    const expenseRes = parseVoiceTranscript('دفعت ٣٠٠ جنيه كهرباء');
    expect(expenseRes.intent).toBe('expense');
    expect(expenseRes.totalAmount).toBe(300);
    expect(expenseRes.expenseCategory).toBe('utilities');
  });
});
