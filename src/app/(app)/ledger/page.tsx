'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Package, Search } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Card, EmptyState, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { LedgerTransaction } from '@/lib/data/types';

export default function LedgerPage() {
  const { t, formatMoney } = useApp();
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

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

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>
      ) : filtered.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title={t.ledger.empty} />
      ) : (
        <Card className="divide-y divide-border">
          {filtered.map((tx) => (
            <div key={tx.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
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
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm truncate">{tx.title}</p>
                    <Badge tone="neutral">
                      {tx.transactionType === 'sale'
                        ? t.ledger.typeSale
                        : tx.transactionType === 'expense'
                        ? t.ledger.typeExpense
                        : tx.transactionType === 'stock_movement'
                        ? t.ledger.typeStock
                        : t.ledger.typePayment}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {tx.subtitle || new Date(tx.occurredAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="text-end shrink-0">
                {tx.amount > 0 && (
                  <p
                    className={`font-bold text-sm tabular-nums ${
                      tx.direction === 'in' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {tx.direction === 'in' ? '+' : '-'}
                    {formatMoney(tx.amount)}
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground">
                  {new Date(tx.occurredAt).toLocaleDateString()}
                </p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
