import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { toBnDigits, toBnPrice } from '../lib/format.js'

export const HOME_CONFIG_KEY = 'home_layout_v2'
export const DEFAULT_TRACKING_MESSAGE = 'আপনার পণ্য রাস্তায়! খুব শীঘ্রই আসছে'

const CARD_LINKS = {
  grocery: 'মুদি বাজার',
  medicine: 'মেডিসিন',
  bakery: 'বেকারি ও মিষ্টি',
  restaurant: 'রেস্টুরেন্ট',
}

export const SPECIAL_PAGES = ['মুদি বাজার', 'মেডিসিন', 'বেকারি ও মিষ্টি', 'রেস্টুরেন্ট']

const PAGE_CATEGORIES = {
  'বেকারি ও মিষ্টি': ['বেকারি ও নাস্তা', 'মিষ্টি ও দই', 'বেকারি ও মিষ্টি'],
  'রেস্টুরেন্ট': ['রেস্টুরেন্ট ও তৈরি খাবার', 'রেস্টুরেন্ট'],
  'মেডিসিন': ['মেডিসিন', 'ওষুধ ও ফার্মেসি', 'ফার্মেসি'],
}

const GROCERY_EXCLUDE = [
  'রেস্টুরেন্ট ও তৈরি খাবার', 'রেস্টুরেন্ট',
  'বেকারি ও নাস্তা', 'মিষ্টি ও দই', 'বেকারি ও মিষ্টি',
  'মেডিসিন', 'ওষুধ ও ফার্মেসি', 'ফার্মেসি',
]

export function normalizeHomeConfig(raw) {
  const c = raw && typeof raw === 'object' ? raw : {}
  return {
    cards: Array.isArray(c.cards) ? c.cards : [],
    running: Array.isArray(c.running) ? c.running : [],
    runningSpeed: Number(c.runningSpeed) > 0 ? Number(c.runningSpeed) : 3,
    squareIcons: Array.isArray(c.squareIcons) ? c.squareIcons : [],
    categoryPages: c.categoryPages && typeof c.categoryPages === 'object' ? c.categoryPages : {},
    productSub: c.productSub && typeof c.productSub === 'object' ? c.productSub : {},
    trackingMessage: typeof c.trackingMessage === 'string' && c.trackingMessage.trim()
      ? c.trackingMessage : DEFAULT_TRACKING_MESSAGE,
  }
}

export function findVendorImage(settings, id) {
  const seen = new Set()
  const walk = (value, keyHint, depth) => {
    if (!value || depth > 4) return ''
    if (typeof value === 'string') {
      return /^https?:\/\//.test(value) && String(keyHint || '').toLowerCase().includes(id) ? value : ''
    }
    if (typeof value !== 'object' || seen.has(value)) return ''
    seen.add(value)
    if (!Array.isArray(value) && String(value.id || '') === id) {
      const img = value.img || value.image_url || value.image || value.url
      if (typeof img === 'string' && /^https?:\/\//.test(img)) return img
    }
    for (const [k, v] of Object.entries(value)) {
      const found = walk(v, k, depth + 1)
      if (found) return found
    }
    return ''
  }
  return walk(settings, '', 0)
}

export function useHomeConfig() {
  const [config, setConfig] = useState(() => normalizeHomeConfig(null))
  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('value')
          .eq('key', HOME_CONFIG_KEY)
          .maybeSingle()
        if (alive && !error && data) setConfig(normalizeHomeConfig(data.value))
      } catch { /* আগের সাজানোই থাকবে */ }
    }
    load()
    const onVisible = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onVisible)
    let channel = null
    try {
      channel = supabase
        .channel('home-layout-v27-' + Math.random().toString(36).slice(2))
        .on('postgres_changes',
          { event: '*', schema: 'public', table: 'app_settings', filter: 'key=eq.' + HOME_CONFIG_KEY },
          (payload) => { if (alive && payload.new) setConfig(normalizeHomeConfig(payload.new.value)) })
        .subscribe()
    } catch { channel = null }
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
      if (channel) { try { supabase.removeChannel(channel) } catch { /* ঠিক আছে */ } }
    }
  }, [])
  return config
}

