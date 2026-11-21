'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Package, Plus, Search } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, EmptyState, Input, PageHeader } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Product } from '@/lib/data/types';

export default function ProductsPage() {
  const { t, formatMoney } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    repository
      .listProducts()
      .then(setProducts)
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q))
    );
  }, [products, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.products.title}
        actions={
          <Link href="/products/new">
            <Button>
              <Plus className="w-4 h-4" />
              {t.products.newProduct}
            </Button>
          </Link>
        }
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-foreground absolute top-3 start-3.5" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.common.search}
          className="ps-10"
        />
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title={t.products.emptyTitle}
          subtitle={t.products.emptySubtitle}
          action={
            <Link href="/products/new">
              <Button>{t.products.newProduct}</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((product) => {
            const stockTone =
              product.currentStock <= 0
                ? 'danger'
                : product.currentStock <= product.minStockThreshold
                ? 'warning'
                : 'success';
            const stockLabel =
              product.currentStock <= 0
                ? t.products.outOfStock
                : product.currentStock <= product.minStockThreshold
                ? t.products.lowStock
                : t.products.inStock;

            return (
              <Link key={product.id} href={`/products/${product.id}`}>
                <Card className="p-4 hover:border-accent/40 transition-all space-y-3 h-full">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm truncate">{product.name}</h3>
                      {product.sku && (
                        <p className="text-[11px] font-mono text-muted-foreground">{product.sku}</p>
                      )}
                    </div>
                    <Badge tone={stockTone}>{stockLabel}</Badge>
                  </div>

                  <div className="flex items-end justify-between pt-2 border-t border-border">
                    <div>
                      <p className="text-[11px] text-muted-foreground">{t.products.sellingPrice}</p>
                      <p className="text-base font-bold tabular-nums">
                        {formatMoney(product.sellingPrice)}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-[11px] text-muted-foreground">{t.products.currentStock}</p>
                      <p className="text-sm font-semibold tabular-nums">
                        {product.currentStock} {t.products.units[product.unit]}
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
