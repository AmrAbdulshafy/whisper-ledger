'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../providers/app-provider';
import { Input, Select } from '../ui/primitives';
import { FormModal } from './FormModal';
import { repository } from '@/lib/data/repository';
import { Expense } from '@/lib/data/types';
import { ExpenseCategory, PaymentMethod } from '@/lib/i18n';

export interface CreateExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (expense: Expense) => void;
  zIndex?: number;
}

export function CreateExpenseModal({
  isOpen,
  onClose,
  onCreated,
  zIndex,
}: CreateExpenseModalProps) {
  const { t, showToast } = useApp();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('utilities');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [account, setAccount] = useState('الخزنة');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAmount('');
      setCategory('utilities');
      setDescription('');
      setPaymentMethod('cash');
      setAccount('الخزنة');
      setNotes('');
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      showToast('يجب إدخال مبلغ صحيح أكبر من الصفر', 'error');
      return;
    }
    if (!description.trim()) {
      showToast('يرجى كتابة وصف أو بيان للمصروف', 'error');
      return;
    }

    setSaving(true);
    try {
      const created = await repository.createExpense({
        amount: num,
        category,
        description: description.trim(),
        paymentMethod,
        account,
        notes: notes.trim() || undefined,
      });

      showToast(t.common.save, 'success');
      onCreated?.(created);
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ المصروف', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={t.expenses.newExpense}
      description="تسجيل سند صرف أو مصروفات تشغيلية"
      saving={saving}
      submitLabel={t.common.save}
      maxWidth="md"
      zIndex={zIndex}
    >
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-foreground mb-1">المبلغ *</label>
          <Input
            type="number"
            min="0.1"
            step="0.5"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">{t.expenses.description}</label>
          <Input
            placeholder="مثال: فاتورة كهرباء، صيانة ماكينة، أدوات نظافة..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.expenses.category}</label>
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            >
              <option value="utilities">{t.expenses.categories.utilities}</option>
              <option value="rent">{t.expenses.categories.rent}</option>
              <option value="salaries">{t.expenses.categories.salaries}</option>
              <option value="purchases">{t.expenses.categories.purchases}</option>
              <option value="transportation">{t.expenses.categories.transportation}</option>
              <option value="marketing">{t.expenses.categories.marketing}</option>
              <option value="maintenance">{t.expenses.categories.maintenance}</option>
              <option value="food">{t.expenses.categories.food}</option>
              <option value="other">{t.expenses.categories.other}</option>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">{t.expenses.paymentMethod}</label>
            <Select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              <option value="cash">{t.paymentMethods.cash}</option>
              <option value="card">{t.paymentMethods.card}</option>
              <option value="wallet">{t.paymentMethods.wallet}</option>
              <option value="bank">{t.paymentMethods.bank}</option>
            </Select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">{t.expenses.account}</label>
          <Input
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            placeholder="الخزنة الرئيسية / البنك"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">ملاحظات</label>
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظات إضافية اختيارية..."
          />
        </div>
      </div>
    </FormModal>
  );
}
