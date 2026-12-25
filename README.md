# DUARE — নতুন সোর্স প্রজেক্ট (Vite + React)

পুরনো মিনিফাইড `index.html` আর এডিট করা হয় না। এই সোর্স থেকে `npm run build` করলে `dist/`-এ স্ট্যাটিক ফাইল তৈরি হয়, সেটাই GitHub Pages-এ চলে।

ডিজাইন, রঙ, বাংলা লেখা ও ফিচার পুরনোর মতো রাখা হয়েছে। বদলেছে শুধু নির্দিষ্ট ৪টি ধাপের কাজ।

## ১. প্রথমে Supabase-এ যা লাগে (আপনি уже তৈরি করেছেন — শুধু মিলিয়ে নিন)

- Storage বাকেট `product-images` (পাবলিক পড়া, লেখা শুধু authenticated)
- Auth: ১ জন অ্যাডমিন (ইমেইল + পাসওয়ার্ড), সাইন-আপ বন্ধ
- টেবিল: `categories`, `products`, `app_settings`, `shop_orders`
- RPC `place_order(p_name, p_phone, p_address, p_note, p_items)` — ফোন যাচাই করে `order_no` (যেমন `D00012`) ফেরত দেয়
- RLS: ক্যাটালগ সবাই পড়তে পারে, লিখতে পারে শুধু authenticated। `shop_orders`-এ anon-এর সরাসরি insert/select নেই।

## ২. মাইগ্রেশন (একবার)

পুরনো `site_data` (key=`catalog`) + পুরনো `index.html` থেকে নতুন টেবিলে নেওয়া হয়। পুরনো টেবিলে হাত দেওয়া হয় না।

```bash
cd duare
npm install
# পুরনো ফাইলটা এই ফোল্ডারে রাখুন — নাম old-index.html
cp ~/Downloads/index.html ./old-index.html

# service_role key শুধু এই টার্মিনালে, রিপোতে নয়:
export SUPABASE_URL="https://YOUR-PROJECT.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="..."
node scripts/migrate.mjs --html ./old-index.html
# আগে দেখতে চাইলে: node scripts/migrate.mjs --html ./old-index.html --dry-run
```

- base64 ছবি → `product-images` বাকেটে WebP (sharp থাকলে ৪০০px, ~৭৫%) আপলোড, `products.image_url`-এ পাবলিক URL।
- sharp না থাকলে আসল JPEG-ই আপলোড হয়। WebP চাইলে: `npm i -D sharp` তারপর আবার চালান।
- স্ক্রিপ্ট idempotent (upsert) — আবার চালালে ডুপ্লিকেট হবে না।
- `old-index.html` ফাইলটা রিপোতে কমিট করবেন না (এতে পুরনো key/ছবি আছে)।

## Admin রিপোর্টের কেনা দামের টেবিল (একবার)

রিপোর্টে লাভের হিসাব ও পূর্ণ ব্যাকআপ চালাতে `supabase-order-tracking.sql`-এর পরে Supabase SQL Editor-এ `supabase-product-costs.sql` একবার Run করুন। এতে `product_costs` টেবিল তৈরি হবে এবং শুধু `duare_admins`-এ থাকা অ্যাডমিন এই টেবিল পড়তে/লিখতে পারবে।

## ৩. লোকালে চালিয়ে পরীক্ষা

```bash
cp .env.example .env
# .env-এ VITE_SUPABASE_URL ও VITE_SUPABASE_ANON_KEY বসান (Dashboard > Project Settings > API)
npm run dev
# http://localhost:5173 খুলুন
```

পরীক্ষার চেকলিস্ট:
- [ ] হোমে সব পণ্য/ক্যাটাগরি/ছবি পুরনোর মতো দেখায়
- [ ] কার্ডে + / − কাজ করে, নিচে ভেসে থাকা বার দেখায়
- [ ] ভুল ফোন / খালি ঠিকানায় অর্ডার যায় না
- [ ] সঠিক অর্ডারে `shop_orders`-এ সারি তৈরি হয় + অর্ডার নম্বর দেখায়
- [ ] RPC ব্যর্থ হলে WhatsApp বিকল্প দেখায়
- [ ] লোগো ১০ ট্যাপ → অ্যাডমিন লগইন → পণ্য/সেটিংস/অর্ডার/পাসওয়ার্ড কাজ করে
- [ ] RLS যাচাই: `SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/verify-rls.mjs` — insert/delete ব্যর্থ, `shop_orders` select খালি

## ৪. GitHub Pages-এ ডিপ্লয় (২টি উপায় — যেকোনো ১টি)

### উপায় A — GitHub Actions (সহজ, প্রতিবার push-এ অটো ডিপ্লয়)
1. এই ফোল্ডারটা `duare-meherpur/Duare` রিপোতে push করুন (main ব্রাঞ্চ)।
2. রিপো Settings > Secrets and variables > Actions-এ ২টি Secret বসান:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (publishable/anon key — service_role কখনোই নয়)
3. Settings > Pages > Build and deployment > Source: **GitHub Actions** বেছে নিন।
4. main-এ push করলেই ডিপ্লয় হবে। URL: `https://duare-meherpur.github.io/Duare/`

