import { calculateSale, validateExpenseAmount } from '../finance/calculations';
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

interface DemoState {
  settings: OrganizationSettings;
  products: Product[];
  movements: InventoryMovement[];
  sales: Sale[];
  expenses: Expense[];
  transactions: LedgerTransaction[];
  customers: Customer[];
  members: OrganizationMember[];
  currentUserRole: OrganizationRole;
}

const STORAGE_KEY = 'whisper_ledger_demo_v2';

function createInitialState(): DemoState {
  const now = new Date();
  const todayIso = now.toISOString();
  const earlierIso = new Date(now.getTime() - 2 * 3600 * 1000).toISOString();

  const p1: Product = {
    id: 'demo-prod-1',
    organizationId: 'demo-org',
    sku: 'COF-001',
    name: 'بن برازيلي محمص',
    description: 'عبوة 250 جرام',
    unit: 'piece',
    costPrice: 110,
    sellingPrice: 165,
    currentStock: 24,
    minStockThreshold: 8,
    isArchived: false,
    createdAt: earlierIso,
    updatedAt: earlierIso,
  };

  const p2: Product = {
    id: 'demo-prod-2',
    organizationId: 'demo-org',
    sku: 'TEA-012',
    name: 'شاي أخضر فاخر',
    description: 'كرتونة 12 علبة',
    unit: 'carton',
    costPrice: 320,
    sellingPrice: 440,
    currentStock: 3,
    minStockThreshold: 5,
    isArchived: false,
    createdAt: earlierIso,
    updatedAt: earlierIso,
  };

  const p3: Product = {
    id: 'demo-prod-3',
    organizationId: 'demo-org',
    sku: 'HNY-004',
    name: 'عسل نحل طبيعي',
    description: 'برطمان 500 جرام',
    unit: 'piece',
    costPrice: 180,
    sellingPrice: 250,
    currentStock: 14,
    minStockThreshold: 5,
    isArchived: false,
    createdAt: earlierIso,
    updatedAt: earlierIso,
  };

  const cust1: Customer = {
    id: 'demo-cust-1',
    organizationId: 'demo-org',
    name: 'أحمد محمود',
    phone: '01012345678',
    email: 'ahmed@example.com',
    address: 'شارع الجلاء، الزقازيق',
    notes: 'عميل مميز - دفع نقدي',
    isArchived: false,
    totalPurchases: 330,
    outstandingBalance: 80,
    lastTransactionDate: earlierIso,
    createdAt: earlierIso,
    updatedAt: earlierIso,
  };

  const cust2: Customer = {
    id: 'demo-cust-2',
    organizationId: 'demo-org',
    name: 'سارة إبراهيم',
    phone: '01298765432',
    email: 'sara@example.com',
    address: 'حي الزهور، القاهرة',
    notes: 'طلبات جملة أسبوعية',
    isArchived: false,
    totalPurchases: 880,
    outstandingBalance: 0,
    lastTransactionDate: earlierIso,
    createdAt: earlierIso,
    updatedAt: earlierIso,
  };

  const s1: Sale = {
    id: 'demo-sale-1',
    customerName: 'أحمد محمود',
    subtotal: 330,
    discount: 0,
    total: 330,
    amountPaid: 250,
    remainingBalance: 80,
    paymentMethod: 'cash',
    saleDate: earlierIso,
    notes: 'تسليم المحل',
    source: 'voice',
    status: 'active',
    items: [
      {
        id: 'demo-si-1',
        productId: p1.id,
        productName: p1.name,
        quantity: 2,
        unitPrice: 165,
        lineTotal: 330,
      },
    ],
    createdAt: earlierIso,
  };

  const e1: Expense = {
    id: 'demo-exp-1',
    amount: 180,
    category: 'transportation',
    description: 'شحن وتوصيل طلبات اليوم',
    paymentMethod: 'cash',
    account: 'الخزنة',
    expenseDate: earlierIso,
    notes: null,
    source: 'voice',
    status: 'active',
    createdAt: earlierIso,
  };

  const m1: InventoryMovement = {
    id: 'demo-mov-1',
    productId: p1.id,
    productName: p1.name,
    movementType: 'sale_deduction',
    quantityChange: -2,
    previousStock: 26,
    newStock: 24,
    notes: 'بيع #demo-sale-1',
    createdAt: earlierIso,
  };

  const transactions: LedgerTransaction[] = [
    {
      id: 'demo-tx-1',
      transactionType: 'sale',
      direction: 'in',
      amount: 250,
      paymentMethod: 'cash',
      referenceId: s1.id,
      title: 'أحمد محمود',
      subtitle: 'بن برازيلي محمص × 2',
      occurredAt: earlierIso,
    },
    {
      id: 'demo-tx-2',
      transactionType: 'expense',
      direction: 'out',
      amount: 180,
      paymentMethod: 'cash',
      referenceId: e1.id,
      title: 'شحن وتوصيل طلبات اليوم',
      subtitle: 'transportation',
      occurredAt: earlierIso,
    },
    {
      id: 'demo-tx-3',
      transactionType: 'stock_movement',
      direction: 'neutral',
      amount: 0,
      paymentMethod: null,
      referenceId: m1.id,
      title: p1.name,
      subtitle: 'خصم بيع (-2)',
      occurredAt: todayIso,
    },
  ];

  const members: OrganizationMember[] = [
    {
      id: 'mem-1',
      organizationId: 'demo-org',
      userId: 'usr-owner',
      userEmail: 'owner@whisperledger.com',
      fullName: 'عمرو عبد الشافي (المالك)',
      role: 'owner',
      status: 'active',
      joinedAt: earlierIso,
    },
    {
      id: 'mem-2',
      organizationId: 'demo-org',
      userId: 'usr-admin',
      userEmail: 'admin@whisperledger.com',
      fullName: 'مدير التشغيل',
      role: 'admin',
      status: 'active',
      joinedAt: earlierIso,
    },
    {
      id: 'mem-3',
      organizationId: 'demo-org',
      userId: 'usr-cashier',
      userEmail: 'cashier@whisperledger.com',
      fullName: 'محمود كاشير',
      role: 'cashier',
      status: 'active',
      joinedAt: earlierIso,
    },
  ];

  return {
    settings: {
      organizationId: 'demo-org',
      organizationName: 'متجر النور التجاري',
      currency: 'EGP',
      allowNegativeStock: false,
      voiceLocale: 'ar-EG',
      language: 'ar',
      theme: 'dark',
    },
    products: [p1, p2, p3],
    movements: [m1],
    sales: [s1],
    expenses: [e1],
    transactions,
    customers: [cust1, cust2],
    members,
    currentUserRole: 'owner',
  };
}

