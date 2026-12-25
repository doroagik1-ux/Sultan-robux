-- Sultan Store — Add 'transfer' (Via Transfer Robux) delivery method (Idempotent)

alter table public.orders
  drop constraint if exists orders_delivery_method_check;

alter table public.orders
  add constraint orders_delivery_method_check
  check (delivery_method in ('gamepass', 'group_payout', 'transfer'));

notify pgrst, 'reload schema';