export function homeCards(config, vendors, settings, vendorCardImg) {
  const saved = (config && config.cards) || []
  const merged = (vendors || []).map((v, i) => {
    const card = saved.find((c) => String(c.id) === String(v.id)) || saved[i] || {}
    let currentImg = ''
    try { currentImg = vendorCardImg ? vendorCardImg(v.id) : '' } catch { currentImg = '' }
    return {
      ...v,
      name: card.name || v.name,
      desc: card.desc || v.desc,
      img: card.img || currentImg || findVendorImage(settings, v.id) || v.img,
      bg: card.bg || v.bg,
      link: card.link || CARD_LINKS[v.id] || v.name,
      sort: Number(card.sort) > 0 ? Number(card.sort) : i + 1,
    }
  })
  return merged.sort((a, b) => a.sort - b.sort).slice(0, 4)
}

export function productsForPage(title, products) {
  const list = (products || []).filter((p) => p && p.active !== false)
  if (title === 'মুদি বাজার') {
    return list.filter((p) => !GROCERY_EXCLUDE.includes(p.category))
  }
  const cats = PAGE_CATEGORIES[title]
  if (cats) return list.filter((p) => cats.includes(p.category))
  return list.filter((p) => p.category === title)
}

export function HomeLayoutStyles() {
  return (
    <style>{`
      .duare-2x2-box{background:#fff;border:1.5px solid #F1E4CC;border-radius:22px;padding:7px;box-shadow:0 6px 18px rgba(16,42,74,.06)}
      .duare-2x2-box .vendor-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
      .duare-2x2-box .vendor-card{border-radius:16px;overflow:hidden}
      .dv27-running{overflow:hidden;border:1.5px solid #F1E4CC;border-radius:18px;background:#fff}
      .dv27-running-track{display:flex;transition:transform .55s ease;will-change:transform}
      .dv27-running-track.no-trans{transition:none}
      .dv27-running-item{flex:0 0 50%;padding:0;border:0;background:#FFF8EF;cursor:pointer}
      .dv27-running-item + .dv27-running-item{border-left:2px solid #fff}
      .dv27-running-item img{display:block;width:100%;aspect-ratio:600/300;object-fit:cover}
      .dv27-dots{display:flex;justify-content:center;gap:5px;padding:7px 0 2px}
      .dv27-dots span{width:7px;height:7px;border-radius:99px;background:#E4D8BE}
      .dv27-dots span.on{background:#FF7A1A;width:18px}
      .dv27-square-row{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}
      .dv27-square{border:0;background:transparent;padding:0;cursor:pointer;color:#102A4A;font:inherit}
      .dv27-square-img{display:grid;place-items:center;aspect-ratio:1;border-radius:18px;overflow:hidden;background:#FFF0D6;border:1.5px solid #F1E4CC;font-size:30px}
      .dv27-square-img img{width:100%;height:100%;object-fit:cover;display:block}
      .dv27-square-name{display:block;margin-top:5px;font-size:12px;font-weight:800;line-height:1.25}
      .dv27-cat-page{position:fixed;top:0;bottom:0;left:50%;transform:translateX(-50%);width:min(480px,100%);z-index:25;background:var(--cream,#FFF8EF);overflow-y:auto;-webkit-overflow-scrolling:touch;padding-bottom:104px}
      .dv27-cat-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:10px 12px;background:rgba(255,248,239,.97);border-bottom:1.5px solid #F1E4CC}
      .dv27-cat-head h2{flex:1;margin:0;font-size:19px;color:#102A4A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dv27-icon-btn{position:relative;width:44px;height:44px;flex:0 0 44px;border-radius:999px;border:1.5px solid #F1E4CC;background:#fff;font-size:19px;color:#102A4A;cursor:pointer}
      .dv27-cart-badge{position:absolute;top:-5px;right:-5px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#FF7A1A;color:#fff;font-size:11px;font-weight:900;line-height:20px}
      .dv27-cat-banner{margin:12px;border-radius:20px;overflow:hidden;background:#102A4A;color:#fff}
      .dv27-cat-banner img{display:block;width:100%;aspect-ratio:1200/400;object-fit:cover}
      .dv27-cat-banner-text{padding:22px 18px}
      .dv27-cat-banner-text strong{font-size:23px}
      .dv27-cat-banner-text span{display:block;margin-top:4px;opacity:.88}
      .dv27-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 12px 10px;scrollbar-width:none}
      .dv27-chips::-webkit-scrollbar{display:none}
      .dv27-chip{flex:0 0 auto;border:1.5px solid #F1E4CC;background:#fff;color:#102A4A;border-radius:999px;padding:9px 14px;font:inherit;font-weight:800;cursor:pointer}
      .dv27-chip.on{background:#102A4A;color:#fff;border-color:#102A4A}
      .dv27-cat-section{padding:4px 12px 14px}
      .dv27-cat-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0 10px}
      .dv27-cat-section-head h3{margin:0;font-size:17px;color:#102A4A}
      .dv27-see-all{border:0;background:transparent;color:#FF7A1A;font:inherit;font-weight:900;cursor:pointer;white-space:nowrap}
      .dv27-mini-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
      .dv27-mini{background:#fff;border:1px solid #F5E8C8;border-radius:15px;padding:7px;display:flex;flex-direction:column}
      .dv27-mini-img{border:0;padding:0;background:#FFF8EF;border-radius:11px;overflow:hidden;aspect-ratio:1;display:grid;place-items:center;font-size:30px;cursor:pointer}
      .dv27-mini-img img{width:100%;height:100%;object-fit:cover;display:block}
      .dv27-mini-name{margin-top:7px;font-size:12.5px;font-weight:800;line-height:1.35;color:#102A4A;min-height:34px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
      .dv27-mini-unit{font-size:11px;color:#7A6F5E;margin-top:2px}
      .dv27-mini-row{margin-top:auto;padding-top:7px;display:flex;align-items:center;justify-content:space-between;gap:5px}
      .dv27-mini-price{font-size:13px;font-weight:900;color:#102A4A}
      .dv27-plus{width:34px;height:34px;flex:0 0 34px;border:0;border-radius:999px;background:#FF7A1A;color:#fff;font-size:21px;font-weight:900;line-height:1;cursor:pointer}
      .dv27-qty{display:flex;align-items:center;gap:3px}
      .dv27-qty button{width:27px;height:27px;border:0;border-radius:999px;background:#102A4A;color:#fff;font-weight:900;cursor:pointer}
      .dv27-qty b{min-width:18px;text-align:center;font-size:13px}
      .dv27-cat-search{margin:0 12px 10px;display:flex;align-items:center;gap:8px;background:#fff;border:1.5px solid #F1E4CC;border-radius:999px;padding:0 14px}
      .dv27-cat-search input{flex:1;border:0;outline:0;height:46px;font:inherit;background:transparent;color:#102A4A}
      @media (prefers-reduced-motion:reduce){.dv27-running-track{transition:none}}
    `}</style>
  )
}

