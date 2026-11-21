-- Whisper Ledger Initial Schema Migration
-- Normalized multi-tenant schema with strict RLS and numeric monetary precision

create extension if not exists "pgcrypto";

-- 1. Profiles (mirrors auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  preferred_language text not null default 'ar' check (preferred_language in ('ar', 'en')),
  preferred_theme text not null default 'system' check (preferred_theme in ('dark', 'light', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Organizations / Workspaces
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  owner_id uuid not null references auth.users(id) on delete restrict,
  currency text not null default 'EGP',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Organization Members
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- 4. Organization Settings
create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  currency text not null default 'EGP',
  allow_negative_stock boolean not null default false,
  voice_locale text not null default 'ar-EG' check (voice_locale in ('ar-EG', 'ar-SA', 'en-US')),
  low_stock_default_threshold numeric(14,3) not null default 5 check (low_stock_default_threshold >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(trim(name)) > 0),
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  sku text,
  name text not null check (char_length(trim(name)) > 0),
  description text,
  unit text not null default 'piece',
  cost_price numeric(14,2) not null default 0 check (cost_price >= 0),
  selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
  current_stock numeric(14,3) not null default 0,
  min_stock_threshold numeric(14,3) not null default 5 check (min_stock_threshold >= 0),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Inventory Movements
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete cascade,
  movement_type text not null check (movement_type in ('addition', 'reduction', 'adjustment', 'sale_deduction', 'initial')),
  quantity_change numeric(14,3) not null check (quantity_change <> 0),
  previous_stock numeric(14,3) not null,
  new_stock numeric(14,3) not null,
  reference_id uuid,
  reference_type text,
  notes text,
  created_at timestamptz not null default now()
);

-- 8. Sales
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text,
  subtotal numeric(14,2) not null check (subtotal >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total numeric(14,2) not null check (total >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  remaining_balance numeric(14,2) not null default 0 check (remaining_balance >= 0),
  payment_method text not null default 'cash' check (payment_method in ('cash', 'card', 'wallet', 'bank', 'credit', 'other')),
  sale_date timestamptz not null default now(),
  notes text,
  source text not null default 'manual' check (source in ('manual', 'voice')),
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_sale_discount_le_subtotal check (discount <= subtotal),
  constraint chk_sale_paid_le_total check (amount_paid <= total),
  unique (organization_id, idempotency_key)
);

-- 9. Sale Items
create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

-- 10. Expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  category text not null check (category in ('rent', 'salaries', 'transportation', 'utilities', 'purchases', 'marketing', 'maintenance', 'food', 'other')),
  description text not null check (char_length(trim(description)) > 0),
  payment_method text not null default 'cash' check (payment_method in ('cash', 'card', 'wallet', 'bank', 'credit', 'other')),
  account text not null default 'cash_drawer',
  expense_date timestamptz not null default now(),
  attachment_url text,
  notes text,
  source text not null default 'manual' check (source in ('manual', 'voice')),
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);

-- 11. Payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  sale_id uuid references public.sales(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'cash' check (payment_method in ('cash', 'card', 'wallet', 'bank', 'credit', 'other')),
  payment_date timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now()
);

-- 12. Unified Ledger Transactions
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  transaction_type text not null check (transaction_type in ('sale', 'expense', 'stock_movement', 'payment')),
  direction text not null check (direction in ('in', 'out', 'neutral')),
  amount numeric(14,2) not null default 0 check (amount >= 0),
  payment_method text check (payment_method in ('cash', 'card', 'wallet', 'bank', 'credit', 'other')),
  reference_id uuid,
  title text not null,
  subtitle text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 13. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_org_members_user on public.organization_members(user_id);
create index if not exists idx_products_org on public.products(organization_id) where is_archived = false;
create index if not exists idx_inv_movements_org_prod on public.inventory_movements(organization_id, product_id, created_at desc);
create index if not exists idx_sales_org_date on public.sales(organization_id, sale_date desc);
create index if not exists idx_sale_items_sale on public.sale_items(sale_id);
create index if not exists idx_expenses_org_date on public.expenses(organization_id, expense_date desc);
create index if not exists idx_transactions_org_date on public.transactions(organization_id, occurred_at desc);
create index if not exists idx_transactions_org_type on public.transactions(organization_id, transaction_type);

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at before update on public.organizations for each row execute function public.set_updated_at();

drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at before update on public.settings for each row execute function public.set_updated_at();

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at before update on public.products for each row execute function public.set_updated_at();

drop trigger if exists trg_sales_updated_at on public.sales;
create trigger trg_sales_updated_at before update on public.sales for each row execute function public.set_updated_at();

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at before update on public.expenses for each row execute function public.set_updated_at();

-- RLS Helper Functions
create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members
    where organization_id = p_org_id
      and user_id = auth.uid()
  );
$$;

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.settings enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.expenses enable row level security;
alter table public.payments enable row level security;
alter table public.transactions enable row level security;
alter table public.audit_logs enable row level security;

-- RLS Policies
create policy "profiles_select_own" on public.profiles for select using (id = auth.uid());
create policy "profiles_insert_own" on public.profiles for insert with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "organizations_select_member" on public.organizations for select using (public.is_org_member(id));
create policy "organizations_insert_owner" on public.organizations for insert with check (owner_id = auth.uid());
create policy "organizations_update_owner" on public.organizations for update using (owner_id = auth.uid());

create policy "org_members_select_member" on public.organization_members for select using (public.is_org_member(organization_id));
create policy "org_members_insert_self_owner" on public.organization_members for insert with check (
  user_id = auth.uid() and exists (
    select 1 from public.organizations o where o.id = organization_id and o.owner_id = auth.uid()
  )
);

create policy "settings_member_all" on public.settings for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "customers_member_all" on public.customers for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id) and user_id = auth.uid());
create policy "products_member_all" on public.products for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "inv_movements_member_select" on public.inventory_movements for select using (public.is_org_member(organization_id));
create policy "inv_movements_member_insert" on public.inventory_movements for insert with check (public.is_org_member(organization_id) and user_id = auth.uid());
create policy "sales_member_all" on public.sales for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "sale_items_member_all" on public.sale_items for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "expenses_member_all" on public.expenses for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "payments_member_all" on public.payments for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "transactions_member_all" on public.transactions for all using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "audit_logs_member_select" on public.audit_logs for select using (public.is_org_member(organization_id));
create policy "audit_logs_member_insert" on public.audit_logs for insert with check (public.is_org_member(organization_id) and user_id = auth.uid());
