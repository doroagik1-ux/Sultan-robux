-- Sultan Store — Production-Ready Supabase Schema, RLS & Storage Policies (Idempotent)
-- Admin role ditetapkan aman via auth.users.raw_app_meta_data -> '{"role":"admin"}'

create schema if not exists private;

-- Helper aman membaca role admin dari JWT app_metadata (tidak bisa diubah user sendiri)
create or replace function private.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- Trigger helper untuk updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  email text not null,
  whatsapp text not null default '',
  roblox_username text not null default '',
  roblox_user_id text not null default '',
  roblox_display_name text,
  roblox_avatar_url text,
  roblox_verified boolean not null default false,
  avatar_theme text not null default 'cobalt' check (avatar_theme in ('cobalt', 'obsidian', 'emerald', 'violet')),
  notifications_enabled boolean not null default true,
  promo_alerts_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Trigger otomatis buat baris profile saat user baru mendaftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, email, whatsapp, roblox_username)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'whatsapp', ''),
    coalesce(new.raw_user_meta_data ->> 'roblox_username', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. PRODUCTS
-- ============================================================================
create table if not exists public.products (
  id text primary key,
  robux_amount integer not null check (robux_amount > 0),
  name text not null,
  short_desc text not null,
  description text not null,
  price integer not null check (price >= 0),
  original_price integer check (original_price is null or original_price >= price),
  badge text check (badge is null or badge in ('Populer', 'Hemat', 'Custom')),
  stack_style text not null default 'single' check (stack_style in ('single', 'double', 'stack', 'mega')),
  featured boolean not null default false,
  in_stock boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "products_public_read" on public.products;
create policy "products_public_read"
  on public.products for select
  to anon, authenticated
  using (true);

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert"
  on public.products for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update"
  on public.products for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete"
  on public.products for delete
  to authenticated
  using ((select private.is_admin()));

-- ============================================================================
-- 3. PROMOS
-- ============================================================================
create table if not exists public.promos (
  id text primary key,
  code text not null unique,
  title text not null,
  description text not null,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  value integer not null check (value > 0),
  min_spend integer not null default 0 check (min_spend >= 0),
  active boolean not null default true,
  expires_label text not null default '31 Des 2026',
  created_at timestamptz not null default now()
);

alter table public.promos enable row level security;

drop policy if exists "promos_read_active_or_admin" on public.promos;
create policy "promos_read_active_or_admin"
  on public.promos for select
  to anon, authenticated
  using (active = true or (select private.is_admin()));

drop policy if exists "promos_admin_write" on public.promos;
create policy "promos_admin_write"
  on public.promos for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ============================================================================
-- 4. ORDERS
-- ============================================================================
create table if not exists public.orders (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  product_id text not null,
  product_name text not null,
  robux_amount integer not null check (robux_amount > 0),
  quantity integer not null default 1 check (quantity > 0),
  unit_price integer not null check (unit_price >= 0),
  discount_amount integer not null default 0 check (discount_amount >= 0),
  promo_code text,
  total_price integer not null check (total_price >= 0),
  roblox_username text not null,
  roblox_user_id text not null,
  roblox_display_name text,
  roblox_avatar_url text,
  delivery_method text not null default 'gamepass' check (delivery_method in ('gamepass', 'group_payout')),
  gamepass_price integer,
  gamepass_id text,
  gamepass_url text,
  gamepass_name text,
  payment_method text not null check (payment_method in ('bca', 'qris', 'ewallet')),
  status text not null default 'waiting_proof'
    check (status in ('waiting_proof', 'payment_received', 'processing', 'robux_sent', 'completed')),
  timeline jsonb not null default '[]'::jsonb,
  proof jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_roblox_username_lower on public.orders(lower(roblox_username));
create index if not exists idx_orders_created_at_desc on public.orders(created_at desc);

alter table public.orders enable row level security;

drop policy if exists "orders_select_own_or_admin" on public.orders;
create policy "orders_select_own_or_admin"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

drop policy if exists "orders_insert_authenticated_or_guest" on public.orders;
create policy "orders_insert_authenticated_or_guest"
  on public.orders for insert
  to anon, authenticated
  with check (
    (user_id is null) or ((select auth.uid()) = user_id)
  );

drop policy if exists "orders_update_owner_proof_or_admin" on public.orders;
create policy "orders_update_owner_proof_or_admin"
  on public.orders for update
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()))
  with check ((select auth.uid()) = user_id or (select private.is_admin()));

drop policy if exists "orders_delete_admin_only" on public.orders;
create policy "orders_delete_admin_only"
  on public.orders for delete
  to authenticated
  using ((select private.is_admin()));

-- ============================================================================
-- 5. NOTIFICATIONS
-- ============================================================================
create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  order_id text references public.orders(id) on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_unread
  on public.notifications(user_id, created_at desc) where read = false;

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "notifications_insert_own_or_admin" on public.notifications;
create policy "notifications_insert_own_or_admin"
  on public.notifications for insert
  to authenticated
  with check ((select auth.uid()) = user_id or (select private.is_admin()));

-- ============================================================================
-- 6. STORAGE BUCKET: PAYMENT PROOFS (PRIVATE + RLS)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-proofs',
  'payment-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "proofs_insert_own_folder" on storage.objects;
create policy "proofs_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "proofs_select_own_or_admin" on storage.objects;
create policy "proofs_select_own_or_admin"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin())
    )
  );

drop policy if exists "proofs_update_own_folder" on storage.objects;
create policy "proofs_update_own_folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "proofs_delete_admin_only" on storage.objects;
create policy "proofs_delete_admin_only"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (select private.is_admin())
  );

-- ============================================================================
-- 7. EXPLICIT LEAST-PRIVILEGE GRANTS FOR SUPABASE DATA API (PostgREST)
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant execute on function private.is_admin() to authenticated, service_role;

grant all on table public.profiles, public.products, public.promos, public.orders, public.notifications to service_role;

grant select on table public.products, public.promos to anon, authenticated;
grant insert, update, delete on table public.products, public.promos to authenticated;

grant select, insert, update on table public.profiles, public.notifications to authenticated;

grant insert on table public.orders to anon;
grant select, insert, update, delete on table public.orders to authenticated;

notify pgrst, 'reload schema';