export function RunningBar({ config, products, onOpenProduct, hidden }) {
  const saved = ((config && config.running) || [])
    .filter((x) => x && x.img && x.active !== false)
    .sort((a, b) => (Number(a.sort) || 99) - (Number(b.sort) || 99))
  const items = saved.length ? saved : (products || [])
    .filter((p) => p && p.image_url && p.active !== false)
    .slice(0, 6)
    .map((p) => ({ id: 'auto-' + p.id, img: p.image_url, product_id: p.id }))
  const [index, setIndex] = useState(0)
  const [noTrans, setNoTrans] = useState(false)
  const touchX = useRef(null)
  const pauseUntil = useRef(0)
  const speed = Math.min(10, Math.max(2, Number(config && config.runningSpeed) || 3))

  useEffect(() => { setIndex(0) }, [items.length])
  useEffect(() => {
    if (hidden || items.length < 2) return undefined
    const timer = window.setInterval(() => {
      if (document.hidden || Date.now() < pauseUntil.current) return
      setNoTrans(false)
      setIndex((i) => i + 1)
    }, speed * 1000)
    return () => window.clearInterval(timer)
  }, [hidden, items.length, speed])

  if (hidden || items.length === 0) return null
  const shown = [...items, items[0], items[1] || items[0]]
  const move = (dir) => {
    pauseUntil.current = Date.now() + 6000
    setNoTrans(false)
    setIndex((i) => {
      const next = i + dir
      if (next < 0) return items.length - 1
      return next
    })
  }
  const openItem = (item) => {
    const product = (products || []).find((p) => String(p.id) === String(item.product_id))
    if (product && onOpenProduct) onOpenProduct(product)
  }
  return (
    <section className="section" aria-label="চলমান অফার">
      <div
        className="dv27-running"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
        onTouchEnd={(e) => {
          if (touchX.current == null) return
          const dx = e.changedTouches[0].clientX - touchX.current
          touchX.current = null
          if (Math.abs(dx) > 42) move(dx < 0 ? 1 : -1)
        }}
      >
        <div
          className={'dv27-running-track' + (noTrans ? ' no-trans' : '')}
          style={{ transform: 'translateX(-' + index * 50 + '%)' }}
          onTransitionEnd={() => {
            if (index >= items.length) {
              setNoTrans(true)
              setIndex(0)
            }
          }}
        >
          {shown.map((item, i) => (
            <button
              key={String(item.id || i) + '-' + i}
              type="button"
              className="dv27-running-item"
              onClick={() => openItem(item)}
              aria-label="পণ্যটি দেখুন"
            >
              <img src={item.img} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      </div>
      {items.length > 1 && (
        <div className="dv27-dots" aria-hidden>
          {items.map((item, i) => (
            <span key={String(item.id || i)} className={i === index % items.length ? 'on' : ''} />
          ))}
        </div>
      )}
    </section>
  )
}

const SQUARE_DEFAULT_LABELS = ['এলপিজি ও গ্যাস', 'দুধ, ডিম ও ফ্রেশ', 'চাল, আটা ও মুদি', 'মসলা ও রান্না']
const SQUARE_EMOJI = { 'এলপিজি ও গ্যাস': '🛢️', 'দুধ, ডিম ও ফ্রেশ': '🥛', 'চাল, আটা ও মুদি': '🍚', 'মসলা ও রান্না': '🌶️' }

export function squareIcons(config, categories) {
  const saved = (config && config.squareIcons) || []
  const cats = categories || []
  const defaults = SQUARE_DEFAULT_LABELS
    .map((label) => cats.find((c) => c.label === label))
    .filter(Boolean)
  const fallback = (defaults.length ? defaults : cats.slice(0, 4)).map((c, i) => ({
    id: 'sq-' + (c.id || i),
    name: c.short || c.label,
    img: c.image_url || '',
    link: c.label,
    bg: c.bg || '#FFF0D6',
    sort: i + 1,
  }))
  const base = saved.length ? saved : fallback
  return base
    .map((item, i) => {
      const cat = cats.find((c) => c.label === item.link)
      return {
        id: item.id || 'sq-' + i,
        name: item.name || (cat && (cat.short || cat.label)) || item.link || '',
        img: item.img || (cat && cat.image_url) || '',
        link: item.link || (cat && cat.label) || '',
        bg: item.bg || (cat && cat.bg) || '#FFF0D6',
        sort: Number(item.sort) > 0 ? Number(item.sort) : i + 1,
      }
    })
    .filter((x) => x.link)
    .sort((a, b) => a.sort - b.sort)
    .slice(0, 4)
}

export function SquareIcons({ config, categories, onOpen, hidden }) {
  const items = squareIcons(config, categories)
  if (hidden || items.length === 0) return null
  return (
    <section className="section" aria-label="দ্রুত ক্যাটাগরি">
      <div className="dv27-square-row">
        {items.map((item) => (
          <button key={item.id} type="button" className="dv27-square" onClick={() => onOpen && onOpen(item.link)}>
            <span className="dv27-square-img" style={{ background: item.bg }}>
              {item.img ? <img src={item.img} alt="" loading="lazy" decoding="async" /> : (SQUARE_EMOJI[item.link] || '🛒')}
            </span>
            <span className="dv27-square-name">{item.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function MiniProduct({ p, qty, onAdd, onSetQty, onOpen, showPrice }) {
  return (
    <article className="dv27-mini">
      <button type="button" className="dv27-mini-img" onClick={() => onOpen && onOpen(p)} aria-label={p.name}>
        {p.image_url ? <img src={p.image_url} alt="" loading="lazy" decoding="async" /> : '🛒'}
      </button>
      <div className="dv27-mini-name">{p.name}</div>
      <div className="dv27-mini-unit">{p.unit || ''}</div>
      <div className="dv27-mini-row">
        <span className="dv27-mini-price">
          {showPrice === false ? '' : (p.price != null && p.price !== '' ? toBnPrice(p.price) : 'দাম জানুন')}
        </span>
        {qty > 0 ? (
          <span className="dv27-qty">
            <button type="button" onClick={() => onSetQty && onSetQty(p, qty - 1)} aria-label="কমান">−</button>
            <b>{toBnDigits(qty)}</b>
            <button type="button" onClick={() => onSetQty && onSetQty(p, qty + 1)} aria-label="বাড়ান">+</button>
          </span>
        ) : (
          <button type="button" className="dv27-plus" onClick={() => onAdd && onAdd(p)} aria-label="কার্টে যোগ করুন">+</button>
        )}
      </div>
    </article>
  )
}

export function CategoryPage({
  title, config, products, categories, cartCount, settings,
  onBack, onCart, onAdd, onSetQty, qtyOf, onOpenProduct, onMedicine,
}) {
  const [chip, setChip] = useState('সব')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  useEffect(() => { setChip('সব'); setSearch(''); setSearchOpen(false) }, [title])

  const pageConfig = (config && config.categoryPages && config.categoryPages[title]) || {}
  const category = (categories || []).find((c) => c.label === title)
  const banner = pageConfig.banner || (category && (category.banner_url || '')) || ''
  const pool = useMemo(() => productsForPage(title, products), [title, products])

  const sections = useMemo(() => {
    const groups = new Map()
    const subOf = (p) => (config && config.productSub && config.productSub[p.id]) || p.subcategory || ''
    for (const p of pool) {
      let name = ''
      if (title === 'মুদি বাজার' || title === 'বেকারি ও মিষ্টি') name = subOf(p) || p.category || 'সব পণ্য'
      else name = subOf(p) || title
      if (!groups.has(name)) groups.set(name, [])
      groups.get(name).push(p)
    }
    const savedSubs = Array.isArray(pageConfig.subcategories) ? pageConfig.subcategories : []
    const names = [...groups.keys()].sort((a, b) => {
      const ai = savedSubs.indexOf(a)
      const bi = savedSubs.indexOf(b)
      if (ai === -1 && bi === -1) return 0
      if (ai === -1) return 1
      if (bi === -1) return -1
      return ai - bi
    })
    return names.map((name) => ({ name, items: groups.get(name) }))
  }, [pool, title, config, pageConfig.subcategories])

  const chipNames = ['সব', ...sections.map((s) => s.name)]
  const query = search.trim()
  const visibleSections = sections
    .filter((s) => chip === 'সব' || chip === s.name)
    .map((s) => ({
      ...s,
      items: query
        ? s.items.filter((p) => (p.name + ' ' + (p.brand || '') + ' ' + (p.category || '')).includes(query))
        : s.items,
    }))
    .filter((s) => s.items.length > 0)

  return (
    <div className="dv27-cat-page" role="main" aria-label={title}>
      <div className="dv27-cat-head">
        <button type="button" className="dv27-icon-btn" onClick={onBack} aria-label="পেছনে যান">←</button>
        <h2>{title}</h2>
        <button type="button" className="dv27-icon-btn" onClick={() => setSearchOpen(!searchOpen)} aria-label="খুঁজুন">🔍</button>
        <button type="button" className="dv27-icon-btn" onClick={onCart} aria-label="কার্ট দেখুন">
          🛒
          {cartCount > 0 && <span className="dv27-cart-badge">{toBnDigits(cartCount)}</span>}
        </button>
      </div>

      {searchOpen && (
        <div className="dv27-cat-search">
          <span>🔍</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={title + ' থেকে খুঁজুন...'}
            aria-label="এই ক্যাটাগরিতে খুঁজুন"
            autoFocus
          />
          {search && <button type="button" onClick={() => setSearch('')} aria-label="খোঁজ মুছুন">✕</button>}
        </div>
      )}

      <div className="dv27-cat-banner">
        {banner ? (
          <img src={banner} alt={title} decoding="async" />
        ) : (
          <div className="dv27-cat-banner-text">
            <strong>{title}</strong>
            <span>দরজায় পৌঁছে যাবে, দ্রুত ডেলিভারি</span>
          </div>
        )}
      </div>

      {title === 'মেডিসিন' && pool.length === 0 ? (
        <div className="dv27-cat-section">
          <div style={{ background: '#fff', border: '1px solid #F5E8C8', borderRadius: 18, padding: 18 }}>
            <h3 style={{ marginTop: 0, color: '#102A4A' }}>ওষুধ লাগবে?</h3>
            <p style={{ color: '#5C5344', lineHeight: 1.6 }}>
              প্রেসক্রিপশনের ছবি বা ওষুধের নাম পাঠিয়ে দিন। আমরা দেখে দাম জানিয়ে দেবো।
            </p>
            <button type="button" className="btn btn-orange btn-block" onClick={onMedicine}>
              ওষুধের জন্য পাঠান
            </button>
          </div>
        </div>
      ) : (
        <>
          {chipNames.length > 2 && (
            <div className="dv27-chips">
              {chipNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={'dv27-chip' + (chip === name ? ' on' : '')}
                  onClick={() => setChip(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {visibleSections.length === 0 ? (
            <div className="dv27-cat-section">
              <div className="empty">
                {query ? 'কোনো পণ্য পাওয়া যায়নি' : 'এই ক্যাটাগরিতে এখনো পণ্য নেই'}
                <br />
                <button type="button" className="btn btn-ghost" style={{ marginTop: 10 }} onClick={onBack}>
                  হোমে ফিরুন
                </button>
              </div>
            </div>
          ) : visibleSections.map((section) => {
            const showAll = chip !== 'সব' || Boolean(query) || section.items.length <= 6
            const shownItems = showAll ? section.items : section.items.slice(0, 6)
            return (
              <section key={section.name} className="dv27-cat-section">
                <div className="dv27-cat-section-head">
                  <h3>{section.name}</h3>
                  {!showAll && (
                    <button type="button" className="dv27-see-all" onClick={() => setChip(section.name)}>
                      সব দেখুন →
                    </button>
                  )}
                </div>
                <div className="dv27-mini-grid">
                  {shownItems.map((p) => (
                    <MiniProduct
                      key={p.id}
                      p={p}
                      qty={qtyOf ? qtyOf(p.id) : 0}
                      onAdd={onAdd}
                      onSetQty={onSetQty}
                      onOpen={onOpenProduct}
                      showPrice={!settings || settings.showPrice !== false}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
