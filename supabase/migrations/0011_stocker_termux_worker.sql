-- Sultan Store — Full Termux/PC/VM Local Worker, Write-Only Encrypted Cookie Vault & Anti-Double-Send Queue
-- Strict least-privilege RLS & service_role-only RPC execution following 0006–0010 hardening.

-- ============================================================================
-- 1. EXTEND STOCKER ACCOUNTS WITH MONTHLY/PER-TRANSFER LIMITS, LIVE BALANCE & COOKIE METADATA
-- ============================================================================
alter table public.stocker_accounts
  add column if not exists monthly_limit integer not null default 0,
  add column if not exists per_transfer_limit integer not null default 0,
  add column if not exists last_live_balance integer,
  add column if not exists last_live_synced_at timestamptz,
  add column if not exists worker_label text,
  add column if not exists cookie_status text not null default 'none',
  add column if not exists cookie_source text,
  add column if not exists cookie_updated_at timestamptz,
  add column if not exists cookie_last_checked_at timestamptz,
  add column if not exists cookie_last_error text;

alter table public.stocker_accounts
  drop constraint if exists stocker_accounts_monthly_limit_check;
alter table public.stocker_accounts
  add constraint stocker_accounts_monthly_limit_check
  check (monthly_limit >= 0 and monthly_limit <= 100000000);

alter table public.stocker_accounts
  drop constraint if exists stocker_accounts_per_transfer_limit_check;
alter table public.stocker_accounts
  add constraint stocker_accounts_per_transfer_limit_check
  check (per_transfer_limit >= 0 and per_transfer_limit <= 10000000);

alter table public.stocker_accounts
  drop constraint if exists stocker_accounts_cookie_status_check;
alter table public.stocker_accounts
  add constraint stocker_accounts_cookie_status_check
  check (cookie_status in ('none', 'pending_check', 'valid', 'expired', 'challenge_required'));

alter table public.stocker_accounts
  drop constraint if exists stocker_accounts_cookie_source_check;
alter table public.stocker_accounts
  add constraint stocker_accounts_cookie_source_check
  check (cookie_source is null or cookie_source in ('local_env', 'admin_panel'));

-- ============================================================================
-- 2. LOCKED ENCRYPTED CREDENTIALS TABLE (SERVICE_ROLE ONLY — ZERO CLIENT ACCESS)
-- ============================================================================
create table if not exists public.stocker_credentials (
  stocker_id text primary key references public.stocker_accounts(id) on delete cascade,
  encrypted_cookie text not null,
  cookie_fingerprint text not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_stocker_credentials_updated_at on public.stocker_credentials;
create trigger trg_stocker_credentials_updated_at
  before update on public.stocker_credentials
  for each row execute function public.set_updated_at();

alter table public.stocker_credentials enable row level security;
alter table public.stocker_credentials force row level security;

revoke all on table public.stocker_credentials from public, anon, authenticated;
grant all on table public.stocker_credentials to service_role;

-- ============================================================================
-- 3. TRANSFER JOB QUEUE & ANTI-DOUBLE-SEND AUDIT TABLE
-- ============================================================================
create table if not exists public.stocker_transfer_jobs (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  stocker_id text not null references public.stocker_accounts(id) on delete cascade,
  idempotency_key text not null unique,
  attempt_generation integer not null default 1 check (attempt_generation >= 1),
  receiver_username text not null,
  receiver_user_id text not null,
  amount integer not null check (amount > 0),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'waiting_verification', 'completed', 'failed')),
  roblox_transfer_id text,
  process_attempted boolean not null default false,
  attempts integer not null default 0 check (attempts >= 0),
  max_retries integer not null default 2 check (max_retries >= 0 and max_retries <= 5),
  last_error text,
  worker_id text,
  claimed_at timestamptz,
  lease_expires_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_stocker_transfer_jobs_one_active_per_order
  on public.stocker_transfer_jobs (order_id)
  where status in ('queued', 'processing', 'waiting_verification');

create index if not exists idx_stocker_transfer_jobs_claim
  on public.stocker_transfer_jobs (stocker_id, created_at asc, id asc)
  where status = 'queued';

create index if not exists idx_stocker_transfer_jobs_stocker_status
  on public.stocker_transfer_jobs (stocker_id, status);

