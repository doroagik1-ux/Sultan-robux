-- Sultan Store — Stocker Daily Limits (WIB), Auto-Assign on doit.id Paid, & Official Roblox Experience Bridge API
-- Strict RLS (admin-only SELECT, service_role-only mutations) following 0006–0008 hardening.

-- ============================================================================
-- 1. EXTEND STOCKER ACCOUNTS WITH DAILY LIMIT & AUTO-ASSIGN CONTROLS
-- ============================================================================
alter table public.stocker_accounts
  add column if not exists daily_limit integer not null default 10000,
  add column if not exists auto_assign_enabled boolean not null default true,
  add column if not exists roblox_plus_active boolean not null default true;

alter table public.stocker_accounts
  drop constraint if exists stocker_accounts_daily_limit_check;
alter table public.stocker_accounts
  add constraint stocker_accounts_daily_limit_check
  check (daily_limit >= 0 and daily_limit <= 10000000);

-- ============================================================================
-- 2. EXTEND ORDERS WITH OFFICIAL ROBLOX TRANSFER RECEIPT & AUTO-ASSIGN TIMESTAMP
-- ============================================================================
alter table public.orders
  add column if not exists auto_assigned_at timestamptz,
  add column if not exists roblox_transfer_receipt_id text;

create unique index if not exists idx_orders_roblox_transfer_receipt_id
  on public.orders (roblox_transfer_receipt_id)
  where roblox_transfer_receipt_id is not null;

