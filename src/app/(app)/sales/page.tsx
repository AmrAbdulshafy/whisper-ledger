'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Ban, Eye, Mic, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, EmptyState, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ColumnDef, DataTable, RowAction } from '@/components/tables/DataTable';
import { FormModal } from '@/components/modals/FormModal';
import { ViewModal } from '@/components/modals/ViewModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { repository } from '@/lib/data/repository';
import { calculateSale } from '@/lib/finance/calculations';
import { PaymentMethod } from '@/lib/i18n';
import { Product, Sale } from '@/lib/data/types';

export default function SalesPage() {
  const { t, formatMoney, hasPermission, showToast } = useApp();
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [viewSale, setViewSale] = useState<Sale | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);

  // New Sale Form state
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [discountStr, setDiscountStr] = useState('0');
  const [paidStr, setPaidStr] = useState('');
  const [items, setItems] = useState<
    Array<{
      productId: string | null;
      productName: string;
      quantity: number;
      unitPrice: number;
    }>
  >([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [formSaving, setFormSaving] = useState(false);

  const loadData = () => {
    setLoading(true);
    Promise.all([repository.listSales(), repository.listProducts()])
      .then(([sList, pList]) => {
        setSales(sList);
        setProducts(pList);
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('modal') === 'new') {
            openCreateModal();
          } else if (params.get('view')) {
            const match = sList.find((s) => s.id === params.get('view'));
            if (match) setViewSale(match);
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

  const openCreateModal = () => {
    setCustomerName('');
    setPaymentMethod('cash');
    setNotes('');
    setDiscountStr('0');
    setPaidStr('');
    setItems([]);
    setSelectedProductId('');
    setCreateModalOpen(true);
  };

  const handleAddProduct = () => {
    if (!selectedProductId) return;
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) return;
    setItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        quantity: 1,
        unitPrice: prod.sellingPrice,
      },
    ]);
    setSelectedProductId('');
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Live financial calculation
  const financialTotals = useMemo(() => {
    try {
      const rawSubtotal = items.reduce((acc, it) => acc + it.quantity * it.unitPrice, 0);
      const discount = Number(discountStr) || 0;
      const netTotal = Math.max(0, rawSubtotal - discount);
      const paid = paidStr === '' ? netTotal : Number(paidStr) || 0;

      return calculateSale({
        items: items.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          availableStock: null,
          allowNegativeStock: true,
        })),
        discount,
        amountPaid: paid,
      });
    } catch {
      return {
        subtotal: 0,
        discount: 0,
        total: 0,
        amountPaid: 0,
        remainingBalance: 0,
      };
    }
  }, [items, discountStr, paidStr]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast('يجب إضافة صنف واحد على الأقل', 'error');
      return;
    }

    setFormSaving(true);
    try {
      const discount = Number(discountStr) || 0;
      const paid = paidStr === '' ? financialTotals.total : Number(paidStr) || 0;

      await repository.createSale({
        items,
        discount,
        amountPaid: paid,
        paymentMethod,
        customerName: customerName.trim() || undefined,
        notes: notes.trim() || undefined,
        source: 'manual',
      });
      setCreateModalOpen(false);
      showToast('تم حفظ الفاتورة بنجاح', 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const handleVoidSale = async (reason?: string) => {
    if (!voidTarget || !reason) return;
    try {
      await repository.voidSale(voidTarget.id, reason);
      showToast('تم إلغاء الفاتورة وتسوية المخزون والسجل', 'success');
      setVoidTarget(null);
      if (viewSale?.id === voidTarget.id) setViewSale(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const columns: ColumnDef<Sale>[] = [
    {
      key: 'customer',
      header: t.sales.customerName,
      render: (s) => (
        <div>
          <div className="font-semibold text-foreground flex items-center gap-2">
            <span>
              {s.customerName || s.items.map((i) => i.productName).join('، ') || t.sales.saleDetails}
            </span>
            {s.source === 'voice' && <Badge tone="accent">{t.common.sourceVoice}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {new Date(s.saleDate).toLocaleDateString()} · {t.paymentMethods[s.paymentMethod]}
          </p>
        </div>
      ),
    },
    {
      key: 'total',
      header: t.voice.totalLabel,
      render: (s) => <span className="font-bold tabular-nums">{formatMoney(s.total)}</span>,
    },
    {
      key: 'paid',
      header: t.voice.paidLabel,
      render: (s) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatMoney(s.amountPaid)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: t.sales.remainingBalance,
      render: (s) => (
        <span
          className={`text-xs tabular-nums ${
            s.remainingBalance > 0 ? 'text-amber-400 font-semibold' : 'text-muted-foreground'
          }`}
        >
          {formatMoney(s.remainingBalance)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (s) => {
        if (s.status === 'voided') {
          return <Badge tone="danger">{t.sales.voidedBadge}</Badge>;
        }
        const statusTone =
          s.remainingBalance === 0 ? 'success' : s.amountPaid > 0 ? 'warning' : 'danger';
        const statusText =
          s.remainingBalance === 0
            ? t.sales.paidStatus
            : s.amountPaid > 0
            ? t.sales.partialStatus
            : t.sales.unpaidStatus;
        return <Badge tone={statusTone}>{statusText}</Badge>;
      },
    },
  ];

  const getRowActions = (s: Sale): RowAction[] => [
    {
      label: t.sales.saleDetails,
      icon: Eye,
      onClick: () => setViewSale(s),
      tone: 'default',
    },
    ...(hasPermission('sales.void') && s.status !== 'voided'
      ? [
          {
            label: t.sales.voidSale,
            icon: Ban,
            onClick: () => setVoidTarget(s),
            tone: 'danger' as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.sales.title}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/voice">
              <Button variant="secondary" size="sm">
                <Mic className="w-4 h-4" />
                {t.common.sourceVoice}
              </Button>
            </Link>
            {hasPermission('sales.create') && (
              <Button onClick={openCreateModal}>
                <Plus className="w-4 h-4" />
                {t.sales.newSale}
              </Button>
            )}
          </div>
        }
      />

      <DataTable
        data={sales}
        keyExtractor={(s) => s.id}
        columns={columns}
        onRowClick={(s) => setViewSale(s)}
        actions={getRowActions}
        loading={loading}
        emptyState={
          <EmptyState
            icon={ShoppingBag}
            title={t.sales.emptyTitle}
            subtitle={t.sales.emptySubtitle}
            action={
              hasPermission('sales.create') && (
                <Button onClick={openCreateModal}>{t.sales.newSale}</Button>
              )
            }
          />
        }
      />

      {/* 1. View Sale Details Modal */}
      {viewSale && (
        <ViewModal
          isOpen={Boolean(viewSale)}
          onClose={() => setViewSale(null)}
          title={`فاتورة بيع #${viewSale.id.slice(0, 8)}`}
          subtitle={new Date(viewSale.saleDate).toLocaleString()}
          badge={
            viewSale.status === 'voided' ? (
              <Badge tone="danger">{t.sales.voidedBadge}</Badge>
            ) : (
              <Badge tone={viewSale.remainingBalance === 0 ? 'success' : 'warning'}>
                {viewSale.remainingBalance === 0 ? t.sales.paidStatus : t.sales.partialStatus}
              </Badge>
            )
          }
          actions={
            hasPermission('sales.void') &&
            viewSale.status !== 'voided' && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  const s = viewSale;
                  setViewSale(null);
                  setVoidTarget(s);
                }}
              >
                <Ban className="w-3.5 h-3.5" />
                {t.sales.voidSale}
              </Button>
            )
          }
        >
          <div className="space-y-4">
            {viewSale.status === 'voided' && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 space-y-1">
                <p className="font-semibold">⚠️ تم إلغاء هذه الفاتورة</p>
                {viewSale.voidReason && <p>السبب: {viewSale.voidReason}</p>}
                {viewSale.voidedAt && (
                  <p className="text-[11px] opacity-80">
                    تاريخ الإلغاء: {new Date(viewSale.voidedAt).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-elevated text-xs">
              <div>
                <span className="text-muted-foreground">{t.sales.customerName}:</span>
                <p className="font-semibold text-sm mt-0.5">
                  {viewSale.customerName || 'عميل نقدي'}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">{t.sales.paymentMethod}:</span>
                <p className="font-semibold text-sm mt-0.5">
                  {t.paymentMethods[viewSale.paymentMethod]}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground">الأصناف المباعة</h4>
              <div className="divide-y divide-border border border-border rounded-2xl overflow-hidden">
                {viewSale.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 flex items-center justify-between text-xs bg-surface-elevated/40"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{item.productName}</p>
                      <p className="text-muted-foreground">
                        {item.quantity} × {formatMoney(item.unitPrice)}
                      </p>
                    </div>
                    <p className="font-bold tabular-nums">{formatMoney(item.lineTotal)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-surface-elevated space-y-1.5 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>المجموع الجزئي:</span>
                <span className="tabular-nums">{formatMoney(viewSale.subtotal)}</span>
              </div>
              {viewSale.discount > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>الخصم:</span>
                  <span className="tabular-nums">-{formatMoney(viewSale.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-foreground pt-1 border-t border-border">
                <span>الإجمالي النهائي:</span>
                <span className="tabular-nums">{formatMoney(viewSale.total)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground pt-1">
                <span>المدفوع:</span>
                <span className="tabular-nums text-emerald-400">
                  {formatMoney(viewSale.amountPaid)}
                </span>
              </div>
              {viewSale.remainingBalance > 0 && (
                <div className="flex justify-between text-amber-400 font-semibold">
                  <span>المتبقي:</span>
                  <span className="tabular-nums">{formatMoney(viewSale.remainingBalance)}</span>
                </div>
              )}
            </div>

            {viewSale.notes && (
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">ملاحظات:</span> {viewSale.notes}
              </p>
            )}
          </div>
        </ViewModal>
      )}

      {/* 2. Create Sale Modal */}
      <FormModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={handleCreateSubmit}
        title={t.sales.newSale}
        submitLabel={t.sales.confirmSale}
        saving={formSaving}
        disabled={items.length === 0}
      >
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.sales.customerName}
              </label>
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="اسم العميل..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.sales.paymentMethod}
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
          </div>

          <div className="space-y-2 pt-2 border-t border-border">
            <label className="block text-xs font-medium text-foreground">
              {t.sales.selectProduct}
            </label>
            <div className="flex gap-2">
              <Select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="flex-1"
              >
                <option value="">-- اختر صنفاً لإضافته --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatMoney(p.sellingPrice)}) - مخزون: {p.currentStock}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddProduct}
                disabled={!selectedProductId}
              >
                {t.sales.addItem}
              </Button>
            </div>
          </div>

          {items.length > 0 && (
            <div className="space-y-2">
              <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
                {items.map((it, idx) => (
                  <div
                    key={idx}
                    className="p-3 flex items-center justify-between gap-3 text-xs bg-surface-elevated/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground truncate">{it.productName}</p>
                      <p className="text-muted-foreground">{formatMoney(it.unitPrice)} للوحدة</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="0.001"
                        step="any"
                        value={it.quantity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setItems((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, quantity: val } : item))
                          );
                        }}
                        className="w-16 h-8 text-center px-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="p-1.5 text-muted-foreground hover:text-red-400 rounded-lg hover:bg-surface-elevated"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-border">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">الخصم</label>
              <Input
                type="number"
                min="0"
                step="any"
                value={discountStr}
                onChange={(e) => setDiscountStr(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                المبلغ المدفوع (اتركه فارغاً للدفع الكامل)
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                value={paidStr}
                placeholder={String(financialTotals.total)}
                onChange={(e) => setPaidStr(e.target.value)}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-elevated space-y-1 text-xs">
            <div className="flex justify-between font-bold text-sm text-foreground">
              <span>الإجمالي المستحق:</span>
              <span className="tabular-nums">{formatMoney(financialTotals.total)}</span>
            </div>
            {financialTotals.remainingBalance > 0 && (
              <div className="flex justify-between text-amber-400 font-semibold">
                <span>المتبقي آجل:</span>
                <span className="tabular-nums">
                  {formatMoney(financialTotals.remainingBalance)}
                </span>
              </div>
            )}
          </div>
        </div>
      </FormModal>

      {/* 3. Void Sale Confirmation Modal */}
      {voidTarget && (
        <ConfirmModal
          isOpen={Boolean(voidTarget)}
          onClose={() => setVoidTarget(null)}
          onConfirm={handleVoidSale}
          title={t.sales.voidSale}
          message={t.sales.voidConfirm}
          confirmLabel={t.sales.voidSale}
          tone="danger"
          requireReason
          reasonPlaceholder={t.sales.voidReasonPrompt}
        />
      )}
    </div>
  );
}
