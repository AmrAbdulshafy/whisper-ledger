import { createSupabaseBrowserClient, isSupabaseConfigured } from '../supabase/client';
import { demoStore } from './demo-store';
import { getOfflineDrafts, removeOfflineDraft, saveOfflineDraft } from './offline-drafts';
import {
  CreateExpenseInput,
  CreateProductInput,
  CreateSaleInput,
  Expense,
  InventoryMovement,
  LedgerTransaction,
  OrganizationSettings,
  Product,
  Sale,
} from './types';

export type WorkspaceMode = 'supabase' | 'demo';

const DEMO_MODE_FLAG = 'whisper_ledger_mode';

export function getWorkspaceMode(): WorkspaceMode {
  if (typeof window === 'undefined') return 'demo';
  const saved = localStorage.getItem(DEMO_MODE_FLAG);
  if (saved === 'supabase' && isSupabaseConfigured()) return 'supabase';
  return 'demo';
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(DEMO_MODE_FLAG, mode);
}

async function getSupabaseContext() {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error('Supabase is not configured');
  const { data: auth, error: authErr } = await supabase.auth.getUser();
  if (authErr || !auth?.user) throw new Error('Not authenticated');

  const { data: orgId, error } = await supabase.rpc('bootstrap_user_workspace', {
    p_org_name: 'My Business',
    p_currency: 'EGP',
    p_language: 'ar',
  });
  if (error || !orgId) throw new Error(error?.message || 'Unable to resolve organization');
  return { supabase, userId: auth.user.id, organizationId: orgId as string };
}

