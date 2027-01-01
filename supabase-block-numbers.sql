-- DUARE: ফোন নম্বর ব্লক + ফেক অর্ডারের রেকর্ড
-- Supabase SQL Editor-এ পুরোটা একবারে চালান। বারবার চালালেও নিরাপদ।
-- আগের অর্ডার, place_order বা অ্যাডমিন লগইন বদলায় না।
begin;

-- যেভাবেই লেখা হোক (০১…, +৮৮০…, ফাঁকা/ড্যাশ), শেষ ১০ সংখ্যাই নম্বরের পরিচয়
create or replace function public.duare_phone_key(p text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select right(regexp_replace(translate(coalesce(p, ''), '০১২৩৪৫৬৭৮৯', '0123456789'), '[^0-9]', '', 'g'), 10)
$$;

create table if not exists public.duare_blocked_phones (
  phone_key text primary key check (length(phone_key) = 10),
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.duare_fake_orders (
  order_ref text primary key,
  order_no text,
  phone_key text not null,
  name text,
  address text,
  created_at timestamptz not null default now()
);

-- শুধু অ্যাডমিন দেখতে ও বদলাতে পারবে
alter table public.duare_blocked_phones enable row level security;
alter table public.duare_fake_orders enable row level security;
revoke all on table public.duare_blocked_phones, public.duare_fake_orders from public, anon, authenticated;
grant select, insert, update, delete on table public.duare_blocked_phones, public.duare_fake_orders to authenticated;

drop policy if exists duare_blocked_admin on public.duare_blocked_phones;
create policy duare_blocked_admin on public.duare_blocked_phones
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists duare_fake_admin on public.duare_fake_orders;
create policy duare_fake_admin on public.duare_fake_orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ব্লক করা নম্বরের অর্ডার ডেটাবেসেই আটকে যাবে
create or replace function public.shop_orders_block_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from public.duare_blocked_phones b where b.phone_key = public.duare_phone_key(new.phone))
     and not coalesce(public.is_admin(), false) then
    raise exception 'DUARE_BLOCKED';
  end if;
  return new;
end;
$$;
revoke all on function public.shop_orders_block_guard() from public, anon, authenticated;

drop trigger if exists shop_orders_block_guard on public.shop_orders;
create trigger shop_orders_block_guard
before insert on public.shop_orders
for each row execute function public.shop_orders_block_guard();

commit;
