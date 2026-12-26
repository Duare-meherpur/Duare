-- DUARE কাজ ১: অর্ডার ট্র্যাকিং
-- Supabase SQL Editor-এ পুরোটা একবারে চালান। বারবার চালালেও নিরাপদ।
-- আগের place_order মুছে ফেলা হয় না: সেটা place_order_legacy_v1 নামে থাকে,
-- নতুন place_order সেটাকেই ডেকে order_no ও track_token ফেরত দেয়।

begin;

-- ১) নতুন ঘর যোগ করা
alter table public.shop_orders add column if not exists status text;
alter table public.shop_orders add column if not exists rider_name text;
alter table public.shop_orders add column if not exists rider_phone text;
alter table public.shop_orders add column if not exists status_updated_at timestamptz;
alter table public.shop_orders add column if not exists track_token text;

alter table public.shop_orders
  alter column status set default 'new',
  alter column status_updated_at set default now(),
  alter column track_token set default (
    replace(gen_random_uuid()::text, '-', '') ||
    replace(gen_random_uuid()::text, '-', '')
  );

-- পুরোনো অর্ডার ঠিক করা
update public.shop_orders
set status = 'new'
where status is null
   or status not in ('new','confirmed','packing','out_for_delivery','delivered','cancelled');

update public.shop_orders
set track_token =
  replace(gen_random_uuid()::text, '-', '') ||
  replace(gen_random_uuid()::text, '-', '')
where track_token is null or btrim(track_token) = '';

-- একই token দুই অর্ডারে থাকলে পরেরগুলোতে নতুন token
with dup as (
  select ctid,
         row_number() over (
           partition by track_token
           order by created_at nulls last, ctid
         ) as rn
  from public.shop_orders
)
update public.shop_orders o
set track_token =
  replace(gen_random_uuid()::text, '-', '') ||
  replace(gen_random_uuid()::text, '-', '')
from dup
where o.ctid = dup.ctid and dup.rn > 1;

update public.shop_orders
set status_updated_at = coalesce(status_updated_at, created_at, now())
where status_updated_at is null;

alter table public.shop_orders
  alter column status set not null,
  alter column track_token set not null,
  alter column status_updated_at set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'shop_orders_status_check'
      and conrelid = 'public.shop_orders'::regclass
  ) then
    alter table public.shop_orders
      add constraint shop_orders_status_check
      check (status in ('new','confirmed','packing','out_for_delivery','delivered','cancelled'));
  end if;
end $$;

create unique index if not exists shop_orders_track_token_unique_idx
  on public.shop_orders (track_token);
create index if not exists shop_orders_order_no_idx
  on public.shop_orders (order_no);

-- ২) token/status নিজে নিজে বসানো, token বদলানো আটকানো
create or replace function public.shop_orders_tracking_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.status is null or btrim(new.status) = '' then
      new.status := 'new';
    end if;
    if new.track_token is null or btrim(new.track_token) = '' then
      new.track_token :=
        replace(gen_random_uuid()::text, '-', '') ||
        replace(gen_random_uuid()::text, '-', '');
    end if;
    new.status_updated_at := coalesce(new.status_updated_at, now());
  else
    if old.track_token is not null and btrim(old.track_token) <> '' then
      new.track_token := old.track_token;
    elsif new.track_token is null or btrim(new.track_token) = '' then
      new.track_token :=
        replace(gen_random_uuid()::text, '-', '') ||
        replace(gen_random_uuid()::text, '-', '');
    end if;
    if new.status is distinct from old.status
       or new.rider_name is distinct from old.rider_name
       or new.rider_phone is distinct from old.rider_phone then
      new.status_updated_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists shop_orders_tracking_guard on public.shop_orders;
create trigger shop_orders_tracking_guard
before insert or update on public.shop_orders
for each row execute function public.shop_orders_tracking_guard();

-- ৩) শুধু আপনার অ্যাডমিন user
create table if not exists public.duare_admins (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.duare_admins enable row level security;
revoke all on table public.duare_admins from public, anon, authenticated;

do $$
declare
  v_users int;
begin
  if not exists (select 1 from public.duare_admins) then
    select count(*) into v_users from auth.users;
    if v_users = 1 then
      insert into public.duare_admins (user_id)
      select id from auth.users
      on conflict (user_id) do nothing;
    else
      raise exception 'Login user একজন নয় (% জন)। কোনটা অ্যাডমিন না জেনে SQL থামানো হলো, কিছু বদলায়নি।', v_users;
    end if;
  end if;
end $$;

create or replace function public.is_duare_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.duare_admins where user_id = auth.uid()
  );
$$;
revoke all on function public.is_duare_admin() from public, anon;
grant execute on function public.is_duare_admin() to authenticated;

alter table public.shop_orders enable row level security;

-- আগের SELECT/UPDATE/ALL policy সরিয়ে শুধু অ্যাডমিনের policy বসানো
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'shop_orders'
      and cmd in ('SELECT', 'UPDATE', 'ALL')
  loop
    execute format('drop policy if exists %I on public.shop_orders', p.policyname);
  end loop;
end $$;

create policy shop_orders_admin_select
on public.shop_orders
for select
to authenticated
using (public.is_duare_admin());

