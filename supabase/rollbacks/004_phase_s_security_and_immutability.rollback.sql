-- Rollback for Migration 004: Phase S Security Hardening, Immutability & Rate Limiting

drop function if exists public.record_customer_payment_atomic(uuid, uuid, numeric, text, uuid, text, timestamptz, text);
drop function if exists public.update_expense_atomic(uuid, uuid, numeric, text, text, text, text, timestamptz, text, text);

drop trigger if exists trg_sales_immutable on public.sales;
drop trigger if exists trg_sale_items_immutable on public.sale_items;
drop trigger if exists trg_expenses_immutable on public.expenses;
drop trigger if exists trg_payments_immutable on public.payments;
drop trigger if exists trg_transactions_immutable on public.transactions;
drop trigger if exists trg_inv_movements_immutable on public.inventory_movements;
drop function if exists public.enforce_financial_immutability();

-- Restore prior permissive member policies (from 001)
drop policy if exists "sales_member_select" on public.sales;
create policy "sales_member_all" on public.sales for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

drop policy if exists "sale_items_member_select" on public.sale_items;
create policy "sale_items_member_all" on public.sale_items for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

drop policy if exists "expenses_member_select" on public.expenses;
create policy "expenses_member_all" on public.expenses for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

drop policy if exists "payments_member_select" on public.payments;
create policy "payments_member_all" on public.payments for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

drop policy if exists "transactions_member_select" on public.transactions;
create policy "transactions_member_all" on public.transactions for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

drop policy if exists "inv_movements_member_select" on public.inventory_movements;
create policy "inv_movements_member_select" on public.inventory_movements for select using (public.is_org_member(organization_id));
create policy "inv_movements_member_insert" on public.inventory_movements for insert with check (public.is_org_member(organization_id) and user_id = auth.uid());

drop policy if exists "products_member_select" on public.products;
drop policy if exists "products_perm_insert" on public.products;
drop policy if exists "products_perm_update" on public.products;
drop policy if exists "products_perm_delete" on public.products;
create policy "products_member_all" on public.products for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));

drop policy if exists "customers_member_select" on public.customers;
drop policy if exists "customers_perm_insert" on public.customers;
drop policy if exists "customers_perm_update" on public.customers;
drop policy if exists "customers_perm_delete" on public.customers;
create policy "customers_member_all" on public.customers for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id) and user_id = auth.uid());

drop function if exists public.check_voice_rate_limit(uuid, integer, integer, integer);
drop table if exists public.voice_rate_limits;

drop index if exists public.idx_payments_org_idempotency;
alter table public.payments drop column if exists idempotency_key;
