'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { ProductUnit } from '@/lib/data/types';

export default function NewProductPage() {
  const router = useRouter();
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await repository.createProduct({
        name,
        sku,
        description,
        unit,
        costPrice: Math.max(0, Number(costPrice) || 0),
        sellingPrice: Math.max(0, Number(sellingPrice) || 0),
        currentStock: Math.max(0, Number(currentStock) || 0),
        minStockThreshold: Math.max(0, Number(minStockThreshold) || 0),
      });
      showToast(t.common.save, 'success');
      router.push('/products');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <PageHeader
        title={t.products.newProduct}
        actions={
          <Link href="/products">
            <Button variant="ghost">
              <ArrowLeft className="w-4 h-4" />
              {t.common.back}
            </Button>
          </Link>
        }
      />

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.name} *
              </label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.sku}
              </label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.unit}
              </label>
              <Select value={unit} onChange={(e) => setUnit(e.target.value as ProductUnit)}>
                {Object.entries(t.products.units).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.costPrice}
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.sellingPrice}
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.currentStock}
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.minStock}
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                value={minStockThreshold}
                onChange={(e) => setMinStockThreshold(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t.products.description}
              </label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Link href="/products">
              <Button type="button" variant="ghost">
                {t.common.cancel}
              </Button>
            </Link>
            <Button type="submit" disabled={saving}>
              {saving ? t.common.saving : t.common.save}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
