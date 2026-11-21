'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Receipt } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, EmptyState, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Expense } from '@/lib/data/types';

export default function ExpensesPage() {
  const { t, formatMoney } = useApp();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    repository
      .listExpenses()
      .then(setExpenses)
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (categoryFilter === 'all') return expenses;
    return expenses.filter((e) => e.category === categoryFilter);
  }, [expenses, categoryFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.expenses.title}
        actions={
          <Link href="/expenses/new">
            <Button>
              <Plus className="w-4 h-4" />
              {t.expenses.newExpense}
            </Button>
          </Link>
        }
      />

      <div className="max-w-xs">
        <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">{t.common.all}</option>
          {Object.entries(t.expenses.categories).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">{t.common.loading}</Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={t.expenses.emptyTitle}
          subtitle={t.expenses.emptySubtitle}
          action={
            <Link href="/expenses/new">
              <Button>{t.expenses.newExpense}</Button>
            </Link>
          }
        />
      ) : (
        <Card className="divide-y divide-border">
          {filtered.map((exp) => (
            <div key={exp.id} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm">{exp.description}</span>
                  <Badge tone="neutral">{t.expenses.categories[exp.category]}</Badge>
                  {exp.source === 'voice' && <Badge tone="accent">{t.common.sourceVoice}</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {new Date(exp.expenseDate).toLocaleString()} · {t.paymentMethods[exp.paymentMethod]}
                </p>
              </div>
              <p className="font-bold text-sm text-red-400 tabular-nums shrink-0">
                -{formatMoney(exp.amount)}
              </p>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
