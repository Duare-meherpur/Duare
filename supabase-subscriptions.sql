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

-- ফোন নম্বরের গোপন PIN (একই নম্বরের সব subscription-এ একটাই)
alter table public.duare_subscriptions add column if not exists pin text;

create or replace function public.duare_new_pin()
returns text
language sql
volatile
set search_path = public, pg_temp
as $$
  select lpad(((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint) % 10000)::text, 4, '0')
$$;

create or replace function public.duare_subscription_pin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.phone_key is null then
    new.pin := null;
  else
    new.pin := coalesce(
      (select s.pin from public.duare_subscriptions s where s.phone_key = new.phone_key and s.pin is not null limit 1),
      public.duare_new_pin());
  end if;
  return new;
end;
$$;
drop trigger if exists duare_subscription_pin on public.duare_subscriptions;
create trigger duare_subscription_pin
before insert on public.duare_subscriptions
for each row execute function public.duare_subscription_pin();

-- আগে দেওয়া subscription-এ PIN বসানো
with p as (
  select phone_key, coalesce(max(pin), public.duare_new_pin()) as pin
  from public.duare_subscriptions where phone_key is not null group by phone_key
)
update public.duare_subscriptions s set pin = p.pin from p
where s.phone_key = p.phone_key and s.pin is null;

-- ভুল PIN-এর হিসাব (কেউ সরাসরি দেখতে বা বদলাতে পারে না)
create table if not exists public.duare_pin_attempts (
  phone_key text primary key,
  failed int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.duare_pin_attempts enable row level security;
revoke all on table public.duare_pin_attempts from public, anon, authenticated;

-- কাস্টমার পায় শুধু প্ল্যান ও মেয়াদ। ফোন হলে সঠিক PIN লাগবে, Google হলে লগইনই যথেষ্ট।
-- ৫ বার ভুল হলে ১৫ মিনিট বন্ধ, ১৫ বার হলে ২৪ ঘণ্টা।
drop function if exists public.my_subscriptions(text);
create or replace function public.my_subscriptions(p_phone text default null, p_pin text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_key text := public.duare_phone_key(p_phone);
  v_pin text := regexp_replace(translate(coalesce(p_pin, ''), '০১২৩৪৫৬৭৮৯', '0123456789'), '[^0-9]', '', 'g');
  v_status text := 'ok';
  v_phone_ok boolean := false;
  v_try public.duare_pin_attempts%rowtype;
  v_minutes int := 0;
  v_items jsonb;
begin
  if length(v_key) = 10 and v_pin <> '' then
    delete from public.duare_pin_attempts where updated_at < now() - interval '2 days';
    insert into public.duare_pin_attempts(phone_key) values (v_key) on conflict (phone_key) do nothing;
    select * into v_try from public.duare_pin_attempts where phone_key = v_key for update;

    if v_try.locked_until > now() then
      v_status := 'locked';
      v_minutes := ceil(extract(epoch from v_try.locked_until - now()) / 60);
    elsif exists (select 1 from public.duare_subscriptions s where s.phone_key = v_key and s.pin = v_pin) then
      v_phone_ok := true;
      delete from public.duare_pin_attempts where phone_key = v_key;
    else
      v_status := 'wrong';
      v_try.failed := v_try.failed + 1;
      if v_try.failed % 5 = 0 then
        v_minutes := case when v_try.failed >= 15 then 1440 else 15 end;
        v_status := 'locked';
      end if;
      update public.duare_pin_attempts
      set failed = v_try.failed,
          locked_until = case when v_status = 'locked' then now() + make_interval(mins => v_minutes) end,
          updated_at = now()
      where phone_key = v_key;
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'plan', s.plan, 'frequency', s.frequency,
           'start_date', s.start_date, 'end_date', s.end_date,
           'days_left', s.end_date - v_today + 1,
           'days_to_start', greatest(s.start_date - v_today, 0)
         ) order by s.end_date desc), '[]'::jsonb)
  into v_items
  from public.duare_subscriptions s
  where s.end_date >= v_today - 30
    and (s.user_id = auth.uid() or (v_phone_ok and s.phone_key = v_key));

  return jsonb_build_object('status', v_status, 'minutes', v_minutes, 'items', v_items);
end;
$$;
revoke all on function public.my_subscriptions(text, text) from public;
grant execute on function public.my_subscriptions(text, text) to anon, authenticated;

-- অ্যাডমিন: নতুন PIN তৈরি ও আটকে থাকা নম্বর খুলে দেওয়া
create or replace function public.duare_reset_sub_pin(p_phone_key text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_pin text := public.duare_new_pin();
begin
  if not coalesce(public.is_admin(), false) then raise exception 'not allowed'; end if;
  update public.duare_subscriptions set pin = v_pin where phone_key = p_phone_key;
  delete from public.duare_pin_attempts where phone_key = p_phone_key;
  return v_pin;
end;
$$;
revoke all on function public.duare_reset_sub_pin(text) from public, anon;
grant execute on function public.duare_reset_sub_pin(text) to authenticated;
revoke all on function public.duare_new_pin(), public.duare_subscription_pin() from public, anon, authenticated;
grant execute on function public.duare_new_pin() to authenticated;

commit;