create policy shop_orders_admin_update
on public.shop_orders
for update
to authenticated
using (public.is_duare_admin())
with check (public.is_duare_admin());

revoke all on table public.shop_orders from public, anon, authenticated;
grant select on table public.shop_orders to authenticated;
grant update (status, rider_name, rider_phone, status_updated_at)
  on table public.shop_orders to authenticated;

-- ৪) আগের place_order রেখে নতুন মোড়ক বসানো
do $do$
declare
  v_args text;
  v_legacy_args text;
  v_count int;
  v_ret_type oid;
  v_ret_set boolean;
  v_call text;
  v_body text;
begin
  select pg_get_function_identity_arguments(p.oid)
  into v_legacy_args
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'place_order_legacy_v1'
  limit 1;

  if v_legacy_args is null then
    select count(*) into v_count
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'place_order';

    if v_count = 0 then
      raise exception 'place_order function পাওয়া যায়নি। SQL থামানো হলো, কিছু বদলায়নি।';
    elsif v_count > 1 then
      raise exception 'place_order একাধিক আছে। কোনটা চালু না জেনে SQL থামানো হলো, কিছু বদলায়নি।';
    end if;

    select pg_get_function_identity_arguments(p.oid)
    into v_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'place_order';

    execute format(
      'alter function public.place_order(%s) rename to place_order_legacy_v1',
      v_args
    );
    v_legacy_args := v_args;
  else
    execute 'drop function if exists public.place_order(text, text, text, text, jsonb)';
  end if;

  select p.prorettype, p.proretset
  into v_ret_type, v_ret_set
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'place_order_legacy_v1'
    and pg_get_function_identity_arguments(p.oid) = v_legacy_args;

  if v_ret_set then
    if v_ret_type in ('text'::regtype::oid, 'character varying'::regtype::oid) then
      v_call := 'select x::text into v_order_no from public.place_order_legacy_v1(p_name, p_phone, p_address, p_note, p_items) as x limit 1;';
    else
      v_call := 'select x.order_no::text into v_order_no from public.place_order_legacy_v1(p_name, p_phone, p_address, p_note, p_items) as x limit 1;';
    end if;
  elsif v_ret_type in ('text'::regtype::oid, 'character varying'::regtype::oid) then
    v_call := 'v_order_no := public.place_order_legacy_v1(p_name, p_phone, p_address, p_note, p_items)::text;';
  elsif v_ret_type in ('jsonb'::regtype::oid, 'json'::regtype::oid) then
    v_call := 'v_json := public.place_order_legacy_v1(p_name, p_phone, p_address, p_note, p_items)::jsonb; '
           || 'v_order_no := coalesce(v_json->>''order_no'', v_json->>''orderNo'', '
           || 'case when jsonb_typeof(v_json) = ''string'' then v_json #>> ''{}'' end);';
  elsif v_ret_type = 'void'::regtype::oid then
    raise exception 'আগের place_order order_no ফেরত দেয় না। SQL থামানো হলো, কিছু বদলায়নি।';
  else
    v_call := 'v_order_no := public.place_order_legacy_v1(p_name, p_phone, p_address, p_note, p_items)::text;';
  end if;

  v_body := format($f$
    create function public.place_order(
      p_name text,
      p_phone text,
      p_address text,
      p_note text,
      p_items jsonb
    )
    returns table (order_no text, track_token text)
    language plpgsql
    security definer
    set search_path = public, pg_temp
    as $fn$
    declare
      v_order_no text;
      v_token text;
      v_json jsonb;
    begin
      %s
      if v_order_no is null or btrim(v_order_no) = '' then
        raise exception 'অর্ডার নম্বর পাওয়া যায়নি';
      end if;

      select o.track_token into v_token
      from public.shop_orders o
      where o.order_no::text = v_order_no
      order by o.created_at desc nulls last, o.ctid desc
      limit 1;

      if v_token is null then
        update public.shop_orders o
        set track_token =
          replace(gen_random_uuid()::text, '-', '') ||
          replace(gen_random_uuid()::text, '-', '')
        where o.order_no::text = v_order_no
          and (o.track_token is null or btrim(o.track_token) = '')
        returning o.track_token into v_token;
      end if;

      if v_token is null then
        raise exception 'ট্র্যাকিং তথ্য তৈরি হয়নি';
      end if;

      return query select v_order_no, v_token;
    end;
    $fn$;
  $f$, v_call);

  execute v_body;

  execute format(
    'revoke all on function public.place_order_legacy_v1(%s) from public, anon, authenticated',
    v_legacy_args
  );
end $do$;

revoke all on function public.place_order(text, text, text, text, jsonb) from public;
grant execute on function public.place_order(text, text, text, text, jsonb)
  to anon, authenticated;

-- ৫) গ্রাহকের ট্র্যাকিং: ভুল নম্বর/token দুটোতেই একই খালি উত্তর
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
  from (select 1 as one) s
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

-- ৬) ঘুম ঠেকানোর ping: সত্যিই ডেটাবেসে query যায়
create or replace function public.duare_ping()
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform 1 from public.categories limit 1;
  return true;
end;
$$;
revoke all on function public.duare_ping() from public;
grant execute on function public.duare_ping() to anon, authenticated;

commit;
