-- Sultan Store — Admin Stocker Accounts, Stock Ledger & Atomic Transfer Dispatch
-- Strict RLS (admin-only SELECT, API service_role-only mutations) following 0006 hardening.

-- ============================================================================
-- 1. STOCKER ACCOUNTS TABLE
-- ============================================================================
create table if not exists public.stocker_accounts (
  id text primary key,
  label text not null,
  roblox_username text not null,
  roblox_user_id text not null,
  roblox_display_name text,
  roblox_avatar_url text,
  group_id text,
  group_name text,
  stock_balance integer not null default 0 check (stock_balance >= 0),
  total_dispatched integer not null default 0 check (total_dispatched >= 0),
  is_primary boolean not null default false,
  active boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_stocker_accounts_roblox_username_lower
  on public.stocker_accounts (lower(roblox_username));

create index if not exists idx_stocker_accounts_active_primary
  on public.stocker_accounts (active, is_primary desc, created_at asc);

drop trigger if exists trg_stocker_accounts_updated_at on public.stocker_accounts;
create trigger trg_stocker_accounts_updated_at
  before update on public.stocker_accounts
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 2. STOCKER LEDGER TABLE (AUDIT TRAIL FOR TOPUPS & ORDER TRANSFERS)
-- ============================================================================
create table if not exists public.stocker_ledger (
  id text primary key,
  stocker_id text not null references public.stocker_accounts(id) on delete cascade,
  order_id text references public.orders(id) on delete set null,
  entry_type text not null check (entry_type in ('topup', 'dispatch', 'adjustment', 'refund')),
  amount integer not null,
  balance_after integer not null check (balance_after >= 0),
  target_roblox_username text,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_stocker_ledger_stocker_created
  on public.stocker_ledger (stocker_id, created_at desc);

create index if not exists idx_stocker_ledger_created
  on public.stocker_ledger (created_at desc);

create index if not exists idx_stocker_ledger_order_id
  on public.stocker_ledger (order_id)
  where order_id is not null;

-- ============================================================================
-- 3. EXTEND ORDERS TABLE WITH STOCKER ASSIGNMENT & TRANSFER COMPLETION METADATA
-- ============================================================================
alter table public.orders
  add column if not exists stocker_id text references public.stocker_accounts(id) on delete set null,
  add column if not exists stocker_username text,
  add column if not exists stocker_dispatched_at timestamptz,
  add column if not exists stocker_transfer_note text;

create index if not exists idx_orders_stocker_id
  on public.orders (stocker_id)
  where stocker_id is not null;

-- ============================================================================
-- 4. ATOMIC TRANSFER DISPATCH RPC (PREVENTS DOUBLE-DEDUCTION & NEGATIVE STOCK)
-- ============================================================================
create or replace function public.dispatch_stocker_transfer(
  p_order_id text,
  p_stocker_id text,
  p_transfer_note text,
  p_timeline jsonb,
  p_ledger_id text
)
returns table (
  order_id text,
  stocker_id text,
  stocker_username text,
  new_stock_balance integer,
  new_total_dispatched integer,
  dispatched_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_stocker public.stocker_accounts%rowtype;
  v_now timestamptz := now();
  v_next_balance integer;
  v_next_dispatched integer;
  v_clean_note text := coalesce(nullif(btrim(p_transfer_note), ''), '');
begin
  -- Lock order row first
  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  if v_order.stocker_dispatched_at is not null then
    raise exception 'ORDER_ALREADY_DISPATCHED';
  end if;

  -- Lock stocker row
  select *
  into v_stocker
  from public.stocker_accounts
  where id = p_stocker_id
  for update;

  if not found then
    raise exception 'STOCKER_NOT_FOUND';
  end if;

  if not v_stocker.active then
    raise exception 'STOCKER_INACTIVE';
  end if;

  if v_stocker.stock_balance < v_order.robux_amount then
    raise exception 'INSUFFICIENT_STOCK:%:%', v_stocker.stock_balance, v_order.robux_amount;
  end if;

  v_next_balance := v_stocker.stock_balance - v_order.robux_amount;
  v_next_dispatched := v_stocker.total_dispatched + v_order.robux_amount;

  update public.stocker_accounts
  set
    stock_balance = v_next_balance,
    total_dispatched = v_next_dispatched,
    updated_at = v_now
  where id = v_stocker.id;

  update public.orders
  set
    status = 'completed',
    timeline = p_timeline,
    stocker_id = v_stocker.id,
    stocker_username = v_stocker.roblox_username,
    stocker_dispatched_at = v_now,
    stocker_transfer_note = case when v_clean_note <> '' then v_clean_note else null end
  where id = v_order.id;

  insert into public.stocker_ledger (
    id,
    stocker_id,
    order_id,
    entry_type,
    amount,
    balance_after,
    target_roblox_username,
    note,
    created_at
  ) values (
    p_ledger_id,
    v_stocker.id,
    v_order.id,
    'dispatch',
    -v_order.robux_amount,
    v_next_balance,
    v_order.roblox_username,
    case
      when v_clean_note <> '' then 'Transfer Robux order ' || v_order.id || ' · ' || v_clean_note
      else 'Transfer Robux order ' || v_order.id || ' ke @' || v_order.roblox_username
    end,
    v_now
  );

  return query
  select
    v_order.id,
    v_stocker.id,
    v_stocker.roblox_username,
    v_next_balance,
    v_next_dispatched,
    v_now;
end;
$$;

-- ============================================================================
-- 5. ROW LEVEL SECURITY & LEAST-PRIVILEGE GRANTS
-- ============================================================================
alter table public.stocker_accounts enable row level security;
alter table public.stocker_ledger enable row level security;

drop policy if exists "stocker_accounts_admin_select" on public.stocker_accounts;
create policy "stocker_accounts_admin_select"
  on public.stocker_accounts for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "stocker_ledger_admin_select" on public.stocker_ledger;
create policy "stocker_ledger_admin_select"
  on public.stocker_ledger for select
  to authenticated
  using ((select private.is_admin()));

revoke all on table public.stocker_accounts, public.stocker_ledger from public, anon, authenticated;
grant select on table public.stocker_accounts, public.stocker_ledger to authenticated;
grant all on table public.stocker_accounts, public.stocker_ledger to service_role;

revoke all on function public.dispatch_stocker_transfer(text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.dispatch_stocker_transfer(text, text, text, jsonb, text) to service_role;

notify pgrst, 'reload schema';
