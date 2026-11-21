'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Archive, ArrowLeft, Plus, Minus } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Product, ProductUnit } from '@/lib/data/types';

export default function ProductDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, formatMoney, showToast } = useApp();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [costPrice, setCostPrice] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [unit, setUnit] = useState<ProductUnit>('piece');

  const [adjType, setAdjType] = useState<'addition' | 'reduction'>('addition');
  const [adjQty, setAdjQty] = useState('1');
  const [adjNotes, setAdjNotes] = useState('');

  const load = async () => {
    const p = await repository.getProduct(params.id);
    setProduct(p);
    if (p) {
      setName(p.name);
      setSellingPrice(String(p.sellingPrice));
      setCostPrice(String(p.costPrice));
      setMinStock(String(p.minStockThreshold));
      setUnit(p.unit);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [params.id]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSaving(true);
    try {
      await repository.updateProduct(product.id, {
        name,
        sellingPrice: Math.max(0, Number(sellingPrice) || 0),
        costPrice: Math.max(0, Number(costPrice) || 0),
        minStockThreshold: Math.max(0, Number(minStock) || 0),
        unit,
      });
      showToast(t.common.save, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAdjust = async () => {
    if (!product) return;
    const qty = Number(adjQty);
    if (!Number.isFinite(qty) || qty <= 0) return;
    setSaving(true);
    try {
      await repository.adjustStock(
        product.id,
        adjType,
        adjType === 'addition' ? qty : -qty,
        adjNotes || undefined
      );
      setAdjNotes('');
      showToast(t.common.save, 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!product) return;
    await repository.updateProduct(product.id, { isArchived: true });
    showToast(t.products.archived, 'info');
    router.push('/products');
  };

  if (loading) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>;
  }

  if (!product) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.noData}</Card>;
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title={product.name}
        subtitle={product.sku ?? undefined}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="danger" size="sm" onClick={handleArchive}>
              <Archive className="w-4 h-4" />
              {t.common.archive}
            </Button>
            <Link href="/products">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4" />
                {t.common.back}
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t.products.adjustStock}</h2>
            <Badge tone="accent">
              {product.currentStock} {t.products.units[product.unit]}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={adjType === 'addition' ? 'primary' : 'secondary'}
              onClick={() => setAdjType('addition')}
            >
              <Plus className="w-4 h-4" />
              {t.products.addStock}
            </Button>
            <Button
              type="button"
              variant={adjType === 'reduction' ? 'danger' : 'secondary'}
              onClick={() => setAdjType('reduction')}
            >
              <Minus className="w-4 h-4" />
              {t.products.reduceStock}
            </Button>
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">
              {t.products.quantityChange}
            </label>
            <Input
              type="number"
              min="0.001"
              step="any"
              value={adjQty}
              onChange={(e) => setAdjQty(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-1">{t.common.notes}</label>
            <Input value={adjNotes} onChange={(e) => setAdjNotes(e.target.value)} />
          </div>

          <Button onClick={handleAdjust} disabled={saving} className="w-full">
            {t.common.confirm}
          </Button>
        </Card>

        <Card className="p-5">
          <form onSubmit={handleUpdate} className="space-y-3.5">
            <h2 className="font-semibold">{t.products.editProduct}</h2>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">{t.products.name}</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">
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
                <label className="block text-xs text-muted-foreground mb-1">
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
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">
                  {t.products.minStock}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">{t.products.unit}</label>
                <Select value={unit} onChange={(e) => setUnit(e.target.value as ProductUnit)}>
                  {Object.entries(t.products.units).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="pt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{formatMoney(product.sellingPrice)}</span>
              <Button type="submit" disabled={saving}>
                {saving ? t.common.saving : t.common.save}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
