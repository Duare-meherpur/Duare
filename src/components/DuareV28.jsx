
// DUARE-V28 home sections, category grid, section page, admin sections
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { toBnDigits, toBnPrice } from '../lib/format.js'

function catEmoji(label) {
  const s = String(label || '')
  if (/মেডিসিন|ওষুধ/.test(s)) return '💊'
  if (/বেকারি|মিষ্টি|কেক/.test(s)) return '🍞'
  if (/রেস্টুরেন্ট|হোটেল/.test(s)) return '🍽️'
  if (/মুদি/.test(s)) return '🛒'
  if (/চাল|ভাত/.test(s)) return '🍚'
  if (/সবজি|আলু|পেঁয়াজ/.test(s)) return '🥬'
  if (/মসলা|মশলা|মরিচ/.test(s)) return '🌶️'
  if (/তেল/.test(s)) return '🫒'
  if (/দুধ|দই/.test(s)) return '🥛'
  if (/ডিম/.test(s)) return '🥚'
  if (/মাছ/.test(s)) return '🐟'
  if (/মাংস|মুরগি|গরু/.test(s)) return '🍗'
  if (/ফল/.test(s)) return '🍎'
  if (/সাবান|প্রসাধন|শ্যাম্পু/.test(s)) return '🧼'
  if (/গ্যাস/.test(s)) return '🔥'
  return '🛍️'
}

export function V28Card({ p, qty, onAdd, onOpen }) {
  return (
    <article className="v28-card" onClick={() => onOpen && onOpen(p)}>
      <div className="v28-card-img" style={{ background: p.color || '#FFF0D6' }}>
        {p.image_url ? <img src={p.image_url} alt={p.name} loading="lazy" decoding="async" /> : <span>{p.icon || catEmoji(p.category)}</span>}
        {qty > 0 && <b className="v28-qty">{toBnDigits(qty)}</b>}
      </div>
      <h3>{p.name}</h3>
      <small>{p.unit || ''}{p.brand ? ' · ' + p.brand : ''}</small>
      <div className="v28-card-foot">
        <strong>{p.price != null && p.price !== '' ? toBnPrice(p.price) : 'দাম জানুন'}</strong>
      </div>
      <button type="button" className="v28-add" onClick={(e) => { e.stopPropagation(); onAdd && onAdd(p) }}>যোগ করুন</button>
    </article>
  )
}

