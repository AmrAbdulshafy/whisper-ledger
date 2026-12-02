import { createSupabaseBrowserClient, isSupabaseConfigured } from '../supabase/client';
import { demoStore } from './demo-store';
import { getOfflineDrafts, removeOfflineDraft, saveOfflineDraft } from './offline-drafts';
import {
  CreateCustomerInput,
  CreateExpenseInput,
  CreateProductInput,
  CreateSaleInput,
  Customer,
  Expense,
  InventoryMovement,
  LedgerTransaction,
  OrganizationMember,
  OrganizationRole,
  OrganizationSettings,
  Product,
  Sale,
  UpdateCustomerInput,
  UpdateExpenseInput,
  UpdateProductInput,
} from './types';

export type WorkspaceMode = 'supabase' | 'demo';

const DEMO_MODE_FLAG = 'whisper_ledger_mode';

export function isDemoModeAllowed(): boolean {
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true') return true;
  return process.env.NODE_ENV !== 'production';
}

export function getWorkspaceMode(): WorkspaceMode {
  if (typeof window === 'undefined') return isDemoModeAllowed() ? 'demo' : 'supabase';
  const saved = localStorage.getItem(DEMO_MODE_FLAG);
  if (saved === 'supabase' && isSupabaseConfigured()) return 'supabase';
  if (!isDemoModeAllowed() && isSupabaseConfigured()) return 'supabase';
  return isDemoModeAllowed() ? 'demo' : 'supabase';
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
  if (typeof window === 'undefined') return;
  const resolvedMode = mode === 'demo' && !isDemoModeAllowed() ? 'supabase' : mode;
  localStorage.setItem(DEMO_MODE_FLAG, resolvedMode);
  if (resolvedMode === 'demo') clearSupabaseContextCache();
}

let cachedContextPromise: Promise<{
  supabase: NonNullable<ReturnType<typeof createSupabaseBrowserClient>>;
  userId: string;
  organizationId: string;
}> | null = null;
let cachedContextAt = 0;

export function clearSupabaseContextCache(): void {
  cachedContextPromise = null;
  cachedContextAt = 0;
}

async function getSupabaseContext() {
  const now = Date.now();
  if (cachedContextPromise && now - cachedContextAt < 5 * 60 * 1000) {
    return cachedContextPromise;
  }

  cachedContextAt = now;
  cachedContextPromise = (async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) throw new Error('Supabase is not configured');
    const { data: sessionData } = await supabase.auth.getSession();
    let userId = sessionData?.session?.user?.id ?? null;
    if (!userId) {
      const { data: auth, error: authErr } = await supabase.auth.getUser();
      if (authErr || !auth?.user) throw new Error('Not authenticated');
      userId = auth.user.id;
    }

    const { data: orgId, error } = await supabase.rpc('bootstrap_user_workspace', {
      p_org_name: 'My Business',
      p_currency: 'EGP',
      p_language: 'ar',
    });
    if (error || !orgId) throw new Error(error?.message || 'Unable to resolve organization');
    return { supabase, userId, organizationId: orgId as string };
  })().catch((err) => {
    clearSupabaseContextCache();
    throw err;
  });

  return cachedContextPromise;
}

