'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Eye } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, EmptyState, PageHeader } from '@/components/ui/primitives';
import { ColumnDef, DataTable, RowAction } from '@/components/tables/DataTable';
import { ViewModal } from '@/components/modals/ViewModal';
import { repository } from '@/lib/data/repository';
import { InventoryMovement } from '@/lib/data/types';

export default function MovementsPage() {
  const { t } = useApp();
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMovement, setViewMovement] = useState<InventoryMovement | null>(null);

  useEffect(() => {
    repository
      .listMovements()
      .then(setMovements)
      .finally(() => setLoading(false));
  }, []);

  const columns: ColumnDef<InventoryMovement>[] = [
    {
      key: 'product',
      header: t.products.name,
      render: (m) => (
        <div>
          <p className="font-semibold text-foreground">{m.productName || 'صنف'}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {new Date(m.createdAt).toLocaleString()}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: t.products.adjustmentType,
      render: (m) => {
        const typeLabels: Record<string, string> = {
          addition: t.movements.addition,
          reduction: t.movements.reduction,
          adjustment: t.movements.adjustment,
          sale_deduction: t.movements.sale_deduction,
          sale_void_reversal: 'إرجاع مبيعات ملغاة',
          initial: t.movements.initial,
        };
        const tone = m.quantityChange > 0 ? 'success' : 'warning';
        return <Badge tone={tone}>{typeLabels[m.movementType] || m.movementType}</Badge>;
      },
    },
    {
      key: 'qty',
      header: t.products.quantityChange,
      render: (m) => (
        <span
          className={`font-bold tabular-nums ${
            m.quantityChange > 0 ? 'text-emerald-400' : 'text-red-400'
          }`}
        >
          {m.quantityChange > 0 ? '+' : ''}
          {m.quantityChange}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'تغيير الرصيد',
      render: (m) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {m.previousStock} → {m.newStock}
        </span>
      ),
    },
  ];

  const getRowActions = (m: InventoryMovement): RowAction[] => [
    {
      label: 'عرض التفاصيل',
      icon: Eye,
      onClick: () => setViewMovement(m),
      tone: 'default',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t.movements.title} />

      <DataTable
        data={movements}
        keyExtractor={(m) => m.id}
        columns={columns}
        onRowClick={(m) => setViewMovement(m)}
        actions={getRowActions}
        loading={loading}
        emptyState={<EmptyState icon={ArrowLeftRight} title={t.movements.empty} />}
      />

      {/* View Movement Modal */}
      {viewMovement && (
        <ViewModal
          isOpen={Boolean(viewMovement)}
          onClose={() => setViewMovement(null)}
          title={viewMovement.productName || 'حركة مخزون'}
          subtitle={new Date(viewMovement.createdAt).toLocaleString()}
          badge={
            <Badge tone={viewMovement.quantityChange > 0 ? 'success' : 'warning'}>
              {viewMovement.quantityChange > 0 ? '+' : ''}
              {viewMovement.quantityChange}
            </Badge>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-elevated text-xs">
              <div>
                <span className="text-muted-foreground">نوع الحركة:</span>
                <p className="font-semibold text-sm mt-0.5">{viewMovement.movementType}</p>
              </div>
              <div>
                <span className="text-muted-foreground">الرصيد قبل / بعد:</span>
                <p className="font-semibold text-sm tabular-nums mt-0.5">
                  {viewMovement.previousStock} → {viewMovement.newStock}
                </p>
              </div>
            </div>

            {viewMovement.notes && (
              <div className="text-xs">
                <span className="font-medium text-muted-foreground">البيان والملاحظات:</span>
                <p className="mt-0.5 text-foreground">{viewMovement.notes}</p>
              </div>
            )}

            <div className="text-[11px] text-muted-foreground space-y-1 pt-1 border-t border-border">
              <p>رقم الحركة: {viewMovement.id}</p>
              <p>حركة مخزون مؤكدة وغير قابلة للتعديل اليدوي المباشر.</p>
            </div>
          </div>
        </ViewModal>
      )}
    </div>
  );
}
