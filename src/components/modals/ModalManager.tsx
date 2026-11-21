'use client';

import React from 'react';
import { useModal } from './ModalProvider';
import { ConfirmModal, ConfirmModalProps } from './ConfirmModal';
import { DrillDownModal, DrillDownModalProps } from './DrillDownModal';
import { ViewModal } from './ViewModal';
import { CreateSaleModal } from './CreateSaleModal';
import { CreateExpenseModal } from './CreateExpenseModal';
import { CreateProductModal } from './CreateProductModal';
import { CreateCustomerModal } from './CreateCustomerModal';
import { AdjustStockModal } from './AdjustStockModal';
import { Badge } from '../ui/primitives';
import { Check } from 'lucide-react';
import { ROLE_DEFINITIONS } from '@/lib/rbac/permissions';
import { Customer, Expense, InventoryMovement, LedgerTransaction, Product, Sale } from '@/lib/data/types';

export function ModalManager() {
  const { modalStack, closeModal } = useModal();

  if (modalStack.length === 0) return null;

  return (
    <>
      {modalStack.map((instance) => {
        const { id, type, props, zIndex } = instance;

        if (type === 'confirm') {
          const confirmProps = props as unknown as Omit<ConfirmModalProps, 'isOpen' | 'onClose' | 'zIndex'>;
          return (
            <ConfirmModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              {...confirmProps}
            />
          );
        }

        if (type === 'drilldown') {
          const drillProps = props as unknown as Omit<DrillDownModalProps, 'isOpen' | 'onClose' | 'zIndex'>;
          return (
            <DrillDownModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              {...drillProps}
            />
          );
        }

        if (type === 'create-sale') {
          return (
            <CreateSaleModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              onCreated={props.onCreated as ((saleId: string) => void) | undefined}
            />
          );
        }

        if (type === 'create-expense') {
          return (
            <CreateExpenseModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              onCreated={props.onCreated as ((expense: Expense) => void) | undefined}
            />
          );
        }

        if (type === 'create-product') {
          return (
            <CreateProductModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              onCreated={props.onCreated as ((product: Product) => void) | undefined}
            />
          );
        }

        if (type === 'create-customer') {
          return (
            <CreateCustomerModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              onCreated={props.onCreated as ((customer: Customer) => void) | undefined}
            />
          );
        }

        if (type === 'adjust-stock') {
          return (
            <AdjustStockModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              product={props.product as Product | null}
              onAdjusted={props.onAdjusted as (() => void) | undefined}
            />
          );
        }

        if (type === 'view-ledger') {
          const tx = props.tx as LedgerTransaction;
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title={tx.title}
              subtitle={new Date(tx.occurredAt).toLocaleString('ar-EG')}
              badge={
                <Badge
                  tone={
                    tx.direction === 'in'
                      ? 'success'
                      : tx.direction === 'out'
                      ? 'danger'
                      : 'neutral'
                  }
                >
                  {tx.direction === 'in'
                    ? 'وارد نقدي'
                    : tx.direction === 'out'
                    ? 'صادر نقدي'
                    : 'حركة غير نقدية'}
                </Badge>
              }
            >
              <div className="space-y-4 text-sm">
                <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-border">
                  <p className="text-xs text-muted-foreground">المبلغ</p>
                  <p className="text-xl font-bold tabular-nums">
                    {tx.amount > 0
                      ? tx.direction === 'in'
                        ? `+${tx.amount.toLocaleString()} ج.م`
                        : `-${tx.amount.toLocaleString()} ج.م`
                      : '—'}
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between py-1.5 border-b border-border/50 text-xs">
                    <span className="text-muted-foreground">نوع المعاملة</span>
                    <span className="font-medium font-mono">{tx.transactionType}</span>
                  </div>
                  {tx.paymentMethod && (
                    <div className="flex justify-between py-1.5 border-b border-border/50 text-xs">
                      <span className="text-muted-foreground">طريقة الدفع</span>
                      <span className="font-mono">{tx.paymentMethod}</span>
                    </div>
                  )}
                  {tx.referenceId && (
                    <div className="flex justify-between py-1.5 border-b border-border/50 text-xs">
                      <span className="text-muted-foreground">رقم المرجع</span>
                      <span className="font-medium font-mono">{tx.referenceId}</span>
                    </div>
                  )}
                  {tx.subtitle && (
                    <div className="flex justify-between py-1.5 border-b border-border/50 text-xs">
                      <span className="text-muted-foreground">بيان إضافي</span>
                      <span>{tx.subtitle}</span>
                    </div>
                  )}
                </div>
              </div>
            </ViewModal>
          );
        }

        if (type === 'view-movement') {
          const m = props.movement as InventoryMovement;
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title={`حركة مخزون: ${m.productName || 'منتج'}`}
              subtitle={new Date(m.createdAt).toLocaleString('ar-EG')}
              badge={
                <Badge
                  tone={
                    m.quantityChange > 0
                      ? 'success'
                      : m.quantityChange < 0
                      ? 'danger'
                      : 'warning'
                  }
                >
                  {m.movementType}
                </Badge>
              }
            >
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-surface-elevated/70 border border-border text-center">
                  <div>
                    <p className="text-xs text-muted-foreground">مقدار التغيير</p>
                    <p
                      className={`text-base font-bold tabular-nums ${
                        m.quantityChange > 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">الرصيد السابق</p>
                    <p className="text-base font-bold tabular-nums">{m.previousStock}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">الرصيد بعد</p>
                    <p className="text-base font-bold tabular-nums text-accent">{m.newStock}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between py-1.5 border-b border-border/50 text-xs">
                    <span className="text-muted-foreground">معرف الحركة</span>
                    <span className="font-mono text-muted-foreground">{m.id}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/50 text-xs">
                    <span className="text-muted-foreground">نوع الحركة</span>
                    <span className="font-mono">{m.movementType}</span>
                  </div>
                  {m.notes && (
                    <div className="p-3 rounded-lg bg-surface border border-border text-xs">
                      <p className="text-muted-foreground mb-1">السبب / الملاحظات:</p>
                      <p>{m.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </ViewModal>
          );
        }

        if (type === 'view-product') {
          const p = props.product as Product;
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title={p.name}
              subtitle={p.sku ? `SKU: ${p.sku}` : 'منتج مخزني'}
              badge={
                <Badge
                  tone={
                    p.currentStock <= p.minStockThreshold
                      ? p.currentStock <= 0
                        ? 'danger'
                        : 'warning'
                      : 'success'
                  }
                >
                  {p.currentStock} {p.unit}
                </Badge>
              }
            >
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-surface-elevated/70 border border-border text-center">
                  <div>
                    <p className="text-xs text-muted-foreground">سعر البيع</p>
                    <p className="text-base font-bold tabular-nums text-foreground">
                      {p.sellingPrice.toLocaleString()} ج.م
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">سعر التكلفة</p>
                    <p className="text-base font-bold tabular-nums text-muted-foreground">
                      {p.costPrice.toLocaleString()} ج.م
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">المخزون الحالي</p>
                    <p className="text-base font-bold tabular-nums text-accent">
                      {p.currentStock}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">حد التنبيه</p>
                    <p className="text-base font-bold tabular-nums text-amber-400">
                      {p.minStockThreshold}
                    </p>
                  </div>
                </div>
                {p.description && (
                  <div className="p-3 rounded-lg bg-surface border border-border text-xs">
                    <p className="text-muted-foreground mb-1">الوصف:</p>
                    <p>{p.description}</p>
                  </div>
                )}
              </div>
            </ViewModal>
          );
        }

        if (type === 'view-sale') {
          const s = props.sale as Sale;
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title={`فاتورة مبيعات`}
              subtitle={new Date(s.saleDate).toLocaleString('ar-EG')}
              badge={
                <Badge
                  tone={
                    s.status === 'voided'
                      ? 'danger'
                      : s.remainingBalance === 0
                      ? 'success'
                      : 'warning'
                  }
                >
                  {s.status === 'voided'
                    ? 'ملغاة'
                    : s.remainingBalance === 0
                    ? 'مسددة بالكامل'
                    : 'دفع جزئي / آجل'}
                </Badge>
              }
            >
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-elevated/70 border border-border">
                  <div>
                    <p className="text-xs text-muted-foreground">العميل</p>
                    <p className="font-bold">{s.customerName || 'عميل نقدي'}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-xs text-muted-foreground">طريقة الدفع</p>
                    <p className="font-medium font-mono">{s.paymentMethod}</p>
                  </div>
                </div>
                <div className="divide-y divide-border border rounded-xl overflow-hidden">
                  <div className="p-2.5 bg-surface text-xs font-semibold grid grid-cols-4 text-muted-foreground">
                    <span className="col-span-2">الصنف</span>
                    <span className="text-center">الكمية</span>
                    <span className="text-end">الإجمالي</span>
                  </div>
                  {s.items.map((it, idx) => (
                    <div key={idx} className="p-2.5 grid grid-cols-4 items-center text-xs">
                      <span className="col-span-2 font-medium truncate">{it.productName}</span>
                      <span className="text-center tabular-nums">
                        {it.quantity} × {it.unitPrice}
                      </span>
                      <span className="text-end font-bold tabular-nums">
                        {it.lineTotal.toLocaleString()} ج.م
                      </span>
                    </div>
                  ))}
                </div>
                <div className="p-3.5 rounded-xl bg-surface-elevated/70 border border-border space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">الإجمالي قبل الخصم:</span>
                    <span className="font-semibold tabular-nums">
                      {(s.subtotal || s.total + (s.discount || 0)).toLocaleString()} ج.م
                    </span>
                  </div>
                  {s.discount > 0 && (
                    <div className="flex justify-between text-red-400">
                      <span>الخصم:</span>
                      <span className="font-semibold tabular-nums">
                        -{s.discount.toLocaleString()} ج.م
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold border-t border-border/80 pt-1.5">
                    <span>الصافي:</span>
                    <span className="text-accent tabular-nums">
                      {s.total.toLocaleString()} ج.م
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-400">
                    <span>المدفوع:</span>
                    <span className="font-semibold tabular-nums">
                      {s.amountPaid.toLocaleString()} ج.م
                    </span>
                  </div>
                  {s.remainingBalance > 0 && (
                    <div className="flex justify-between text-amber-400 font-semibold">
                      <span>المتبقي:</span>
                      <span className="tabular-nums">
                        {s.remainingBalance.toLocaleString()} ج.م
                      </span>
                    </div>
                  )}
                </div>
                {s.status === 'voided' && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
                    <p className="font-bold">تم إلغاء هذه الفاتورة</p>
                    {s.voidReason && <p className="mt-1">سبب الإلغاء: {s.voidReason}</p>}
                    {s.voidedAt && (
                      <p className="text-[11px] text-muted-foreground">
                        تاريخ الإلغاء: {new Date(s.voidedAt).toLocaleString('ar-EG')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </ViewModal>
          );
        }

        if (type === 'view-expense') {
          const e = props.expense as Expense;
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title={e.description || 'مصروف'}
              subtitle={new Date(e.expenseDate).toLocaleString('ar-EG')}
              badge={
                <Badge tone={e.status === 'voided' ? 'danger' : 'neutral'}>
                  {e.status === 'voided' ? 'ملغى' : e.category}
                </Badge>
              }
            >
              <div className="space-y-4 text-sm">
                <div className="p-4 rounded-xl bg-surface-elevated/70 border border-border text-center">
                  <p className="text-xs text-muted-foreground mb-1">قيمة المصروف</p>
                  <p className="text-2xl font-bold text-red-400 tabular-nums">
                    {e.amount.toLocaleString()} ج.م
                  </p>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-border/50">
                    <span className="text-muted-foreground">التصنيف</span>
                    <span className="font-semibold">{e.category}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/50">
                    <span className="text-muted-foreground">طريقة الدفع</span>
                    <span className="font-mono">{e.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-border/50">
                    <span className="text-muted-foreground">الحساب</span>
                    <span>{e.account || 'الخزنة'}</span>
                  </div>
                  {e.notes && (
                    <div className="p-3 rounded-lg bg-surface border border-border">
                      <p className="text-muted-foreground mb-1">ملاحظات:</p>
                      <p>{e.notes}</p>
                    </div>
                  )}
                  {e.status === 'voided' && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300">
                      <p className="font-bold">تم إلغاء هذا المصروف</p>
                      {e.voidReason && <p className="mt-1">السبب: {e.voidReason}</p>}
                    </div>
                  )}
                </div>
              </div>
            </ViewModal>
          );
        }

        if (type === 'view-customer') {
          const c = props.customer as Customer;
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title={c.name}
              subtitle={c.phone || c.email || 'عميل'}
              badge={
                <Badge tone={c.outstandingBalance > 0 ? 'warning' : 'success'}>
                  {c.outstandingBalance > 0
                    ? `مديونية: ${c.outstandingBalance.toLocaleString()} ج.م`
                    : 'لا توجد مديونية'}
                </Badge>
              }
            >
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-elevated/70 border border-border text-center">
                  <div>
                    <p className="text-xs text-muted-foreground">إجمالي المشتريات</p>
                    <p className="text-base font-bold tabular-nums">
                      {(c.totalPurchases || 0).toLocaleString()} ج.م
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">الرصيد المستحق</p>
                    <p className="text-base font-bold tabular-nums text-amber-400">
                      {(c.outstandingBalance || 0).toLocaleString()} ج.م
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-xs">
                  {c.phone && (
                    <div className="flex justify-between py-1.5 border-b border-border/50">
                      <span className="text-muted-foreground">الهاتف</span>
                      <span className="font-mono">{c.phone}</span>
                    </div>
                  )}
                  {c.email && (
                    <div className="flex justify-between py-1.5 border-b border-border/50">
                      <span className="text-muted-foreground">البريد الإلكتروني</span>
                      <span>{c.email}</span>
                    </div>
                  )}
                  {c.address && (
                    <div className="flex justify-between py-1.5 border-b border-border/50">
                      <span className="text-muted-foreground">العنوان</span>
                      <span>{c.address}</span>
                    </div>
                  )}
                  {c.notes && (
                    <div className="p-3 rounded-lg bg-surface border border-border">
                      <p className="text-muted-foreground mb-1">ملاحظات:</p>
                      <p>{c.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </ViewModal>
          );
        }

        if (type === 'roles-matrix') {
          return (
            <ViewModal
              key={id}
              isOpen={true}
              onClose={() => closeModal(id)}
              zIndex={zIndex}
              title="مصفوفة الصلاحيات التفصيلية"
              subtitle="صلاحيات الأدوار الوظيفية في نظام Whisper Ledger"
              maxWidth="2xl"
            >
              <div className="space-y-4">
                <div className="grid gap-3">
                  {Object.entries(ROLE_DEFINITIONS).map(([rKey, def]) => (
                    <div
                      key={rKey}
                      className="p-3.5 rounded-2xl bg-surface-elevated/70 border border-border/80 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-foreground">{def.nameAr}</span>
                          <span className="font-mono text-muted-foreground text-[11px]">
                            ({def.name})
                          </span>
                        </div>
                        <Badge tone={rKey === 'owner' ? 'accent' : 'neutral'}>
                          {def.permissions.length} صلاحية
                        </Badge>
                      </div>
                      <p className="text-muted-foreground text-[11px]">{def.descriptionAr}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {def.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="px-2 py-0.5 rounded-md bg-surface border border-border font-mono text-[10px] text-foreground/80 flex items-center gap-1"
                          >
                            <Check className="w-2.5 h-2.5 text-accent" />
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </ViewModal>
          );
        }

        return null;
      })}
    </>
  );
}
