-- Sultan Store — Dynamic Payment Methods & QRIS Config (Idempotent)

create table if not exists public.payment_methods (
  id text primary key,
  kind text not null check (kind in ('bank', 'qris', 'ewallet')),
  name text not null,
  short_name text not null,
  account_number text not null default '',
  account_name text not null default '',
  fee integer not null default 0 check (fee >= 0),
  badge text not null default '',
  active boolean not null default true,
  qris_payload text,
  qris_merchant_name text,
  qris_merchant_city text,
  qris_nmid text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_payment_methods_updated_at on public.payment_methods;
create trigger trg_payment_methods_updated_at
  before update on public.payment_methods
  for each row execute function public.set_updated_at();

alter table public.payment_methods enable row level security;

drop policy if exists "payment_methods_read_active_or_admin" on public.payment_methods;
create policy "payment_methods_read_active_or_admin"
  on public.payment_methods for select
  to anon, authenticated
  using (active = true or (select private.is_admin()));

drop policy if exists "payment_methods_admin_write" on public.payment_methods;
create policy "payment_methods_admin_write"
  on public.payment_methods for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Allow custom payment method IDs (e.g. mandiri, bri, dana, seabank) on orders
alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (char_length(payment_method) between 2 and 40);

-- Least-privilege grants for PostgREST Data API
grant all on table public.payment_methods to service_role;
grant select on table public.payment_methods to anon, authenticated;
grant insert, update, delete on table public.payment_methods to authenticated;

notify pgrst, 'reload schema';
