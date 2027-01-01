-- DUARE: subscription। অ্যাডমিন যে ফোন নম্বর বা Google অ্যাকাউন্ট বেছে দেবেন, শুধু সে-ই পাবে।
-- Supabase SQL Editor-এ পুরোটা একবারে চালান। বারবার চালালেও নিরাপদ।
-- আগের অর্ডার বা অ্যাডমিন লগইন বদলায় না।
begin;

create or replace function public.duare_phone_key(p text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select right(regexp_replace(translate(coalesce(p, ''), '০১২৩৪৫৬৭৮৯', '0123456789'), '[^0-9]', '', 'g'), 10)
$$;

create table if not exists public.duare_subscriptions (
  id uuid primary key default gen_random_uuid(),
  phone_key text check (phone_key is null or length(phone_key) = 10),
  user_id uuid references auth.users(id) on delete cascade,
  customer_label text not null default '',
  plan text not null check (btrim(plan) <> ''),
  frequency text not null default 'daily' check (frequency in ('daily','weekly','monthly')),
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  check (phone_key is not null or user_id is not null),
  check (end_date >= start_date)
);

-- টেবিল সরাসরি দেখতে ও বদলাতে পারবে শুধু অ্যাডমিন
alter table public.duare_subscriptions enable row level security;
revoke all on table public.duare_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.duare_subscriptions to authenticated;
drop policy if exists duare_subscriptions_admin on public.duare_subscriptions;
create policy duare_subscriptions_admin on public.duare_subscriptions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- কাস্টমার পায় শুধু প্ল্যান ও মেয়াদ (নাম, ফোন, ঠিকানা কিছু ফেরত যায় না)
create or replace function public.my_subscriptions(p_phone text default null)
returns table (
  id uuid, plan text, frequency text, start_date date, end_date date,
  days_left int, days_to_start int
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with t as (select (now() at time zone 'Asia/Dhaka')::date as today)
  select s.id, s.plan, s.frequency, s.start_date, s.end_date,
         s.end_date - t.today + 1,
         greatest(s.start_date - t.today, 0)
  from public.duare_subscriptions s, t
  where s.end_date >= t.today - 30
    and (
      s.user_id = auth.uid()
      or (length(public.duare_phone_key(p_phone)) = 10 and s.phone_key = public.duare_phone_key(p_phone))
    )
  order by s.end_date desc;
$$;
revoke all on function public.my_subscriptions(text) from public;
grant execute on function public.my_subscriptions(text) to anon, authenticated;

commit;
