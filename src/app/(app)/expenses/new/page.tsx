'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { ExpenseCategory, PaymentMethod } from '@/lib/i18n';

export default function NewExpensePage() {
  const router = useRouter();
  const { t, showToast } = useApp();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('utilities');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [account, setAccount] = useState('الخزنة');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      showToast('Amount must be greater than zero', 'error');
      return;
    }
    setSaving(true);
    try {
      await repository.createExpense({
        amount: numeric,
        category,
        description,
        paymentMethod,
        account,
        notes: notes || undefined,
      });
      showToast(t.common.save, 'success');
      router.push('/expenses');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <PageHeader
        title={t.expenses.newExpense}
        actions={
          <Link href="/expenses">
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
            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.common.amount} *
              </label>
              <Input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.expenses.category}
              </label>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              >
                {Object.entries(t.expenses.categories).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">
                {t.expenses.description} *
              </label>
              <Input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.expenses.paymentMethod}
              </label>
              <Select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {Object.entries(t.paymentMethods).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.expenses.account}
              </label>
              <Input value={account} onChange={(e) => setAccount(e.target.value)} />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-muted-foreground mb-1">{t.common.notes}</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Link href="/expenses">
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
