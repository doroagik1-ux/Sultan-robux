-- Sultan Store — Stocker Live Experience Heartbeat, Low-Stock FCM Alerts, & Online-First Auto-Assign
-- Strict least-privilege RLS & service_role-only RPC execution following 0006–0009 hardening.

-- ============================================================================
-- 1. EXTEND STOCKER ACCOUNTS WITH BRIDGE HEARTBEAT & LOW-STOCK ALERT CONTROLS
-- ============================================================================
alter table public.stocker_accounts
  add column if not exists last_bridge_seen_at timestamptz,
  add column if not exists low_stock_threshold integer not null default 1000,
  add column if not exists low_stock_alerted_at timestamptz;

alter table public.stocker_accounts
  drop constraint if exists stocker_accounts_low_stock_threshold_check;
alter table public.stocker_accounts
  add constraint stocker_accounts_low_stock_threshold_check
  check (low_stock_threshold >= 0 and low_stock_threshold <= 10000000);

create index if not exists idx_stocker_accounts_active_bridge_seen
  on public.stocker_accounts (active, last_bridge_seen_at desc);

-- ============================================================================
-- 2. UPGRADE AUTO-ASSIGN RPC: PRIORITIZE ONLINE EXPERIENCE STOCKERS (< 45s)
-- ============================================================================
drop function if exists public.auto_assign_order_stocker(text, text);

create function public.auto_assign_order_stocker(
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
  stocker_online boolean,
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
  v_online_cutoff timestamptz := now() - interval '45 seconds';
  v_new_timeline jsonb;
begin
  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return query select false, null::text, null::text, null::text, 0, 0, 0, false, 'ORDER_NOT_FOUND';
    return;
  end if;

  if v_order.stocker_id is not null or v_order.status in ('processing', 'robux_sent', 'completed') then
    return query select false, v_order.stocker_id, v_order.stocker_username, null::text, 0, 0, 0, false, 'ALREADY_ASSIGNED';
    return;
  end if;

  -- Prioritize currently ONLINE Experience stockers (< 45s heartbeat), then Primary, then highest stock
  select
    sa.id,
    sa.roblox_username,
    sa.label,
    sa.stock_balance,
    sa.daily_limit,
    coalesce(used.today_used, 0)::integer as today_used,
    (sa.last_bridge_seen_at is not null and sa.last_bridge_seen_at >= v_online_cutoff) as is_online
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
  order by
    (sa.last_bridge_seen_at is not null and sa.last_bridge_seen_at >= v_online_cutoff) desc,
    sa.is_primary desc,
    sa.stock_balance desc,
    sa.created_at asc
  limit 1;

  if not found then
    return query select false, null::text, null::text, null::text, 0, 0, 0, false, 'NO_ELIGIBLE_STOCKER';
    return;
  end if;

  -- Advance timeline entry for 'processing' cleanly
  select jsonb_agg(
    case
      when (elem->>'status') = 'processing' then
        jsonb_set(
          jsonb_set(elem, '{timestamp}', to_jsonb(coalesce(nullif(elem->>'timestamp', ''), p_formatted_now))),
          '{note}',
          to_jsonb(
            case
              when v_stocker.is_online then
                'Auto-assign ke Stocker @' || v_stocker.roblox_username || ' (Online di Experience · siap kirim)'
              else
                'Auto-assign ke Stocker @' || v_stocker.roblox_username || ' (siap transfer)'
            end
          )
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
    coalesce(v_stocker.is_online, false)::boolean,
    'ASSIGNED'::text;
end;
$$;

revoke all on function public.auto_assign_order_stocker(text, text) from public, anon, authenticated;
grant execute on function public.auto_assign_order_stocker(text, text) to service_role;

notify pgrst, 'reload schema';
