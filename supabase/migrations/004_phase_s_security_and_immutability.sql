-- Whisper Ledger Migration 004: Phase S Security Hardening, Immutability & Rate Limiting
-- Forward migration (do not modify 001-003)

-- 1. Add idempotency_key to payments for idempotent customer payments
alter table public.payments
  add column if not exists idempotency_key text;

create unique index if not exists idx_payments_org_idempotency
  on public.payments(organization_id, idempotency_key)
  where idempotency_key is not null;

-- 2. Database-backed rate limits for serverless voice route (per-user and per-organization)
create table if not exists public.voice_rate_limits (
  scope_key text primary key,
  window_start timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.voice_rate_limits enable row level security;
-- No direct member policies on voice_rate_limits; only accessed via security-definer RPC.

create or replace function public.check_voice_rate_limit(
  p_organization_id uuid,
  p_user_limit integer default 20,
  p_org_limit integer default 120,
  p_window_seconds integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_user_key text;
  v_org_key text;
  v_user_count integer;
  v_org_count integer;
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  v_user_key := 'user:' || v_user_id::text;
  v_org_key := 'org:' || p_organization_id::text;

  insert into public.voice_rate_limits (scope_key, window_start, request_count, updated_at)
  values (v_user_key, v_now, 1, v_now)
  on conflict (scope_key) do update
  set
    request_count = case
      when voice_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now then 1
      else voice_rate_limits.request_count + 1
    end,
    window_start = case
      when voice_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now then v_now
      else voice_rate_limits.window_start
    end,
    updated_at = v_now
  returning request_count into v_user_count;

  if v_user_count > p_user_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'user_rate_limit',
      'user_count', v_user_count,
      'org_count', 0
    );
  end if;

  insert into public.voice_rate_limits (scope_key, window_start, request_count, updated_at)
  values (v_org_key, v_now, 1, v_now)
  on conflict (scope_key) do update
  set
    request_count = case
      when voice_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now then 1
      else voice_rate_limits.request_count + 1
    end,
    window_start = case
      when voice_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now then v_now
      else voice_rate_limits.window_start
    end,
    updated_at = v_now
  returning request_count into v_org_count;

  if v_org_count > p_org_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'org_rate_limit',
      'user_count', v_user_count,
      'org_count', v_org_count
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'user_count', v_user_count,
    'org_count', v_org_count
  );
end;
$$;

-- 3. Tighten RLS policies on financial and inventory movement tables (SELECT only for members)
drop policy if exists "sales_member_all" on public.sales;
drop policy if exists "sales_member_select" on public.sales;
create policy "sales_member_select" on public.sales
  for select using (public.is_org_member(organization_id));

drop policy if exists "sale_items_member_all" on public.sale_items;
drop policy if exists "sale_items_member_select" on public.sale_items;
create policy "sale_items_member_select" on public.sale_items
  for select using (public.is_org_member(organization_id));

drop policy if exists "expenses_member_all" on public.expenses;
drop policy if exists "expenses_member_select" on public.expenses;
create policy "expenses_member_select" on public.expenses
  for select using (public.is_org_member(organization_id));

drop policy if exists "payments_member_all" on public.payments;
drop policy if exists "payments_member_select" on public.payments;
create policy "payments_member_select" on public.payments
  for select using (public.is_org_member(organization_id));

drop policy if exists "transactions_member_all" on public.transactions;
drop policy if exists "transactions_member_select" on public.transactions;
create policy "transactions_member_select" on public.transactions
  for select using (public.is_org_member(organization_id));

drop policy if exists "inv_movements_member_insert" on public.inventory_movements;
drop policy if exists "inv_movements_member_select" on public.inventory_movements;
create policy "inv_movements_member_select" on public.inventory_movements
  for select using (public.is_org_member(organization_id));

-- 4. Split write policies for products and customers by has_org_permission
drop policy if exists "products_member_all" on public.products;
drop policy if exists "products_member_select" on public.products;
drop policy if exists "products_perm_insert" on public.products;
drop policy if exists "products_perm_update" on public.products;
drop policy if exists "products_perm_delete" on public.products;

create policy "products_member_select" on public.products
  for select using (public.is_org_member(organization_id));
create policy "products_perm_insert" on public.products
  for insert with check (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'products.create')
  );
create policy "products_perm_update" on public.products
  for update
  using (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'products.update')
  )
  with check (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'products.update')
  );
create policy "products_perm_delete" on public.products
  for delete using (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'products.delete')
  );

