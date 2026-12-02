'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Eye, Pencil, Plus, Search, Users } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, EmptyState, Input, PageHeader } from '@/components/ui/primitives';
import { ColumnDef, DataTable, RowAction } from '@/components/tables/DataTable';
import { FormModal } from '@/components/modals/FormModal';
import { ViewModal } from '@/components/modals/ViewModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { repository } from '@/lib/data/repository';
import { Customer } from '@/lib/data/types';

export default function CustomersPage() {
  const { t, formatMoney, hasPermission, showToast } = useApp();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal states
  const [viewCustomer, setViewCustomer] = useState<Customer | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Customer | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formSaving, setFormSaving] = useState(false);

  const loadData = () => {
    setLoading(true);
    repository
      .listCustomers(false)
      .then((cList) => {
        setCustomers(cList);
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('modal') === 'new') {
            openCreateModal();
          } else if (params.get('view')) {
            const match = cList.find((c) => c.id === params.get('view'));
            if (match) setViewCustomer(match);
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
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [customers, search]);

  const openCreateModal = () => {
    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setFormAddress('');
    setFormNotes('');
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setFormSaving(true);
    try {
      await repository.createCustomer({
        name: formName.trim(),
        phone: formPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
        address: formAddress.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
      setCreateModalOpen(false);
      showToast('تمت إضافة العميل بنجاح', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const openEditModal = (c: Customer) => {
    setEditCustomer(c);
    setFormName(c.name);
    setFormPhone(c.phone || '');
    setFormEmail(c.email || '');
    setFormAddress(c.address || '');
    setFormNotes(c.notes || '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCustomer || !formName.trim()) return;
    setFormSaving(true);
    try {
      await repository.updateCustomer(editCustomer.id, {
        name: formName.trim(),
        phone: formPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
        address: formAddress.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
      setEditCustomer(null);
      showToast('تم تحديث بيانات العميل', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    try {
      await repository.archiveCustomer(archiveTarget.id);
      showToast('تمت أرشفة العميل', 'success');
      setArchiveTarget(null);
      if (viewCustomer?.id === archiveTarget.id) setViewCustomer(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const columns: ColumnDef<Customer>[] = [
    {
      key: 'name',
      header: t.customers.name,
      render: (c) => (
        <div>
          <p className="font-semibold text-foreground">{c.name}</p>
          {(c.phone || c.email) && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {[c.phone, c.email].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'purchases',
      header: t.customers.totalPurchases,
      render: (c) => (
        <span className="font-semibold tabular-nums text-foreground">
          {formatMoney(c.totalPurchases)}
        </span>
      ),
    },
    ...(hasPermission('customers.view_balance')
      ? [
          {
            key: 'balance',
            header: t.customers.outstandingBalance,
            render: (c: Customer) =>
              c.outstandingBalance > 0 ? (
                <span className="font-bold tabular-nums text-amber-400">
                  {formatMoney(c.outstandingBalance)}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground tabular-nums">0</span>
              ),
          },
        ]
      : []),
  ];

  const getRowActions = (c: Customer): RowAction[] => [
    {
      label: t.customers.detailsTitle,
      icon: Eye,
      onClick: () => setViewCustomer(c),
      tone: 'default',
    },
    ...(hasPermission('customers.update')
      ? [
          {
            label: t.common.edit,
            icon: Pencil,
            onClick: () => openEditModal(c),
            tone: 'default' as const,
          },
        ]
      : []),
    ...(hasPermission('customers.archive')
      ? [
          {
            label: t.customers.archiveCustomer,
            icon: Archive,
            onClick: () => setArchiveTarget(c),
            tone: 'danger' as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.customers.title}
        actions={
          hasPermission('customers.create') && (
            <Button onClick={openCreateModal}>
              <Plus className="w-4 h-4" />
              {t.customers.newCustomer}
            </Button>
          )
        }
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-foreground absolute top-3 start-3.5" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.common.search}
          className="ps-10"
        />
      </div>

      <DataTable
        data={filtered}
        keyExtractor={(c) => c.id}
        columns={columns}
        onRowClick={(c) => setViewCustomer(c)}
        actions={getRowActions}
        loading={loading}
        emptyState={
          <EmptyState
            icon={Users}
            title={t.customers.emptyTitle}
            subtitle={t.customers.emptySubtitle}
            action={
              hasPermission('customers.create') && (
                <Button onClick={openCreateModal}>{t.customers.newCustomer}</Button>
              )
            }
          />
        }
      />

      {/* 1. View Customer Details Modal */}
      {viewCustomer && (
        <ViewModal
          isOpen={Boolean(viewCustomer)}
          onClose={() => setViewCustomer(null)}
          title={viewCustomer.name}
          subtitle={viewCustomer.phone || viewCustomer.email || undefined}
          badge={
            viewCustomer.outstandingBalance > 0 ? (
              <Badge tone="warning">
                مستحق: {formatMoney(viewCustomer.outstandingBalance)}
              </Badge>
            ) : (
              <Badge tone="success">حساب خالص</Badge>
            )
          }
          actions={
            <>
              {hasPermission('customers.update') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const c = viewCustomer;
                    setViewCustomer(null);
                    openEditModal(c);
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t.common.edit}
                </Button>
              )}
              {hasPermission('customers.archive') && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const c = viewCustomer;
                    setArchiveTarget(c);
                  }}
                >
                  <Archive className="w-3.5 h-3.5" />
                  {t.customers.archiveCustomer}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-elevated text-xs">
              <div>
                <span className="text-muted-foreground">{t.customers.totalPurchases}:</span>
                <p className="font-bold text-base tabular-nums mt-0.5">
                  {formatMoney(viewCustomer.totalPurchases)}
                </p>
              </div>
              {hasPermission('customers.view_balance') && (
                <div>
                  <span className="text-muted-foreground">
                    {t.customers.outstandingBalance}:
                  </span>
                  <p
                    className={`font-bold text-base tabular-nums mt-0.5 ${
                      viewCustomer.outstandingBalance > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {formatMoney(viewCustomer.outstandingBalance)}
                  </p>
                </div>
              )}
              {viewCustomer.phone && (
                <div>
                  <span className="text-muted-foreground">{t.customers.phone}:</span>
                  <p className="font-medium mt-0.5 font-mono">{viewCustomer.phone}</p>
                </div>
              )}
              {viewCustomer.email && (
                <div>
                  <span className="text-muted-foreground">{t.customers.email}:</span>
                  <p className="font-medium mt-0.5 truncate">{viewCustomer.email}</p>
                </div>
              )}
            </div>

            {viewCustomer.address && (
              <div className="text-xs">
                <span className="font-medium text-muted-foreground">{t.customers.address}:</span>
                <p className="mt-0.5 text-foreground">{viewCustomer.address}</p>
              </div>
            )}

            {viewCustomer.notes && (
              <div className="text-xs">
                <span className="font-medium text-muted-foreground">{t.customers.notes}:</span>
                <p className="mt-0.5 text-foreground">{viewCustomer.notes}</p>
              </div>
            )}
          </div>
        </ViewModal>
      )}

      {/* 2. Create Customer Modal */}
      <FormModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={handleCreateSubmit}
        title={t.customers.newCustomer}
        submitLabel={t.common.save}
        saving={formSaving}
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.customers.name} *
            </label>
            <Input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="اسم العميل..."
              required
              autoFocus
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.customers.phone}
              </label>
              <Input
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="01xxxxxxxxx"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.customers.email}
              </label>
              <Input
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="client@example.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.customers.address}
            </label>
            <Input
              value={formAddress}
              onChange={(e) => setFormAddress(e.target.value)}
              placeholder="المدينة / المنطقة / الشارع..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.customers.notes}
            </label>
            <Input
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="ملاحظات اختيارية..."
            />
          </div>
        </div>
      </FormModal>

      {/* 3. Edit Customer Modal */}
      {editCustomer && (
        <FormModal
          isOpen={Boolean(editCustomer)}
          onClose={() => setEditCustomer(null)}
          onSubmit={handleEditSubmit}
          title={t.customers.editCustomer}
          submitLabel={t.common.save}
          saving={formSaving}
        >
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.customers.name} *
              </label>
              <Input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
                  {t.customers.phone}
                </label>
                <Input
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
                  {t.customers.email}
                </label>
                <Input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.customers.address}
              </label>
              <Input
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.customers.notes}
              </label>
              <Input
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
              />
            </div>
          </div>
        </FormModal>
      )}

      {/* 4. Archive Confirmation Modal */}
      {archiveTarget && (
        <ConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleArchive}
          title={t.customers.archiveCustomer}
          message={t.customers.archiveConfirm}
          confirmLabel={t.common.archive}
          tone="danger"
        />
      )}
    </div>
  );
}
