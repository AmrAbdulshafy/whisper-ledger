'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../providers/app-provider';
import { Input, Select } from '../ui/primitives';
import { FormModal } from './FormModal';
import { repository } from '@/lib/data/repository';
import { Product } from '@/lib/data/types';

export interface AdjustStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  onAdjusted?: () => void;
  zIndex?: number;
}

export function AdjustStockModal({
  isOpen,
  onClose,
  product,
  onAdjusted,
  zIndex,
}: AdjustStockModalProps) {
  const { t, showToast } = useApp();
  const [adjustType, setAdjustType] = useState<'addition' | 'reduction' | 'adjustment'>('addition');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAdjustType('addition');
      setQuantity('1');
      setReason('');
    }
  }, [isOpen]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('الكمية يجب أن تكون أكبر من صفر', 'error');
      return;
    }
    if (!reason.trim()) {
      showToast('سبب التسوية مطلوب إلزاميًا للرقابة', 'error');
      return;
    }

    setSaving(true);
    try {
      await repository.adjustStock(product.id, adjustType, qty, reason.trim());

      showToast('تمت تسوية المخزون بنجاح', 'success');
      onAdjusted?.();
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'فشلت تسوية المخزون', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t.products.adjustStock}
      description={`تسوية رصيد الصنف: ${product.name}`}
      saving={saving}
      submitLabel="تطبيق التسوية"
      maxWidth="md"
      zIndex={zIndex}
    >
      <div className="space-y-4">
        <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-border flex justify-between items-center text-xs">
          <span className="text-muted-foreground">الرصيد الفعلي الحالي:</span>
          <span className="text-base font-bold tabular-nums text-accent">
            {product.currentStock} {t.products.units[product.unit]}
          </span>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">نوع التسوية</label>
          <Select
            value={adjustType}
            onChange={(e) =>
              setAdjustType(e.target.value as 'addition' | 'reduction' | 'adjustment')
            }
          >
            <option value="addition">إضافة للمخزون (+)</option>
            <option value="reduction">صرف من المخزون (-)</option>
            <option value="adjustment">تسوية الجرد الفعلي</option>
          </Select>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">
            {adjustType === 'adjustment' ? 'الرصيد الفعلي الجديد' : 'الكمية المراد تعديلها'}
          </label>
          <Input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">
            سبب التسوية (إلزامي للتدقيق والرقابة) *
          </label>
          <Input
            placeholder="مثال: تلف أثناء النقل، خطأ جرد، استلام شحنة إضافية..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </div>
      </div>
    </FormModal>
  );
}
