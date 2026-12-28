-- DUARE: কে Google দিয়ে লগইন করেছে আর সেই লগইনে কোন অর্ডার — শুধু অ্যাডমিন দেখবে।
-- Supabase SQL Editor-এ পুরোটা একবারে চালান। বারবার চালালেও নিরাপদ।
-- আগের place_order বা অর্ডার টেবিল বদলায় না।
begin;

create table if not exists public.customer_order_links (
  order_ref text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.customer_order_links enable row level security;
revoke all on table public.customer_order_links from public, anon, authenticated;

-- Google লগইন করা কাস্টমার অর্ডার দিলে অর্ডারটা তার সাথে জুড়ে রাখা
create or replace function public.link_order_to_google_customer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref text := coalesce(to_jsonb(new)->>'public_uuid', new.order_no::text);
begin
  begin
    if v_ref is not null and exists (
      select 1 from auth.identities i where i.user_id = auth.uid() and i.provider = 'google'
    ) then
      insert into public.customer_order_links (order_ref, user_id)
      values (v_ref, auth.uid())
      on conflict (order_ref) do nothing;
    end if;
  exception when others then
    -- জোড়া না লাগলেও অর্ডার যেন কখনো আটকে না যায়
    raise warning 'google customer link failed: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.link_order_to_google_customer() from public, anon, authenticated;

drop trigger if exists shop_orders_google_link on public.shop_orders;
create trigger shop_orders_google_link
after insert on public.shop_orders
for each row execute function public.link_order_to_google_customer();

-- অ্যাডমিন প্যানেলের জন্য তালিকা
create or replace function public.admin_google_customers()
returns table (
  user_id uuid,
  email text,
  name text,
  saved_phone text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  order_refs text[]
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not coalesce(public.is_admin(), false)
     or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'শুধু অ্যাডমিন';
  end if;
  return query
    select u.id,
           u.email::text,
           coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->'duare'->>'name'),
           u.raw_user_meta_data->'duare'->>'phone',
           u.created_at,
           u.last_sign_in_at,
           coalesce(array(select l.order_ref from public.customer_order_links l where l.user_id = u.id), '{}')
    from auth.users u
    where exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google')
    order by u.last_sign_in_at desc nulls last;
end;
$$;
revoke all on function public.admin_google_customers() from public, anon;
grant execute on function public.admin_google_customers() to authenticated;

commit;
