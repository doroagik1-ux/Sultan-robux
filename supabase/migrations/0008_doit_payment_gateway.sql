-- Sultan Store — doit.id Payment Gateway Schema, Webhook Audit & Atomic Paid RPC
-- Idempotent migration following least-privilege RLS hardening (0006/0007).

-- ============================================================================
-- 1. EXTEND PAYMENT METHODS WITH PROVIDER & GATEWAY ROUTING
-- ============================================================================
alter table public.payment_methods
  add column if not exists provider text not null default 'manual',
  add column if not exists gateway_rail text,
  add column if not exists gateway_bank_code text;

alter table public.payment_methods
  drop constraint if exists payment_methods_provider_check;
alter table public.payment_methods
  add constraint payment_methods_provider_check
  check (provider in ('manual', 'doit'));

alter table public.payment_methods
  drop constraint if exists payment_methods_gateway_rail_check;
alter table public.payment_methods
  add constraint payment_methods_gateway_rail_check
  check (gateway_rail is null or gateway_rail in ('qris', 'va', 'transfer'));

-- ============================================================================
-- 2. EXTEND ORDERS WITH GATEWAY TRANSACTION METADATA
-- ============================================================================
alter table public.orders
  add column if not exists payment_provider text not null default 'manual',
  add column if not exists gateway_payment_id text,
  add column if not exists gateway_rail text,
  add column if not exists gateway_bank_code text,
  add column if not exists gateway_status text,
  add column if not exists gateway_qr_content text,
  add column if not exists gateway_va_number text,
  add column if not exists gateway_hosted_url text,
  add column if not exists gateway_expires_at timestamptz,
  add column if not exists gateway_paid_at timestamptz,
  add column if not exists gateway_fee integer not null default 0,
  add column if not exists gateway_late_payment boolean not null default false;

alter table public.orders
  drop constraint if exists orders_payment_provider_check;
alter table public.orders
  add constraint orders_payment_provider_check
  check (payment_provider in ('manual', 'doit'));

alter table public.orders
  drop constraint if exists orders_gateway_status_check;
alter table public.orders
  add constraint orders_gateway_status_check
  check (gateway_status is null or gateway_status in ('pending', 'paid', 'expired', 'failed'));

alter table public.orders
  drop constraint if exists orders_gateway_fee_check;
alter table public.orders
  add constraint orders_gateway_fee_check
  check (gateway_fee >= 0);

create unique index if not exists idx_orders_gateway_payment_id
  on public.orders (gateway_payment_id)
  where gateway_payment_id is not null;

-- ============================================================================
-- 3. WEBHOOK AUDIT & IDEMPOTENCY TABLE (ADMIN READ / SERVICE_ROLE WRITE ONLY)
-- ============================================================================
create table if not exists public.payment_webhook_events (
  id text primary key,
  provider text not null default 'doit',
  event_type text not null,
  gateway_payment_id text,
  order_id text references public.orders(id) on delete set null,
  signature_verified boolean not null default false,
  late_payment boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create index if not exists idx_payment_webhook_events_payment_event
  on public.payment_webhook_events (gateway_payment_id, event_type);

create index if not exists idx_payment_webhook_events_processed_at
  on public.payment_webhook_events (processed_at desc);

-- ============================================================================
-- 4. ATOMIC MARK ORDER GATEWAY PAID RPC (CONCURRENCY & RETRY SAFE)
-- ============================================================================
create or replace function public.mark_order_gateway_paid(
  p_order_id text,
  p_gateway_payment_id text,
  p_gateway_fee integer,
  p_paid_at timestamptz,
  p_late_payment boolean,
  p_timeline jsonb
)
returns table (
  order_id text,
  newly_paid boolean,
  current_status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_now timestamptz := coalesce(p_paid_at, now());
  v_next_status text;
  v_next_timeline jsonb;
  v_clean_gw_id text := nullif(btrim(coalesce(p_gateway_payment_id, '')), '');
begin
  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  if v_order.gateway_status = 'paid' then
    return query
    select v_order.id, false, v_order.status;
    return;
  end if;

  if v_order.status = 'waiting_proof' then
    v_next_status := 'payment_received';
    v_next_timeline := coalesce(p_timeline, v_order.timeline);
  else
    v_next_status := v_order.status;
    v_next_timeline := v_order.timeline;
  end if;

  update public.orders
  set
    status = v_next_status,
    timeline = v_next_timeline,
    gateway_payment_id = coalesce(v_clean_gw_id, v_order.gateway_payment_id),
    gateway_status = 'paid',
    gateway_paid_at = v_now,
    gateway_fee = greatest(0, coalesce(p_gateway_fee, 0)),
    gateway_late_payment = coalesce(p_late_payment, false)
  where id = v_order.id;

  return query
  select v_order.id, true, v_next_status;
end;
$$;

-- ============================================================================
-- 5. STRICT RLS & LEAST-PRIVILEGE GRANTS
-- ============================================================================
alter table public.payment_webhook_events enable row level security;

drop policy if exists "payment_webhook_events_admin_select" on public.payment_webhook_events;
create policy "payment_webhook_events_admin_select"
  on public.payment_webhook_events for select
  to authenticated
  using ((select private.is_admin()));

revoke all on table public.payment_webhook_events from public, anon, authenticated;
grant select on table public.payment_webhook_events to authenticated;
grant all on table public.payment_webhook_events to service_role;

revoke all on function public.mark_order_gateway_paid(text, text, integer, timestamptz, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.mark_order_gateway_paid(text, text, integer, timestamptz, boolean, jsonb) to service_role;

notify pgrst, 'reload schema';