export function DuareV28Home({ products, hidden, onAdd, qtyOf, onOpenProduct, onSeeAll, onTrack, hasPast }) {
  const [sections, setSections] = useState([])
  const [links, setLinks] = useState([])
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [a, b] = await Promise.all([
          supabase.from('home_sections').select('*').eq('is_visible', true).order('sort_order'),
          supabase.from('home_section_products').select('*').order('sort_order')
        ])
        if (!alive || a.error || b.error) return
        setSections(a.data || []); setLinks(b.data || [])
      } catch (e) { /* SQL না চললে শুধু ট্র্যাক কার্ড দেখাবে */ }
    })()
    return () => { alive = false }
  }, [])
  const byId = useMemo(() => new Map((products || []).map((p) => [String(p.id), p])), [products])
  if (hidden) return null
  return (
    <div className="v28-home">
      <button type="button" className="v28-track" onClick={onTrack}>
        <span className="v28-track-ico">📦</span>
        <span className="v28-track-text"><strong>অর্ডার ট্র্যাক করুন</strong><small>{hasPast ? 'আগের অর্ডার দেখতে ট্যাপ করুন' : 'আগের অর্ডার থাকলে এখানে দেখা যাবে'}</small></span>
        <span className="v28-track-arrow">›</span>
      </button>
      {sections.map((sec) => {
        const items = links.filter((l) => l.section_id === sec.id).map((l) => byId.get(String(l.product_id))).filter(Boolean)
        if (!items.length) return null
        return (
          <section key={sec.id} className="v28-section">
            <div className="v28-section-head">
              <h2>{sec.title}</h2>
              <button type="button" onClick={() => onSeeAll && onSeeAll(sec, items)}>আরো দেখুন ›</button>
            </div>
            <div className="v28-row">
              {items.map((p) => <V28Card key={p.id} p={p} qty={qtyOf ? qtyOf(p.id) : 0} onAdd={onAdd} onOpen={onOpenProduct} />)}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export function V28SearchResults({ products, query, exact, onAdd, qtyOf, onOpenProduct }) {
  if (!query || !query.trim()) return null
  return (
    <section className="v28-section v28-search-results">
      <div className="v28-section-head"><h2>{exact ? 'খোঁজার ফলাফল' : 'কাছাকাছি পণ্য'}</h2></div>
      {!exact && <p className="note" style={{ margin: '0 2px 10px' }}>হুবহু মিল পাওয়া যায়নি, কাছাকাছি পণ্য দেখানো হচ্ছে।</p>}
      <div className="v28-grid">
        {(products || []).map((p) => <V28Card key={p.id} p={p} qty={qtyOf ? qtyOf(p.id) : 0} onAdd={onAdd} onOpen={onOpenProduct} />)}
      </div>
    </section>
  )
}

export function CategoryGridPage({ open, categories, onBack, onOpenCategory }) {
  if (!open) return null
  const special = ['মুদি বাজার', 'মেডিসিন', 'বেকারি ও মিষ্টি', 'রেস্টুরেন্ট'].map((label) => ({ id: 'special-' + label, label, bg: '#FFF0D6' }))
  const seen = new Set()
  const items = [...special, ...(categories || [])].filter((c) => {
    const label = c.label || c.name
    if (!label || seen.has(label)) return false
    seen.add(label); return true
  })
  return (
    <div className="v28-page">
      <div className="v28-page-head">
        <button type="button" className="v28-back" onClick={onBack} aria-label="পেছনে যান">←</button>
        <h2>ক্যাটাগরি</h2>
      </div>
      <div className="v28-cat-grid">
        {items.map((c) => {
          const label = c.label || c.name
          return (
            <button key={c.id || label} type="button" className="v28-cat" onClick={() => onOpenCategory && onOpenCategory(label)}>
              <span className="v28-cat-img" style={{ background: c.bg || '#FFF0D6' }}>
                {c.image_url ? <img src={c.image_url} alt={label} loading="lazy" /> : <span>{catEmoji(label)}</span>}
              </span>
              <strong>{label}</strong>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SectionPage({ page, onBack, onAdd, qtyOf, onOpenProduct }) {
  if (!page) return null
  return (
    <div className="v28-page">
      <div className="v28-page-head">
        <button type="button" className="v28-back" onClick={onBack} aria-label="পেছনে যান">←</button>
        <h2>{page.title}</h2>
      </div>
      <div className="v28-grid">
        {(page.items || []).map((p) => <V28Card key={p.id} p={p} qty={qtyOf ? qtyOf(p.id) : 0} onAdd={onAdd} onOpen={onOpenProduct} />)}
      </div>
    </div>
  )
}

export function V28Description({ text }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  const long = String(text).length > 55
  return (
    <div>
      <p className={open ? '' : 'v28-desc-clamp'} style={{ lineHeight: 1.6 }}>{text}</p>
      {long && <button type="button" className="v28-readmore" onClick={() => setOpen(!open)}>{open ? 'কম দেখুন' : 'আরো পড়ুন'}</button>}
    </div>
  )
}

const aBtn = { padding: '8px 12px', borderRadius: 999, border: '1px solid #d8e0ec', background: '#fff', fontWeight: 700, cursor: 'pointer' }
const aPrimary = { ...aBtn, background: '#f97316', color: '#fff', borderColor: '#f97316' }
const aInput = { width: '100%', padding: 11, border: '1.5px solid #d8e0ec', borderRadius: 10, fontSize: 15 }

export function AdminSections({ products }) {
  const [sections, setSections] = useState([])
  const [links, setLinks] = useState([])
  const [newTitle, setNewTitle] = useState('')
  const [titles, setTitles] = useState({})
  const [openId, setOpenId] = useState(null)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState('')
  const byId = useMemo(() => new Map((products || []).map((p) => [String(p.id), p])), [products])

  const load = async () => {
    const [a, b] = await Promise.all([
      supabase.from('home_sections').select('*').order('sort_order'),
      supabase.from('home_section_products').select('*').order('sort_order')
    ])
    if (a.error || b.error) { setMsg('সেকশন লোড হয়নি। Supabase SQL চালানো হয়েছে কিনা দেখুন। ' + ((a.error || b.error).message || '')); return }
    setSections(a.data || []); setLinks(b.data || [])
    setTitles(Object.fromEntries((a.data || []).map((s) => [s.id, s.title])))
  }
  useEffect(() => { load() }, [])
  const run = async (fn, ok) => {
    const { error } = await fn()
    if (error) { setMsg('হয়নি: ' + error.message); return }
    setMsg(ok || 'হয়ে গেছে ✅'); load()
  }
  const swapRowsSafely = async (table, aFilters, bFilters, aSort, bSort) => {
    if (aSort === bSort) return
    const temporary = Math.max(aSort, bSort) + 1
    const update = (filters, sort) => {
      let qx = supabase.from(table).update({ sort_order: sort })
      Object.entries(filters).forEach(([key, value]) => { qx = qx.eq(key, value) })
      return qx.select('sort_order')
    }
    const first = await update(aFilters, temporary)
    if (first.error || !first.data?.length) throw first.error || new Error('প্রথম item পাওয়া যায়নি; permission দেখুন।')
    const second = await update(bFilters, aSort)
    if (second.error || !second.data?.length) {
      await update(aFilters, aSort)
      throw second.error || new Error('দ্বিতীয় item পাওয়া যায়নি; আগের ক্রম ফিরিয়ে দেওয়া হয়েছে।')
    }
    const third = await update(aFilters, bSort)
    if (third.error || !third.data?.length) {
      await Promise.all([update(aFilters, aSort), update(bFilters, bSort)])
      throw third.error || new Error('ক্রম বদল সম্পূর্ণ হয়নি; আগের ক্রম ফিরিয়ে দেওয়া হয়েছে।')
    }
  }
  const swap = async (list, idx, dir, table, key) => {
    const other = idx + dir
    if (other < 0 || other >= list.length) return
    const a = list[idx], b = list[other]
    try {
      await swapRowsSafely(table, { [key]: a[key] }, { [key]: b[key] }, Number(a.sort_order) || 0, Number(b.sort_order) || 0)
      setMsg('ক্রম বদলেছে ✅'); load()
    } catch (e) { setMsg('ক্রম বদল হয়নি: ' + (e?.message || e)) }
  }
  const swapLink = async (list, idx, dir) => {
    const other = idx + dir
    if (other < 0 || other >= list.length) return
    const a = list[idx], b = list[other]
    try {
      await swapRowsSafely('home_section_products',
        { section_id: a.section_id, product_id: a.product_id },
        { section_id: b.section_id, product_id: b.product_id },
        Number(a.sort_order) || 0, Number(b.sort_order) || 0)
      setMsg('পণ্যের ক্রম বদলেছে ✅'); load()
    } catch (e) { setMsg('পণ্যের ক্রম বদল হয়নি: ' + (e?.message || e)) }
  }
  const searchResults = (products || []).filter((p) => {
    const s = q.trim().toLowerCase()
    if (!s) return false
    return (p.name + ' ' + (p.brand || '') + ' ' + (p.search_keywords || '')).toLowerCase().includes(s)
  }).slice(0, 20)

  return (
    <div>
      <h3 style={{ margin: '6px 0' }}>হোম সেকশন</h3>
      <p className="note">হোম পেজে ৪ আইকনের নিচে এই সেকশনগুলো দেখাবে।</p>
      {msg && <p className="note" style={{ fontWeight: 700 }}>{msg}</p>}
      <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        <input style={aInput} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="নতুন সেকশনের নাম, যেমন: সবজি" />
        <button type="button" style={aPrimary} onClick={() => {
          if (!newTitle.trim()) return
          run(() => supabase.from('home_sections').insert({ title: newTitle.trim(), sort_order: sections.length + 1 }), 'সেকশন তৈরি হয়েছে ✅')
          setNewTitle('')
        }}>তৈরি করুন</button>
      </div>
      {sections.map((sec, idx) => {
        const items = links.filter((l) => l.section_id === sec.id)
        return (
          <div key={sec.id} style={{ border: '1px solid #eee0cb', borderRadius: 14, padding: 12, marginBottom: 12, background: '#fff' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input style={aInput} value={titles[sec.id] ?? sec.title} onChange={(e) => setTitles({ ...titles, [sec.id]: e.target.value })} />
              <button type="button" style={aBtn} onClick={() => run(() => supabase.from('home_sections').update({ title: (titles[sec.id] || sec.title).trim() }).eq('id', sec.id), 'নাম বদল হয়েছে ✅')}>Save</button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <button type="button" style={aBtn} onClick={() => swap(sections, idx, -1, 'home_sections', 'id')}>↑ উপরে</button>
              <button type="button" style={aBtn} onClick={() => swap(sections, idx, 1, 'home_sections', 'id')}>↓ নিচে</button>
              <button type="button" style={aBtn} onClick={() => run(() => supabase.from('home_sections').update({ is_visible: !sec.is_visible }).eq('id', sec.id))}>{sec.is_visible ? '🙈 লুকান' : '👁 দেখান'}</button>
              <button type="button" style={aBtn} onClick={() => setOpenId(openId === sec.id ? null : sec.id)}>পণ্য ({toBnDigits(items.length)})</button>
              <button type="button" style={{ ...aBtn, color: '#b42318' }} onClick={() => { if (window.confirm('এই সেকশন মুছে ফেলবেন? পণ্য মুছবে না।')) run(() => supabase.from('home_sections').delete().eq('id', sec.id), 'সেকশন মুছে গেছে') }}>Delete</button>
            </div>
            {openId === sec.id && (
              <div style={{ marginTop: 12 }}>
                {items.map((l, i) => {
                  const p = byId.get(String(l.product_id))
                  if (!p) return null
                  return (
                    <div key={l.product_id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '7px 0', borderTop: '1px solid #f3ead9' }}>
                      <span style={{ flex: 1 }}>{p.name}</span>
                      <button type="button" style={aBtn} onClick={() => swapLink(items, i, -1)}>↑</button>
                      <button type="button" style={aBtn} onClick={() => swapLink(items, i, 1)}>↓</button>
                      <button type="button" style={{ ...aBtn, color: '#b42318' }} onClick={() => run(() => supabase.from('home_section_products').delete().eq('section_id', sec.id).eq('product_id', l.product_id), 'পণ্য বাদ গেছে')}>বাদ</button>
                    </div>
                  )
                })}
                <input style={{ ...aInput, marginTop: 10 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="পণ্য খুঁজুন, তারপর যোগ করুন" />
                {searchResults.map((p) => (
                  <div key={p.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '7px 0' }}>
                    <span style={{ flex: 1 }}>{p.name} <small>{p.unit || ''}</small></span>
                    <button type="button" style={aPrimary} onClick={() => run(() => supabase.from('home_section_products').insert({ section_id: sec.id, product_id: String(p.id), sort_order: items.length + 1 }), 'পণ্য যোগ হয়েছে ✅')}>যোগ করুন</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}


// DUARE-V28-1 fixed search bar (scroll করলে উপরে থাকে)
export function V28StickySearch({ query, setQuery, hidden }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 120)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  if (hidden || (!scrolled && !query)) return null
  return (
    <div className="v28-sticky-search">
      <div className="v28-sticky-inner">
        <span aria-hidden>🔍</span>
        <input
          value={query}
          onChange={(e) => {
            const v = e.target.value
            setQuery(v)
            if (v.length === 1) window.scrollTo({ top: 0 })
          }}
          placeholder="পণ্য খুঁজুন: তেল, চাল, tel, rice…"
          aria-label="পণ্য খুঁজুন"
        />
        {query && <button type="button" onClick={() => setQuery('')} aria-label="খোঁজ মুছুন">✕</button>}
      </div>
    </div>
  )
}


// DUARE-V29 wide home boxes (existing product / custom upload)
export function V29HomeBoxes(props) {
  const [sections, setSections] = useState([])
  const [items, setItems] = useState([])
  const [products, setProducts] = useState([])
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [s, i, p] = await Promise.all([
          supabase.from('home_sections').select('*').order('sort_order', { ascending: true }),
          supabase.from('home_section_products').select('*').order('sort_order', { ascending: true }),
          supabase.from('products').select('*'),
        ])
        if (!alive) return
        if (s.data) setSections(s.data)
        if (i.data) setItems(i.data)
        if (p.data) setProducts(p.data)
      } catch (e) {}
    })()
    return () => { alive = false }
  }, [])
  const byId = {}
  products.forEach((p) => { byId[String(p.id)] = p })
  const imgOf = (p) => (p && (p.image_url || p.image || p.photo || p.img || p.picture)) || ''
  const openProduct = props.onOpenProduct || props.openProduct || props.onSelect || props.setSelected || props.onProductClick
  const addOne = props.addOne || props.onAdd || props.addToCart || props.onAddToCart
  const seeAll = props.onSeeAll || props.openSection || props.onSection || props.setSectionPage
  const colors = ['#FDEBC8', '#DCEEFF', '#FFE3EC', '#DFF5E1', '#EFE6FF']
  const visible = sections.filter((s) => s.is_visible !== false && s.visible !== false && s.is_hidden !== true && s.hidden !== true)
  return (
    <div className="v29-home">
      <button type="button" className="v29-track" onClick={() => {
        if (props.setShowPast) props.setShowPast(true)
        setTimeout(() => {
          const el = document.getElementById('past-orders')
          if (el) el.scrollIntoView({ behavior: 'smooth' })
          else alert('এখনো আগের অর্ডার পাওয়া যায়নি। অর্ডার করার পর এখান থেকে ট্র্যাক করতে পারবেন।')
        }, 80)
      }}>
        <span className="v29-track-icon">📦</span>
        <span className="v29-track-text">
          <strong>অর্ডার ট্র্যাক করুন</strong>
          <small>আগের অর্ডার দেখতে ট্যাপ করুন</small>
        </span>
        <span className="v29-track-arrow">›</span>
      </button>
      {visible.map((section) => {
        const rows = items.filter((it) => String(it.section_id) === String(section.id))
        if (!rows.length) return null
        return (
          <section key={section.id} className="v29-section">
            <div className="v29-head">
              <h2>{section.title || section.name}</h2>
              {seeAll && <button type="button" onClick={() => seeAll(section)}>আরো দেখুন ›</button>}
            </div>
            <div className="v29-row">
              {rows.map((it, idx) => {
                const product = it.product_id ? byId[String(it.product_id)] : null
                const linkProduct = it.link_product_id ? byId[String(it.link_product_id)] : null
                const isCustom = !product
                const name = isCustom ? (it.custom_name || '') : product.name
                const image = isCustom ? (it.custom_image || '') : imgOf(product)
                const price = isCustom ? it.custom_price : product.price
                const unit = isCustom ? it.custom_unit : product.unit
                if (!name && !image) return null
                const target = product || linkProduct
                return (
                  <div key={it.id || (String(it.section_id) + '-' + String(it.product_id) + '-' + idx)} className="v29-item">
                    <button type="button" className="v29-box" style={{ background: colors[idx % colors.length] }}
                      onClick={() => { if (target && openProduct) openProduct(target) }}>
                      {image
                        ? <img src={image} alt={name} className={isCustom ? 'v29-img-custom' : 'v29-img-product'} />
                        : <span className="v29-noimg">🛒</span>}
                      <span className="v29-arrow">→</span>
                    </button>
                    <div className="v29-name">{name}</div>
                    <div className="v29-meta">
                      <span>{price != null && price !== '' ? '৳ ' + price : ''}{unit ? ' · ' + unit : ''}</span>
                      {product && addOne && (
                        <button type="button" className="v29-add" onClick={() => addOne(product)}>যোগ করুন</button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
