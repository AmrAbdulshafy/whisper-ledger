-- Whisper Ledger Migration 003: Enterprise RBAC, Customer Extensions, and Safe Financial Void Workflows
-- Backward-compatible schema additions with zero data loss

-- 1. Extend Sales table for safe voiding
alter table public.sales
  add column if not exists status text not null default 'active' check (status in ('active', 'voided')),
  add column if not exists voided_at timestamptz,
  add column if not exists void_reason text,
  add column if not exists voided_by uuid references auth.users(id);

-- 2. Extend Expenses table for safe voiding
alter table public.expenses
  add column if not exists status text not null default 'active' check (status in ('active', 'voided')),
  add column if not exists voided_at timestamptz,
  add column if not exists void_reason text,
  add column if not exists voided_by uuid references auth.users(id);

-- 3. Extend Customers table
alter table public.customers
  add column if not exists is_archived boolean not null default false,
  add column if not exists email text,
  add column if not exists address text;

-- 4. Upgrade Organization Members with 7 enterprise roles and status
alter table public.organization_members
  drop constraint if exists organization_members_role_check;

alter table public.organization_members
  add constraint organization_members_role_check
  check (role in ('owner', 'admin', 'manager', 'accountant', 'cashier', 'inventory_clerk', 'viewer', 'member'));

alter table public.organization_members
  add column if not exists status text not null default 'active' check (status in ('active', 'invited', 'suspended'));

-- 5. Extend Inventory Movement types for void reversals
alter table public.inventory_movements
  drop constraint if exists inventory_movements_movement_type_check;

alter table public.inventory_movements
  add constraint inventory_movements_movement_type_check
  check (movement_type in ('addition', 'reduction', 'adjustment', 'sale_deduction', 'sale_void_reversal', 'initial'));