drop policy if exists "customers_member_all" on public.customers;
drop policy if exists "customers_member_select" on public.customers;
drop policy if exists "customers_perm_insert" on public.customers;
drop policy if exists "customers_perm_update" on public.customers;
drop policy if exists "customers_perm_delete" on public.customers;

create policy "customers_member_select" on public.customers
  for select using (public.is_org_member(organization_id));
create policy "customers_perm_insert" on public.customers
  for insert with check (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'customers.create')
    and user_id = auth.uid()
  );
create policy "customers_perm_update" on public.customers
  for update
  using (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'customers.update')
  )
  with check (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'customers.update')
  );
create policy "customers_perm_delete" on public.customers
  for delete using (
    public.is_org_member(organization_id)
    and public.has_org_permission(organization_id, 'customers.delete')
  );

-- 5. Database-level immutability triggers for posted financial & movement rows
create or replace function public.enforce_financial_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Posted financial and inventory records are immutable and cannot be deleted (table: %)', tg_table_name;
  end if;

  if tg_op = 'UPDATE' then
    if tg_table_name in ('sales', 'expenses')
       and current_setting('app.allow_void_transition', true) = 'true'
       and old.status = 'active'
       and new.status = 'voided'
    then
      return new;
    end if;

    raise exception 'Posted financial and inventory rows cannot be updated directly (table: %)', tg_table_name;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sales_immutable on public.sales;
create trigger trg_sales_immutable
  before update or delete on public.sales
  for each row execute function public.enforce_financial_immutability();

drop trigger if exists trg_sale_items_immutable on public.sale_items;
create trigger trg_sale_items_immutable
  before update or delete on public.sale_items
  for each row execute function public.enforce_financial_immutability();

drop trigger if exists trg_expenses_immutable on public.expenses;
create trigger trg_expenses_immutable
  before update or delete on public.expenses
  for each row execute function public.enforce_financial_immutability();

drop trigger if exists trg_payments_immutable on public.payments;
create trigger trg_payments_immutable
  before update or delete on public.payments
  for each row execute function public.enforce_financial_immutability();

drop trigger if exists trg_transactions_immutable on public.transactions;
create trigger trg_transactions_immutable
  before update or delete on public.transactions
  for each row execute function public.enforce_financial_immutability();

drop trigger if exists trg_inv_movements_immutable on public.inventory_movements;
create trigger trg_inv_movements_immutable
  before update or delete on public.inventory_movements
  for each row execute function public.enforce_financial_immutability();

-- 6. Update void_sale_atomic & void_expense_atomic to set local app.allow_void_transition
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

  perform set_config('app.allow_void_transition', 'true', true);

  update public.sales
  set status = 'voided',
      voided_at = now(),
      void_reason = trim(p_reason),
      voided_by = v_user_id,
      updated_at = now()
  where id = p_sale_id;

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

  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'void_sale', 'sale', p_sale_id,
    jsonb_build_object('reason', trim(p_reason), 'total', v_sale.total, 'amount_paid', v_sale.amount_paid)
  );
end;
$$;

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

  perform set_config('app.allow_void_transition', 'true', true);

  update public.expenses
  set status = 'voided',
      voided_at = now(),
      void_reason = trim(p_reason),
      voided_by = v_user_id,
      updated_at = now()
  where id = p_expense_id;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    payment_method, reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'expense', 'in', v_exp.amount,
    v_exp.payment_method, p_expense_id, 'إلغاء مصروف (استرداد) - ' || v_exp.description,
    'السبب: ' || trim(p_reason), now()
  );

  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'void_expense', 'expense', p_expense_id,
    jsonb_build_object('reason', trim(p_reason), 'amount', v_exp.amount, 'category', v_exp.category)
  );
end;
$$;

