-- DUARE tracking RPC hardening
-- Run this file in Supabase SQL Editor after the GitHub update is committed.
-- Keeps old UUID-based links valid while all newly generated links use track_token.
-- Public response is an explicit allowlist; customer PII, item snapshots, notes,
-- costs, profits, and internal identifiers are never returned.

begin;

-- First tracking RPC used by the current hash route: expose rider details only
-- after the order has moved to out_for_delivery.
create or replace function public.get_order_status(p_order_no text, p_token text)
returns table (
  status text,
  rider_name text,
  rider_phone text,
  status_updated_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    o.status,
    case when o.status = 'out_for_delivery' then o.rider_name else null end,
    case when o.status = 'out_for_delivery' then o.rider_phone else null end,
    o.status_updated_at
  from (select 1 as one) seed
  left join public.shop_orders o
    on o.order_no::text = btrim(coalesce(p_order_no, ''))
   and length(coalesce(p_token, '')) >= 32
   and (
     o.track_token = p_token
     or o.tracking_token::text = p_token
     or o.public_uuid::text = p_token
   );
$$;
revoke all on function public.get_order_status(text, text) from public;
grant execute on function public.get_order_status(text, text) to anon, authenticated;

create or replace function public.get_order_tracking(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when o.id is null then null::jsonb
    else jsonb_build_object(
      'order_no', o.order_no,
      'status', o.status,
      'status_updated_at', o.status_updated_at,
      'created_at', o.created_at,
      'total_amount', coalesce(
        to_jsonb(o)->'total_amount',
        to_jsonb(o)->'grand_total',
        to_jsonb(o)->'cod_amount',
        to_jsonb(o)->'total',
        to_jsonb(o)->'amount'
      ),
      'rider_name', case when o.status = 'out_for_delivery' then o.rider_name else null end,
      'rider_phone', case when o.status = 'out_for_delivery' then o.rider_phone else null end
    )
  end
  from (select 1 as one) seed
  left join public.shop_orders o
    on length(coalesce(p_token, '')) >= 32
   and (
     o.track_token = p_token
     or o.tracking_token::text = p_token
     or o.public_uuid::text = p_token
   )
  limit 1;
$$;

-- Anonymous access is intentionally retained for customer tracking, but PUBLIC's
-- blanket grant is removed. The function itself returns only the allowlisted fields.
revoke all on function public.get_order_tracking(text) from public;
grant execute on function public.get_order_tracking(text) to anon, authenticated;

-- An unauthenticated visitor has no reason to call the admin gate function.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

commit;
