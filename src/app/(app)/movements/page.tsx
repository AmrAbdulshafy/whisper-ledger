'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { InventoryMovement } from '@/lib/data/types';

export default function MovementsPage() {
  const { t } = useApp();
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    repository
      .listMovements()
      .then(setMovements)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title={t.movements.title} />

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>
      ) : movements.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title={t.movements.empty} />
      ) : (
        <Card className="divide-y divide-border">
          {movements.map((m) => (
            <div key={m.id} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm truncate">{m.productName}</span>
                  <Badge tone={m.quantityChange > 0 ? 'success' : 'warning'}>
                    {t.movements[m.movementType]}
                  </Badge>
                </div>
                {m.notes && <p className="text-xs text-muted-foreground mt-0.5">{m.notes}</p>}
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {new Date(m.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-end shrink-0">
                <p
                  className={`text-sm font-bold tabular-nums ${
                    m.quantityChange > 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {m.quantityChange > 0 ? '+' : ''}
                  {m.quantityChange}
                </p>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {m.previousStock} → {m.newStock}
                </p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
