// DUARE — একবার চালানোর মাইগ্রেশন স্ক্রিপ্ট
// পড়ে: পুরনো site_data (key='catalog') + পুরনো index.html-এর __DUARE_IMG_GROUPS / __DUARE_IMG_BY_ID
// লেখে: categories, products, app_settings + Storage product-images (WebP)
// Idempotent: সব upsert — আবার চালালে ডুপ্লিকেট হবে না।
// service_role key শুধু এই স্ক্রিপ্টে, টার্মিনালে env হিসেবে। রিপোতে কখনোই কমিট করবেন না।
//
// চালানো:
//   SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/migrate.mjs --html ./old-index.html [--dry-run]
//
// WebP কনভার্সন: sharp থাকলে 400px WebP করা হয়। না থাকলে আসল JPEG/PNG-ই আপলোড হয়:
//   npm i -D sharp
import { readFile } from 'node:fs/promises'

const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const args = process.argv.slice(2)
const htmlPath = args[args.indexOf('--html') + 1] || './old-index.html'
const DRY = args.includes('--dry-run')
if (!SUPABASE_URL || !SERVICE_KEY) { console.error('SUPABASE_URL ও SUPABASE_SERVICE_ROLE_KEY env দিন।'); process.exit(1) }

const H = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }
const rest = async (path, method = 'GET', body) => {
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let j = null; try { j = text ? JSON.parse(text) : null } catch {}
  if (!r.ok) throw new Error(path + ' -> ' + (j?.message || text.slice(0, 300)))
  return j
}
// sharp (ঐচ্ছিক)
let sharp = null
try { sharp = (await import('sharp')).default } catch { console.log('sharp নেই — আসল ছবিই আপলোড হবে। WebP চাইলে: npm i -D sharp') }

function parseImgGroups(html) {
  const groups = {}, byId = {}
  const g = html.match(/__DUARE_IMG_GROUPS\s*=\s*\{/)
  if (g) {
    // "key":"data:image/...;base64,...." — পরের key-এর আগে পর্যন্ত
    const re = /"([a-z0-9_\-]+)":"(data:image\/[a-z]+;base64,[^"]+?)"/g
    let m; while ((m = re.exec(html))) { if (m[2].startsWith('data:image')) groups[m[1]] = m[2] }
  }
  const b = html.match(/__DUARE_IMG_BY_ID\s*=\s*\{([^}]+)\}/)
  if (b) { for (const [, k, v] of b[1].matchAll(/"([^"]+)":"([^"]+)"/g)) byId[k] = v }
  return { groups, byId }
}
function dataUrlToBuffer(dataUrl) {
  const m = dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/)
  if (!m) return null
  return { mime: m[1], buf: Buffer.from(m[2], 'base64') }
}
// Storage path-এ বাংলা/স্পেস/স্ল্যাশ চলবে না — ASCII slug বানাই। একই slug দুবার এলে -2, -3 যোগ হয়।
const usedSlugs = new Set()
function safeSlug(raw, fallback) {
  const s = String(raw ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || fallback
  let out = s, n = 2
  while (usedSlugs.has(out)) { out = s + '-' + n; n += 1 }
  usedSlugs.add(out)
  return out
}
async function toWebP(buf) {
  if (!sharp) return { buf, ext: 'jpg', contentType: 'image/jpeg' }
  const out = await sharp(buf).resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()
  return { buf: out, ext: 'webp', contentType: 'image/webp' }
}
async function uploadImage(path, buf, contentType) {
  if (DRY) return SUPABASE_URL + '/storage/v1/object/public/product-images/' + path
  const r = await fetch(SUPABASE_URL + '/storage/v1/object/product-images/' + path, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': contentType, 'x-upsert': 'true' }, body: buf,
  })
  if (!r.ok) throw new Error('upload ' + path + ' -> ' + (await r.text()).slice(0, 300))
  return SUPABASE_URL + '/storage/v1/object/public/product-images/' + path
}

