-- Whisper Ledger Atomic RPC Functions
-- Ensures atomic sale + inventory deduction + payment + ledger + audit logging

create or replace function public.bootstrap_user_workspace(
  p_org_name text default 'My Business',
  p_currency text default 'EGP',
  p_language text default 'ar'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.profiles (id, preferred_language)
  values (v_user_id, case when p_language in ('ar', 'en') then p_language else 'ar' end)
  on conflict (id) do nothing;

  select organization_id into v_org_id
  from public.organization_members
  where user_id = v_user_id
  limit 1;

  if v_org_id is not null then
    return v_org_id;
  end if;

  insert into public.organizations (name, owner_id, currency)
  values (coalesce(nullif(trim(p_org_name), ''), 'My Business'), v_user_id, coalesce(nullif(trim(p_currency), ''), 'EGP'))
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, v_user_id, 'owner');

  insert into public.settings (organization_id, currency)
  values (v_org_id, coalesce(nullif(trim(p_currency), ''), 'EGP'));

  return v_org_id;
end;
$$;

create or replace function public.create_sale_atomic(
  p_organization_id uuid,
  p_items jsonb,
  p_discount numeric default 0,
  p_amount_paid numeric default 0,
  p_payment_method text default 'cash',
  p_customer_name text default null,
  p_notes text default null,
  p_sale_date timestamptz default now(),
  p_source text default 'manual',
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_allow_negative boolean := false;
  v_existing_sale_id uuid;
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_product_name text;
  v_qty numeric(14,3);
  v_unit_price numeric(14,2);
  v_line_total numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_discount numeric(14,2) := coalesce(p_discount, 0);
  v_total numeric(14,2);
  v_amount_paid numeric(14,2) := coalesce(p_amount_paid, 0);
  v_remaining numeric(14,2);
  v_prev_stock numeric(14,3);
  v_new_stock numeric(14,3);
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_sale_id
    from public.sales
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing_sale_id is not null then
      return v_existing_sale_id;
    end if;
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Sale must contain at least one item';
  end if;

  select coalesce(allow_negative_stock, false) into v_allow_negative
  from public.settings
  where organization_id = p_organization_id;

  -- First pass: compute subtotal deterministically
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::numeric(14,3);
    v_unit_price := (v_item->>'unit_price')::numeric(14,2);
    if v_qty <= 0 then
      raise exception 'Quantity must be positive';
    end if;
    if v_unit_price < 0 then
      raise exception 'Unit price cannot be negative';
    end if;
    v_subtotal := v_subtotal + round(v_qty * v_unit_price, 2);
  end loop;

  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'Invalid discount amount';
  end if;

  v_total := round(v_subtotal - v_discount, 2);

  if v_amount_paid < 0 or v_amount_paid > v_total then
    raise exception 'Paid amount must be between 0 and total';
  end if;

  v_remaining := round(v_total - v_amount_paid, 2);

  insert into public.sales (
    organization_id, user_id, customer_name, subtotal, discount, total,
    amount_paid, remaining_balance, payment_method, sale_date, notes, source, idempotency_key
  )
  values (
    p_organization_id, v_user_id, nullif(trim(coalesce(p_customer_name, '')), ''),
    v_subtotal, v_discount, v_total, v_amount_paid, v_remaining,
    p_payment_method, coalesce(p_sale_date, now()), p_notes,
    case when p_source in ('manual', 'voice') then p_source else 'manual' end,
    p_idempotency_key
  )
  returning id into v_sale_id;

  -- Second pass: insert items and deduct inventory atomically
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(v_item->>'product_id', '')::uuid;
    v_product_name := coalesce(nullif(trim(v_item->>'product_name'), ''), 'Item');
    v_qty := (v_item->>'quantity')::numeric(14,3);
    v_unit_price := (v_item->>'unit_price')::numeric(14,2);
    v_line_total := round(v_qty * v_unit_price, 2);

    if v_product_id is not null then
      select current_stock, name into v_prev_stock, v_product_name
      from public.products
      where id = v_product_id and organization_id = p_organization_id
      for update;

      if not found then
        raise exception 'Product not found in organization';
      end if;

      v_new_stock := v_prev_stock - v_qty;
      if not v_allow_negative and v_new_stock < 0 then
        raise exception 'Insufficient stock for product %', v_product_name;
      end if;

      update public.products
      set current_stock = v_new_stock
      where id = v_product_id;

      insert into public.inventory_movements (
        organization_id, user_id, product_id, movement_type,
        quantity_change, previous_stock, new_stock, reference_id, reference_type, notes
      ) values (
        p_organization_id, v_user_id, v_product_id, 'sale_deduction',
        -v_qty, v_prev_stock, v_new_stock, v_sale_id, 'sale', p_notes
      );
    end if;

    insert into public.sale_items (
      organization_id, sale_id, product_id, product_name, quantity, unit_price, line_total
    ) values (
      p_organization_id, v_sale_id, v_product_id, v_product_name, v_qty, v_unit_price, v_line_total
    );
  end loop;

  if v_amount_paid > 0 then
    insert into public.payments (
      organization_id, user_id, sale_id, amount, payment_method, payment_date, notes
    ) values (
      p_organization_id, v_user_id, v_sale_id, v_amount_paid, p_payment_method, coalesce(p_sale_date, now()), p_notes
    );
  end if;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount, payment_method,
    reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'sale', 'in', v_amount_paid, p_payment_method,
    v_sale_id, coalesce(nullif(trim(coalesce(p_customer_name, '')), ''), 'Sale'), p_notes, coalesce(p_sale_date, now())
  );

  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'create_sale', 'sale', v_sale_id,
    jsonb_build_object('total', v_total, 'amount_paid', v_amount_paid, 'source', p_source)
  );

  return v_sale_id;