-- ============================================================================
-- 3. OFFICIAL ROBLOX EXPERIENCE BRIDGE API KEYS (SHA-256 HASHED ONLY)
-- ============================================================================
create table if not exists public.stocker_bridge_keys (
  id text primary key,
  label text not null,
  key_prefix text not null,
  key_hash text not null unique,
  universe_id text,
  active boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stocker_bridge_keys_active
  on public.stocker_bridge_keys (active, created_at desc);

drop trigger if exists trg_stocker_bridge_keys_updated_at on public.stocker_bridge_keys;
create trigger trg_stocker_bridge_keys_updated_at
  before update on public.stocker_bridge_keys
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. ATOMIC AUTO-ASSIGN STOCKER RPC (RESPECTS STOCK BALANCE + WIB DAILY LIMIT)
-- ============================================================================
drop function if exists public.auto_assign_order_stocker(text, text);

create or replace function public.auto_assign_order_stocker(
  p_order_id text,
  p_formatted_now text
)
returns table (
  assigned boolean,
  stocker_id text,
  stocker_username text,
  stocker_label text,
  remaining_stock integer,
  daily_used_wib integer,
  daily_limit integer,
  reason text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_stocker record;
  v_wib_day_start timestamptz := (date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta');
  v_now timestamptz := now();
  v_new_timeline jsonb;
begin
  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return query select false, null::text, null::text, null::text, 0, 0, 0, 'ORDER_NOT_FOUND';
    return;
  end if;

  if v_order.stocker_id is not null or v_order.status in ('processing', 'robux_sent', 'completed') then
    return query select false, v_order.stocker_id, v_order.stocker_username, null::text, 0, 0, 0, 'ALREADY_ASSIGNED';
    return;
  end if;

  -- Select highest-priority active stocker with enough balance & remaining WIB daily limit
  select
    sa.id,
    sa.roblox_username,
    sa.label,
    sa.stock_balance,
    sa.daily_limit,
    coalesce(used.today_used, 0)::integer as today_used
  into v_stocker
  from public.stocker_accounts sa
  left join lateral (
    select coalesce(sum(abs(sl.amount)), 0)::integer as today_used
    from public.stocker_ledger sl
    where sl.stocker_id = sa.id
      and sl.entry_type = 'dispatch'
      and sl.created_at >= v_wib_day_start
  ) used on true
  where sa.active = true
    and sa.auto_assign_enabled = true
    and sa.stock_balance >= v_order.robux_amount
    and (
      sa.daily_limit = 0
      or (coalesce(used.today_used, 0) + v_order.robux_amount) <= sa.daily_limit
    )
  order by sa.is_primary desc, sa.stock_balance desc, sa.created_at asc
  limit 1;

  if not found then
    return query select false, null::text, null::text, null::text, 0, 0, 0, 'NO_ELIGIBLE_STOCKER';
    return;
  end if;

  -- Advance timeline entry for 'processing' cleanly
  select jsonb_agg(
    case
      when (elem->>'status') = 'processing' then
        jsonb_set(
          jsonb_set(elem, '{timestamp}', to_jsonb(coalesce(nullif(elem->>'timestamp', ''), p_formatted_now))),
          '{note}',
          to_jsonb('Auto-assign ke Stocker @' || v_stocker.roblox_username || ' (siap transfer)')
        )
      when (elem->>'status') in ('waiting_proof', 'payment_received') then
        jsonb_set(elem, '{timestamp}', to_jsonb(coalesce(nullif(elem->>'timestamp', ''), p_formatted_now)))
      else elem
    end
  )
  into v_new_timeline
  from jsonb_array_elements(coalesce(v_order.timeline, '[]'::jsonb)) as elem;

  update public.orders
  set
    status = 'processing',
    timeline = coalesce(v_new_timeline, v_order.timeline),
    stocker_id = v_stocker.id,
    stocker_username = v_stocker.roblox_username,
    auto_assigned_at = v_now
  where id = v_order.id;

  return query
  select
    true,
    v_stocker.id::text,
    v_stocker.roblox_username::text,
    v_stocker.label::text,
    v_stocker.stock_balance::integer,
    v_stocker.today_used::integer,
    v_stocker.daily_limit::integer,
    'ASSIGNED'::text;
end;
$$;

-- ============================================================================
-- 5. UPGRADE DISPATCH RPC TO OPTIONALLY STORE OFFICIAL ROBLOX RECEIPT ID
-- ============================================================================
create or replace function public.dispatch_stocker_transfer_with_receipt(
  p_order_id text,
  p_stocker_id text,
  p_transfer_note text,
  p_timeline jsonb,
  p_ledger_id text,
  p_receipt_id text default null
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
  v_res record;
  v_clean_receipt text := nullif(btrim(coalesce(p_receipt_id, '')), '');
begin
  select *
  into v_res
  from public.dispatch_stocker_transfer(
    p_order_id,
    p_stocker_id,
    p_transfer_note,
    p_timeline,
    p_ledger_id
  );

  if v_clean_receipt is not null then
    update public.orders
    set roblox_transfer_receipt_id = v_clean_receipt
    where id = p_order_id;
  end if;

  return query
  select
    v_res.order_id,
    v_res.stocker_id,
    v_res.stocker_username,
    v_res.new_stock_balance,
    v_res.new_total_dispatched,
    v_res.dispatched_at;
end;
$$;

-- ============================================================================
-- 6. STRICT RLS & LEAST-PRIVILEGE GRANTS
-- ============================================================================
alter table public.stocker_bridge_keys enable row level security;

drop policy if exists "stocker_bridge_keys_admin_select" on public.stocker_bridge_keys;
create policy "stocker_bridge_keys_admin_select"
  on public.stocker_bridge_keys for select
  to authenticated
  using ((select private.is_admin()));

revoke all on table public.stocker_bridge_keys from public, anon, authenticated;
grant select on table public.stocker_bridge_keys to authenticated;
grant all on table public.stocker_bridge_keys to service_role;

revoke all on function public.auto_assign_order_stocker(text, text) from public, anon, authenticated;
grant execute on function public.auto_assign_order_stocker(text, text) to service_role;

revoke all on function public.dispatch_stocker_transfer_with_receipt(text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.dispatch_stocker_transfer_with_receipt(text, text, text, jsonb, text, text) to service_role;

notify pgrst, 'reload schema';
