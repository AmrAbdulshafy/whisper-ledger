'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../providers/app-provider';
import { Input, Select } from '../ui/primitives';
import { FormModal } from './FormModal';
import { repository } from '@/lib/data/repository';
import { Product, ProductUnit } from '@/lib/data/types';

export interface CreateProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (product: Product) => void;
  zIndex?: number;
}

export function CreateProductModal({
  isOpen,
  onClose,
  onCreated,
  zIndex,
}: CreateProductModalProps) {
  const { t, showToast } = useApp();
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState<ProductUnit>('piece');
  const [costPrice, setCostPrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [currentStock, setCurrentStock] = useState('0');
  const [minStockThreshold, setMinStockThreshold] = useState('5');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setSku('');
      setDescription('');
      setUnit('piece');
      setCostPrice('0');
      setSellingPrice('0');
      setCurrentStock('0');
      setMinStockThreshold('5');
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('يرجى إدخال اسم المنتج', 'error');
      return;
    }

    setSaving(true);
    try {
      const created = await repository.createProduct({
        name: name.trim(),
        sku: sku.trim() || undefined,
        description: description.trim() || undefined,
        unit,
        costPrice: Math.max(0, Number(costPrice) || 0),
        sellingPrice: Math.max(0, Number(sellingPrice) || 0),
        currentStock: Math.max(0, Number(currentStock) || 0),
        minStockThreshold: Math.max(0, Number(minStockThreshold) || 0),
      });

      showToast(t.common.save, 'success');
      onCreated?.(created);
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ المنتج', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t.products.newProduct}
      description="إضافة صنف جديد لقائمة المخزون"
      saving={saving}
      submitLabel={t.common.save}
      maxWidth="md"
      zIndex={zIndex}
    >
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-foreground mb-1">{t.products.name}</label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="اسم الصنف / المنتج..."
            required
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.products.sku}</label>
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="الباركود أو الرمز..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.products.unit}</label>
            <Select
              value={unit}
              onChange={(e) => setUnit(e.target.value as ProductUnit)}
            >
              <option value="piece">{t.products.units.piece}</option>
              <option value="box">{t.products.units.box}</option>
              <option value="carton">{t.products.units.carton}</option>
              <option value="kg">{t.products.units.kg}</option>
              <option value="gram">{t.products.units.gram}</option>
              <option value="liter">{t.products.units.liter}</option>
              <option value="meter">{t.products.units.meter}</option>
              <option value="custom">{t.products.units.custom}</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.products.costPrice}</label>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.products.sellingPrice}</label>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.products.currentStock}</label>
            <Input
              type="number"
              min="0"
              value={currentStock}
              onChange={(e) => setCurrentStock(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.products.minStock}</label>
            <Input
              type="number"
              min="0"
              value={minStockThreshold}
              onChange={(e) => setMinStockThreshold(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">{t.products.description}</label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="وصف إضافي للمنتج..."
          />
        </div>
      </div>
    </FormModal>
  );
}
