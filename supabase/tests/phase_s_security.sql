-- Phase S5: Postgres Security, RLS, RBAC, Immutability & Idempotency Test Suite
-- Run against a separate test Supabase project or local Postgres instance (NEVER production).
\set ON_ERROR_STOP on

-- Note: On a standalone local Postgres instance without Supabase Auth, create a minimal auth.users/auth.uid() shim first.

-- Seed 2 organizations and users per role
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'owner-a@test.local'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'cashier-a@test.local'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'accountant-a@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'owner-b@test.local')
on conflict (id) do nothing;

insert into public.organizations (id, name, owner_id, currency) values
  ('11111111-1111-4111-8111-111111111111', 'Org A', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'EGP'),
  ('22222222-2222-4222-8222-222222222222', 'Org B', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'EGP')
on conflict (id) do nothing;

insert into public.settings (organization_id, currency) values
  ('11111111-1111-4111-8111-111111111111', 'EGP'),
  ('22222222-2222-4222-8222-222222222222', 'EGP')
on conflict (organization_id) do nothing;

insert into public.organization_members (organization_id, user_id, role, status) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'owner', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'cashier', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'accountant', 'active'),
  ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'owner', 'active')
on conflict (organization_id, user_id) do nothing;

insert into public.products (id, organization_id, user_id, name, selling_price, cost_price, current_stock)
values (
  '33333333-3333-4333-8333-333333333331',
  '11111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'Test Item A', 100, 60, 20
)
on conflict (id) do nothing;

insert into public.customers (id, organization_id, user_id, name)
values (
  '44444444-4444-4444-8444-444444444441',
  '11111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'Customer A'
)
on conflict (id) do nothing;

do $$
declare
  v_sale_id uuid;
  v_sale_id_replay uuid;
  v_exp_id uuid;
  v_exp_id_replay uuid;
  v_exp_upd_id uuid;
  v_exp_upd_replay uuid;
  v_pay_id uuid;
  v_pay_replay uuid;
  v_cnt integer;
  v_rl jsonb;
  v_denied boolean;
begin
  -- 1. Cashier A creates a sale via security-definer RPC & idempotency replay returns same id
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', true);

  v_sale_id := public.create_sale_atomic(
    '11111111-1111-4111-8111-111111111111',
    '[{"product_id":"33333333-3333-4333-8333-333333333331","product_name":"Test Item A","quantity":2,"unit_price":100}]'::jsonb,
    0, 200, 'cash', 'Customer A', 'voice sale', now(), 'voice', 'idem-sale-1'
  );
  v_sale_id_replay := public.create_sale_atomic(
    '11111111-1111-4111-8111-111111111111',
    '[{"product_id":"33333333-3333-4333-8333-333333333331","product_name":"Test Item A","quantity":2,"unit_price":100}]'::jsonb,
    0, 200, 'cash', 'Customer A', 'voice sale', now(), 'voice', 'idem-sale-1'
  );
  if v_sale_id is distinct from v_sale_id_replay then
    raise exception 'FAIL: Sale idempotency replay returned different id';
  end if;

  -- 2. Cashier A (without sales.void) CANNOT void sale
  v_denied := false;
  begin
    perform public.void_sale_atomic('11111111-1111-4111-8111-111111111111', v_sale_id, 'unauthorized void');
  exception when others then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: Cashier was allowed to void sale';
  end if;

  -- 3. Cashier A CANNOT write directly to financial tables (RLS blocks)
  v_denied := false;
  begin
    insert into public.sales (organization_id, user_id, subtotal, total, amount_paid, remaining_balance)
    values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 50, 50, 50, 0);
  exception when others then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: Direct insert into sales was not blocked by RLS';
  end if;

  -- 4. Accountant A creates expense, updates it via reversal RPC, and records customer payment (idempotent)
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', true);
  v_exp_id := public.create_expense_atomic(
    '11111111-1111-4111-8111-111111111111', 150, 'utilities', 'Electricity', 'cash', 'cash_drawer', now(), null, 'voice', 'idem-exp-1'
  );
  v_exp_id_replay := public.create_expense_atomic(
    '11111111-1111-4111-8111-111111111111', 150, 'utilities', 'Electricity', 'cash', 'cash_drawer', now(), null, 'voice', 'idem-exp-1'
  );
  if v_exp_id is distinct from v_exp_id_replay then
    raise exception 'FAIL: Expense idempotency replay failed';
  end if;

  v_exp_upd_id := public.update_expense_atomic(
    '11111111-1111-4111-8111-111111111111', v_exp_id, 200, null, null, null, null, null, null, 'idem-exp-upd-1'
  );
  v_exp_upd_replay := public.update_expense_atomic(
    '11111111-1111-4111-8111-111111111111', v_exp_id, 200, null, null, null, null, null, null, 'idem-exp-upd-1'
  );
  if v_exp_upd_id is distinct from v_exp_upd_replay then
    raise exception 'FAIL: update_expense_atomic idempotency replay failed';
  end if;

  v_pay_id := public.record_customer_payment_atomic(
    '11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444441', 300, 'cash', null, 'Payment', now(), 'idem-pay-1'
  );
  v_pay_replay := public.record_customer_payment_atomic(
    '11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444441', 300, 'cash', null, 'Payment', now(), 'idem-pay-1'
  );
  if v_pay_id is distinct from v_pay_replay then
    raise exception 'FAIL: record_customer_payment_atomic idempotency replay failed';
  end if;

  -- 5. Owner A voids the sale via RPC
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', true);
  perform public.void_sale_atomic('11111111-1111-4111-8111-111111111111', v_sale_id, 'Owner void test');

  -- 6. Cross-tenant isolation: Owner B sees 0 rows in Org A and cannot write to Org A
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', true);
  select count(*) into v_cnt from public.sales where organization_id = '11111111-1111-4111-8111-111111111111';
  if v_cnt <> 0 then
    raise exception 'FAIL: Cross-tenant read leaked % sales rows', v_cnt;
  end if;

  v_denied := false;
  begin
    insert into public.products (organization_id, user_id, name, selling_price, cost_price, current_stock)
    values ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'Hack Item', 1, 1, 1);
  exception when others then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: Cross-tenant product insert was not blocked';
  end if;

  -- 7. Rate limit RPC enforcement
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', true);
  v_rl := public.check_voice_rate_limit('11111111-1111-4111-8111-111111111111', 2, 10, 60);
  if (v_rl->>'allowed')::boolean is not true then raise exception 'FAIL: RL call 1 should pass'; end if;
  v_rl := public.check_voice_rate_limit('11111111-1111-4111-8111-111111111111', 2, 10, 60);
  if (v_rl->>'allowed')::boolean is not true then raise exception 'FAIL: RL call 2 should pass'; end if;
  v_rl := public.check_voice_rate_limit('11111111-1111-4111-8111-111111111111', 2, 10, 60);
  if (v_rl->>'allowed')::boolean is not false then raise exception 'FAIL: RL call 3 should be rejected'; end if;

  -- 8. Direct UPDATE/DELETE immutability even as postgres owner
  reset role;
  v_denied := false;
  begin
    update public.sales set total = 9999 where id = v_sale_id;
  exception when others then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: Direct UPDATE on sales.total was not blocked by immutability trigger';
  end if;

  v_denied := false;
  begin
    delete from public.transactions where organization_id = '11111111-1111-4111-8111-111111111111';
  exception when others then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'FAIL: Direct DELETE on transactions was not blocked by immutability trigger';
  end if;

  raise notice 'ALL_PHASE_S_PG_TESTS_PASSED';
end $$;
