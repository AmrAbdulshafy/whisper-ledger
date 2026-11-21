import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseVoiceTranscript } from '@/lib/voice/parser';

const requestSchema = z.object({
  transcript: z.string().min(1).max(2000),
});

const aiOutputSchema = z.object({
  intent: z.enum(['sale', 'expense', 'stock_addition', 'unknown']),
  productName: z.string().nullable().default(null),
  quantity: z.number().positive().nullable().default(null),
  unitPrice: z.number().nonnegative().nullable().default(null),
  totalAmount: z.number().nonnegative().nullable().default(null),
  paidAmount: z.number().nonnegative().nullable().default(null),
  customerName: z.string().nullable().default(null),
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
  confidence: z.number().min(0).max(1).default(0.8),
  missingFields: z.array(z.string()).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid transcript payload' }, { status: 400 });
    }

    const { transcript } = parsed.data;
    const apiKey = process.env.AI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(parseVoiceTranscript(transcript));
    }

    const model = process.env.AI_MODEL || 'gemini-2.5-flash';
    const prompt = `Extract structured business transaction fields from this merchant voice transcript (Arabic, Egyptian/Gulf dialect, or English). Return ONLY valid JSON matching:
{"intent":"sale|expense|stock_addition|unknown","productName":string|null,"quantity":number|null,"unitPrice":number|null,"totalAmount":number|null,"paidAmount":number|null,"customerName":string|null,"expenseCategory":"rent|salaries|transportation|utilities|purchases|marketing|maintenance|food|other"|null,"paymentMethod":"cash|card|wallet|bank|credit|other","currency":"EGP|SAR|USD","description":string,"confidence":number,"missingFields":string[]}
Transcript: """${transcript}"""`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      }
    );

    if (!response.ok) {
      return NextResponse.json(parseVoiceTranscript(transcript));
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(parseVoiceTranscript(transcript));
    }

    const validated = aiOutputSchema.safeParse(JSON.parse(rawText));
    if (!validated.success) {
      return NextResponse.json(parseVoiceTranscript(transcript));
    }

    const v = validated.data;
    // Deterministic arithmetic overrides for total & remaining balance
    const total =
      v.quantity && v.unitPrice !== null
        ? Math.round(v.quantity * v.unitPrice * 100) / 100
        : v.totalAmount;
    const paid = total !== null && v.paidAmount !== null ? Math.min(v.paidAmount, total) : v.paidAmount;
    const remaining =
      total !== null && paid !== null ? Math.max(0, Math.round((total - paid) * 100) / 100) : null;

    return NextResponse.json({
      intent: v.intent,
      transactionType:
        v.intent === 'expense'
          ? 'expense'
          : v.intent === 'stock_addition'
          ? 'stock_movement'
          : 'sale',
      productName: v.productName,
      quantity: v.quantity,
      unitPrice: v.unitPrice,
      totalAmount: total,
      paidAmount: paid,
      remainingAmount: remaining,
      customerName: v.customerName,
      expenseCategory: v.expenseCategory,
      paymentMethod: v.paymentMethod,
      currency: v.currency,
      date: new Date().toISOString().slice(0, 10),
      description: v.description || transcript,
      confidence: v.confidence,
      missingFields: v.missingFields,
      rawTranscript: transcript,
      extractionMode: 'ai',
    });
  } catch {
    return NextResponse.json({ error: 'Failed to process transcript' }, { status: 500 });
  }
}
