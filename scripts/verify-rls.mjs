// RLS যাচাই — anon key দিয়ে চালান (service_role নয়):
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/verify-rls.mjs
// প্রত্যাশিত: products/categories/app_settings পড়া যায়; insert/update/delete ব্যর্থ;
// shop_orders select-এ কোনো সারি পাওয়া যায় না।
const URL = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_ANON_KEY
if (!URL || !KEY) { console.error('SUPABASE_URL ও SUPABASE_ANON_KEY দিন'); process.exit(1) }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }
async function req(path, method = 'GET', body) {
  const r = await fetch(URL + '/rest/v1/' + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text(); return { ok: r.ok, status: r.status, body: t.slice(0, 200) }
}
const checks = [
  ['products select', await req('products?select=id&limit=1')],
  ['categories select', await req('categories?select=id&limit=1')],
  ['app_settings select', await req('app_settings?select=key&limit=1')],
  ['shop_orders select (খালি হওয়া উচিত)', await req('shop_orders?select=id&limit=1')],
  ['products insert (ব্যর্থ হওয়া উচিত)', await req('products', 'POST', { id: 'probe', name: 'probe', category: 'চাল', unit: '১ কেজি' })],
  ['products delete (ব্যর্থ হওয়া উচিত)', await req('products?id=eq.probe', 'DELETE')],
]
for (const [name, r] of checks) console.log(name, '->', r.status, r.ok ? 'OK' : 'BLOCKED', r.body.slice(0, 120))