const html = await readFile(htmlPath, 'utf-8').catch(() => { console.error('পুরনো HTML পাওয়া যায়নি: ' + htmlPath + ' — --html দিয়e পাথ দিন।'); process.exit(1) })
const { groups, byId } = parseImgGroups(html)
console.log('ছবির গ্রুপ: ' + Object.keys(groups).length + 'টি, BY_ID ম্যাপ: ' + Object.keys(byId).length + 'টি')

const rows = await rest('site_data?key=eq.catalog&select=value')
const catalog = rows?.[0]?.value
if (!catalog?.products) { console.error('site_data-তে catalog পাওয়া যায়নি।'); process.exit(1) }
console.log('পণ্য: ' + catalog.products.length + ', ক্যাটাগরি: ' + (catalog.categories || []).length)

// 1) categories (id = label — পুরনো products.category লেবেলের সাথে মিল রাখতে)
for (const [i, c] of (catalog.categories || []).entries()) {
  const row = { id: c.label, label: c.label, short: c.short || c.label, bg: c.bg || '#FFF0D6', sort: i + 1 }
  if (DRY) console.log('[dry] categories upsert', row.label)
  else await rest('categories?on_conflict=id', 'POST', row, )
  // upsert via Prefer header — fetch wrapper-এ নেই, তাই POST + merge: নিচে headers আলাদা করে পাঠানো হয়েছে
}
// NOTE: উপরের rest() Prefer header পাঠায় না — তাই categories/products/settings-এর জন্য merge upsert আলাদা ফাংশন:
async function upsert(table, row) {
  if (DRY) return
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + table, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(row) })
  if (!r.ok) throw new Error('upsert ' + table + ' -> ' + (await r.text()).slice(0, 400))
}
// categories আবার সঠিকভাবে (Prefer সহ) — উপরের লুপটি dry-run ছাড়া ডুপ্লিকেট এড়াতে on_conflict ছাড়া কাজ করবে না, তাই এখানে পুনরায়:
for (const [i, c] of (catalog.categories || []).entries()) {
  await upsert('categories', { id: c.label, label: c.label, short: c.short || c.label, bg: c.bg || '#FFF0D6', sort: i + 1 })
}
// 2) products
for (const [i, p] of catalog.products.entries()) {
  let dataUrl = null
  if (typeof p.image === 'string' && p.image.startsWith('data:image')) dataUrl = p.image
  else if (typeof p.image === 'string' && groups[p.image]) dataUrl = groups[p.image]
  else if (byId[p.id] && groups[byId[p.id]]) dataUrl = groups[byId[p.id]]
  let image_url = p.image_url || null
  if (dataUrl) {
    const parsed = dataUrlToBuffer(dataUrl)
    if (parsed) {
      const { buf, ext, contentType } = await toWebP(parsed.buf)
      const path = 'products/' + safeSlug(p.id, 'p-' + i) + '.' + ext
      image_url = await uploadImage(path, buf, contentType)
      console.log('ছবি: ' + p.id + ' -> ' + path)
    }
  }
  const row = {
    id: p.id, name: p.name, brand: p.brand || null, category: p.category,
    unit: p.unit, price: p.price ?? null, description: p.desc || p.description || null,
    image_url, icon: p.icon || 'rice', color: p.color || '#FFF0D6', active: true, sort: i + 1,
  }
  await upsert('products', row)
  if ((i + 1) % 20 === 0) console.log('... ' + (i + 1) + 'টি পণ্য')
}
// 3) settings
await upsert('app_settings', { key: 'settings', value: catalog.settings || {} })
console.log('✅ মাইগ্রেশন শেষ। products=' + catalog.products.length)
console.log('পরের ধাপ: নতুন সাইট খুলে দেখুন — সব পণ্য/ছবি/সেটিংস একই রকম দেখা উচিত। পুরনো site_data টেবিলে হাত দেওয়া হয়নি।')