-- 7. S4: Atomic Expense Update via Reversal + Replacement Entry
create or replace function public.update_expense_atomic(
  p_organization_id uuid,
  p_expense_id uuid,
  p_amount numeric default null,
  p_category text default null,
  p_description text default null,
  p_payment_method text default null,
  p_account text default null,
  p_expense_date timestamptz default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_id uuid;
  v_old record;
  v_new_id uuid;
  v_new_amount numeric(14,2);
  v_new_cat text;
  v_new_desc text;
  v_new_pm text;
  v_new_acc text;
  v_new_date timestamptz;
  v_new_notes text;
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if not public.has_org_permission(p_organization_id, 'expenses.update') then
    raise exception 'Permission denied: expenses.update required';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_id
    from public.expenses
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  select * into v_old
  from public.expenses
  where id = p_expense_id and organization_id = p_organization_id
  for update;

  if v_old.id is null then
    raise exception 'Expense not found';
  end if;

  if v_old.status = 'voided' then
    raise exception 'Cannot update a voided expense';
  end if;

  v_new_amount := round(coalesce(p_amount, v_old.amount), 2);
  if v_new_amount <= 0 then
    raise exception 'Expense amount must be positive';
  end if;

  v_new_cat := coalesce(nullif(trim(coalesce(p_category, '')), ''), v_old.category);
  v_new_desc := coalesce(nullif(trim(coalesce(p_description, '')), ''), v_old.description);
  v_new_pm := coalesce(nullif(trim(coalesce(p_payment_method, '')), ''), v_old.payment_method);
  v_new_acc := coalesce(nullif(trim(coalesce(p_account, '')), ''), v_old.account);
  v_new_date := coalesce(p_expense_date, v_old.expense_date);
  v_new_notes := coalesce(p_notes, v_old.notes);

  perform set_config('app.allow_void_transition', 'true', true);

  -- 1. Void old expense and post reversal ledger entry
  update public.expenses
  set status = 'voided',
      voided_at = now(),
      void_reason = 'Reversed for expense correction',
      voided_by = v_user_id,
      updated_at = now()
  where id = p_expense_id;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    payment_method, reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'expense', 'in', v_old.amount,
    v_old.payment_method, p_expense_id, 'عكس مصروف للتعديل - ' || v_old.description,
    v_old.category, now()
  );

  -- 2. Insert replacement expense and new ledger entry
  insert into public.expenses (
    organization_id, user_id, amount, category, description,
    payment_method, account, expense_date, notes, source, idempotency_key
  ) values (
    p_organization_id, v_user_id, v_new_amount, v_new_cat, v_new_desc,
    v_new_pm, v_new_acc, v_new_date, v_new_notes, v_old.source, p_idempotency_key
  )
  returning id into v_new_id;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    payment_method, reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'expense', 'out', v_new_amount,
    v_new_pm, v_new_id, v_new_desc, v_new_cat, v_new_date
  );

  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'update_expense_reversal', 'expense', v_new_id,
    jsonb_build_object('replaced_expense_id', p_expense_id, 'old_amount', v_old.amount, 'new_amount', v_new_amount)
  );

  return v_new_id;
end;
$$;

-- 8. S4: Idempotent Atomic Customer Payment RPC
create or replace function public.record_customer_payment_atomic(
  p_organization_id uuid,
  p_customer_id uuid,
  p_amount numeric,
  p_payment_method text default 'cash',
  p_sale_id uuid default null,
  p_notes text default null,
  p_payment_date timestamptz default now(),
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_id uuid;
  v_customer_name text;
  v_amount numeric(14,2);
  v_payment_id uuid;
  v_sale_org uuid;
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if not public.has_org_permission(p_organization_id, 'payments.create') then
    raise exception 'Permission denied: payments.create required';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_id
    from public.payments
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  v_amount := round(coalesce(p_amount, 0), 2);
  if v_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  select name into v_customer_name
  from public.customers
  where id = p_customer_id and organization_id = p_organization_id;

  if v_customer_name is null then
    raise exception 'Customer not found in organization';
  end if;

  if p_sale_id is not null then
    select organization_id into v_sale_org
    from public.sales
    where id = p_sale_id;
    if v_sale_org is distinct from p_organization_id then
      raise exception 'Sale not found in organization';
    end if;
  end if;

  insert into public.payments (
    organization_id, user_id, sale_id, customer_id, amount,
    payment_method, payment_date, notes, idempotency_key
  ) values (
    p_organization_id, v_user_id, p_sale_id, p_customer_id, v_amount,
    coalesce(nullif(trim(coalesce(p_payment_method, '')), ''), 'cash'),
    coalesce(p_payment_date, now()), p_notes, p_idempotency_key
  )
  returning id into v_payment_id;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    payment_method, reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'payment', 'in', v_amount,
    coalesce(nullif(trim(coalesce(p_payment_method, '')), ''), 'cash'),
    v_payment_id, 'تحصيل من عميل - ' || v_customer_name, p_notes, coalesce(p_payment_date, now())
  );

  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'record_customer_payment', 'payment', v_payment_id,
    jsonb_build_object('customer_id', p_customer_id, 'amount', v_amount, 'sale_id', p_sale_id)
  );

  return v_payment_id;
end;
$$;
