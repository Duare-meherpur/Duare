-- DUARE: Admin-only product purchase-cost table
-- Run this AFTER supabase-order-tracking.sql, which creates public.is_duare_admin().
-- Product IDs are stored as text to match the Admin UI payload (String(product.id)).
begin;

create table if not exists public.product_costs (
  product_id text primary key,
  cost_price numeric(14, 2) not null check (cost_price >= 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.product_costs enable row level security;

-- This table is private: remove older policies, then allow only the DUARE admin.
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'product_costs'
  loop
    execute format('drop policy if exists %I on public.product_costs', p.policyname);
  end loop;
end $$;

revoke all on table public.product_costs from public, anon, authenticated;
grant select, insert, update, delete on table public.product_costs to authenticated;

create policy product_costs_admin_all
on public.product_costs
for all
to authenticated
using (public.is_duare_admin())
with check (public.is_duare_admin());

commit;
