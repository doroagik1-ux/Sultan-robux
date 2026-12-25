-- Sultan Store — Pre-Production Security Hardening (RLS + Least-Privilege Grants)
-- Closes direct PostgREST write bypasses on orders, fcm_tokens, notifications,
-- products, promos, and payment_methods. All mutations go exclusively through
-- authenticated Next.js API routes using service_role with server-side validation.

-- ============================================================================
-- 1. TIGHTEN RLS POLICIES (Defense-in-Depth)
-- ============================================================================

-- ORDERS: Never allow anon direct insert; never allow customers to update orders directly
drop policy if exists "orders_insert_authenticated_or_guest" on public.orders;
drop policy if exists "orders_update_owner_proof_or_admin" on public.orders;
drop policy if exists "orders_admin_insert" on public.orders;
drop policy if exists "orders_admin_update" on public.orders;

create policy "orders_admin_insert"
  on public.orders for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "orders_admin_update"
  on public.orders for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- FCM TOKENS: Prevent non-admin users from self-assigning role = 'admin'
drop policy if exists "fcm_tokens_upsert_own" on public.fcm_tokens;
drop policy if exists "fcm_tokens_update_own" on public.fcm_tokens;
drop policy if exists "fcm_tokens_insert_own_safe" on public.fcm_tokens;
drop policy if exists "fcm_tokens_update_own_safe" on public.fcm_tokens;

create policy "fcm_tokens_insert_own_safe"
  on public.fcm_tokens for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (role = 'customer' or (select private.is_admin()))
  );

create policy "fcm_tokens_update_own_safe"
  on public.fcm_tokens for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (role = 'customer' or (select private.is_admin()))
  );

-- NOTIFICATIONS: Only admin/server may insert notifications; users may only read/mark own
drop policy if exists "notifications_insert_own_or_admin" on public.notifications;
drop policy if exists "notifications_insert_admin_only" on public.notifications;
create policy "notifications_insert_admin_only"
  on public.notifications for insert
  to authenticated
  with check ((select private.is_admin()));

-- ============================================================================
-- 2. REVOKE DIRECT WRITE GRANTS FROM ANON & AUTHENTICATED (API-ONLY MUTATIONS)
-- ============================================================================
revoke insert, update, delete on table public.orders from anon, authenticated;
revoke insert, update, delete on table public.fcm_tokens from anon, authenticated;
revoke insert, update, delete on table public.notifications from anon, authenticated;
revoke insert, update, delete on table public.products from anon, authenticated;
revoke insert, update, delete on table public.promos from anon, authenticated;
revoke insert, update, delete on table public.payment_methods from anon, authenticated;
revoke insert, update, delete on table public.profiles from anon, authenticated;

-- Keep read-only public catalog SELECT (for diagnostics/RLS parity) & service_role full access
grant select on table public.products, public.promos, public.payment_methods to anon, authenticated;
grant select on table public.profiles, public.orders, public.notifications, public.fcm_tokens to authenticated;
grant all on table
  public.profiles,
  public.products,
  public.promos,
  public.orders,
  public.notifications,
  public.payment_methods,
  public.fcm_tokens
to service_role;

-- Harden search_path on helper functions
alter function private.is_admin() set search_path = '';
alter function public.set_updated_at() set search_path = '';

notify pgrst, 'reload schema';
