'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, PageHeader } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Sale } from '@/lib/data/types';

export default function SaleDetailsPage() {
  const params = useParams<{ id: string }>();
  const { t, formatMoney } = useApp();
  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    repository
      .getSale(params.id)
      .then(setSale)
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>;
  }

  if (!sale) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.noData}</Card>;
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <PageHeader
        title={t.sales.saleDetails}
        subtitle={new Date(sale.saleDate).toLocaleString()}
        actions={
          <Link href="/sales">
            <Button variant="ghost">
              <ArrowLeft className="w-4 h-4" />
              {t.common.back}
            </Button>
          </Link>
        }
      />

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">{t.sales.customerName}</p>
            <p className="font-semibold">{sale.customerName || '—'}</p>
          </div>
          <Badge tone={sale.remainingBalance === 0 ? 'success' : 'warning'}>
            {sale.remainingBalance === 0 ? t.sales.paidStatus : t.sales.partialStatus}
          </Badge>
        </div>

        <div className="border-t border-border pt-3 space-y-2">
          {sale.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between text-sm">
              <span>
                {item.productName} × {item.quantity}
              </span>
              <span className="font-medium tabular-nums">{formatMoney(item.lineTotal)}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-border pt-3 space-y-1.5 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>{t.common.subtotal}</span>
            <span>{formatMoney(sale.subtotal)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>{t.common.discount}</span>
            <span>{formatMoney(sale.discount)}</span>
          </div>
          <div className="flex justify-between font-bold text-base">
            <span>{t.common.total}</span>
            <span>{formatMoney(sale.total)}</span>
          </div>
          <div className="flex justify-between text-emerald-400">
            <span>{t.common.paid}</span>
            <span>{formatMoney(sale.amountPaid)}</span>
          </div>
          <div className="flex justify-between text-amber-400">
            <span>{t.common.remaining}</span>
            <span>{formatMoney(sale.remainingBalance)}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