### উপায় B — হাতে build করে gh-pages ব্রাঞ্চে
```bash
npm run build
# dist/ ফোল্ডারের ভেতরের সব ফাইল gh-pages ব্রাঞ্চে তুলুন
# Pages > Source: Deploy from a branch > gh-pages / (root)
```

> `.env` / service_role key কখনোই GitHub-এ তুলবেন না।

## কী বদলেছে (সংক্ষেপে)

| ধাপ | আগে | এখন |
| --- | --- | --- |
| ১. ছবি/ক্যাটালগ | base64 HTML-এ (~১.২MB), `site_data` এক JSON | `products` / `categories` / `app_settings` টেবিল, ছবি Storage-এ WebP ৪০০px, lazy `<img>`, `image_url` |
| ২. অ্যাডমিন | লোগো ১০-ট্যাপ + PIN, RPC `check_pin`/`save_catalog` | Supabase Auth ইমেইল+পাসওয়ার্ড, লগইন সেশন দিয়ে সব লেখা, `updateUser` দিয়ে পাসওয়ার্ড বদল, স্পষ্ট বাংলা error |
| ৩. অর্ডার | কার্ট → orders insert (error লুকানো) → wa.me | ফর্মে শুধু নাম/ফোন/ঠিকানা, localStorage-এ তথ্য মনে রাখা, ফোন যাচাই (বাংলা/ইংরেজি), কার্ডে + / −, ভেসে থাকা বার, RPC `place_order` → নিশ্চিতকরণ (অর্ডার নম্বর) + ঐচ্ছিক WhatsApp, ব্যর্থ হলে WhatsApp বিকল্প, আগের অর্ডার + আবার অর্ডার, উন্নত সার্চ, দাম থাকলে আনুমানিক মোট |
| ৪. অ্যাডমিন অর্ডার | কোনো স্ক্রিন ছিল না | অ্যাডমিনে “অর্ডার” ট্যাব, স্ট্যাটাস ফিল্টার/বদল, ট্যাপে কল, WhatsApp-এ জানানো, Realtime + ঐচ্ছিক আওয়াজ |

## ফোল্ডার

```
src/
  App.jsx            # কাস্টমার সাইট (হোম, কার্ড, কার্ট, অর্ডার, সার্চ, আগের অর্ডার)
  components/AdminPanel.jsx  # অ্যাডমিন (লগইন, পণ্য, ক্যাটাগরি+সেটিংস, অর্ডার, পাসওয়ার্ড)
  lib/supabase.js    # Supabase client
  lib/format.js      # বাংলা/ইংরেজি সংখ্যা, ফোন যাচাই, সার্চ
  lib/storage.js     # localStorage (কার্ট, ক্রেতা, আগের অর্ডার)
  lib/image.js       # canvas দিয়ে 400px WebP ছোট করা + Storage আপলোড/মোছা
  styles.css         # পুরনো ডিজাইনের রঙ/লেআউট
scripts/
  migrate.mjs        # পুরনো site_data + HTML → নতুন টেবিল + Storage
  verify-rls.mjs     # anon key দিয়ে RLS যাচাই
.github/workflows/deploy.yml  # push করলেই GitHub Pages-এ ডিপ্লয়
```

## মনে রাখবেন

- `site_data` / `orders` টেবিলে হাত দেওয়া হয়নি — পুরনো ডেটা অক্ষত।
- অ্যাডমিন খুলতে: লোগোতে ১০ বার ট্যাপ, বা URL-এর শেষে `#/admin`। সাইটে স্পষ্ট “Admin” বাটন নেই।
- দাম: `showPrice` চালু + পণ্যে দাম থাকলেই দাম/আনুমানিক মোট দেখায়। দাম না থাকলে “মোট খরচ WhatsApp-এ জানিয়ে দেওয়া হবে।”

## ৫. পণ্য এডিট ও Admin UI compatibility

- Admin-এর পণ্য তালিকা থেকে **এডিট** চাপলে নির্দিষ্ট পণ্যের form খুলবে; এডিট বন্ধ করলে নতুন পণ্য যোগের form আগের অবস্থায় ফিরবে।
- `search_keywords`, `sell_mode`, `price_mode`, `sack_kg`, `sack_price` কলাম পুরোনো Supabase database-এ না থাকলেও সাধারণ পণ্য edit/save চলবে; ওই optional তথ্যও সংরক্ষণ করতে Supabase SQL Editor-এ `supabase-product-admin-compat.sql` একবার Run করুন। Script-টি `ADD COLUMN IF NOT EXISTS` ব্যবহার করে, তাই পুনরায় চালালেও কলাম duplicate হবে না।
- পণ্য save হওয়ার পরে পুরোনো ছবি Storage থেকে মুছতে না পারলেও save-কে ব্যর্থ দেখাবে না; সতর্কবার্তা দেখাবে।
- Admin-এর “আরও” ট্যাব থেকে অর্ডার/Export, কাস্টমার, বিক্রি-লাভ, 2-step/backup, পেজ ডিজাইন, পাসওয়ার্ড ও logout আলাদা বিভাগে পাওয়া যায়।
- হোম সেকশনের পণ্য reorder-এ sort order অদলবদলের সময় অস্থায়ী মান ব্যবহার হয়; এতে একই sort value-এর collision এড়ানো হয়।
