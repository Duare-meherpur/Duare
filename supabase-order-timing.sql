-- DUARE: অর্ডার কত মিনিটে confirm ও delivery হচ্ছে
-- Supabase SQL Editor-এ পুরোটা একবারে চালান। বারবার চালালেও নিরাপদ।

begin;

alter table public.shop_orders add column if not exists confirmed_at timestamptz;
alter table public.shop_orders add column if not exists delivered_at timestamptz;

-- অ্যাডমিনের যে বাটন থেকেই status বদলাক, সময় ডেটাবেস নিজে বসাবে (server time)
create or replace function public.shop_orders_timing()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.confirmed_at := null;
    new.delivered_at := null;
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  -- প্রথমবার confirm হওয়ার সময়টাই থাকবে
  if new.status in ('confirmed', 'packing', 'out_for_delivery') then
    new.confirmed_at := coalesce(old.confirmed_at, now());
  elsif new.status = 'new' then
    new.confirmed_at := null; -- ভুল করে confirm করে ফেরত নিলে
  end if;

  if new.status = 'delivered' then
    new.delivered_at := coalesce(old.delivered_at, now());
  else
    new.delivered_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists shop_orders_timing on public.shop_orders;
create trigger shop_orders_timing
before insert or update on public.shop_orders
for each row execute function public.shop_orders_timing();

commit;
