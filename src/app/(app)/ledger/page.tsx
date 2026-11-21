'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Eye, Package, Search } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, EmptyState, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ColumnDef, DataTable, RowAction } from '@/components/tables/DataTable';
import { ViewModal } from '@/components/modals/ViewModal';
import { repository } from '@/lib/data/repository';
import { LedgerTransaction } from '@/lib/data/types';

export default function LedgerPage() {
  const { t, formatMoney } = useApp();
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [viewTransaction, setViewTransaction] = useState<LedgerTransaction | null>(null);

  useEffect(() => {
    repository
      .listTransactions()
      .then(setTransactions)
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.transactionType !== typeFilter) return false;
      if (methodFilter !== 'all' && tx.paymentMethod !== methodFilter) return false;
      if (
        q &&
        !tx.title.toLowerCase().includes(q) &&
        !(tx.subtitle && tx.subtitle.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, typeFilter, methodFilter, search]);

  const columns: ColumnDef<LedgerTransaction>[] = [
    {
      key: 'title',
      header: 'البيان',
      render: (tx) => (
        <div className="flex items-center gap-3">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              tx.direction === 'in'
                ? 'bg-emerald-500/15 text-emerald-400'
                : tx.direction === 'out'
                ? 'bg-red-500/15 text-red-400'
                : 'bg-surface-elevated text-muted-foreground'
            }`}
          >
            {tx.direction === 'in' ? (
              <ArrowDownLeft className="w-4 h-4" />
            ) : tx.direction === 'out' ? (
              <ArrowUpRight className="w-4 h-4" />
            ) : (
              <Package className="w-4 h-4" />
            )}
          </div>
          <div>
            <p className="font-semibold text-foreground truncate">{tx.title}</p>
            <p className="text-xs text-muted-foreground truncate">
              {tx.subtitle || new Date(tx.occurredAt).toLocaleString()}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'النوع',
      render: (tx) => {
        const typeMap: Record<string, string> = {
          sale: t.ledger.typeSale,
          expense: t.ledger.typeExpense,
          stock_movement: t.ledger.typeStock,
          payment: t.ledger.typePayment,
          sale_void: 'رد مبيعات',
          expense_void: 'استرداد مصروف',
        };
        return <Badge tone="neutral">{typeMap[tx.transactionType] || tx.transactionType}</Badge>;
      },
    },
    {
      key: 'method',
      header: 'طريقة الدفع',
      render: (tx) => (
        <span className="text-xs text-muted-foreground">
          {tx.paymentMethod ? t.paymentMethods[tx.paymentMethod] : '-'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'المبلغ',
      render: (tx) =>
        tx.amount > 0 ? (
          <span
            className={`font-bold tabular-nums ${
              tx.direction === 'in' ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {tx.direction === 'in' ? '+' : '-'}
            {formatMoney(tx.amount)}
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">-</span>
        ),
    },
  ];

  const getRowActions = (tx: LedgerTransaction): RowAction[] => [
    {
      label: 'عرض القيد',
      icon: Eye,
      onClick: () => setViewTransaction(tx),
      tone: 'default',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t.ledger.title} />

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute top-3 start-3.5" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="ps-10"
          />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">{t.common.all}</option>
          <option value="sale">{t.ledger.typeSale}</option>
          <option value="expense">{t.ledger.typeExpense}</option>
          <option value="stock_movement">{t.ledger.typeStock}</option>
          <option value="payment">{t.ledger.typePayment}</option>
        </Select>
        <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
          <option value="all">{t.common.all}</option>
          {Object.entries(t.paymentMethods).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        data={filtered}
        keyExtractor={(tx) => tx.id}
        columns={columns}
        onRowClick={(tx) => setViewTransaction(tx)}
        actions={getRowActions}
        loading={loading}
        emptyState={<EmptyState icon={ArrowLeftRight} title={t.ledger.empty} />}
      />

      {/* View Ledger Transaction Modal */}
      {viewTransaction && (
        <ViewModal
          isOpen={Boolean(viewTransaction)}
          onClose={() => setViewTransaction(null)}
          title={viewTransaction.title}
          subtitle={new Date(viewTransaction.occurredAt).toLocaleString()}
          badge={
            <Badge
              tone={
                viewTransaction.direction === 'in'
                  ? 'success'
                  : viewTransaction.direction === 'out'
                  ? 'danger'
                  : 'neutral'
              }
            >
              {viewTransaction.direction === 'in'
                ? 'وارد (+)'
                : viewTransaction.direction === 'out'
                ? 'صادر (-)'
                : 'محايد'}
            </Badge>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-elevated text-xs">
              <div>
                <span className="text-muted-foreground">نوع المعاملة:</span>
                <p className="font-semibold text-sm mt-0.5">{viewTransaction.transactionType}</p>
              </div>
              <div>
                <span className="text-muted-foreground">المبلغ:</span>
                <p
                  className={`font-bold text-base tabular-nums mt-0.5 ${
                    viewTransaction.direction === 'in' ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {viewTransaction.direction === 'in' ? '+' : '-'}
                  {formatMoney(viewTransaction.amount)}
                </p>
              </div>
              {viewTransaction.paymentMethod && (
                <div>
                  <span className="text-muted-foreground">طريقة الدفع:</span>
                  <p className="font-semibold text-sm mt-0.5">
                    {t.paymentMethods[viewTransaction.paymentMethod]}
                  </p>
                </div>
              )}
              {viewTransaction.referenceId && (
                <div>
                  <span className="text-muted-foreground">المعرف المرجعي:</span>
                  <p className="font-mono text-xs mt-0.5 truncate">{viewTransaction.referenceId}</p>
                </div>
              )}
            </div>

            {viewTransaction.subtitle && (
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">البيان الإضافي:</span>{' '}
                {viewTransaction.subtitle}
              </p>
            )}

            <div className="text-[11px] text-muted-foreground space-y-1 pt-1 border-t border-border">
              <p>رقم القيد: {viewTransaction.id}</p>
              <p>قيد محاسبي مسجل وغير قابل للتعديل المباشر حفاظاً على النزاهة المالية.</p>
            </div>
          </div>
        </ViewModal>
      )}
    </div>
  );
}
