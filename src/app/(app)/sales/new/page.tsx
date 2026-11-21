'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Product } from '@/lib/data/types';
import { calculateSale, FinancialValidationError } from '@/lib/finance/calculations';
import { PaymentMethod } from '@/lib/i18n';

interface DraftLine {
  key: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export default function NewSalePage() {
  const router = useRouter();
  const { t, formatMoney, showToast } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [items, setItems] = useState<DraftLine[]>([
    { key: 'line-1', productId: '', productName: '', quantity: 1, unitPrice: 0 },
  ]);
  const [discount, setDiscount] = useState('0');
  const [amountPaid, setAmountPaid] = useState('');
  const [paidEdited, setPaidEdited] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(() => `sale-${crypto.randomUUID()}`);

  useEffect(() => {
    repository.listProducts().then(setProducts).catch(() => undefined);
    repository
      .getSettings()
      .then((s) => setAllowNegativeStock(s.allowNegativeStock))
      .catch(() => undefined);
  }, []);

  const preview = useMemo(() => {
    try {
      const subtotalRaw = items.reduce((acc, it) => acc + it.quantity * it.unitPrice, 0);
      const disc = Number(discount) || 0;
      const totalRaw = Math.max(0, subtotalRaw - disc);
      const paid = paidEdited ? Number(amountPaid) || 0 : totalRaw;

      return {
        error: null as string | null,
        result: calculateSale({
          items: items.map((it) => {
            const p = products.find((pr) => pr.id === it.productId);
            return {
              productId: it.productId || null,
              productName: it.productName || p?.name || 'Item',
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              availableStock: p ? p.currentStock : null,
              allowNegativeStock,
            };
          }),
          discount: disc,
          amountPaid: paid,
        }),
      };
    } catch (err) {
      return {
        error: err instanceof FinancialValidationError ? err.message : 'Invalid sale values',
        result: null,
      };
    }
  }, [items, discount, amountPaid, paidEdited, products, allowNegativeStock]);

  const addLine = () => {
    setItems((prev) => [
      ...prev,
      { key: `line-${Date.now()}`, productId: '', productName: '', quantity: 1, unitPrice: 0 },
    ]);
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  };

  const removeLine = (key: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !preview.result) {
      if (preview.error) showToast(preview.error, 'error');
      return;
    }
    setSubmitting(true);
    try {
      await repository.createSale({
        items: preview.result.items.map((it) => ({
          productId: it.productId ?? null,
          productName: it.productName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
        discount: preview.result.discount,
        amountPaid: preview.result.amountPaid,
        paymentMethod,
        customerName: customerName || undefined,
        notes: notes || undefined,
        source: 'manual',
        idempotencyKey,
      });
      showToast(t.common.save, 'success');
      router.push('/sales');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error saving sale', 'error');
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title={t.sales.newSale}
        actions={
          <Link href="/sales">
            <Button variant="ghost">
              <ArrowLeft className="w-4 h-4" />
              {t.common.back}
            </Button>
          </Link>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card className="p-5 space-y-4">
          {items.map((line) => (
            <div
              key={line.key}
              className="grid sm:grid-cols-12 gap-3 items-end pb-4 border-b border-border last:border-b-0 last:pb-0"
            >
              <div className="sm:col-span-5">
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.sales.selectProduct}
                </label>
                <Select
                  value={line.productId}
                  onChange={(e) => {
                    const prod = products.find((p) => p.id === e.target.value);
                    updateLine(line.key, {
                      productId: e.target.value,
                      productName: prod ? prod.name : line.productName,
                      unitPrice: prod ? prod.sellingPrice : line.unitPrice,
                    });
                  }}
                >
                  <option value="">{t.sales.customItem}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.currentStock}) — {formatMoney(p.sellingPrice)}
                    </option>
                  ))}
                </Select>
                {!line.productId && (
                  <Input
                    className="mt-2"
                    placeholder={t.products.name}
                    value={line.productName}
                    onChange={(e) => updateLine(line.key, { productName: e.target.value })}
                    required
                  />
                )}
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.sales.quantity}
                </label>
                <Input
                  type="number"
                  min="0.001"
                  step="any"
                  value={line.quantity}
                  onChange={(e) =>
                    updateLine(line.key, { quantity: Number(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.sales.unitPrice}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.unitPrice}
                  onChange={(e) =>
                    updateLine(line.key, { unitPrice: Number(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="sm:col-span-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeLine(line.key)}
                  disabled={items.length <= 1}
                >
                  <Trash2 className="w-4 h-4 text-red-400" />
                </Button>
              </div>
            </div>
          ))}

          <Button type="button" variant="secondary" size="sm" onClick={addLine}>
            <Plus className="w-4 h-4" />
            {t.sales.addItem}
          </Button>
        </Card>

        <Card className="p-5 grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">{t.common.discount}</label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">
              {t.sales.amountPaid}
            </label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={paidEdited ? amountPaid : String(preview.result?.total ?? 0)}
              onChange={(e) => {
                setPaidEdited(true);
                setAmountPaid(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">
              {t.sales.paymentMethod}
            </label>
            <Select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              {Object.entries(t.paymentMethods).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">
              {t.sales.customerName}
            </label>
            <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs text-muted-foreground mb-1">{t.common.notes}</label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </Card>

        {preview.error && (
          <Card className="p-3.5 border-red-500/30 bg-red-500/10 text-red-400 text-xs">
            {preview.error}
          </Card>
        )}

        <Card glass className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1 text-sm">
            <div className="flex gap-4">
              <span className="text-muted-foreground">{t.common.subtotal}:</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(preview.result?.subtotal ?? 0)}
              </span>
            </div>
            <div className="flex gap-4">
              <span className="text-muted-foreground">{t.common.total}:</span>
              <span className="font-bold text-base text-accent tabular-nums">
                {formatMoney(preview.result?.total ?? 0)}
              </span>
            </div>
            <div className="flex gap-4">
              <span className="text-muted-foreground">{t.sales.remainingBalance}:</span>
              <span className="font-semibold text-amber-400 tabular-nums">
                {formatMoney(preview.result?.remainingBalance ?? 0)}
              </span>
            </div>
          </div>

          <Button type="submit" size="lg" disabled={submitting || !preview.result}>
            {submitting ? t.common.saving : t.sales.confirmSale}
          </Button>
        </Card>
      </form>
    </div>
  );
}