end;
$$;

create or replace function public.create_expense_atomic(
  p_organization_id uuid,
  p_amount numeric,
  p_category text,
  p_description text,
  p_payment_method text default 'cash',
  p_account text default 'cash_drawer',
  p_expense_date timestamptz default now(),
  p_notes text default null,
  p_source text default 'manual',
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
  v_expense_id uuid;
  v_amount numeric(14,2);
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if p_idempotency_key is not null then
    select id into v_existing_id
    from public.expenses
    where organization_id = p_organization_id and idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  v_amount := round(coalesce(p_amount, 0), 2);
  if v_amount <= 0 then
    raise exception 'Expense amount must be positive';
  end if;

  insert into public.expenses (
    organization_id, user_id, amount, category, description,
    payment_method, account, expense_date, notes, source, idempotency_key
  ) values (
    p_organization_id, v_user_id, v_amount, p_category, trim(p_description),
    p_payment_method, p_account, coalesce(p_expense_date, now()), p_notes,
    case when p_source in ('manual', 'voice') then p_source else 'manual' end,
    p_idempotency_key
  )
  returning id into v_expense_id;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    payment_method, reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'expense', 'out', v_amount,
    p_payment_method, v_expense_id, trim(p_description), p_category, coalesce(p_expense_date, now())
  );

  insert into public.audit_logs (
    organization_id, user_id, action, entity_type, entity_id, metadata
  ) values (
    p_organization_id, v_user_id, 'create_expense', 'expense', v_expense_id,
    jsonb_build_object('amount', v_amount, 'category', p_category, 'source', p_source)
  );

  return v_expense_id;
end;
$$;

create or replace function public.adjust_inventory_atomic(
  p_organization_id uuid,
  p_product_id uuid,
  p_movement_type text,
  p_quantity_change numeric,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_allow_negative boolean := false;
  v_prev_stock numeric(14,3);
  v_new_stock numeric(14,3);
  v_product_name text;
  v_movement_id uuid;
begin
  if v_user_id is null or not public.is_org_member(p_organization_id) then
    raise exception 'Unauthorized organization access';
  end if;

  if p_quantity_change = 0 then
    raise exception 'Quantity change cannot be zero';
  end if;

  select coalesce(allow_negative_stock, false) into v_allow_negative
  from public.settings
  where organization_id = p_organization_id;

  select current_stock, name into v_prev_stock, v_product_name
  from public.products
  where id = p_product_id and organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Product not found';
  end if;

  v_new_stock := v_prev_stock + p_quantity_change;
  if not v_allow_negative and v_new_stock < 0 then
    raise exception 'Stock cannot become negative for %', v_product_name;
  end if;

  update public.products
  set current_stock = v_new_stock
  where id = p_product_id;

  insert into public.inventory_movements (
    organization_id, user_id, product_id, movement_type,
    quantity_change, previous_stock, new_stock, notes
  ) values (
    p_organization_id, v_user_id, p_product_id, p_movement_type,
    p_quantity_change, v_prev_stock, v_new_stock, p_notes
  )
  returning id into v_movement_id;

  insert into public.transactions (
    organization_id, user_id, transaction_type, direction, amount,
    reference_id, title, subtitle, occurred_at
  ) values (
    p_organization_id, v_user_id, 'stock_movement', 'neutral', 0,
    v_movement_id, v_product_name, p_notes, now()
  );

  return v_movement_id;
end;
$$;
