-- DUARE product-admin compatibility migration
-- Run once in Supabase SQL Editor if product editing reports missing columns.
-- Safe to re-run: every column is added only when absent.
begin;

alter table public.products
  add column if not exists search_keywords text,
  add column if not exists sell_mode text,
  add column if not exists price_mode text,
  add column if not exists sack_kg numeric(14, 3),
  add column if not exists sack_price numeric(14, 2);

-- Preserve the existing app's legacy fallback: a unit containing "কেজি/kg"
-- is treated as weight-based only when sell_mode has not already been set.
update public.products
set sell_mode = case
  when coalesce(unit, '') ilike '%কেজি%' or coalesce(unit, '') ilike '%kg%' then 'kg'
  else 'unit'
end
where sell_mode is null or sell_mode not in ('kg', 'unit');

update public.products
set price_mode = case when sell_mode = 'kg' then 'kg' else null end
where price_mode is null;

commit;
