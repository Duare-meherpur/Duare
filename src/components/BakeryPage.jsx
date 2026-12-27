// কাস্টমারের বেকারি পাতা: হাইলাইট → দোকান → ধরন → পণ্য
// view: null = সব দোকান মিলিয়ে, {type:'shop', id} = এক দোকান, {type:'list', id} = হাইলাইটের পণ্য
import { useEffect, useRef, useState } from 'react'
import { toBnDigits, toBnPrice } from '../lib/format.js'
import { BAKERY_TITLE, bakeryOrder, interleaveByShop, isBakeryProduct } from '../lib/bakery.js'

const CSS = `
.bk-slider{margin:12px 12px 4px}
.bk-track{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:20px}
.bk-track::-webkit-scrollbar,.bk-shops::-webkit-scrollbar{display:none}
.bk-slide{flex:0 0 100%;scroll-snap-align:start;border:0;padding:0;background:#FFF1DE;border-radius:20px;overflow:hidden;aspect-ratio:2/1;position:relative;cursor:pointer;font:inherit}
.bk-slide img{width:100%;height:100%;object-fit:cover;display:block}
.bk-slide span{position:absolute;left:0;right:0;bottom:0;padding:22px 14px 10px;text-align:left;color:#fff;font-weight:900;font-size:16px;background:linear-gradient(transparent,rgba(16,42,74,.82))}
.bk-dots{display:flex;justify-content:center;gap:5px;margin-top:7px}
.bk-dots i{width:7px;height:7px;border-radius:999px;background:#E5D5B5}
.bk-dots i.on{width:18px;background:#FF7A1A}
.bk-shops{position:sticky;top:65px;z-index:1;display:flex;gap:12px;overflow-x:auto;padding:10px 12px 8px;background:rgba(255,248,239,.97);scrollbar-width:none}
.bk-shop{flex:0 0 68px;border:0;background:transparent;padding:0;cursor:pointer;font:inherit;color:#102A4A}
.bk-shop-logo{display:grid;place-items:center;width:62px;height:62px;margin:0 auto;border-radius:999px;background:#fff;border:2px solid #F1E4CC;overflow:hidden;font-size:24px;font-weight:900}
.bk-shop-logo img{width:100%;height:100%;object-fit:cover}
.bk-shop.on .bk-shop-logo{border:3px solid #FF7A1A}
.bk-shop small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:4px;font-size:11.5px;font-weight:800;line-height:1.3}
.bk-all{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 6px;padding:4px 12px 12px}
.bk-all .bk-shop{flex:auto}
.bk-info{margin:12px 12px 2px;display:flex;align-items:center;gap:12px;background:#102A4A;color:#fff;border-radius:20px;padding:14px}
.bk-info .bk-shop-logo{margin:0;flex:0 0 62px;color:#102A4A}
.bk-info strong{font-size:19px}
.bk-info span.bk-tag{display:block;margin-top:2px;font-size:13px;opacity:.88}
/* নামে "grid" রাখা যাবে না: index.css সেটাকে জোর করে ৩ কলাম করে দেয় */
.bk-list{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.bk-list .dv27-mini-name{font-size:14px;min-height:38px}
.bk-shopname{font-size:11.5px;font-weight:800;color:#B4540A;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bk-list .dv27-mini-price{font-size:14.5px}
.bk-list .dv27-plus{width:40px;height:40px;flex-basis:40px}
.bk-list .dv27-qty button{width:32px;height:32px}
`

const fullPrice = (p) => {
  if (p.price == null || p.price === '') return 'দাম জানুন'
  return toBnPrice(p.price) + (p.sell_mode === 'kg' ? ' / কেজি' : '')
}

function ShopLogo({ shop }) {
  return (
    <span className="bk-shop-logo">
      {shop.logo_url ? <img src={shop.logo_url} alt="" loading="lazy" decoding="async" /> : shop.name.slice(0, 1)}
    </span>
  )
}

function Card({ p, shopName, qty, onAdd, onSetQty, onOpen, showPrice }) {
  return (
    <article className="dv27-mini">
      <button type="button" className="dv27-mini-img" onClick={() => onOpen(p)} aria-label={p.name}>
        {p.image_url ? <img src={p.image_url} alt="" loading="lazy" decoding="async" /> : '🍞'}
      </button>
      <div className="dv27-mini-name">{p.name}</div>
      {shopName && <div className="bk-shopname">🏪 {shopName}</div>}
      <div className="dv27-mini-unit">{p.sell_mode === 'kg' ? '' : (p.unit || '')}</div>
      <div className="dv27-mini-row">
        <span className="dv27-mini-price">{showPrice ? fullPrice(p) : ''}</span>
        {qty > 0 ? (
          <span className="dv27-qty">
            <button type="button" onClick={() => onSetQty(p, qty - 1)} aria-label="কমান">−</button>
            <b>{toBnDigits(qty)}</b>
            <button type="button" onClick={() => onSetQty(p, qty + 1)} aria-label="বাড়ান">+</button>
          </span>
        ) : (
          <button type="button" className="dv27-plus" onClick={() => onAdd(p)} aria-label="কার্টে যোগ করুন">+</button>
        )}
      </div>
    </article>
  )
}

