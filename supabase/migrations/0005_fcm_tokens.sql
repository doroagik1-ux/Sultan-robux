-- Sultan Store — FCM Device Tokens for Push Notifications (Idempotent)

create table if not exists public.fcm_tokens (
  token text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  device_label text not null default '',
  order_alerts boolean not null default true,
  promo_alerts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_fcm_tokens_updated_at on public.fcm_tokens;
create trigger trg_fcm_tokens_updated_at
  before update on public.fcm_tokens
  for each row execute function public.set_updated_at();

create index if not exists idx_fcm_tokens_user_id on public.fcm_tokens(user_id);
create index if not exists idx_fcm_tokens_admin_role on public.fcm_tokens(role) where role = 'admin';

alter table public.fcm_tokens enable row level security;

drop policy if exists "fcm_tokens_select_own_or_admin" on public.fcm_tokens;
create policy "fcm_tokens_select_own_or_admin"
  on public.fcm_tokens for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

drop policy if exists "fcm_tokens_upsert_own" on public.fcm_tokens;
create policy "fcm_tokens_upsert_own"
  on public.fcm_tokens for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "fcm_tokens_update_own" on public.fcm_tokens;
create policy "fcm_tokens_update_own"
  on public.fcm_tokens for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "fcm_tokens_delete_own_or_admin" on public.fcm_tokens;
create policy "fcm_tokens_delete_own_or_admin"
  on public.fcm_tokens for delete
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

grant all on table public.fcm_tokens to service_role;
grant select, insert, update, delete on table public.fcm_tokens to authenticated;

notify pgrst, 'reload schema';