create index if not exists idx_stocker_transfer_jobs_order_created
  on public.stocker_transfer_jobs (order_id, created_at desc);

create index if not exists idx_stocker_transfer_jobs_lease
  on public.stocker_transfer_jobs (lease_expires_at)
  where status = 'processing';

drop trigger if exists trg_stocker_transfer_jobs_updated_at on public.stocker_transfer_jobs;
create trigger trg_stocker_transfer_jobs_updated_at
  before update on public.stocker_transfer_jobs
  for each row execute function public.set_updated_at();

alter table public.stocker_transfer_jobs enable row level security;

drop policy if exists "stocker_transfer_jobs_admin_select" on public.stocker_transfer_jobs;
create policy "stocker_transfer_jobs_admin_select"
  on public.stocker_transfer_jobs for select
  to authenticated
  using ((select private.is_admin()));

revoke all on table public.stocker_transfer_jobs from public, anon, authenticated;
grant select on table public.stocker_transfer_jobs to authenticated;
grant all on table public.stocker_transfer_jobs to service_role;

-- ============================================================================
-- 4. IDEMPOTENT ENQUEUE RPC (ONE ACTIVE JOB PER ORDER, SAFE REASSIGNMENT)
-- ============================================================================
create or replace function public.enqueue_stocker_transfer_job(
  p_order_id text,
  p_stocker_id text,
  p_job_id text default null
)
returns table (
  job_id text,
  status text,
  idempotency_key text,
  created boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_active public.stocker_transfer_jobs%rowtype;
  v_gen integer;
  v_key text;
  v_new_id text;
begin
  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;

  if v_order.stocker_dispatched_at is not null or v_order.status = 'completed' then
    raise exception 'ORDER_ALREADY_DISPATCHED';
  end if;

  if v_order.status = 'waiting_proof' then
    raise exception 'ORDER_NOT_PAID';
  end if;

  -- Check if an active job already exists for this order
  select tj.*
  into v_active
  from public.stocker_transfer_jobs tj
  where tj.order_id = v_order.id
    and tj.status in ('queued', 'processing', 'waiting_verification')
  for update;

  if found then
    if v_active.status = 'queued' and v_active.stocker_id <> p_stocker_id then
      update public.stocker_transfer_jobs tj
      set stocker_id = p_stocker_id, updated_at = now()
      where tj.id = v_active.id;
    end if;

    return query
    select v_active.id, v_active.status, v_active.idempotency_key, false;
    return;
  end if;

  select coalesce(max(tj.attempt_generation), 0) + 1
  into v_gen
  from public.stocker_transfer_jobs tj
  where tj.order_id = v_order.id;

  v_key := md5(v_order.id || '|' || v_gen::text || '|' || v_order.roblox_user_id || '|' || v_order.robux_amount::text)
        || md5(lower(v_order.roblox_username) || '|' || v_order.id || '|' || v_gen::text);

  v_new_id := coalesce(
    nullif(btrim(coalesce(p_job_id, '')), ''),
    'job-' || substr(md5(v_key || '-' || clock_timestamp()::text), 1, 16)
  );

  insert into public.stocker_transfer_jobs (
    id,
    order_id,
    stocker_id,
    idempotency_key,
    attempt_generation,
    receiver_username,
    receiver_user_id,
    amount,
    status
  ) values (
    v_new_id,
    v_order.id,
    p_stocker_id,
    v_key,
    v_gen,
    v_order.roblox_username,
    v_order.roblox_user_id,
    v_order.robux_amount,
    'queued'
  );

  return query
  select v_new_id, 'queued'::text, v_key, true;
end;
$$;

-- ============================================================================
-- 5. UPGRADE AUTO-ASSIGN RPC: ONLINE WORKER + VALID COOKIE + DAILY & MONTHLY LIMITS + AUTO ENQUEUE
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
  v_wib_month_start timestamptz := (date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta');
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

  -- Select highest-priority active stocker with enough available stock (minus reserved),
  -- WIB daily limit, and WIB monthly limit; prefer online workers with valid cookies & no blocked verification.
  select
    sa.id,
    sa.roblox_username,
    sa.label,
    sa.stock_balance,
    sa.daily_limit,
    sa.monthly_limit,
    coalesce(day_used.total, 0)::integer as today_used,
    coalesce(month_used.total, 0)::integer as month_used,
    coalesce(resv.total, 0)::integer as reserved_amt,
    (sa.last_bridge_seen_at is not null and sa.last_bridge_seen_at >= v_online_cutoff) as is_online,
    (sa.cookie_status = 'valid') as cookie_ready,
    exists (
      select 1
      from public.stocker_transfer_jobs wj
      where wj.stocker_id = sa.id
        and wj.status = 'waiting_verification'
    ) as has_waiting
  into v_stocker
  from public.stocker_accounts sa
  left join lateral (
    select coalesce(sum(abs(sl.amount)), 0)::integer as total
    from public.stocker_ledger sl
    where sl.stocker_id = sa.id
      and sl.entry_type = 'dispatch'
      and sl.created_at >= v_wib_day_start
  ) day_used on true
  left join lateral (
    select coalesce(sum(abs(sl.amount)), 0)::integer as total
    from public.stocker_ledger sl
    where sl.stocker_id = sa.id
      and sl.entry_type = 'dispatch'
      and sl.created_at >= v_wib_month_start
  ) month_used on true
  left join lateral (
    select coalesce(sum(tj.amount), 0)::integer as total
    from public.stocker_transfer_jobs tj
    where tj.stocker_id = sa.id
      and tj.status in ('queued', 'processing', 'waiting_verification')
  ) resv on true
  where sa.active = true
    and sa.auto_assign_enabled = true
    and (sa.stock_balance - coalesce(resv.total, 0)) >= v_order.robux_amount
    and (
      sa.per_transfer_limit = 0
      or v_order.robux_amount <= sa.per_transfer_limit
    )
    and (
      sa.daily_limit = 0
      or (coalesce(day_used.total, 0) + coalesce(resv.total, 0) + v_order.robux_amount) <= sa.daily_limit
    )
    and (
      sa.monthly_limit = 0
      or (coalesce(month_used.total, 0) + coalesce(resv.total, 0) + v_order.robux_amount) <= sa.monthly_limit
    )
  order by
    (
      sa.last_bridge_seen_at is not null
      and sa.last_bridge_seen_at >= v_online_cutoff
      and sa.cookie_status = 'valid'
      and not exists (
        select 1
        from public.stocker_transfer_jobs wj
        where wj.stocker_id = sa.id
          and wj.status = 'waiting_verification'
      )
    ) desc,
    (sa.last_bridge_seen_at is not null and sa.last_bridge_seen_at >= v_online_cutoff) desc,
    sa.is_primary desc,
    (sa.stock_balance - coalesce(resv.total, 0)) desc,
    sa.created_at asc
  limit 1;

  if not found then
    return query select false, null::text, null::text, null::text, 0, 0, 0, false, 'NO_ELIGIBLE_STOCKER';
    return;
  end if;

  select jsonb_agg(
    case
      when (elem->>'status') = 'processing' then
        jsonb_set(
          jsonb_set(elem, '{timestamp}', to_jsonb(coalesce(nullif(elem->>'timestamp', ''), p_formatted_now))),
          '{note}',
          to_jsonb(
            case
              when v_stocker.is_online then
                'Auto-assign ke Stocker @' || v_stocker.roblox_username || ' (Worker Online · masuk antrean kirim otomatis)'
              else
                'Auto-assign ke Stocker @' || v_stocker.roblox_username || ' (masuk antrean worker)'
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

  -- Enqueue transfer job atomically in the same transaction
  perform public.enqueue_stocker_transfer_job(v_order.id, v_stocker.id, null);

  return query
  select
    true,
    v_stocker.id::text,
    v_stocker.roblox_username::text,
    v_stocker.label::text,
    (v_stocker.stock_balance - v_stocker.reserved_amt)::integer,
    v_stocker.today_used::integer,
    v_stocker.daily_limit::integer,
    coalesce(v_stocker.is_online, false)::boolean,
    'ASSIGNED'::text;
end;
$$;

-- ============================================================================
-- 6. RECOVER EXPIRED PROCESSING LEASES -> WAITING_VERIFICATION (NEVER AUTO-RESEND)
-- ============================================================================
create or replace function public.recover_expired_stocker_jobs()
returns table (
  job_id text,
  order_id text,
  stocker_id text,
  receiver_username text,
  amount integer,
  roblox_transfer_id text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.stocker_transfer_jobs j
  set
    status = 'waiting_verification',
    lease_expires_at = null,
    last_error = coalesce(
      nullif(btrim(coalesce(j.last_error, '')), ''),
      'Worker terputus/berhenti saat memproses transfer (lease habis). Cek My Transactions sebelum mengonfirmasi atau membatalkan.'
    ),
    updated_at = now()
  where j.status = 'processing'
    and j.lease_expires_at is not null
    and j.lease_expires_at < now()
  returning
    j.id,
    j.order_id,
    j.stocker_id,
    j.receiver_username,
    j.amount,
    j.roblox_transfer_id;
end;
$$;

-- ============================================================================
-- 7. ATOMIC WORKER CLAIM RPC (FOR UPDATE SKIP LOCKED + SEQUENTIAL PER STOCKER)
-- ============================================================================
create or replace function public.claim_stocker_transfer_job(
  p_stocker_ids text[],
  p_worker_id text,
  p_lease_seconds integer default 90
)
returns table (
  job_id text,
  order_id text,
  stocker_id text,
  stocker_roblox_user_id text,
  stocker_roblox_username text,
  receiver_username text,
  receiver_user_id text,
  amount integer,
  idempotency_key text,
  attempts integer,
  max_retries integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.stocker_transfer_jobs%rowtype;
  v_stocker public.stocker_accounts%rowtype;
  v_lease_secs integer := greatest(30, least(300, coalesce(p_lease_seconds, 90)));
  v_now timestamptz := now();
begin
  if p_stocker_ids is null or array_length(p_stocker_ids, 1) is null then
    return;
  end if;

  -- Claim at most 1 queued job for an eligible stocker that has NO active processing/waiting_verification job
  select j.*
  into v_job
  from public.stocker_transfer_jobs j
  join public.orders o on o.id = j.order_id
  join public.stocker_accounts sa on sa.id = j.stocker_id
  where j.status = 'queued'
    and j.stocker_id = any(p_stocker_ids)
    and sa.active = true
    and o.stocker_dispatched_at is null
    and o.status in ('payment_received', 'processing')
    and not exists (
      select 1
      from public.stocker_transfer_jobs busy
      where busy.stocker_id = j.stocker_id
        and busy.status in ('processing', 'waiting_verification')
    )
  order by j.created_at asc, j.id asc
  limit 1
  for update of j skip locked;

  if not found then
    return;
  end if;

  update public.stocker_transfer_jobs j
  set
    status = 'processing',
    attempts = j.attempts + 1,
    worker_id = left(coalesce(nullif(btrim(p_worker_id), ''), 'worker'), 80),
    claimed_at = v_now,
    lease_expires_at = v_now + make_interval(secs => v_lease_secs),
    updated_at = v_now
  where j.id = v_job.id
  returning j.* into v_job;

  select sa.*
  into v_stocker
  from public.stocker_accounts sa
  where sa.id = v_job.stocker_id;

  return query
  select
    v_job.id,
    v_job.order_id,
    v_job.stocker_id,
    v_stocker.roblox_user_id,
    v_stocker.roblox_username,
    v_job.receiver_username,
    v_job.receiver_user_id,
    v_job.amount,
    v_job.idempotency_key,
    v_job.attempts,
    v_job.max_retries;
end;
$$;

-- ============================================================================
-- 8. LEAST-PRIVILEGE GRANTS ON ALL NEW & UPDATED FUNCTIONS
-- ============================================================================
revoke all on function public.enqueue_stocker_transfer_job(text, text, text) from public, anon, authenticated;
grant execute on function public.enqueue_stocker_transfer_job(text, text, text) to service_role;

revoke all on function public.auto_assign_order_stocker(text, text) from public, anon, authenticated;
grant execute on function public.auto_assign_order_stocker(text, text) to service_role;

revoke all on function public.recover_expired_stocker_jobs() from public, anon, authenticated;
grant execute on function public.recover_expired_stocker_jobs() to service_role;

revoke all on function public.claim_stocker_transfer_job(text[], text, integer) from public, anon, authenticated;
grant execute on function public.claim_stocker_transfer_job(text[], text, integer) to service_role;

notify pgrst, 'reload schema';