function Highlights({ items, onPick }) {
  const trackRef = useRef(null)
  const pauseRef = useRef(0)
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (items.length < 2) return undefined
    const timer = setInterval(() => {
      const el = trackRef.current
      if (!el || Date.now() < pauseRef.current) return
      const step = el.clientWidth + 10
      const next = (Math.round(el.scrollLeft / step) + 1) % items.length
      el.scrollTo({ left: next * step, behavior: 'smooth' })
    }, 4000)
    return () => clearInterval(timer)
  }, [items.length])
  return (
    <div className="bk-slider">
      <div
        className="bk-track"
        ref={trackRef}
        onTouchStart={() => { pauseRef.current = Date.now() + 8000 }}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + 10)))}
      >
        {items.map((h) => (
          <button key={h.id} type="button" className="bk-slide" onClick={() => onPick(h)} aria-label={h.title || 'হাইলাইট'}>
            <img src={h.image_url} alt="" decoding="async" />
            {h.title && <span>{h.title}</span>}
          </button>
        ))}
      </div>
      {items.length > 1 && <div className="bk-dots">{items.map((h, i) => <i key={h.id} className={i === index ? 'on' : ''} />)}</div>}
    </div>
  )
}

export default function BakeryPage({
  bakery, view, onView, config, products, cartCount, settings,
  onBack, onCart, onAdd, onSetQty, qtyOf, onOpenProduct,
}) {
  const [type, setType] = useState('সব')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [allShopsOpen, setAllShopsOpen] = useState(false)
  const pageRef = useRef(null)
  useEffect(() => {
    setType('সব')
    setAllShopsOpen(false)
    if (pageRef.current) pageRef.current.scrollTop = 0
  }, [view?.type, view?.id])

  const shops = bakery.shops.filter((s) => s.active)
  const shopById = new Map(shops.map((s) => [s.id, s]))
  const shop = view?.type === 'shop' ? shopById.get(view.id) : null
  const listHighlight = view?.type === 'list' ? bakery.highlights.find((h) => h.id === view.id) : null

  const pool = products.filter((p) => p.active !== false && isBakeryProduct(p))
  const byId = new Map(pool.map((p) => [String(p.id), p]))
  const pick = (ids) => (ids || []).map((id) => byId.get(String(id))).filter(Boolean)

  const typeOf = (p) => p.subcategory || config?.productSub?.[p.id] || ''
  const query = search.trim().toLowerCase()
  const matches = (p) => (type === 'সব' || typeOf(p) === type) &&
    (!query || [p.name, p.description, typeOf(p), shopById.get(p.shop_id)?.name].filter(Boolean).join(' ').toLowerCase().includes(query))

  // এই অবস্থায় কোন পণ্যগুলো আছে (ধরনের বাটনগুলো এখান থেকেই হয়)
  const base = shop ? pool.filter((p) => p.shop_id === shop.id)
    : listHighlight ? pick(listHighlight.product_ids)
      : pool.filter((p) => query || !p.mixed_hidden)
  const types = [...new Set(base.map(typeOf).filter(Boolean))]

  let sections = []
  if (shop) {
    const groups = new Map()
    for (const p of [...base].sort(bakeryOrder).filter(matches)) {
      const name = typeOf(p) || 'সব পণ্য'
      if (!groups.has(name)) groups.set(name, [])
      groups.get(name).push(p)
    }
    sections = [...groups].map(([title, items]) => ({ key: title, title, items }))
  } else if (listHighlight) {
    sections = [{ key: 'list', title: listHighlight.title || 'বাছাই করা পণ্য', items: base.filter(matches) }]
  } else {
    const used = new Set()
    sections = bakery.mixed.sections.map((s) => {
      const items = pick(s.productIds).filter((p) => !used.has(p.id) && (query || !p.mixed_hidden) && matches(p))
      items.forEach((p) => used.add(p.id))
      return { key: s.id, title: s.title, items }
    })
    const rest = interleaveByShop([...base].sort(bakeryOrder).filter((p) => !used.has(p.id) && matches(p)))
    sections.push({ key: 'rest', title: used.size ? 'আরও পণ্য' : 'সব পণ্য', items: rest })
  }
  sections = sections.filter((s) => s.items.length > 0)

  const openHighlight = (h) => {
    if (h.link_type === 'shop' && shopById.has(h.shop_id)) return onView({ type: 'shop', id: h.shop_id })
    const items = pick(h.product_ids)
    if (!items.length || (h.link_type !== 'product' && h.link_type !== 'products')) return
    if (h.link_type === 'product' && settings.detailPage) return onOpenProduct(items[0])
    onView({ type: 'list', id: h.id })
  }

  const shopButton = (s) => (
    <button key={s.id} type="button" className={'bk-shop' + (shop?.id === s.id ? ' on' : '')} onClick={() => onView({ type: 'shop', id: s.id })}>
      <ShopLogo shop={s} />
      <small>{s.name}</small>
    </button>
  )

  return (
    <div className="dv27-cat-page" role="main" aria-label={BAKERY_TITLE} ref={pageRef}>
      <style>{CSS}</style>
      <div className="dv27-cat-head">
        <button type="button" className="dv27-icon-btn" onClick={view ? () => onView(null) : onBack} aria-label="পেছনে যান">←</button>
        <h2>{BAKERY_TITLE}</h2>
        <button type="button" className="dv27-icon-btn" onClick={() => { setSearchOpen(!searchOpen); setSearch('') }} aria-label="খুঁজুন">🔍</button>
        <button type="button" className="dv27-icon-btn" onClick={onCart} aria-label="কার্ট দেখুন">
          🛒
          {cartCount > 0 && <span className="dv27-cart-badge">{toBnDigits(cartCount)}</span>}
        </button>
      </div>

      {searchOpen && (
        <div className="dv27-cat-search" style={{ marginTop: 10 }}>
          <span>🔍</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="কেক, মিষ্টি, দোকান খুঁজুন..." aria-label="বেকারিতে খুঁজুন" autoFocus />
          {search && <button type="button" onClick={() => setSearch('')} aria-label="খোঁজ মুছুন">✕</button>}
        </div>
      )}

      {shop ? (
        <div className="bk-info">
          <ShopLogo shop={shop} />
          <div>
            <strong>{shop.name}</strong>
            {shop.tagline && <span className="bk-tag">{shop.tagline}</span>}
          </div>
        </div>
      ) : (!view && !query && bakery.highlights.length > 0 && <Highlights items={bakery.highlights} onPick={openHighlight} />)}

      {shops.length > 0 && (
        <div className="bk-shops">
          <button type="button" className={'bk-shop' + (!view ? ' on' : '')} onClick={() => onView(null)}>
            <span className="bk-shop-logo">সব</span>
            <small>সব দোকান</small>
          </button>
          {shops.map(shopButton)}
          {shops.length > 8 && (
            <button type="button" className="bk-shop" onClick={() => setAllShopsOpen(!allShopsOpen)} aria-expanded={allShopsOpen}>
              <span className="bk-shop-logo">▦</span>
              <small>{allShopsOpen ? 'বন্ধ করুন' : 'তালিকা'}</small>
            </button>
          )}
        </div>
      )}
      {allShopsOpen && <div className="bk-all">{shops.map(shopButton)}</div>}

      {types.length > 1 && (
        <div className="dv27-chips" style={{ paddingTop: 6 }}>
          {['সব', ...types].map((name) => (
            <button key={name} type="button" className={'dv27-chip' + (type === name ? ' on' : '')} onClick={() => setType(name)}>{name}</button>
          ))}
        </div>
      )}

      {sections.length === 0 ? (
        <div className="dv27-cat-section">
          <div className="empty">
            {query ? 'কোনো পণ্য পাওয়া যায়নি' : 'এখনো পণ্য যোগ হয়নি'}
            <br />
            <button type="button" className="btn btn-ghost" style={{ marginTop: 10 }} onClick={view ? () => onView(null) : onBack}>
              {view ? 'সব দোকান দেখুন' : 'হোমে ফিরুন'}
            </button>
          </div>
        </div>
      ) : sections.map((section) => (
        <section key={section.key} className="dv27-cat-section">
          {section.title && <div className="dv27-cat-section-head"><h3>{section.title}</h3></div>}
          <div className="bk-list">
            {section.items.map((p) => (
              <Card
                key={p.id}
                p={p}
                shopName={shop ? '' : shopById.get(p.shop_id)?.name}
                qty={qtyOf(p.id)}
                onAdd={onAdd}
                onSetQty={onSetQty}
                onOpen={onOpenProduct}
                showPrice={settings.showPrice !== false}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
