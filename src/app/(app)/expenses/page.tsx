'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Eye, Pencil, Plus, Receipt } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, EmptyState, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ColumnDef, DataTable, RowAction } from '@/components/tables/DataTable';
import { FormModal } from '@/components/modals/FormModal';
import { ViewModal } from '@/components/modals/ViewModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { repository } from '@/lib/data/repository';
import { ExpenseCategory, PaymentMethod } from '@/lib/i18n';
import { Expense } from '@/lib/data/types';

export default function ExpensesPage() {
  const { t, formatMoney, hasPermission, showToast } = useApp();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  // Modal states
  const [viewExpense, setViewExpense] = useState<Expense | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editExpense, setEditExpense] = useState<Expense | null>(null);
  const [voidTarget, setVoidTarget] = useState<Expense | null>(null);

  // Form states
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [account, setAccount] = useState('cash_drawer');
  const [notes, setNotes] = useState('');
  const [formSaving, setFormSaving] = useState(false);

  const loadData = () => {
    setLoading(true);
    repository
      .listExpenses()
      .then((eList) => {
        setExpenses(eList);
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('modal') === 'new') {
            openCreateModal();
          } else if (params.get('view')) {
            const match = eList.find((e) => e.id === params.get('view'));
            if (match) setViewExpense(match);
          }
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    const onUpdate = () => loadData();
    window.addEventListener('wl-data-updated', onUpdate);
    return () => window.removeEventListener('wl-data-updated', onUpdate);
  }, []);

  const filtered = useMemo(() => {
    if (categoryFilter === 'all') return expenses;
    return expenses.filter((e) => e.category === categoryFilter);
  }, [expenses, categoryFilter]);

  const openCreateModal = () => {
    setAmountStr('');
    setCategory('other');
    setDescription('');
    setPaymentMethod('cash');
    setAccount('cash_drawer');
    setNotes('');
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountStr);
    if (!amount || amount <= 0 || !description.trim()) return;

    setFormSaving(true);
    try {
      await repository.createExpense({
        amount,
        category,
        description: description.trim(),
        paymentMethod,
        account,
        notes: notes.trim() || undefined,
        source: 'manual',
      });
      setCreateModalOpen(false);
      showToast('تم حفظ المصروف بنجاح', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const openEditModal = (exp: Expense) => {
    setEditExpense(exp);
    setAmountStr(String(exp.amount));
    setCategory(exp.category);
    setDescription(exp.description);
    setPaymentMethod(exp.paymentMethod);
    setAccount(exp.account);
    setNotes(exp.notes || '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExpense) return;
    const amount = Number(amountStr);
    if (!amount || amount <= 0 || !description.trim()) return;

    setFormSaving(true);
    try {
      await repository.updateExpense(editExpense.id, {
        amount,
        category,
        description: description.trim(),
        paymentMethod,
        account,
        notes: notes.trim() || undefined,
      });
      setEditExpense(null);
      showToast('تم تحديث المصروف', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const handleVoidExpense = async (reason?: string) => {
    if (!voidTarget || !reason) return;
    try {
      await repository.voidExpense(voidTarget.id, reason);
      showToast('تم إلغاء المصروف وتسجيل استرداده في السجل', 'success');
      setVoidTarget(null);
      if (viewExpense?.id === voidTarget.id) setViewExpense(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const columns: ColumnDef<Expense>[] = [
    {
      key: 'description',
      header: t.expenses.description,
      render: (e) => (
        <div>
          <div className="font-semibold text-foreground flex items-center gap-2">
            <span>{e.description}</span>
            {e.source === 'voice' && <Badge tone="accent">{t.common.sourceVoice}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {new Date(e.expenseDate).toLocaleDateString()} · {t.paymentMethods[e.paymentMethod]}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: t.expenses.category,
      render: (e) => <Badge tone="neutral">{t.expenses.categories[e.category]}</Badge>,
    },
    {
      key: 'amount',
      header: t.common.total,
      render: (e) => (
        <span className="font-bold tabular-nums text-red-400">-{formatMoney(e.amount)}</span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (e) =>
        e.status === 'voided' ? (
          <Badge tone="danger">{t.expenses.voidedBadge}</Badge>
        ) : (
          <Badge tone="success">نشط</Badge>
        ),
    },
  ];

  const getRowActions = (e: Expense): RowAction[] => [
    {
      label: t.common.edit,
      icon: Eye,
      onClick: () => setViewExpense(e),
      tone: 'default',
    },
    ...(hasPermission('expenses.update') && e.status !== 'voided'
      ? [
          {
            label: t.common.edit,
            icon: Pencil,
            onClick: () => openEditModal(e),
            tone: 'default' as const,
          },
        ]
      : []),
    ...(hasPermission('expenses.void') && e.status !== 'voided'
      ? [
          {
            label: t.expenses.voidExpense,
            icon: Ban,
            onClick: () => setVoidTarget(e),
            tone: 'danger' as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.expenses.title}
        actions={
          hasPermission('expenses.create') && (
            <Button onClick={openCreateModal}>
              <Plus className="w-4 h-4" />
              {t.expenses.newExpense}
            </Button>
          )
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

      <DataTable
        data={filtered}
        keyExtractor={(e) => e.id}
        columns={columns}
        onRowClick={(e) => setViewExpense(e)}
        actions={getRowActions}
        loading={loading}
        emptyState={
          <EmptyState
            icon={Receipt}
            title={t.expenses.emptyTitle}
            subtitle={t.expenses.emptySubtitle}
            action={
              hasPermission('expenses.create') && (
                <Button onClick={openCreateModal}>{t.expenses.newExpense}</Button>
              )
            }
          />
        }
      />

      {/* 1. View Expense Details Modal */}
      {viewExpense && (
        <ViewModal
          isOpen={Boolean(viewExpense)}
          onClose={() => setViewExpense(null)}
          title={viewExpense.description}
          subtitle={new Date(viewExpense.expenseDate).toLocaleString()}
          badge={
            viewExpense.status === 'voided' ? (
              <Badge tone="danger">{t.expenses.voidedBadge}</Badge>
            ) : (
              <Badge tone="neutral">{t.expenses.categories[viewExpense.category]}</Badge>
            )
          }
          actions={
            <>
              {hasPermission('expenses.update') && viewExpense.status !== 'voided' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const e = viewExpense;
                    setViewExpense(null);
                    openEditModal(e);
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t.common.edit}
                </Button>
              )}
              {hasPermission('expenses.void') && viewExpense.status !== 'voided' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const e = viewExpense;
                    setViewExpense(null);
                    setVoidTarget(e);
                  }}
                >
                  <Ban className="w-3.5 h-3.5" />
                  {t.expenses.voidExpense}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-4">
            {viewExpense.status === 'voided' && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 space-y-1">
                <p className="font-semibold">⚠️ تم إلغاء هذا المصروف</p>
                {viewExpense.voidReason && <p>السبب: {viewExpense.voidReason}</p>}
                {viewExpense.voidedAt && (
                  <p className="text-[11px] opacity-80">
                    تاريخ الإلغاء: {new Date(viewExpense.voidedAt).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-elevated text-xs">
              <div>
                <span className="text-muted-foreground">{t.expenses.category}:</span>
                <p className="font-semibold text-sm mt-0.5">
                  {t.expenses.categories[viewExpense.category]}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t.expenses.paymentMethod}:</span>
                <p className="font-semibold text-sm mt-0.5">
                  {t.paymentMethods[viewExpense.paymentMethod]}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">المبلغ:</span>
                <p className="font-bold text-base text-red-400 tabular-nums mt-0.5">
                  -{formatMoney(viewExpense.amount)}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t.expenses.account}:</span>
                <p className="font-semibold text-sm mt-0.5">{viewExpense.account}</p>
              </div>
            </div>

            {viewExpense.notes && (
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">ملاحظات:</span> {viewExpense.notes}
              </p>
            )}
          </div>
        </ViewModal>
      )}

      {/* 2. Create Expense Modal */}
      <FormModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={handleCreateSubmit}
        title={t.expenses.newExpense}
        submitLabel={t.common.save}
        saving={formSaving}
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.expenses.description} *
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="مثال: فاتورة كهرباء المحل، مصاريف شحن..."
              required
              autoFocus
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">المبلغ *</label>
              <Input
                type="number"
                min="0.01"
                step="any"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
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
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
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
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.expenses.account}
              </label>
              <Input
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="الخزنة / الحساب البنكي"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">ملاحظات</label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات اختيارية..."
            />
          </div>
        </div>
      </FormModal>

      {/* 3. Edit Expense Modal */}
      {editExpense && (
        <FormModal
          isOpen={Boolean(editExpense)}
          onClose={() => setEditExpense(null)}
          onSubmit={handleEditSubmit}
          title="تعديل المصروف"
          submitLabel={t.common.save}
          saving={formSaving}
        >
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.expenses.description} *
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">المبلغ *</label>
                <Input
                  type="number"
                  min="0.01"
                  step="any"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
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
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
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
                <label className="block text-xs font-medium mb-1 text-foreground">
                  {t.expenses.account}
                </label>
                <Input
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">ملاحظات</label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </FormModal>
      )}

      {/* 4. Void Expense Confirmation Modal */}
      {voidTarget && (
        <ConfirmModal
          isOpen={Boolean(voidTarget)}
          onClose={() => setVoidTarget(null)}
          onConfirm={handleVoidExpense}
          title={t.expenses.voidExpense}
          message={t.expenses.voidConfirm}
          confirmLabel={t.expenses.voidExpense}
          tone="danger"
          requireReason
          reasonPlaceholder={t.expenses.voidReasonPrompt}
        />
      )}
    </div>
  );
}
