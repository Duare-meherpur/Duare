// অ্যাডমিন: বেকারি — দোকান, পণ্য, মিক্সড সাজানো, হাইলাইট
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { toBnDigits, toBnPrice, toEnDigits } from '../lib/format.js'
import { deleteProductImage } from '../lib/image.js'
import {
  BAKERY_CATEGORIES, BAKERY_TITLE, BAKERY_TYPES, MIXED_KEY,
  bakeryOrder, isBakeryProduct, normalizeMixed, uploadBakeryImage,
} from '../lib/bakery.js'
import { resetReportCache } from './ReportPanel.jsx'

const CSS = `
.bka-nav{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}
body .bka-nav button{min-height:48px;border-radius:12px!important;border:1.5px solid #cfd9e6!important;background:#fff!important;color:#102A4A!important;font:inherit;font-weight:800;cursor:pointer}
body .bka-nav button.on{background:#102A4A!important;color:#fff!important;border-color:#102A4A!important}
.bka-row{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #e4ebf3;flex-wrap:wrap}
.bka-row img,.bka-ph{width:52px;height:52px;border-radius:10px;object-fit:cover;background:#eef2f7;display:grid;place-items:center;flex:0 0 52px}
.bka-row .bka-name{flex:1;min-width:130px;font-weight:800;color:#102A4A;line-height:1.35}
.bka-row .bka-name small{display:block;font-weight:600;color:#5b6b80}
.bka-acts{display:flex;gap:6px;flex-wrap:wrap;width:100%;justify-content:flex-end}
body .bka-acts button{min-width:44px;min-height:40px;border-radius:10px!important;border:1.5px solid #cfd9e6!important;background:#fff!important;color:#102A4A!important;font:inherit;font-weight:800;cursor:pointer}
body .bka-acts button:disabled{opacity:.35}
body .bka-acts button.off{background:#fdecec!important;border-color:#f3b4b4!important;color:#a12626!important}
.bka-checks{max-height:240px;overflow:auto;border:1px solid #cfd9e6;border-radius:12px;padding:6px 10px}
.bka-checks label{display:flex;gap:10px;align-items:center;min-height:40px}
.bka-preview{width:100%;aspect-ratio:2/1;object-fit:cover;border-radius:12px}
`

const UNITS = ['১টি', '১ পাউন্ড', '২ পাউন্ড', '৫০০ গ্রাম', '২৫০ গ্রাম', '১ প্যাকেট', '১ বক্স', '১ ডজন', 'কেজি দরে']
const EMPTY_SHOP = { id: null, name: '', tagline: '', logo_url: '' }
const EMPTY_PRODUCT = { id: null, shop_id: '', name: '', price: '', cost_price: '', search_keywords: '', unit: '১টি', subcategory: '', description: '', image_url: '' }
const EMPTY_HIGHLIGHT = { id: null, title: '', image_url: '', link_type: 'none', product_ids: [], shop_id: '' }

// তালিকার i নম্বরটা উপরে (-1), নিচে (+1) বা একদম উপরে ('top')
function moved(list, i, dir) {
  const next = [...list]
  const [item] = next.splice(i, 1)
  next.splice(dir === 'top' ? 0 : i + dir, 0, item)
  return next
}

// RLS আটকালে error ছাড়াই ০টি সারি বদলায়, তাই সারি ফেরত না এলে ব্যর্থ ধরা হয়
async function must(query) {
  const { data, error } = await query.select()
  if (error) throw error
  if (!data?.length) throw new Error('সেভ হয়নি। অ্যাডমিন অনুমতি (RLS) দেখুন।')
  return data
}

function Moves({ i, count, onMove, top }) {
  return (
    <>
      {top && <button type="button" disabled={i === 0} onClick={() => onMove(i, 'top')} aria-label="সবার উপরে">⤒</button>}
      <button type="button" disabled={i === 0} onClick={() => onMove(i, -1)} aria-label="উপরে">▲</button>
      <button type="button" disabled={i === count - 1} onClick={() => onMove(i, 1)} aria-label="নিচে">▼</button>
    </>
  )
}

