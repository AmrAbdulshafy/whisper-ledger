'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, UserPlus } from 'lucide-react';
import { useApp } from '../providers/app-provider';
import { Button, Input, Select } from '../ui/primitives';
import { FormModal } from './FormModal';
import { repository } from '@/lib/data/repository';
import { Customer, Product } from '@/lib/data/types';
import { calculateSale, FinancialValidationError } from '@/lib/finance/calculations';
import { PaymentMethod } from '@/lib/i18n';
import { useModal } from './ModalProvider';

export interface CreateSaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (saleId: string) => void;
  zIndex?: number;
}

export function CreateSaleModal({
  isOpen,
  onClose,
  onCreated,
  zIndex,
}: CreateSaleModalProps) {
  const { t, formatMoney, showToast } = useApp();
  const { openCreateCustomer } = useModal();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [discountStr, setDiscountStr] = useState('0');
  const [paidStr, setPaidStr] = useState('');
  const [items, setItems] = useState<
    Array<{
      productId: string | null;
      productName: string;
      quantity: number;
      unitPrice: number;
    }>
  >([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const loadData = () => {
    repository.listProducts(false).then(setProducts).catch(() => undefined);
    repository.listCustomers(false).then(setCustomers).catch(() => undefined);
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
      setCustomerName('');
      setPaymentMethod('cash');
      setNotes('');
      setDiscountStr('0');
      setPaidStr('');
      setItems([]);
      setSelectedProductId('');
    }
  }, [isOpen]);

  const handleAddProduct = () => {
    if (!selectedProductId) return;
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) return;
    setItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        quantity: 1,
        unitPrice: prod.sellingPrice,
      },
    ]);
    setSelectedProductId('');
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const totals = useMemo(() => {
    try {
      const rawSubtotal = items.reduce((acc, it) => acc + it.quantity * it.unitPrice, 0);
      const discount = Number(discountStr) || 0;
      const netTotal = Math.max(0, rawSubtotal - discount);
      const paid = paidStr === '' ? netTotal : Number(paidStr) || 0;

      return calculateSale({
        items: items.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
        discount,
        amountPaid: paid,
      });
    } catch {
      return null;
    }
  }, [items, discountStr, paidStr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast('يجب إضافة صنف واحد على الأقل', 'error');
      return;
    }
    if (!totals) {
      showToast('يرجى مراجعة بيانات الفاتورة والكميات', 'error');
      return;
    }

    setSaving(true);
    try {
      const created = await repository.createSale({
        customerName: customerName.trim() || undefined,
        paymentMethod,
        discount: totals.discount,
        amountPaid: totals.amountPaid,
        notes: notes.trim() || undefined,
        items: totals.items.map((it) => ({
          productId: it.productId || undefined,
          productName: it.productName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
      });

      showToast(t.common.save, 'success');
      onCreated?.(created);
      onClose();
    } catch (err: unknown) {
      showToast(
        err instanceof FinancialValidationError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء حفظ الفاتورة',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCustomer = () => {
    openCreateCustomer((newCustomer) => {
      setCustomers((prev) => [newCustomer, ...prev]);
      setCustomerName(newCustomer.name);
    });
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t.sales.newSale}
      description="إنشاء فاتورة مبيعات جديدة وحفظها في الدفتر المالي"
      saving={saving}
      submitLabel={t.common.save}
      maxWidth="xl"
      zIndex={zIndex}
    >
      <div className="space-y-4">
        {/* Customer & Payment Method */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-foreground">{t.sales.customerName}</label>
              <button
                type="button"
                onClick={handleQuickCustomer}
                className="text-[11px] text-accent hover:underline flex items-center gap-1"
              >
                <UserPlus className="w-3 h-3" />
                عميل جديد
              </button>
            </div>
            <div className="relative">
              <Input
                placeholder="اختر عميل أو اكتب الاسم..."
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                list="customer-suggestions"
              />
              <datalist id="customer-suggestions">
                {customers.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.phone ? `${c.name} (${c.phone})` : c.name}
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.sales.paymentMethod}</label>
            <Select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              <option value="cash">{t.paymentMethods.cash}</option>
              <option value="card">{t.paymentMethods.card}</option>
              <option value="credit">{t.paymentMethods.credit}</option>
              <option value="wallet">{t.paymentMethods.wallet}</option>
            </Select>
          </div>
        </div>

        {/* Product selector */}
        <div className="p-3.5 rounded-2xl bg-surface-elevated/70 border border-border space-y-2.5">
          <label className="text-xs font-semibold text-foreground block">إضافة صنف للفاتورة</label>
          <div className="flex gap-2">
            <Select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="flex-1"
            >
              <option value="">-- اختر صنف من المخزون --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — ({formatMoney(p.sellingPrice)}) [متبقي: {p.currentStock} {p.unit}]
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="secondary"
              onClick={handleAddProduct}
              disabled={!selectedProductId}
            >
              <Plus className="w-4 h-4" />
              إضافة
            </Button>
          </div>
        </div>

        {/* Selected Items Table */}
        <div className="border border-border rounded-2xl overflow-hidden divide-y divide-border">
          <div className="bg-surface-elevated px-3 py-2 text-xs font-semibold grid grid-cols-12 gap-2 text-muted-foreground">
            <span className="col-span-5">الصنف</span>
            <span className="col-span-2 text-center">الكمية</span>
            <span className="col-span-2 text-center">السعر</span>
            <span className="col-span-2 text-end">الإجمالي</span>
            <span className="col-span-1 text-center">حذف</span>
          </div>

          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              لم تتم إضافة أي أصناف بعد. اختر صنف واضغط إضافة.
            </div>
          ) : (
            items.map((it, idx) => (
              <div key={idx} className="p-2.5 grid grid-cols-12 gap-2 items-center text-xs">
                <span className="col-span-5 font-medium truncate">{it.productName}</span>
                <div className="col-span-2 flex justify-center">
                  <Input
                    type="number"
                    min="1"
                    className="h-8 text-center px-1"
                    value={it.quantity}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 1);
                      setItems((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, quantity: val } : item))
                      );
                    }}
                  />
                </div>
                <div className="col-span-2 flex justify-center">
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    className="h-8 text-center px-1"
                    value={it.unitPrice}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setItems((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, unitPrice: val } : item))
                      );
                    }}
                  />
                </div>
                <span className="col-span-2 text-end font-bold tabular-nums">
                  {formatMoney(it.quantity * it.unitPrice)}
                </span>
                <div className="col-span-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(idx)}
                    className="p-1 rounded text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Financial Summary */}
        {totals && (
          <div className="p-3.5 rounded-2xl bg-surface-elevated/70 border border-border space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">الخصم</label>
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  value={discountStr}
                  onChange={(e) => setDiscountStr(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">{t.sales.amountPaid}</label>
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder={totals.total.toString()}
                  value={paidStr}
                  onChange={(e) => setPaidStr(e.target.value)}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-border/80 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">الإجمالي الصافي:</span>
              <span className="font-bold text-accent text-base tabular-nums">
                {formatMoney(totals.total)}
              </span>
            </div>

            {totals.remainingBalance > 0 && (
              <div className="flex items-center justify-between text-amber-400 font-semibold">
                <span>{t.sales.remainingBalance}:</span>
                <span className="tabular-nums">{formatMoney(totals.remainingBalance)}</span>
              </div>
            )}
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="block text-xs font-medium text-foreground mb-1">ملاحظات</label>
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظات اختيارية عن الفاتورة..."
          />
        </div>
      </div>
    </FormModal>
  );
}
