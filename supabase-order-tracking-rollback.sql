-- DUARE কাজ ১ ফেরত নেওয়ার SQL
-- সাবধান: এটা চালালে ট্র্যাক লিংক কাজ করবে না, রাইডারের তথ্য মুছে যাবে।
-- status ঘরটা আগেই ছিল, তাই সেটা রাখা হলো।

begin;

drop function if exists public.get_order_status(text, text);
drop function if exists public.duare_ping();

do $$
declare
  v_legacy_args text;
begin
  select pg_get_function_identity_arguments(p.oid)
  into v_legacy_args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'place_order_legacy_v1'
  limit 1;

  if v_legacy_args is not null then
    execute 'drop function if exists public.place_order(text, text, text, text, jsonb)';
    execute format(
      'alter function public.place_order_legacy_v1(%s) rename to place_order',
      v_legacy_args
    );
    execute format(
      'revoke all on function public.place_order(%s) from public',
      v_legacy_args
    );
    execute format(
      'grant execute on function public.place_order(%s) to anon, authenticated',
      v_legacy_args
    );
  end if;
end $$;

drop trigger if exists shop_orders_tracking_guard on public.shop_orders;
drop function if exists public.shop_orders_tracking_guard();

drop policy if exists shop_orders_admin_select on public.shop_orders;
drop policy if exists shop_orders_admin_update on public.shop_orders;

create policy shop_orders_authenticated_all
on public.shop_orders
for all
to authenticated
using (true)
with check (true);

revoke all on table public.shop_orders from public, anon, authenticated;
grant select, insert, update, delete on table public.shop_orders to authenticated;

drop function if exists public.is_duare_admin();
drop table if exists public.duare_admins;

alter table public.shop_orders drop constraint if exists shop_orders_status_check;
drop index if exists public.shop_orders_track_token_unique_idx;
drop index if exists public.shop_orders_order_no_idx;

alter table public.shop_orders
  drop column if exists rider_name,
  drop column if exists rider_phone,
  drop column if exists status_updated_at,
  drop column if exists track_token;

commit;