// ফর্মে লিখতে লিখতেই প্রতি এককে লাভ দেখায়
function profitText(price, cost) {
  const [p, c] = [price, cost].map((v) => toEnDigits(String(v)).trim())
  if (p === '' || c === '' || !Number.isFinite(Number(p) - Number(c))) return ''
  return 'প্রতি এককে লাভ ' + toBnPrice(Math.round((Number(p) - Number(c)) * 100) / 100) + '। '
}

const Thumb = ({ src, fallback }) => src ? <img src={src} alt="" loading="lazy" /> : <span className="bka-ph">{fallback}</span>

export default function BakeryAdmin({ onSaved }) {
  const [view, setView] = useState('shops')
  const [state, setState] = useState({ loading: true, missing: '', shops: [], products: [], highlights: [], categories: [] })
  const [mixed, setMixed] = useState(normalizeMixed(null))
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [shopForm, setShopForm] = useState(EMPTY_SHOP)
  const [prodForm, setProdForm] = useState(EMPTY_PRODUCT)
  const [hiForm, setHiForm] = useState(EMPTY_HIGHLIGHT)
  const [file, setFile] = useState(null)
  const [shopFilter, setShopFilter] = useState('all')
  const [newSection, setNewSection] = useState('')
  const mixedQueue = useRef(Promise.resolve())
  const [costs, setCosts] = useState({})
  const [costError, setCostError] = useState('')

  const load = useCallback(async () => {
    const [sh, pr, hi, mx, ct, cs] = await Promise.all([
      supabase.from('bakery_shops').select('*').order('sort'),
      supabase.from('products').select('*').order('sort'),
      supabase.from('bakery_highlights').select('*').order('sort'),
      supabase.from('app_settings').select('value').eq('key', MIXED_KEY).maybeSingle(),
      supabase.from('categories').select('*').order('sort'),
      supabase.from('product_costs').select('*'),
    ])
    // কেনা দাম কাস্টমার দেখতে পারে না এমন আলাদা টেবিলে থাকে
    setCostError(cs.error?.message || '')
    if (!cs.error) setCosts(Object.fromEntries((cs.data || []).map((c) => [String(c.product_id), c.cost_price])))
    const error = sh.error || pr.error || hi.error || mx.error || ct.error
    if (error) { setState((s) => ({ ...s, loading: false, missing: error.message })); return }
    setState({ loading: false, missing: '', shops: sh.data || [], products: pr.data || [], highlights: hi.data || [], categories: ct.data || [] })
    setMixed(normalizeMixed(mx.data?.value))
  }, [])
  useEffect(() => { load() }, [load])

  const run = async (job, okText) => {
    if (busy) return false
    setBusy(true); setMsg(null)
    try {
      await job()
      await load()
      onSaved?.()
      setMsg({ type: 'ok', text: okText })
      return true
    } catch (e) {
      setMsg({ type: 'err', text: 'হয়নি: ' + (e?.message || e) })
      await load()
      return false
    } finally { setBusy(false) }
  }

  const reorder = (table, list, i, dir, column = 'sort') => run(async () => {
    const next = moved(list, i, dir)
    for (let n = 0; n < next.length; n++) {
      if (Number(next[n][column]) !== n + 1) await must(supabase.from(table).update({ [column]: n + 1 }).eq('id', next[n].id))
    }
  }, 'ক্রম বদলেছে।')

  const switchView = (key) => { setView(key); setFile(null); setMsg(null); setShopForm(EMPTY_SHOP); setProdForm(EMPTY_PRODUCT); setHiForm(EMPTY_HIGHLIGHT) }
  const toForm = (setter, value) => { setter(value); setFile(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  // নতুন ছবি থাকলে আপলোড করে, সেভ ব্যর্থ হলে মুছে, সফল হলে পুরোনোটা মুছে
  const saveWithImage = async (oldUrl, prefix, maxPx, write) => {
    let uploaded = ''
    try {
      if (file) uploaded = await uploadBakeryImage(file, prefix, maxPx)
      await write(uploaded || oldUrl || null)
    } catch (e) {
      if (uploaded) await deleteProductImage(uploaded).catch(() => {})
      throw e
    }
    if (uploaded && oldUrl) await deleteProductImage(oldUrl).catch(() => {})
  }

  const { shops, products, highlights, categories } = state
  const bakeryProducts = products.filter(isBakeryProduct)
  const byId = new Map(bakeryProducts.map((p) => [String(p.id), p]))
  const shopName = (id) => shops.find((s) => s.id === id)?.name || 'দোকান বাছা হয়নি'
  const productLabel = (p) => p.name + ' — ' + shopName(p.shop_id)

  // ---------- দোকান ----------
  const saveShop = async (e) => {
    e.preventDefault()
    if (!shopForm.name.trim()) return setMsg({ type: 'err', text: 'দোকানের নাম দিন' })
    const ok = await run(() => saveWithImage(shopForm.logo_url, 'shop', 320, async (url) => {
      const row = { name: shopForm.name.trim(), tagline: shopForm.tagline.trim() || null, logo_url: url }
      if (shopForm.id) await must(supabase.from('bakery_shops').update(row).eq('id', shopForm.id))
      else await must(supabase.from('bakery_shops').insert({ ...row, sort: shops.length + 1 }))
    }), 'দোকান সেভ হয়েছে।')
    if (ok) { setShopForm(EMPTY_SHOP); setFile(null) }
  }
  const deleteShop = (s) => {
    if (products.some((p) => p.shop_id === s.id)) return setMsg({ type: 'err', text: 'এই দোকানে পণ্য আছে। আগে পণ্য মুছুন, অথবা দোকানটি “বন্ধ” করে রাখুন।' })
    if (!window.confirm('ডিলিট করবেন? ' + s.name)) return
    run(async () => {
      await must(supabase.from('bakery_shops').delete().eq('id', s.id))
      if (s.logo_url) await deleteProductImage(s.logo_url).catch(() => {})
    }, 'দোকান ডিলিট হয়েছে।')
  }

  // ---------- পণ্য ----------
  const saveProduct = async (e) => {
    e.preventDefault()
    if (!prodForm.shop_id) return setMsg({ type: 'err', text: 'কোন দোকানের পণ্য, বেছে নিন' })
    if (!prodForm.name.trim()) return setMsg({ type: 'err', text: 'পণ্যের নাম দিন' })
    const priceText = toEnDigits(String(prodForm.price)).trim()
    const price = priceText === '' ? null : Number(priceText)
    if (price != null && !(price >= 0)) return setMsg({ type: 'err', text: 'দামটা ঠিকমতো লিখুন, যেমন ১২০' })
    const costText = toEnDigits(String(prodForm.cost_price)).trim()
    const cost = costText === '' ? null : Number(costText)
    if (cost != null && !(cost >= 0)) return setMsg({ type: 'err', text: 'কেনা দামটা ঠিকমতো লিখুন, যেমন ৯০' })
    const id = prodForm.id || 'bk-' + Date.now().toString(36)
    let costWarning = ''
    const ok = await run(async () => { await saveWithImage(prodForm.image_url, 'item', 600, async (url) => {
      const isKg = prodForm.unit === 'কেজি দরে'
      const row = {
        shop_id: prodForm.shop_id,
        name: prodForm.name.trim(),
        price,
        unit: isKg ? '১ কেজি' : (prodForm.unit.trim() || '১টি'),
        sell_mode: isKg ? 'kg' : 'unit',
        subcategory: prodForm.subcategory.trim() || null,
        description: prodForm.description.trim() || null,
        image_url: url,
      }
      // search_keywords কলাম থাকলেই পাঠানো হয় (পুরোনো database-এ না-ও থাকতে পারে)
      const keywords = prodForm.search_keywords.trim()
      if (keywords || (products[0] && 'search_keywords' in products[0])) row.search_keywords = keywords || null
      if (prodForm.id) await must(supabase.from('products').update(row).eq('id', prodForm.id))
      else {
        const category = BAKERY_CATEGORIES.find((c) => categories.some((x) => x.label === c)) || BAKERY_TITLE
        await must(supabase.from('products').insert({
          ...row, id, category, icon: 'bread', color: '#FFEEDD', active: true,
          sort: products.reduce((m, p) => Math.max(m, Number(p.sort) || 0), 0) + 1,
          bakery_sort: products.filter((p) => p.shop_id === prodForm.shop_id).length + 1,
        }))
      }
    })
      costWarning = await saveCost(id, cost)
      resetReportCache()
    }, 'পণ্য সেভ হয়েছে।')
    if (ok) {
      setProdForm({ ...EMPTY_PRODUCT, shop_id: prodForm.shop_id }); setFile(null)
      if (costWarning) setMsg({ type: 'err', text: 'পণ্য সেভ হয়েছে, কিন্তু কেনা দাম সেভ হয়নি: ' + costWarning + '। “বদলান” চেপে আবার দিন।' })
    }
  }
  // ফাঁকা রাখলে আগের কেনা দাম মুছে যায়। ফেরত দেয় সমস্যার লেখা, সফল হলে ফাঁকা।
  const saveCost = async (productId, cost) => {
    if (costError) return cost == null ? '' : costError
    if (cost == null) {
      if (costs[String(productId)] === undefined) return ''
      const { error } = await supabase.from('product_costs').delete().eq('product_id', String(productId))
      return error?.message || ''
    }
    const { data: userData } = await supabase.auth.getUser()
    const { error } = await supabase.from('product_costs').upsert({
      product_id: String(productId), cost_price: cost,
      updated_by: userData?.user?.id, updated_at: new Date().toISOString(),
    })
    return error?.message || ''
  }
  const editProduct = (p) => toForm(setProdForm, {
    cost_price: costs[String(p.id)] != null ? String(costs[String(p.id)]) : '', search_keywords: p.search_keywords || '',
    id: p.id, shop_id: p.shop_id || '', name: p.name || '', price: p.price != null ? String(p.price) : '',
    unit: p.sell_mode === 'kg' ? 'কেজি দরে' : (p.unit || '১টি'), subcategory: p.subcategory || '',
    description: p.description || '', image_url: p.image_url || '',
  })
  const deleteProduct = (p) => {
    if (!window.confirm('ডিলিট করবেন? ' + p.name + '\n\nআগে বিক্রি হয়ে থাকলে ডিলিট না করে “বন্ধ” করুন, নাহলে পুরোনো বিক্রি বেকারির হিসাবে আর দেখাবে না।')) return
    run(async () => {
      await must(supabase.from('products').delete().eq('id', p.id))
      resetReportCache()
      if (p.image_url) await deleteProductImage(p.image_url).catch(() => {})
    }, 'পণ্য ডিলিট হয়েছে।')
  }
  const toggle = (table, row, column, text) => run(() => must(supabase.from(table).update({ [column]: !row[column] }).eq('id', row.id)), text)

  // ---------- মিক্সড সাজানো (প্রতিটি বদল সাথে সাথে সেভ হয়) ----------
  const saveMixed = (sections) => {
    const value = { sections }
    setMixed(value)
    setMsg(null)
    mixedQueue.current = mixedQueue.current.then(async () => {
      try {
        await must(supabase.from('app_settings').upsert({ key: MIXED_KEY, value }, { onConflict: 'key' }))
        setMsg({ type: 'ok', text: 'সেভ হয়েছে।' })
      } catch (e) { setMsg({ type: 'err', text: 'সেভ হয়নি: ' + (e?.message || e) }) }
    })
  }
  const patchSection = (id, patch) => saveMixed(mixed.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const addSection = (e) => {
    e.preventDefault()
    if (!newSection.trim()) return
    saveMixed([...mixed.sections, { id: 'sec-' + Date.now().toString(36), title: newSection.trim(), productIds: [] }])
    setNewSection('')
  }

  // ---------- হাইলাইট ----------
  const saveHighlight = async (e) => {
    e.preventDefault()
    if (!file && !hiForm.image_url) return setMsg({ type: 'err', text: 'হাইলাইটের ছবি দিন' })
    const linksProducts = hiForm.link_type === 'product' || hiForm.link_type === 'products'
    if (linksProducts && !hiForm.product_ids.length) return setMsg({ type: 'err', text: 'কোন পণ্যে যাবে, বেছে নিন' })
    if (hiForm.link_type === 'shop' && !hiForm.shop_id) return setMsg({ type: 'err', text: 'কোন দোকানে যাবে, বেছে নিন' })
    const ok = await run(() => saveWithImage(hiForm.image_url, 'highlight', 1200, async (url) => {
      const row = {
        title: hiForm.title.trim() || null, image_url: url, link_type: hiForm.link_type,
        product_ids: linksProducts ? hiForm.product_ids : [],
        shop_id: hiForm.link_type === 'shop' ? hiForm.shop_id : null,
      }
      if (hiForm.id) await must(supabase.from('bakery_highlights').update(row).eq('id', hiForm.id))
      else await must(supabase.from('bakery_highlights').insert({ ...row, sort: highlights.length + 1 }))
    }), 'হাইলাইট সেভ হয়েছে।')
    if (ok) { setHiForm(EMPTY_HIGHLIGHT); setFile(null) }
  }
  const deleteHighlight = (h) => {
    if (!window.confirm('এই হাইলাইট ডিলিট করবেন?')) return
    run(async () => {
      await must(supabase.from('bakery_highlights').delete().eq('id', h.id))
      await deleteProductImage(h.image_url).catch(() => {})
    }, 'হাইলাইট ডিলিট হয়েছে।')
  }

  const fileField = (label, current) => (
    <div className="field">
      <label>{label}{current ? ' (নতুন ছবি দিলে বদলাবে)' : ''}</label>
      {/* data-cat-icon: না থাকলে admin-design.js এই ফর্মকে পণ্যের পপআপ ভেবে লুকিয়ে ফেলে */}
      <input key={String(Boolean(file))} data-cat-icon="bakery" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
    </div>
  )
  const formButtons = (editing, reset) => (
    <>
      <button type="submit" className="btn btn-navy btn-block" disabled={busy}>{busy ? 'সেভ হচ্ছে…' : editing ? 'বদল সেভ করুন' : 'যোগ করুন'}</button>
      {editing && <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => { reset(); setFile(null) }}>বাতিল</button>}
    </>
  )

  if (state.loading) return <p className="note">লোড হচ্ছে…</p>
  if (state.missing) {
    return (
      <div className="admin-card">
        <h3>আগে ডাটাবেস তৈরি করুন</h3>
        <p>Supabase Dashboard → SQL Editor-এ রিপোর <b>supabase-bakery.sql</b> ফাইলের সব লেখা paste করে একবার <b>Run</b> করুন, তারপর নিচের বাটন চাপুন।</p>
        <p className="note">Database-এর উত্তর: {state.missing}</p>
        <button type="button" className="btn btn-navy btn-block" onClick={load}>আবার চেষ্টা করুন</button>
      </div>
    )
  }

  const filtered = shopFilter === 'all' ? bakeryProducts
    : bakeryProducts.filter((p) => (p.shop_id || '') === shopFilter).sort(bakeryOrder)
  const canSort = shopFilter !== 'all' && shopFilter !== ''

  return (
    <div>
      <style>{CSS}</style>
      <div className="da-section-heading"><div><h2>বেকারি ও মিষ্টি</h2><p>দোকান, পণ্য, সাজানো ও হাইলাইট।</p></div></div>
      <div className="bka-nav">
        {[['shops', 'দোকান'], ['items', 'বেকারি পণ্য'], ['mixed', 'মিক্সড সাজানো'], ['highlights', 'হাইলাইট']].map(([key, label]) => (
          <button key={key} type="button" className={view === key ? 'on' : ''} onClick={() => switchView(key)}>{label}</button>
        ))}
      </div>
      {msg && <div className={`msg ${msg.type}`} role="status">{msg.text}</div>}

      {view === 'shops' && <>
        <form className="admin-card" onSubmit={saveShop}>
          <h3>{shopForm.id ? 'দোকান বদলান' : 'নতুন দোকান'}</h3>
          <div className="field"><label>দোকানের নাম *</label><input value={shopForm.name} onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })} /></div>
          <div className="field"><label>এক লাইনের পরিচয়</label><input value={shopForm.tagline} onChange={(e) => setShopForm({ ...shopForm, tagline: e.target.value })} /></div>
          {fileField('লোগো / ছবি', shopForm.logo_url)}
          {formButtons(shopForm.id, () => setShopForm(EMPTY_SHOP))}
        </form>
        <div className="admin-card">
          <h3>দোকান ({toBnDigits(shops.length)})</h3>
          {shops.length === 0 && <p className="note">এখনো কোনো দোকান নেই।</p>}
          {shops.map((s, i) => (
            <div className="bka-row" key={s.id}>
              <Thumb src={s.logo_url} fallback="🏪" />
              <div className="bka-name">{s.name}<small>{toBnDigits(products.filter((p) => p.shop_id === s.id).length)}টি পণ্য{s.active ? '' : ' · এখন বন্ধ'}</small></div>
              <div className="bka-acts">
                <Moves i={i} count={shops.length} onMove={(n, d) => reorder('bakery_shops', shops, n, d)} />
                <button type="button" className={s.active ? '' : 'off'} onClick={() => toggle('bakery_shops', s, 'active', 'দোকানের অবস্থা বদলেছে।')}>{s.active ? 'চালু' : 'বন্ধ'}</button>
                <button type="button" onClick={() => toForm(setShopForm, { id: s.id, name: s.name, tagline: s.tagline || '', logo_url: s.logo_url || '' })}>বদলান</button>
                <button type="button" onClick={() => deleteShop(s)} aria-label="ডিলিট">🗑️</button>
              </div>
            </div>
          ))}
        </div>
      </>}

      {view === 'items' && <>
        <form className="admin-card" onSubmit={saveProduct}>
          <h3>{prodForm.id ? 'পণ্য বদলান' : 'নতুন বেকারি পণ্য'}</h3>
          {shops.length === 0 && <p className="note">আগে “দোকান” থেকে একটা দোকান যোগ করুন।</p>}
          <div className="field"><label>দোকান *</label>
            <select value={prodForm.shop_id} onChange={(e) => setProdForm({ ...prodForm, shop_id: e.target.value })}>
              <option value="">বেছে নিন</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field"><label>পণ্যের নাম *</label><input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} /></div>
          <div className="row">
            <div className="field"><label>বিক্রির দাম (৳)</label><input inputMode="decimal" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} /></div>
            <div className="field"><label>কেনা দাম (৳)</label><input inputMode="decimal" value={prodForm.cost_price} onChange={(e) => setProdForm({ ...prodForm, cost_price: e.target.value })} /></div>
          </div>
          <p className="note">{profitText(prodForm.price, prodForm.cost_price)}কেনা দাম কাস্টমার দেখতে পায় না। নিচে যে “পরিমাণ” বাছবেন, তার দাম দিন (কেজি দরে হলে ১ কেজির)।</p>
          {costError && <div className="msg err">কেনা দামের টেবিল পাওয়া যাচ্ছে না ({costError})। Supabase-এ supabase-product-costs.sql চালান।</div>}
          <div className="row">
            <div className="field"><label>পরিমাণ</label>
              <select value={prodForm.unit} onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}>
                {[...new Set([...UNITS, prodForm.unit])].map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div className="field"><label>ধরন (কেক, মিষ্টি…)</label>
            <input list="bka-types" value={prodForm.subcategory} onChange={(e) => setProdForm({ ...prodForm, subcategory: e.target.value })} />
            <datalist id="bka-types">{[...new Set([...BAKERY_TYPES, ...bakeryProducts.map((p) => p.subcategory).filter(Boolean)])].map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          <div className="field"><label>খোঁজার শব্দ (ঐচ্ছিক)</label><input value={prodForm.search_keywords} onChange={(e) => setProdForm({ ...prodForm, search_keywords: e.target.value })} placeholder="যেমন: cake, birthday" /></div>
          <div className="field"><label>বিবরণ</label><textarea value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} /></div>
          {fileField('পণ্যের ছবি', prodForm.image_url)}
          {formButtons(prodForm.id, () => setProdForm(EMPTY_PRODUCT))}
        </form>
        <div className="admin-card">
          <h3>পণ্য ({toBnDigits(filtered.length)})</h3>
          <div className="field"><label>দোকান অনুযায়ী দেখুন</label>
            <select value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
              <option value="all">সব দোকান</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              <option value="">দোকান বাছা হয়নি</option>
            </select>
          </div>
          {!costError && filtered.some((p) => costs[String(p.id)] === undefined) && (
            <p className="note">⚠️ {toBnDigits(filtered.filter((p) => costs[String(p.id)] === undefined).length)}টা পণ্যে কেনা দাম নেই। “বদলান” চেপে বসান।</p>
          )}
          {!canSort && <p className="note">দোকানের ভেতরের ক্রম বদলাতে উপরে একটা দোকান বেছে নিন।</p>}
          {filtered.map((p, i) => (
            <div className="bka-row" key={p.id}>
              <Thumb src={p.image_url} fallback="🍞" />
              <div className="bka-name">{p.name}<small>{shopName(p.shop_id)} · {p.price != null ? 'বিক্রি ' + toBnPrice(p.price) : 'দাম নেই'}{p.active === false ? ' · বন্ধ' : ''}</small>
                <small>{costs[String(p.id)] === undefined ? '⚠️ কেনা দাম নেই' : 'কেনা ' + toBnPrice(costs[String(p.id)]) + (p.price != null ? ' · লাভ ' + toBnPrice(Math.round((p.price - costs[String(p.id)]) * 100) / 100) : '')}</small></div>
              <div className="bka-acts">
                {canSort && <Moves i={i} count={filtered.length} top onMove={(n, d) => reorder('products', filtered, n, d, 'bakery_sort')} />}
                <button type="button" className={p.active === false ? 'off' : ''} onClick={() => toggle('products', p, 'active', 'পণ্যের অবস্থা বদলেছে।')}>{p.active === false ? 'বন্ধ' : 'চালু'}</button>
                <button type="button" onClick={() => editProduct(p)}>বদলান</button>
                <button type="button" onClick={() => deleteProduct(p)} aria-label="ডিলিট">🗑️</button>
              </div>
            </div>
          ))}
        </div>
      </>}

      {view === 'mixed' && <>
        <p className="da-page-hint">কাস্টমার কোনো দোকান না বাছলে এই সাজানো অনুযায়ী দেখবে। এখানে না রাখা পণ্যগুলো নিচে “আরও পণ্য”-তে নিজে থেকে আসবে।</p>
        <form className="admin-card" onSubmit={addSection}>
          <div className="field"><label>নতুন সেকশনের নাম</label><input value={newSection} onChange={(e) => setNewSection(e.target.value)} placeholder="যেমন: আজকের স্পেশাল" /></div>
          <button type="submit" className="btn btn-navy btn-block">সেকশন যোগ করুন</button>
        </form>
        {mixed.sections.map((s, si) => {
          const ids = s.productIds.filter((id) => byId.has(id))
          return (
            <div className="admin-card" key={s.id}>
              <div className="field"><label>সেকশন {toBnDigits(si + 1)}</label>
                <input key={s.title} defaultValue={s.title} onBlur={(e) => { if (e.target.value.trim() !== s.title) patchSection(s.id, { title: e.target.value.trim() }) }} />
              </div>
              <div className="bka-acts">
                <Moves i={si} count={mixed.sections.length} top onMove={(n, d) => saveMixed(moved(mixed.sections, n, d))} />
                <button type="button" onClick={() => { if (window.confirm('সেকশনটি মুছবেন? পণ্য মুছবে না।')) saveMixed(mixed.sections.filter((x) => x.id !== s.id)) }} aria-label="সেকশন মুছুন">🗑️</button>
              </div>
              {ids.map((id, i) => (
                <div className="bka-row" key={id}>
                  <Thumb src={byId.get(id).image_url} fallback="🍞" />
                  <div className="bka-name">{byId.get(id).name}<small>{shopName(byId.get(id).shop_id)}{byId.get(id).mixed_hidden ? ' · লুকানো' : ''}</small></div>
                  <div className="bka-acts">
                    <Moves i={i} count={ids.length} top onMove={(n, d) => patchSection(s.id, { productIds: moved(ids, n, d) })} />
                    <button type="button" onClick={() => patchSection(s.id, { productIds: ids.filter((x) => x !== id) })} aria-label="সেকশন থেকে সরান">✕</button>
                  </div>
                </div>
              ))}
              <div className="field" style={{ marginTop: 10 }}><label>পণ্য যোগ করুন</label>
                <select value="" onChange={(e) => { if (e.target.value) patchSection(s.id, { productIds: [...ids, e.target.value] }) }}>
                  <option value="">বেছে নিন</option>
                  {bakeryProducts.filter((p) => !ids.includes(String(p.id))).map((p) => <option key={p.id} value={p.id}>{productLabel(p)}</option>)}
                </select>
              </div>
            </div>
          )
        })}
        <div className="admin-card">
          <h3>মিক্সডে দেখাবে / লুকাবে</h3>
          {bakeryProducts.map((p) => (
            <div className="bka-row" key={p.id}>
              <Thumb src={p.image_url} fallback="🍞" />
              <div className="bka-name">{p.name}<small>{shopName(p.shop_id)}</small></div>
              <div className="bka-acts">
                <button type="button" className={p.mixed_hidden ? 'off' : ''} onClick={() => toggle('products', p, 'mixed_hidden', 'বদলেছে।')}>{p.mixed_hidden ? 'লুকানো' : 'দেখাচ্ছে'}</button>
              </div>
            </div>
          ))}
        </div>
      </>}

      {view === 'highlights' && <>
        <form className="admin-card" onSubmit={saveHighlight}>
          <h3>{hiForm.id ? 'হাইলাইট বদলান' : 'নতুন হাইলাইট'}</h3>
          {hiForm.image_url && !file && <img className="bka-preview" src={hiForm.image_url} alt="" />}
          {fileField('ছবি * (চওড়া ছবি ভালো, ২:১)', hiForm.image_url)}
          <div className="field"><label>ছবির উপরে লেখা (ঐচ্ছিক)</label><input value={hiForm.title} onChange={(e) => setHiForm({ ...hiForm, title: e.target.value })} /></div>
          <div className="field"><label>ক্লিক করলে কোথায় যাবে</label>
            <select value={hiForm.link_type} onChange={(e) => setHiForm({ ...hiForm, link_type: e.target.value, product_ids: [], shop_id: '' })}>
              <option value="none">কোথাও না (শুধু ঘোষণা)</option>
              <option value="product">একটা পণ্যে</option>
              <option value="products">কয়েকটা পণ্যে</option>
              <option value="shop">একটা দোকানে</option>
            </select>
          </div>
          {hiForm.link_type === 'product' && (
            <div className="field"><label>পণ্য</label>
              <select value={hiForm.product_ids[0] || ''} onChange={(e) => setHiForm({ ...hiForm, product_ids: e.target.value ? [e.target.value] : [] })}>
                <option value="">বেছে নিন</option>
                {bakeryProducts.map((p) => <option key={p.id} value={p.id}>{productLabel(p)}</option>)}
              </select>
            </div>
          )}
          {hiForm.link_type === 'products' && (
            <div className="field"><label>পণ্যগুলো টিক দিন</label>
              <div className="bka-checks">
                {bakeryProducts.map((p) => (
                  <label key={p.id}>
                    <input type="checkbox" style={{ width: 'auto' }} checked={hiForm.product_ids.includes(String(p.id))}
                      onChange={(e) => setHiForm({ ...hiForm, product_ids: e.target.checked ? [...hiForm.product_ids, String(p.id)] : hiForm.product_ids.filter((x) => x !== String(p.id)) })} />
                    {productLabel(p)}
                  </label>
                ))}
              </div>
            </div>
          )}
          {hiForm.link_type === 'shop' && (
            <div className="field"><label>দোকান</label>
              <select value={hiForm.shop_id} onChange={(e) => setHiForm({ ...hiForm, shop_id: e.target.value })}>
                <option value="">বেছে নিন</option>
                {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          {formButtons(hiForm.id, () => setHiForm(EMPTY_HIGHLIGHT))}
        </form>
        <div className="admin-card">
          <h3>হাইলাইট ({toBnDigits(highlights.length)})</h3>
          {highlights.map((h, i) => (
            <div className="bka-row" key={h.id}>
              <Thumb src={h.image_url} fallback="🖼️" />
              <div className="bka-name">{h.title || 'হাইলাইট ' + toBnDigits(i + 1)}<small>{{ none: 'লিংক নেই', product: 'একটা পণ্য', products: 'কয়েকটা পণ্য', shop: 'দোকান' }[h.link_type]}</small></div>
              <div className="bka-acts">
                <Moves i={i} count={highlights.length} onMove={(n, d) => reorder('bakery_highlights', highlights, n, d)} />
                <button type="button" className={h.active ? '' : 'off'} onClick={() => toggle('bakery_highlights', h, 'active', 'বদলেছে।')}>{h.active ? 'চালু' : 'বন্ধ'}</button>
                <button type="button" onClick={() => toForm(setHiForm, { id: h.id, title: h.title || '', image_url: h.image_url, link_type: h.link_type, product_ids: (h.product_ids || []).map(String), shop_id: h.shop_id || '' })}>বদলান</button>
                <button type="button" onClick={() => deleteHighlight(h)} aria-label="ডিলিট">🗑️</button>
              </div>
            </div>
          ))}
        </div>
      </>}
    </div>
  )
}
