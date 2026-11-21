'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import { Customer, Expense, InventoryMovement, LedgerTransaction, Product, Sale } from '@/lib/data/types';

export type ModalType =
  | 'view-product'
  | 'create-product'
  | 'edit-product'
  | 'adjust-stock'
  | 'view-sale'
  | 'create-sale'
  | 'void-sale'
  | 'view-expense'
  | 'create-expense'
  | 'edit-expense'
  | 'void-expense'
  | 'view-customer'
  | 'create-customer'
  | 'edit-customer'
  | 'view-movement'
  | 'view-ledger'
  | 'drilldown'
  | 'roles-matrix'
  | 'export'
  | 'confirm';

export interface ModalInstance {
  id: string;
  type: ModalType;
  props: Record<string, unknown>;
  zIndex: number;
}

interface ModalContextValue {
  openModal: (type: ModalType, props?: Record<string, unknown>) => string;
  closeModal: (id?: string) => void;
  closeAllModals: () => void;
  modalStack: ModalInstance[];

  // Helper shortcuts
  openCreateSale: (onCreated?: (saleId: string) => void) => string;
  openViewSale: (sale: Sale, onVoided?: () => void) => string;
  openCreateExpense: (onCreated?: (expense: Expense) => void) => string;
  openViewExpense: (expense: Expense, onUpdated?: () => void) => string;
  openCreateProduct: (onCreated?: (product: Product) => void) => string;
  openViewProduct: (product: Product, onUpdated?: () => void) => string;
  openAdjustStock: (product: Product, onAdjusted?: () => void) => string;
  openCreateCustomer: (onCreated?: (customer: Customer) => void) => string;
  openViewCustomer: (customer: Customer, onUpdated?: () => void) => string;
  openViewTransaction: (tx: LedgerTransaction) => string;
  openViewMovement: (movement: InventoryMovement) => string;
  openDrilldown: (options: {
    title: string;
    subtitle?: string;
    items: Array<{ title: string; subtitle?: string; amount?: number; badge?: string; onClick?: () => void }>;
  }) => string;
  openConfirm: (options: {
    title: string;
    message: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'danger' | 'warning' | 'accent';
    requireReason?: boolean;
    reasonPlaceholder?: string;
    onConfirm: (reason?: string) => void | Promise<void>;
  }) => string;
}

const ModalContext = createContext<ModalContextValue | null>(null);

const BASE_Z_INDEX = 50;

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [modalStack, setModalStack] = useState<ModalInstance[]>([]);

  const openModal = useCallback((type: ModalType, props: Record<string, unknown> = {}): string => {
    const id = `modal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setModalStack((prev) => {
      const zIndex = BASE_Z_INDEX + prev.length * 10;
      return [...prev, { id, type, props, zIndex }];
    });
    return id;
  }, []);

  const closeModal = useCallback((id?: string) => {
    setModalStack((prev) => {
      if (prev.length === 0) return prev;
      if (!id) {
        // Pop the topmost modal
        return prev.slice(0, -1);
      }
      return prev.filter((m) => m.id !== id);
    });
  }, []);

  const closeAllModals = useCallback(() => {
    setModalStack([]);
  }, []);

  const openCreateSale = useCallback(
    (onCreated?: (saleId: string) => void) => openModal('create-sale', { onCreated }),
    [openModal]
  );

  const openViewSale = useCallback(
    (sale: Sale, onVoided?: () => void) => openModal('view-sale', { sale, onVoided }),
    [openModal]
  );

  const openCreateExpense = useCallback(
    (onCreated?: (expense: Expense) => void) => openModal('create-expense', { onCreated }),
    [openModal]
  );

  const openViewExpense = useCallback(
    (expense: Expense, onUpdated?: () => void) => openModal('view-expense', { expense, onUpdated }),
    [openModal]
  );

  const openCreateProduct = useCallback(
    (onCreated?: (product: Product) => void) => openModal('create-product', { onCreated }),
    [openModal]
  );

  const openViewProduct = useCallback(
    (product: Product, onUpdated?: () => void) => openModal('view-product', { product, onUpdated }),
    [openModal]
  );

  const openAdjustStock = useCallback(
    (product: Product, onAdjusted?: () => void) => openModal('adjust-stock', { product, onAdjusted }),
    [openModal]
  );

  const openCreateCustomer = useCallback(
    (onCreated?: (customer: Customer) => void) => openModal('create-customer', { onCreated }),
    [openModal]
  );

  const openViewCustomer = useCallback(
    (customer: Customer, onUpdated?: () => void) => openModal('view-customer', { customer, onUpdated }),
    [openModal]
  );

  const openViewTransaction = useCallback(
    (tx: LedgerTransaction) => openModal('view-ledger', { tx }),
    [openModal]
  );

  const openViewMovement = useCallback(
    (movement: InventoryMovement) => openModal('view-movement', { movement }),
    [openModal]
  );

  const openDrilldown = useCallback(
    (options: {
      title: string;
      subtitle?: string;
      items: Array<{ title: string; subtitle?: string; amount?: number; badge?: string; onClick?: () => void }>;
    }) => openModal('drilldown', options),
    [openModal]
  );

  const openConfirm = useCallback(
    (options: {
      title: string;
      message: React.ReactNode;
      confirmLabel?: string;
      cancelLabel?: string;
      tone?: 'danger' | 'warning' | 'accent';
      requireReason?: boolean;
      reasonPlaceholder?: string;
      onConfirm: (reason?: string) => void | Promise<void>;
    }) => openModal('confirm', options),
    [openModal]
  );

  return (
    <ModalContext.Provider
      value={{
        openModal,
        closeModal,
        closeAllModals,
        modalStack,
        openCreateSale,
        openViewSale,
        openCreateExpense,
        openViewExpense,
        openCreateProduct,
        openViewProduct,
        openAdjustStock,
        openCreateCustomer,
        openViewCustomer,
        openViewTransaction,
        openViewMovement,
        openDrilldown,
        openConfirm,
      }}
    >
      {children}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModal must be used within ModalProvider');
  return ctx;
}