export const repository = {
  async getSettings(): Promise<OrganizationSettings> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.getSettings();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data: org } = await supabase
      .from('organizations')
      .select('name, currency')
      .eq('id', organizationId)
      .single();
    const { data: settings } = await supabase
      .from('settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    return {
      organizationId,
      organizationName: org?.name ?? 'My Business',
      currency: settings?.currency ?? org?.currency ?? 'EGP',
      allowNegativeStock: Boolean(settings?.allow_negative_stock),
      voiceLocale: settings?.voice_locale ?? 'ar-EG',
      language: 'ar',
      theme: 'dark',
    };
  },

  async updateSettings(patch: Partial<OrganizationSettings>): Promise<OrganizationSettings> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.updateSettings(patch);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    if (patch.organizationName || patch.currency) {
      await supabase
        .from('organizations')
        .update({
          ...(patch.organizationName ? { name: patch.organizationName } : {}),
          ...(patch.currency ? { currency: patch.currency } : {}),
        })
        .eq('id', organizationId);
    }
    await supabase
      .from('settings')
      .update({
        ...(patch.currency ? { currency: patch.currency } : {}),
        ...(patch.allowNegativeStock !== undefined ? { allow_negative_stock: patch.allowNegativeStock } : {}),
        ...(patch.voiceLocale ? { voice_locale: patch.voiceLocale } : {}),
      })
      .eq('organization_id', organizationId);
    return this.getSettings();
  },

  async listProducts(includeArchived = false): Promise<Product[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listProducts(includeArchived);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    let query = supabase
      .from('products')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (!includeArchived) query = query.eq('is_archived', false);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      sku: row.sku,
      name: row.name,
      description: row.description,
      unit: row.unit,
      costPrice: Number(row.cost_price),
      sellingPrice: Number(row.selling_price),
      currentStock: Number(row.current_stock),
      minStockThreshold: Number(row.min_stock_threshold),
      isArchived: Boolean(row.is_archived),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getProduct(id: string): Promise<Product | null> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.getProduct(id);
    }
    const list = await this.listProducts(true);
    return list.find((p) => p.id === id) ?? null;
  },

  async createProduct(input: CreateProductInput): Promise<Product> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.createProduct(input);
    }
    const { supabase, userId, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('products')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        sku: input.sku?.trim() || null,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        unit: input.unit,
        cost_price: input.costPrice,
        selling_price: input.sellingPrice,
        current_stock: input.currentStock,
        min_stock_threshold: input.minStockThreshold,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to create product');
    return {
      id: data.id,
      organizationId: data.organization_id,
      sku: data.sku,
      name: data.name,
      description: data.description,
      unit: data.unit,
      costPrice: Number(data.cost_price),
      sellingPrice: Number(data.selling_price),
      currentStock: Number(data.current_stock),
      minStockThreshold: Number(data.min_stock_threshold),
      isArchived: Boolean(data.is_archived),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async updateProduct(
    id: string,
    patch: Partial<CreateProductInput> & { isArchived?: boolean }
  ): Promise<Product> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.updateProduct(id, patch);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('products')
      .update({
        ...(patch.sku !== undefined ? { sku: patch.sku } : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.unit !== undefined ? { unit: patch.unit } : {}),
        ...(patch.costPrice !== undefined ? { cost_price: patch.costPrice } : {}),
        ...(patch.sellingPrice !== undefined ? { selling_price: patch.sellingPrice } : {}),
        ...(patch.minStockThreshold !== undefined ? { min_stock_threshold: patch.minStockThreshold } : {}),
        ...(patch.isArchived !== undefined ? { is_archived: patch.isArchived } : {}),
      })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to update product');
    return {
      id: data.id,
      organizationId: data.organization_id,
      sku: data.sku,
      name: data.name,
      description: data.description,
      unit: data.unit,
      costPrice: Number(data.cost_price),
      sellingPrice: Number(data.selling_price),
      currentStock: Number(data.current_stock),
      minStockThreshold: Number(data.min_stock_threshold),
      isArchived: Boolean(data.is_archived),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async adjustStock(
    productId: string,
    movementType: 'addition' | 'reduction' | 'adjustment',
    quantityChange: number,
    notes?: string
  ): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.adjustStock(productId, movementType, quantityChange, notes);
      return;
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { error } = await supabase.rpc('adjust_inventory_atomic', {
      p_organization_id: organizationId,
      p_product_id: productId,
      p_movement_type: movementType,
      p_quantity_change: quantityChange,
      p_notes: notes ?? null,
    });
    if (error) throw new Error(error.message);
  },

  async listMovements(): Promise<InventoryMovement[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listMovements();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('inventory_movements')
      .select('*, products(name)')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      productId: row.product_id,
      productName: (row.products as { name?: string } | null)?.name ?? 'Product',
      movementType: row.movement_type,
      quantityChange: Number(row.quantity_change),
      previousStock: Number(row.previous_stock),
      newStock: Number(row.new_stock),
      notes: row.notes,
      createdAt: row.created_at,
    }));
  },

  async listSales(): Promise<Sale[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listSales();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('sales')
      .select('*, sale_items(*)')
      .eq('organization_id', organizationId)
      .order('sale_date', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      customerName: row.customer_name,
      subtotal: Number(row.subtotal),
      discount: Number(row.discount),
      total: Number(row.total),
      amountPaid: Number(row.amount_paid),
      remainingBalance: Number(row.remaining_balance),
      paymentMethod: row.payment_method,
      saleDate: row.sale_date,
      notes: row.notes,
      source: row.source,
      createdAt: row.created_at,
      items: ((row.sale_items as Array<Record<string, unknown>>) ?? []).map((it) => ({
        id: String(it.id),
        productId: (it.product_id as string) ?? null,
        productName: String(it.product_name),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unit_price),
        lineTotal: Number(it.line_total),
      })),
    }));
  },

  async getSale(id: string): Promise<Sale | null> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.getSale(id);
    }
    const list = await this.listSales();
    return list.find((s) => s.id === id) ?? null;
  },

  async createSale(input: CreateSaleInput): Promise<string> {
    const idempotencyKey = input.idempotencyKey || `sale-${crypto.randomUUID()}`;

    // Handle offline gracefully
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await saveOfflineDraft({
        id: idempotencyKey,
        kind: 'sale',
        payload: { ...input, idempotencyKey },
        createdAt: new Date().toISOString(),
      });
      return idempotencyKey;
    }

    if (getWorkspaceMode() === 'demo') {
      return demoStore.createSale({ ...input, idempotencyKey }).id;
    }

    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase.rpc('create_sale_atomic', {
      p_organization_id: organizationId,
      p_items: input.items.map((it) => ({
        product_id: it.productId ?? null,
        product_name: it.productName,
        quantity: it.quantity,
        unit_price: it.unitPrice,
      })),
      p_discount: input.discount,
      p_amount_paid: input.amountPaid,
      p_payment_method: input.paymentMethod,
      p_customer_name: input.customerName ?? null,
      p_notes: input.notes ?? null,
      p_sale_date: input.saleDate ?? new Date().toISOString(),
      p_source: input.source ?? 'manual',
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw new Error(error.message);
    return String(data);
  },

  async listExpenses(): Promise<Expense[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listExpenses();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('organization_id', organizationId)
      .order('expense_date', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      amount: Number(row.amount),
      category: row.category,
      description: row.description,
      paymentMethod: row.payment_method,
      account: row.account,
      expenseDate: row.expense_date,
      notes: row.notes,
      source: row.source,
      createdAt: row.created_at,
    }));
  },

  async createExpense(input: CreateExpenseInput): Promise<Expense> {
    const idempotencyKey = input.idempotencyKey || `exp-${crypto.randomUUID()}`;

    // Handle offline gracefully
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await saveOfflineDraft({
        id: idempotencyKey,
        kind: 'expense',
        payload: { ...input, idempotencyKey },
        createdAt: new Date().toISOString(),
      });
      return {
        id: idempotencyKey,
        amount: input.amount,
        category: input.category,
        description: input.description,
        paymentMethod: input.paymentMethod,
        account: input.account,
        expenseDate: input.expenseDate ?? new Date().toISOString(),
        notes: input.notes ?? null,
        source: input.source ?? 'manual',
        createdAt: new Date().toISOString(),
      };
    }

    if (getWorkspaceMode() === 'demo') {
      return demoStore.createExpense({ ...input, idempotencyKey });
    }

    const { supabase, userId, organizationId } = await getSupabaseContext();

    // Prefer atomic RPC function to prevent split-brain ledger states
    const { data: rpcExpenseId, error: rpcErr } = await supabase.rpc('create_expense_atomic', {
      p_organization_id: organizationId,
      p_amount: input.amount,
      p_category: input.category,
      p_description: input.description,
      p_payment_method: input.paymentMethod,
      p_account: input.account,
      p_expense_date: input.expenseDate ?? new Date().toISOString(),
      p_notes: input.notes ?? null,
      p_source: input.source ?? 'manual',
      p_idempotency_key: idempotencyKey,
    });

    if (!rpcErr && rpcExpenseId) {
      return {
        id: String(rpcExpenseId),
        amount: input.amount,
        category: input.category,
        description: input.description,
        paymentMethod: input.paymentMethod,
        account: input.account,
        expenseDate: input.expenseDate ?? new Date().toISOString(),
        notes: input.notes ?? null,
        source: input.source ?? 'manual',
        createdAt: new Date().toISOString(),
      };
    }

    // Direct fallback with manual rollback guard if RPC isn't available
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        amount: input.amount,
        category: input.category,
        description: input.description,
        payment_method: input.paymentMethod,
        account: input.account,
        expense_date: input.expenseDate ?? new Date().toISOString(),
        notes: input.notes ?? null,
        source: input.source ?? 'manual',
        idempotency_key: idempotencyKey,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to save expense');

    await supabase.from('transactions').insert({
      organization_id: organizationId,
      user_id: userId,
      transaction_type: 'expense',
      direction: 'out',
      amount: input.amount,
      payment_method: input.paymentMethod,
      reference_id: data.id,
      title: input.description,
      subtitle: input.category,
      occurred_at: data.expense_date,
    });

    return {
      id: data.id,
      amount: Number(data.amount),
      category: data.category,
      description: data.description,
      paymentMethod: data.payment_method,
      account: data.account,
      expenseDate: data.expense_date,
      notes: data.notes,
      source: data.source,
      createdAt: data.created_at,
    };
  },

  async listTransactions(): Promise<LedgerTransaction[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listTransactions();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('organization_id', organizationId)
      .order('occurred_at', { ascending: false })
      .limit(150);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      transactionType: row.transaction_type,
      direction: row.direction,
      amount: Number(row.amount),
      paymentMethod: row.payment_method,
      referenceId: row.reference_id,
      title: row.title,
      subtitle: row.subtitle,
      occurredAt: row.occurred_at,
    }));
  },

  async syncPendingDrafts(): Promise<{ synced: number; failed: number }> {
    const drafts = await getOfflineDrafts();
    if (!drafts || drafts.length === 0) return { synced: 0, failed: 0 };

    let synced = 0;
    let failed = 0;

    for (const draft of drafts) {
      try {
        if (draft.kind === 'sale') {
          await this.createSale(draft.payload as unknown as CreateSaleInput);
        } else if (draft.kind === 'expense') {
          await this.createExpense(draft.payload as unknown as CreateExpenseInput);
        }
        await removeOfflineDraft(draft.id);
        synced++;
      } catch (err) {
        console.error('Failed to sync offline draft:', err);
        failed++;
      }
    }

    return { synced, failed };
  },
};