export const repository = {
  async getSettings(): Promise<OrganizationSettings> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.getSettings();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data: org, error: orgErr } = await supabase
      .from('organizations')
      .select('name, currency')
      .eq('id', organizationId)
      .single();
    if (orgErr) throw new Error(orgErr.message);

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

  async updateSettings(patch: {
    organizationName?: string;
    currency?: string;
    allowNegativeStock?: boolean;
    voiceLocale?: string;
    language?: string;
    theme?: string;
  }): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.updateSettings({
        ...(patch.organizationName ? { organizationName: patch.organizationName } : {}),
        ...(patch.currency ? { currency: patch.currency } : {}),
        ...(patch.allowNegativeStock !== undefined ? { allowNegativeStock: patch.allowNegativeStock } : {}),
      });
      return;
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
    if (patch.allowNegativeStock !== undefined || patch.voiceLocale || patch.currency) {
      await supabase
        .from('settings')
        .upsert(
          {
            organization_id: organizationId,
            ...(patch.allowNegativeStock !== undefined
              ? { allow_negative_stock: patch.allowNegativeStock }
              : {}),
            ...(patch.voiceLocale ? { voice_locale: patch.voiceLocale } : {}),
            ...(patch.currency ? { currency: patch.currency } : {}),
          },
          { onConflict: 'organization_id' }
        );
    }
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
      .order('name');
    if (!includeArchived) {
      query = query.eq('is_archived', false);
    }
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
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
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

  async updateProduct(id: string, patch: UpdateProductInput): Promise<Product> {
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

  async archiveProduct(id: string): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.archiveProduct(id);
      return;
    }
    await this.updateProduct(id, { isArchived: true });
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
      productName: (row.products as { name?: string } | null)?.name || undefined,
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
      status: row.status ?? 'active',
      voidedAt: row.voided_at ?? null,
      voidReason: row.void_reason ?? null,
      voidedBy: row.voided_by ?? null,
      createdAt: row.created_at,
      items: (row.sale_items ?? []).map((item: Record<string, unknown>) => ({
        id: String(item.id),
        productId: item.product_id ? String(item.product_id) : null,
        productName: String(item.product_name),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unit_price),
        lineTotal: Number(item.line_total),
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

  async voidSale(id: string, reason: string): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.voidSale(id, reason);
      return;
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { error } = await supabase.rpc('void_sale_atomic', {
      p_organization_id: organizationId,
      p_sale_id: id,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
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
      status: row.status ?? 'active',
      voidedAt: row.voided_at ?? null,
      voidReason: row.void_reason ?? null,
      voidedBy: row.voided_by ?? null,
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
        status: 'active',
        createdAt: new Date().toISOString(),
      };
    }

    if (getWorkspaceMode() === 'demo') {
      return demoStore.createExpense({ ...input, idempotencyKey });
    }

    const { supabase, userId, organizationId } = await getSupabaseContext();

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
        status: 'active',
        createdAt: new Date().toISOString(),
      };
    }

    // Direct fallback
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
      status: 'active',
      createdAt: data.created_at,
    };
  },

  async updateExpense(id: string, patch: UpdateExpenseInput): Promise<Expense> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.updateExpense(id, patch);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const idempotencyKey = `exp-upd-${crypto.randomUUID()}`;
    const { data: newExpenseId, error: rpcErr } = await supabase.rpc('update_expense_atomic', {
      p_organization_id: organizationId,
      p_expense_id: id,
      p_amount: patch.amount ?? null,
      p_category: patch.category ?? null,
      p_description: patch.description ?? null,
      p_payment_method: patch.paymentMethod ?? null,
      p_account: patch.account ?? null,
      p_expense_date: patch.expenseDate ?? null,
      p_notes: patch.notes ?? null,
      p_idempotency_key: idempotencyKey,
    });
    if (rpcErr || !newExpenseId) {
      throw new Error(rpcErr?.message || 'Failed to update expense atomically');
    }
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('id', String(newExpenseId))
      .eq('organization_id', organizationId)
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to load updated expense');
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
      status: data.status ?? 'active',
      createdAt: data.created_at,
    };
  },

  async voidExpense(id: string, reason: string): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.voidExpense(id, reason);
      return;
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { error } = await supabase.rpc('void_expense_atomic', {
      p_organization_id: organizationId,
      p_expense_id: id,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
  },

  async recordCustomerPayment(input: {
    customerId: string;
    amount: number;
    paymentMethod?: string;
    saleId?: string;
    notes?: string;
    paymentDate?: string;
    idempotencyKey?: string;
  }): Promise<string> {
    const idempotencyKey = input.idempotencyKey || `pay-${crypto.randomUUID()}`;
    if (getWorkspaceMode() === 'demo') {
      return idempotencyKey;
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase.rpc('record_customer_payment_atomic', {
      p_organization_id: organizationId,
      p_customer_id: input.customerId,
      p_amount: input.amount,
      p_payment_method: input.paymentMethod ?? 'cash',
      p_sale_id: input.saleId ?? null,
      p_notes: input.notes ?? null,
      p_payment_date: input.paymentDate ?? new Date().toISOString(),
      p_idempotency_key: idempotencyKey,
    });
    if (error || !data) throw new Error(error?.message || 'Failed to record customer payment');
    return String(data);
  },

  // Customer Management
  async listCustomers(includeArchived = false): Promise<Customer[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listCustomers(includeArchived);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    let query = supabase
      .from('customers')
      .select('*')
      .eq('organization_id', organizationId)
      .order('name');
    if (!includeArchived) {
      query = query.eq('is_archived', false);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      notes: row.notes,
      isArchived: Boolean(row.is_archived),
      totalPurchases: Number(row.total_purchases ?? 0),
      outstandingBalance: Number(row.outstanding_balance ?? 0),
      lastTransactionDate: row.last_transaction_date ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async getCustomer(id: string): Promise<Customer | null> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.getCustomer(id);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      phone: data.phone,
      email: data.email,
      address: data.address,
      notes: data.notes,
      isArchived: Boolean(data.is_archived),
      totalPurchases: Number(data.total_purchases ?? 0),
      outstandingBalance: Number(data.outstanding_balance ?? 0),
      lastTransactionDate: data.last_transaction_date ?? null,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async createCustomer(input: CreateCustomerInput): Promise<Customer> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.createCustomer(input);
    }
    const { supabase, userId, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('customers')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        name: input.name.trim(),
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        address: input.address?.trim() || null,
        notes: input.notes?.trim() || null,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to create customer');
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      phone: data.phone,
      email: data.email,
      address: data.address,
      notes: data.notes,
      isArchived: Boolean(data.is_archived),
      totalPurchases: 0,
      outstandingBalance: 0,
      lastTransactionDate: null,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async updateCustomer(id: string, patch: UpdateCustomerInput): Promise<Customer> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.updateCustomer(id, patch);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('customers')
      .update({
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.email !== undefined ? { email: patch.email } : {}),
        ...(patch.address !== undefined ? { address: patch.address } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(patch.isArchived !== undefined ? { is_archived: patch.isArchived } : {}),
      })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to update customer');
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      phone: data.phone,
      email: data.email,
      address: data.address,
      notes: data.notes,
      isArchived: Boolean(data.is_archived),
      totalPurchases: Number(data.total_purchases ?? 0),
      outstandingBalance: Number(data.outstanding_balance ?? 0),
      lastTransactionDate: data.last_transaction_date ?? null,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async archiveCustomer(id: string): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.archiveCustomer(id);
      return;
    }
    await this.updateCustomer(id, { isArchived: true });
  },

  // RBAC & Members Management
  async listMembers(): Promise<OrganizationMember[]> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.listMembers();
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { data, error } = await supabase
      .from('organization_members')
      .select('*, profiles(email, full_name)')
      .eq('organization_id', organizationId);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      userId: row.user_id,
      userEmail: (row.profiles as { email?: string } | null)?.email || 'user@whisperledger.com',
      fullName: (row.profiles as { full_name?: string } | null)?.full_name || undefined,
      role: (row.role as OrganizationRole) || 'viewer',
      status: row.status ?? 'active',
      joinedAt: row.created_at,
    }));
  },

  async getCurrentUserRole(): Promise<OrganizationRole> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.getCurrentUserRole();
    }
    const { supabase, userId, organizationId } = await getSupabaseContext();
    const { data } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .maybeSingle();
    return (data?.role as OrganizationRole) || 'owner';
  },

  async setCurrentUserRole(role: OrganizationRole): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.setCurrentUserRole(role);
    }
  },

  async updateMemberRole(memberId: string, role: OrganizationRole): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.updateMemberRole(memberId, role);
      return;
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { error } = await supabase
      .from('organization_members')
      .update({ role })
      .eq('id', memberId)
      .eq('organization_id', organizationId);
    if (error) throw new Error(error.message);
  },

  async inviteMember(email: string, role: OrganizationRole): Promise<OrganizationMember> {
    if (getWorkspaceMode() === 'demo') {
      return demoStore.inviteMember(email, role);
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const tempUserId = crypto.randomUUID();
    const { data, error } = await supabase
      .from('organization_members')
      .insert({
        organization_id: organizationId,
        user_id: tempUserId,
        role,
        status: 'invited',
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Failed to invite member');
    return {
      id: data.id,
      organizationId: data.organization_id,
      userId: data.user_id,
      userEmail: email,
      role: data.role as OrganizationRole,
      status: 'invited',
      joinedAt: data.created_at,
    };
  },

  async removeMember(memberId: string): Promise<void> {
    if (getWorkspaceMode() === 'demo') {
      demoStore.removeMember(memberId);
      return;
    }
    const { supabase, organizationId } = await getSupabaseContext();
    const { error } = await supabase
      .from('organization_members')
      .delete()
      .eq('id', memberId)
      .eq('organization_id', organizationId);
    if (error) throw new Error(error.message);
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