-- 6. Helper: Get Current User Role
create or replace function public.get_user_role(p_org_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role
  from public.organization_members
  where organization_id = p_org_id and user_id = auth.uid() and status = 'active';

  return coalesce(v_role, 'viewer');
end;
$$;

-- 7. Helper: Permission Checker
create or replace function public.has_org_permission(p_org_id uuid, p_permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role
  from public.organization_members
  where organization_id = p_org_id and user_id = auth.uid() and status = 'active';

  if v_role is null then
    return false;
  end if;

  if v_role = 'owner' then
    return true;
  end if;

  if v_role = 'admin' then
    return p_permission <> 'users.remove_owner';
  end if;

  if v_role = 'manager' then
    return p_permission in (
      'dashboard.view', 'products.view', 'products.create', 'products.update', 'products.view_cost',
      'inventory.view', 'inventory.receive', 'inventory.adjust', 'inventory.view_movements',
      'customers.view', 'customers.create', 'customers.update', 'customers.view_balance',
      'sales.view', 'sales.create', 'sales.update', 'sales.view_all', 'expenses.view', 'reports.view'
    );
  end if;

  if v_role = 'accountant' then
    return p_permission in (
      'dashboard.view', 'products.view', 'products.view_cost', 'customers.view', 'customers.view_balance',
      'sales.view', 'sales.view_all', 'expenses.view', 'expenses.create', 'expenses.update', 'expenses.void',
      'payments.view', 'payments.create', 'payments.update', 'payments.reverse',
      'ledger.view', 'ledger.export', 'reports.view', 'reports.export'
    );
  end if;

  if v_role = 'cashier' then
    return p_permission in (
      'dashboard.view', 'products.view', 'customers.view', 'customers.create',
      'sales.view', 'sales.create', 'sales.view_own', 'payments.view', 'payments.create'
    );
  end if;

  if v_role = 'inventory_clerk' then
    return p_permission in (
      'dashboard.view', 'products.view', 'inventory.view', 'inventory.receive',
      'inventory.adjust', 'inventory.view_movements'
    );
  end if;

  if v_role = 'viewer' or v_role = 'member' then
    return p_permission in ('dashboard.view', 'products.view', 'sales.view', 'customers.view');
  end if;

  return false;
end;
$$;

-- 8. Atomic Void Sale RPC
create or replace function public.void_sale_atomic(
  p_organization_id uuid,
  p_sale_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_sale record;
  v_item record;
  v_prod record;
  v_new_stock numeric(14,3);
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if not public.has_org_permission(p_organization_id, 'sales.void') then
    raise exception 'Permission denied: sales.void required';
  end if;

  select * into v_sale
  from public.sales
  where id = p_sale_id and organization_id = p_organization_id;

  if v_sale.id is null then
    raise exception 'Sale not found';
  end if;

  if v_sale.status = 'voided' then
    raise exception 'Sale is already voided';
  end if;

  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Cancellation reason is required to void a sale';
  end if;

  -- 1. Mark sale as voided
  update public.sales
  set status = 'voided',
      voided_at = now(),
      void_reason = trim(p_reason),
      voided_by = v_user_id,
      updated_at = now()
  where id = p_sale_id;

  -- 2. Reverse inventory deductions for each item
  for v_item in (select * from public.sale_items where sale_id = p_sale_id) loop
    if v_item.product_id is not null then
      select * into v_prod from public.products where id = v_item.product_id for update;
      if v_prod.id is not null then
        v_new_stock := v_prod.current_stock + v_item.quantity;

        update public.products
        set current_stock = v_new_stock,
            updated_at = now()
        where id = v_prod.id;

        insert into public.inventory_movements (
          organization_id, user_id, product_id, movement_type,
          quantity_change, previous_stock, new_stock,
          reference_id, reference_type, notes
        ) values (
          p_organization_id, v_user_id, v_prod.id, 'sale_void_reversal',
          v_item.quantity, v_prod.current_stock, v_new_stock,
          p_sale_id, 'sale_void', 'Void sale reversal: ' || trim(p_reason)
        );
      end if;
    end if;
  end loop;

  -- 3. Insert compensating ledger transaction if cash was collected
  if v_sale.amount_paid > 0 then
    insert into public.transactions (
      organization_id, user_id, transaction_type, direction, amount,
      payment_method, reference_id, title, subtitle, occurred_at
    ) values (
      p_organization_id, v_user_id, 'sale', 'out', v_sale.amount_paid,
      v_sale.payment_method, p_sale_id, 'إلغاء بيع (رد مدفوعات) - ' || coalesce(v_sale.customer_name, 'عميل'),
      'السبب: ' || trim(p_reason), now()
    );
  end if;

  -- 4. Audit Log
  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'void_sale', 'sale', p_sale_id,
    jsonb_build_object('reason', trim(p_reason), 'total', v_sale.total, 'amount_paid', v_sale.amount_paid)
  );
end;
$$;

-- 9. Atomic Void Expense RPC
create or replace function public.void_expense_atomic(
  p_organization_id uuid,
  p_expense_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_exp record;
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if not public.has_org_permission(p_organization_id, 'expenses.void') then
    raise exception 'Permission denied: expenses.void required';
  end if;

  select * into v_exp
  from public.expenses
  where id = p_expense_id and organization_id = p_organization_id;

  if v_exp.id is null then
    raise exception 'Expense not found';
  end if;

  if v_exp.status = 'voided' then
    raise exception 'Expense is already voided';
  end if;

  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'Cancellation reason is required to void an expense';
  end if;

  -- 1. Mark expense as voided
  update public.expenses
  set status = 'voided',
      voided_at = now(),
      void_reason = trim(p_reason),
      voided_by = v_user_id,
      updated_at = now()
  where id = p_expense_id;

  -- 2. Insert compensating ledger transaction
  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    payment_method, reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'expense', 'in', v_exp.amount,
    v_exp.payment_method, p_expense_id, 'إلغاء مصروف (استرداد) - ' || v_exp.description,
    'السبب: ' || trim(p_reason), now()
  );

  -- 3. Audit Log
  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'void_expense', 'expense', p_expense_id,
    jsonb_build_object('reason', trim(p_reason), 'amount', v_exp.amount, 'category', v_exp.category)
  );
end;
$$;
