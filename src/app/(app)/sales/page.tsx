'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mic, Plus, ShoppingBag } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, EmptyState, PageHeader } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Sale } from '@/lib/data/types';

export default function SalesPage() {
  const { t, formatMoney } = useApp();
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    repository
      .listSales()
      .then(setSales)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.sales.title}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/voice">
              <Button variant="secondary" size="sm">
                <Mic className="w-4 h-4" />
                {t.common.sourceVoice}
              </Button>
            </Link>
            <Link href="/sales/new">
              <Button>
                <Plus className="w-4 h-4" />
                {t.sales.newSale}
              </Button>
            </Link>
          </div>
        }
      />

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>
      ) : sales.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={t.sales.emptyTitle}
          subtitle={t.sales.emptySubtitle}
          action={
            <Link href="/sales/new">
              <Button>{t.sales.newSale}</Button>
            </Link>
          }
        />
      ) : (
        <Card className="divide-y divide-border">
          {sales.map((sale) => {
            const statusTone =
              sale.remainingBalance === 0
                ? 'success'
                : sale.amountPaid > 0
                ? 'warning'
                : 'danger';
            const statusText =
              sale.remainingBalance === 0
                ? t.sales.paidStatus
                : sale.amountPaid > 0
                ? t.sales.partialStatus
                : t.sales.unpaidStatus;

            return (
              <Link
                key={sale.id}
                href={`/sales/${sale.id}`}
                className="p-4 flex items-center justify-between gap-4 hover:bg-surface-elevated/40 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">
                      {sale.customerName || sale.items.map((i) => i.productName).join('، ') || t.sales.saleDetails}
                    </span>
                    <Badge tone={statusTone}>{statusText}</Badge>
                    {sale.source === 'voice' && <Badge tone="accent">{t.common.sourceVoice}</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {new Date(sale.saleDate).toLocaleString()} · {t.paymentMethods[sale.paymentMethod]}
                  </p>
                </div>

                <div className="text-end shrink-0">
                  <p className="font-bold text-sm tabular-nums">{formatMoney(sale.total)}</p>
                  {sale.remainingBalance > 0 && (
                    <p className="text-[11px] text-amber-400 tabular-nums">
                      {t.common.remaining}: {formatMoney(sale.remainingBalance)}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </Card>
      )}
    </div>
  );
}