function loadState(): DemoState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const init = createInitialState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw) as DemoState;
  } catch {
    return createInitialState();
  }
}

function saveState(state: DemoState): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export const demoStore = {
  getSettings(): OrganizationSettings {
    return loadState().settings;
  },

  updateSettings(patch: Partial<OrganizationSettings>): OrganizationSettings {
    const state = loadState();
    state.settings = { ...state.settings, ...patch };
    saveState(state);
    return state.settings;
  },

  listProducts(includeArchived = false): Product[] {
    const state = loadState();
    return state.products.filter((p) => includeArchived || !p.isArchived);
  },

  getProduct(id: string): Product | null {
    return loadState().products.find((p) => p.id === id) ?? null;
  },

  createProduct(input: CreateProductInput): Product {
    const state = loadState();
    const now = new Date().toISOString();
    const product: Product = {
      id: `prod-${crypto.randomUUID()}`,
      organizationId: state.settings.organizationId,
      sku: input.sku?.trim() || null,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      unit: input.unit,
      costPrice: input.costPrice,
      sellingPrice: input.sellingPrice,
      currentStock: input.currentStock,
      minStockThreshold: input.minStockThreshold,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };
    state.products.unshift(product);
    if (input.currentStock !== 0) {
      state.movements.unshift({
        id: `mov-${crypto.randomUUID()}`,
        productId: product.id,
        productName: product.name,
        movementType: 'initial',
        quantityChange: input.currentStock,
        previousStock: 0,
        newStock: input.currentStock,
        notes: 'رصيد افتتاحي',
        createdAt: now,
      });
    }
    saveState(state);
    return product;
  },

  updateProduct(id: string, patch: UpdateProductInput): Product {
    const state = loadState();
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Product not found');
    const updated: Product = {
      ...state.products[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    state.products[idx] = updated;
    saveState(state);
    return updated;
  },

  archiveProduct(id: string): void {
    const state = loadState();
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Product not found');
    state.products[idx].isArchived = true;
    state.products[idx].updatedAt = new Date().toISOString();
    saveState(state);
  },

  adjustStock(
    productId: string,
    movementType: 'addition' | 'reduction' | 'adjustment',
    quantityChange: number,
    notes?: string
  ): InventoryMovement {
    const state = loadState();
    const idx = state.products.findIndex((p) => p.id === productId);
    if (idx === -1) throw new Error('Product not found');
    const product = state.products[idx];
    const nextStock = product.currentStock + quantityChange;
    if (!state.settings.allowNegativeStock && nextStock < 0) {
      throw new Error('Insufficient stock');
    }
    const now = new Date().toISOString();
    const movement: InventoryMovement = {
      id: `mov-${crypto.randomUUID()}`,
      productId,
      productName: product.name,
      movementType,
      quantityChange,
      previousStock: product.currentStock,
      newStock: nextStock,
      notes: notes || null,
      createdAt: now,
    };
    state.products[idx] = { ...product, currentStock: nextStock, updatedAt: now };
    state.movements.unshift(movement);
    state.transactions.unshift({
      id: `tx-${crypto.randomUUID()}`,
      transactionType: 'stock_movement',
      direction: 'neutral',
      amount: 0,
      paymentMethod: null,
      referenceId: movement.id,
      title: product.name,
      subtitle: notes || `${movementType} (${quantityChange > 0 ? '+' : ''}${quantityChange})`,
      occurredAt: now,
    });
    saveState(state);
    return movement;
  },

  listMovements(): InventoryMovement[] {
    return loadState().movements;
  },

  listSales(): Sale[] {
    return loadState().sales;
  },

  getSale(id: string): Sale | null {
    return loadState().sales.find((s) => s.id === id) ?? null;
  },

  createSale(input: CreateSaleInput): Sale {
    const state = loadState();
    const allowNeg = state.settings.allowNegativeStock;

    const calc = calculateSale({
      items: input.items.map((item) => {
        const prod = item.productId
          ? state.products.find((p) => p.id === item.productId)
          : undefined;
        return {
          productId: item.productId ?? null,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          availableStock: prod ? prod.currentStock : null,
          allowNegativeStock: allowNeg,
        };
      }),
      discount: input.discount,
      amountPaid: input.amountPaid,
    });

    const now = new Date().toISOString();
    const saleId = `sale-${crypto.randomUUID()}`;
    const sale: Sale = {
      id: saleId,
      customerName: input.customerName?.trim() || null,
      subtotal: calc.subtotal,
      discount: calc.discount,
      total: calc.total,
      amountPaid: calc.amountPaid,
      remainingBalance: calc.remainingBalance,
      paymentMethod: input.paymentMethod,
      saleDate: input.saleDate || now,
      notes: input.notes?.trim() || null,
      source: input.source ?? 'manual',
      status: 'active',
      items: calc.items.map((ci) => ({
        id: `si-${crypto.randomUUID()}`,
        productId: ci.productId ?? null,
        productName: ci.productName,
        quantity: ci.quantity,
        unitPrice: ci.unitPrice,
        lineTotal: ci.lineTotal,
      })),
      createdAt: now,
    };

    for (const ci of sale.items) {
      if (ci.productId) {
        const pIdx = state.products.findIndex((p) => p.id === ci.productId);
        if (pIdx !== -1) {
          const prev = state.products[pIdx].currentStock;
          const next = prev - ci.quantity;
          state.products[pIdx] = {
            ...state.products[pIdx],
            currentStock: next,
            updatedAt: now,
          };
          state.movements.unshift({
            id: `mov-${crypto.randomUUID()}`,
            productId: ci.productId,
            productName: ci.productName,
            movementType: 'sale_deduction',
            quantityChange: -ci.quantity,
            previousStock: prev,
            newStock: next,
            notes: input.notes || null,
            createdAt: now,
          });
        }
      }
    }

    state.sales.unshift(sale);
    state.transactions.unshift({
      id: `tx-${crypto.randomUUID()}`,
      transactionType: 'sale',
      direction: 'in',
      amount: sale.amountPaid,
      paymentMethod: sale.paymentMethod,
      referenceId: sale.id,
      title: sale.customerName || sale.items.map((i) => i.productName).join(', '),
      subtitle: `${sale.items.length} items · Total ${sale.total}`,
      occurredAt: sale.saleDate,
    });
    saveState(state);
    return sale;
  },

  voidSale(id: string, reason: string): void {
    const state = loadState();
    const idx = state.sales.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Sale not found');
    const sale = state.sales[idx];
    if (sale.status === 'voided') throw new Error('Sale is already voided');

    const now = new Date().toISOString();
    state.sales[idx].status = 'voided';
    state.sales[idx].voidedAt = now;
    state.sales[idx].voidReason = reason;

    // Reverse product stock
    for (const item of sale.items) {
      if (item.productId) {
        const pIdx = state.products.findIndex((p) => p.id === item.productId);
        if (pIdx !== -1) {
          const prev = state.products[pIdx].currentStock;
          const next = prev + item.quantity;
          state.products[pIdx].currentStock = next;
          state.products[pIdx].updatedAt = now;

          state.movements.unshift({
            id: `mov-${crypto.randomUUID()}`,
            productId: item.productId,
            productName: item.productName,
            movementType: 'sale_void_reversal',
            quantityChange: item.quantity,
            previousStock: prev,
            newStock: next,
            notes: `إلغاء بيع: ${reason}`,
            createdAt: now,
          });
        }
      }
    }

    // Insert compensating transaction if cash was collected
    if (sale.amountPaid > 0) {
      state.transactions.unshift({
        id: `tx-${crypto.randomUUID()}`,
        transactionType: 'sale_void',
        direction: 'out',
        amount: sale.amountPaid,
        paymentMethod: sale.paymentMethod,
        referenceId: sale.id,
        title: `إلغاء بيع - ${sale.customerName || 'عميل'}`,
        subtitle: `سبب الإلغاء: ${reason}`,
        occurredAt: now,
      });
    }

    saveState(state);
  },

  listExpenses(): Expense[] {
    return loadState().expenses;
  },

  createExpense(input: CreateExpenseInput): Expense {
    const state = loadState();
    const amount = validateExpenseAmount(input.amount);
    const now = new Date().toISOString();
    const expense: Expense = {
      id: `exp-${crypto.randomUUID()}`,
      amount,
      category: input.category,
      description: input.description.trim(),
      paymentMethod: input.paymentMethod,
      account: input.account || 'cash_drawer',
      expenseDate: input.expenseDate || now,
      notes: input.notes?.trim() || null,
      source: input.source ?? 'manual',
      status: 'active',
      createdAt: now,
    };
    state.expenses.unshift(expense);
    state.transactions.unshift({
      id: `tx-${crypto.randomUUID()}`,
      transactionType: 'expense',
      direction: 'out',
      amount: expense.amount,
      paymentMethod: expense.paymentMethod,
      referenceId: expense.id,
      title: expense.description,
      subtitle: expense.category,
      occurredAt: expense.expenseDate,
    });
    saveState(state);
    return expense;
  },

  updateExpense(id: string, patch: UpdateExpenseInput): Expense {
    const state = loadState();
    const idx = state.expenses.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('Expense not found');
    const updated: Expense = {
      ...state.expenses[idx],
      ...patch,
    };
    state.expenses[idx] = updated;
    saveState(state);
    return updated;
  },

  voidExpense(id: string, reason: string): void {
    const state = loadState();
    const idx = state.expenses.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('Expense not found');
    const exp = state.expenses[idx];
    if (exp.status === 'voided') throw new Error('Expense is already voided');

    const now = new Date().toISOString();
    state.expenses[idx].status = 'voided';
    state.expenses[idx].voidedAt = now;
    state.expenses[idx].voidReason = reason;

    // Compensating ledger entry (refund of expense out)
    state.transactions.unshift({
      id: `tx-${crypto.randomUUID()}`,
      transactionType: 'expense_void',
      direction: 'in',
      amount: exp.amount,
      paymentMethod: exp.paymentMethod,
      referenceId: exp.id,
      title: `إلغاء مصروف - ${exp.description}`,
      subtitle: `سبب الإلغاء: ${reason}`,
      occurredAt: now,
    });

    saveState(state);
  },

  // Customer Management
  listCustomers(includeArchived = false): Customer[] {
    const state = loadState();
    return state.customers.filter((c) => includeArchived || !c.isArchived);
  },

  getCustomer(id: string): Customer | null {
    return loadState().customers.find((c) => c.id === id) ?? null;
  },

  createCustomer(input: CreateCustomerInput): Customer {
    const state = loadState();
    const now = new Date().toISOString();
    const customer: Customer = {
      id: `cust-${crypto.randomUUID()}`,
      organizationId: state.settings.organizationId,
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      address: input.address?.trim() || null,
      notes: input.notes?.trim() || null,
      isArchived: false,
      totalPurchases: 0,
      outstandingBalance: 0,
      lastTransactionDate: null,
      createdAt: now,
      updatedAt: now,
    };
    state.customers.unshift(customer);
    saveState(state);
    return customer;
  },

  updateCustomer(id: string, patch: UpdateCustomerInput): Customer {
    const state = loadState();
    const idx = state.customers.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Customer not found');
    const updated: Customer = {
      ...state.customers[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    state.customers[idx] = updated;
    saveState(state);
    return updated;
  },

  archiveCustomer(id: string): void {
    const state = loadState();
    const idx = state.customers.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Customer not found');
    state.customers[idx].isArchived = true;
    state.customers[idx].updatedAt = new Date().toISOString();
    saveState(state);
  },

  // RBAC & Members
  listMembers(): OrganizationMember[] {
    return loadState().members;
  },

  getCurrentUserRole(): OrganizationRole {
    return loadState().currentUserRole;
  },

  setCurrentUserRole(role: OrganizationRole): void {
    const state = loadState();
    state.currentUserRole = role;
    saveState(state);
  },

  updateMemberRole(memberId: string, newRole: OrganizationRole): void {
    const state = loadState();
    const idx = state.members.findIndex((m) => m.id === memberId);
    if (idx === -1) throw new Error('Member not found');
    if (state.members[idx].role === 'owner' && newRole !== 'owner') {
      throw new Error('Owner role cannot be removed');
    }
    state.members[idx].role = newRole;
    saveState(state);
  },

  inviteMember(email: string, role: OrganizationRole): OrganizationMember {
    const state = loadState();
    const now = new Date().toISOString();
    const member: OrganizationMember = {
      id: `mem-${crypto.randomUUID()}`,
      organizationId: state.settings.organizationId,
      userId: `usr-${crypto.randomUUID().slice(0, 8)}`,
      userEmail: email.trim().toLowerCase(),
      fullName: email.split('@')[0],
      role,
      status: 'invited',
      joinedAt: now,
    };
    state.members.push(member);
    saveState(state);
    return member;
  },

  removeMember(memberId: string): void {
    const state = loadState();
    const member = state.members.find((m) => m.id === memberId);
    if (!member) throw new Error('Member not found');
    if (member.role === 'owner') throw new Error('Cannot remove organization owner');
    state.members = state.members.filter((m) => m.id !== memberId);
    saveState(state);
  },

  listTransactions(): LedgerTransaction[] {
    return loadState().transactions;
  },
};
