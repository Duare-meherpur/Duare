-- DUARE: বেকারি সেকশন
-- Supabase Dashboard > SQL Editor-এ পুরোটা paste করে একবার Run করুন। আবার চালালেও নিরাপদ।
-- আগে supabase-order-tracking.sql চালানো থাকতে হবে (public.is_admin() দরকার)।
-- পুরোনো কোনো পণ্য, অর্ডার বা সেটিংস বদলায় না।

begin;

create table if not exists public.bakery_shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text,
  tagline text,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.products
  add column if not exists shop_id uuid references public.bakery_shops(id) on delete set null,
  add column if not exists mixed_hidden boolean not null default false,
  add column if not exists bakery_sort integer not null default 0,
  add column if not exists subcategory text,
  add column if not exists sell_mode text;

create table if not exists public.bakery_highlights (
  id uuid primary key default gen_random_uuid(),
  title text,
  image_url text not null,
  link_type text not null default 'none'
    check (link_type in ('none', 'product', 'products', 'shop')),
  product_ids jsonb not null default '[]'::jsonb,
  shop_id uuid references public.bakery_shops(id) on delete set null,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.bakery_shops enable row level security;
alter table public.bakery_highlights enable row level security;

revoke all on table public.bakery_shops from public, anon, authenticated;
revoke all on table public.bakery_highlights from public, anon, authenticated;
grant select on table public.bakery_shops, public.bakery_highlights to anon, authenticated;
grant insert, update, delete on table public.bakery_shops, public.bakery_highlights to authenticated;

-- সবাই পড়তে পারবে, লিখতে পারবে শুধু অ্যাডমিন
drop policy if exists bakery_shops_read on public.bakery_shops;
create policy bakery_shops_read on public.bakery_shops
  for select to anon, authenticated using (true);

drop policy if exists bakery_shops_admin on public.bakery_shops;
create policy bakery_shops_admin on public.bakery_shops
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists bakery_highlights_read on public.bakery_highlights;
create policy bakery_highlights_read on public.bakery_highlights
  for select to anon, authenticated using (true);

drop policy if exists bakery_highlights_admin on public.bakery_highlights;
create policy bakery_highlights_admin on public.bakery_highlights
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

commit;
