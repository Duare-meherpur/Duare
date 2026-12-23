-- DUARE v27: হোম পেজ সাজানো
-- Supabase Dashboard > SQL Editor-এ পুরোটা paste করে Run করুন।
-- এটা না চালালেও অ্যাপ চলবে (সেটিংস app_settings-এ থাকে),
-- চালালে সাব-ক্যাটাগরি ও ব্যানার টেবিলেও থাকবে, আর অ্যাডমিনে বদলালে
-- খোলা অ্যাপে সাথে সাথে দেখা যাবে।

alter table public.products
  add column if not exists subcategory text;

alter table public.categories
  add column if not exists banner_url text;

insert into public.app_settings (key, value)
select 'home_layout_v2', '{"cards":[],"running":[],"runningSpeed":3,"squareIcons":[],"categoryPages":{},"productSub":{},"trackingMessage":"আপনার পণ্য রাস্তায়! খুব শীঘ্রই আসছে"}'::jsonb
where not exists (
  select 1 from public.app_settings where key = 'home_layout_v2'
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'app_settings'
  ) then
    alter publication supabase_realtime add table public.app_settings;
  end if;
exception when others then
  -- realtime না হলেও সমস্যা নেই, অ্যাপ খুললেই নতুন সাজানো আসবে
  null;
end $$;
