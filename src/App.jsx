import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './lib/supabase.js'
import { toBnDigits, toBnPrice, toEnDigits, cleanPhone, normalizePhone, isValidBdPhone, waPhone, matchesSearch } from './lib/format.js'
import { loadCart, saveCart, loadCustomer, saveCustomer, clearCustomer, loadPastOrders, addPastOrder } from './lib/storage.js'
import AdminPanel from './components/AdminPanel.jsx'

const DEFAULT_SETTINGS = {
  whatsapp: '01340-848175', phone: '01998-179885', delivery: '১০-৩০ টাকা',
  heroTitle: 'নিত্যপ্রয়োজনীয় সবকিছু,\nএক ফোনেই', heroSubtitle: '',
  heroLine: '', logoText: 'DUARE', footerText: 'দুয়ারে পৌঁছে যাবে',
  theme: 'orange', showHero: true, showCategories: true, showPopular: true,
  showSearch: true, showDelivery: true, showFooter: true,
  detailPage: true, quickAdd: true, showPrice: false,
}
const POPULAR_IDS = ['miniket', 'mosur', 'soybean', 'holud', 'lpg-12', 'farm-dim']
const VENDORS = [
  { id: 'grocery', name: 'মুদি দোকান', desc: 'চাল, ডাল, তেল ও নিত্য প্রয়োজনীয়', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_grocery.png', bg: '#FFF0D6' },
  { id: 'medicine', name: 'ঔষধ', desc: 'প্রেসক্রিপশন দিয়ে অর্ডার করুন', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_medicine.png', bg: '#E6F7EE' },
  { id: 'bakery', name: 'বেকারি', desc: 'কেক, বিস্কুট ও নাস্তা', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_bakery.png', bg: '#FFEEDD' },
  { id: 'restaurant', name: 'রেস্টুরেন্ট', desc: 'গরম খাবার হোম ডেলিভারি', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_restaurant.png', bg: '#FFE9E9' },
]
const ICONS = { rice: '🍚', dal: '🥣', flour: '🌾', sugar: '🍬', salt: '🧂', oil: '🫙', masala: '🌶️', chili: '🌶️', ginger: '🫚', onion: '🧅', potato: '🥔', gas: '🛢️', milk: '🥛', egg: '🥚', bread: '🍞', cleaner: '🧹', broom: '🧹', tissue: '🧻', soap: '🧼', shampoo: '🧴', tea: '🍵', notebook: '📓', pen: '🖊️', biscuit: '🍪' }
const iconFor = (p) => ICONS[p.icon] || '🛒'

function ProductImage({ p, eager = false }) {
  if (p.image_url) {
    return <img src={p.image_url} alt={p.name} loading={eager ? 'eager' : 'lazy'} decoding="async" width="400" height="300" onError={(e) => { e.currentTarget.style.display = 'none' }} />
  }
  return <span className="icon-fallback" aria-hidden>{iconFor(p)}</span>
}

export default function App() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [cart, setCart] = useState(() => loadCart())
  const [query, setQuery] = useState('')
  const [activeCat, setActiveCat] = useState('সব')
  const [selected, setSelected] = useState(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [customer, setCustomer] = useState(() => loadCustomer())
  const [formErrors, setFormErrors] = useState({})
  const [placing, setPlacing] = useState(false)
  const [orderResult, setOrderResult] = useState(null) // {orderNo, items, waFallback, error}
  const [pastOrders, setPastOrders] = useState(() => loadPastOrders())
  const [showPast, setShowPast] = useState(false)
  const [adminMode, setAdminMode] = useState(() => window.location.hash === '#/admin' || new URLSearchParams(window.location.search).get('admin') === '1')
  const tapRef = useRef({ count: 0, last: 0 })
  const [tapHint, setTapHint] = useState('')

  const loadCatalog = async () => {
    setLoading(true); setLoadError('')
    const [pr, ct, st] = await Promise.all([
      supabase.from('products').select('*').eq('active', true).order('sort', { ascending: true }),
      supabase.from('categories').select('*').order('sort', { ascending: true }),
      supabase.from('app_settings').select('value').eq('key', 'settings').maybeSingle(),
    ])
    if (pr.error) { setLoadError('পণ্য লোড হয়নি: ' + pr.error.message); setLoading(false); return }
    if (ct.error) { setLoadError('ক্যাটাগরি লোড হয়নি: ' + ct.error.message); setLoading(false); return }
    if (st.error) { setLoadError('সেটিংস লোড হয়নি: ' + st.error.message); setLoading(false); return }
    setProducts(pr.data || [])
    setCategories(ct.data || [])
    if (st.data?.value) setSettings({ ...DEFAULT_SETTINGS, ...st.data.value })
    setLoading(false)
  }
  useEffect(() => { loadCatalog() }, [])
  useEffect(() => { saveCart(cart) }, [cart])
  useEffect(() => { saveCustomer(customer) }, [customer])

  // লোগো ১০ ট্যাপ -> অ্যাডমিন (সাইটে স্পষ্ট Admin বাটন নেই)
  const onLogoTap = () => {
    const now = Date.now()
    if (now - tapRef.current.last > 2000) tapRef.current.count = 0
    tapRef.current.last = now
    tapRef.current.count += 1
    if (tapRef.current.count >= 10) { tapRef.current.count = 0; setAdminMode(true); window.location.hash = '#/admin' }
    else if (tapRef.current.count >= 7) setTapHint('আর ' + toBnDigits(10 - tapRef.current.count) + ' বার ট্যাপ করুন')
  }

  const cartCount = cart.reduce((s, i) => s + i.qty, 0)
  const cartTotal = cart.reduce((s, i) => s + (Number(i.price) || 0) * i.qty, 0)
  const hasAnyPrice = cart.some((i) => i.price != null && i.price !== '')

  const filtered = useMemo(() => {
    let list = products
    if (activeCat !== 'সব') list = list.filter((p) => p.category === activeCat)
    if (query.trim()) list = list.filter((p) => matchesSearch(p, query))
    return list
  }, [products, activeCat, query])

  const popular = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]))
    const list = POPULAR_IDS.map((id) => byId.get(id)).filter(Boolean)
    return list.length ? list : products.slice(0, 6)
  }, [products])

  const qtyOf = (id) => cart.find((i) => i.id === id)?.qty || 0
  const setQty = (p, qty) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((i) => i.id !== p.id)
      const found = prev.find((i) => i.id === p.id)
      if (found) return prev.map((i) => i.id === p.id ? { ...i, qty } : i)
      return [...prev, { id: p.id, name: p.name, unit: p.unit, price: p.price ?? null, qty, image_url: p.image_url || null, icon: p.icon, color: p.color, category: p.category, brand: p.brand || '' }]
    })
  }
  const addOne = (p) => setQty(p, qtyOf(p.id) + 1)

  const waLink = (text) => `https://wa.me/${waPhone(settings)}?text=${encodeURIComponent(text)}`
  const buildWaText = (orderNo, items, cust) => {
    const lines = items.map((i) => `• ${i.name} — ${toBnDigits(i.qty)} × ${i.unit}`).join('\n')
    return `DUARE অর্ডার${orderNo ? ' #' + orderNo : ''}\n\n${lines}\n\nমোট আইটেম: ${toBnDigits(items.reduce((s, i) => s + i.qty, 0))}\nনাম: ${cust.name}\nফোন: ${cust.phone}\nঠিকানা: ${cust.address}${cust.note ? '\nমন্তব্য: ' + cust.note : ''}\n\nদয়া করে মোট খরচ জানাবেন।`
  }

  const validateForm = () => {
    const errs = {}
    if (!customer.name.trim()) errs.name = 'নাম দিন'
    if (!customer.phone.trim()) errs.phone = 'ফোন নম্বর দিন'
    else if (!isValidBdPhone(customer.phone)) errs.phone = 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন ০১XXXXXXXXX)'
    if (!customer.address.trim()) errs.address = 'ঠিকানা দিন (বাসা / রোড / এলাকা)'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const placeOrder = async () => {
    if (!cart.length) return
    if (!validateForm()) return
    setPlacing(true)
    const cust = { ...customer, phone: cleanPhone(customer.phone) }
    const items = cart.map((i) => ({ id: i.id, name: i.name, unit: i.unit, qty: i.qty, price: i.price ?? null }))
    try {
      const { data, error } = await supabase.rpc('place_order', {
        p_name: cust.name.trim(), p_phone: normalizePhone(cust.phone), p_address: cust.address.trim(),
        p_note: cust.note?.trim() || '', p_items: items,
      })
      if (error) throw error
      let orderNo = ''
      if (typeof data === 'string') orderNo = data
      else if (data && typeof data === 'object') orderNo = data.order_no || data.orderNo || data.order_number || ''
      else if (Array.isArray(data) && data[0]) orderNo = data[0].order_no || ''
      const record = { order_no: orderNo, items, customer: cust, at: new Date().toISOString() }
      addPastOrder(record); setPastOrders(loadPastOrders())
      setOrderResult({ orderNo, items, customer: cust })
      setCart([]); saveCart([])
    } catch (e) {
      // RPC ব্যর্থ — অর্ডার হারাবে না: WhatsApp বিকল্প দিন
      setOrderResult({ orderNo: '', items, customer: cust, error: 'অর্ডার সার্ভারে সেভ হয়নি। নিচের WhatsApp বাটনে চাপ দিলে অর্ডারটা সরাসরি চলে যাবে।' })
    } finally { setPlacing(false) }
  }

  const reorder = (past) => {
    setCart(past.items.map((i) => ({ ...i, qty: i.qty })))
    if (past.customer) setCustomer({ ...past.customer })
    setCartOpen(true); setShowPast(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (adminMode) {
    return <AdminPanel settings={settings} onClose={() => { setAdminMode(false); window.location.hash = ''; loadCatalog() }} onSaved={loadCatalog} />
  }

  if (loading) {
    return <div className="app"><div className="section"><div className="empty">পণ্য লোড হচ্ছে…</div></div></div>
  }
  if (loadError) {
    return <div className="app"><div className="section"><div className="msg err">{loadError}</div><button className="btn btn-navy btn-block" style={{ marginTop: 12 }} onClick={loadCatalog}>আবার চেষ্টা করুন</button></div></div>
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo" onClick={onLogoTap}>{settings.logoText}<small>{settings.footerText}</small></div>
        <div className="top-actions">
          <a className="icon-btn call-btn" aria-label="কল করুন" href={`tel:${cleanPhone(settings.phone)}`}>📞</a>
          <button className="icon-btn cart-btn" onClick={() => setCartOpen(true)} aria-label="কার্ট খুলুন">🛒<b>{toBnDigits(cartCount)}</b></button>
        </div>
      </header>
      {tapHint && <div style={{ textAlign: 'center', fontSize: 12, color: '#7A6F5E' }}>{tapHint}</div>}

      {settings.showHero && (
        <section className="hero">
          <h1>{settings.heroTitle.split('এক ফোনেই')[0]}<span>এক ফোনেই</span></h1>
          {settings.heroSubtitle && <p>{settings.heroSubtitle}</p>}
          <div className="hero-row">
            <a className="btn btn-orange" href={`tel:${cleanPhone(settings.phone)}`}>📞 কল করুন</a>
            <a className="btn btn-light" href={waLink('আসসালামু আলাইকুম, DUARE থেকে অর্ডার করতে চাই।')}>💬 WhatsApp</a>
          </div>
        </section>
      )}
      {/* দোকান বেছে নিন */}
      <section className="section">
        <h2>দোকান বেছে নিন</h2>
        <div className="cat-grid">
          {VENDORS.map((v) => (
            <button key={v.id} className="cat-item" onClick={() => {
              if (v.id === 'grocery') { setActiveCat('সব'); window.scrollTo({ top: 0, behavior: 'smooth' }) }
              else { window.open(waLink(`আসসালামু আলাইকুম, ${v.name} থেকে অর্ডার করতে চাই।`), '_blank') }
            }}>
              <span className="cat-icon" style={{ background: v.bg, height: 64, width: 64 }}>
                <img src={v.img} alt={v.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </span>
              <span>{v.name}</span>
              <small style={{ fontSize: 11, color: '#7A6F5E' }}>{v.desc}</small>
            </button>
          ))}
        </div>
      </section>
      {settings.showSearch && (
        <div className="section"><div className="search-box"><span>🔍</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="সব পণ্যে খুঁজুন... (নাম, ব্র্যান্ড, ক্যাটাগরি)" aria-label="পণ্য খুঁজুন" />{query && <button onClick={() => setQuery('')} aria-label="খোঁজ মুছুন">✕</button>}</div></div>
      )}

      {settings.showCategories && categories.length > 0 && (
        <section className="section">
          <h2>ক্যাটাগরি</h2>
          <div className="cat-grid">
            {categories.map((c) => (
              <button key={c.id} className={`cat-item ${activeCat === c.label ? 'active' : ''}`} onClick={() => setActiveCat(activeCat === c.label ? 'সব' : c.label)}>
                <span className="cat-icon" style={{ background: c.bg || '#FFF0D6' }}>{iconFor({ icon: c.label === 'চাল' ? 'rice' : c.label === 'মসলা' ? 'masala' : c.label === 'এলপিজি ও গ্যাস' ? 'gas' : '🛒' })}</span>
                <span>{c.short || c.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {settings.showPopular && !query && activeCat === 'সব' && (
        <section className="section">
          <h2>জনপ্রিয় পণ্য</h2>
          <div className="grid">{popular.map((p) => <ProductCard key={p.id} p={p} settings={settings} qty={qtyOf(p.id)} onAdd={() => addOne(p)} onSetQty={(q) => setQty(p, q)} onOpen={() => settings.detailPage && setSelected(p)} />)}</div>
        </section>
      )}

      <section className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2>{query ? 'খোঁজার ফলাফল' : activeCat === 'সব' ? 'সব পণ্য' : activeCat}</h2><span style={{ color: '#7A6F5E', fontSize: 13 }}>{toBnDigits(filtered.length)}টি পণ্য</span></div>
        <div className="chips" style={{ marginBottom: 10 }}>
          <button className={`chip ${activeCat === 'সব' ? 'active' : ''}`} onClick={() => setActiveCat('সব')}>সব</button>
          {categories.map((c) => <button key={c.id} className={`chip ${activeCat === c.label ? 'active' : ''}`} onClick={() => setActiveCat(c.label)}>{c.label}</button>)}
        </div>
        {filtered.length === 0 ? <div className="empty">কোনো পণ্য পাওয়া যায়নি<br /><button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => { setQuery(''); setActiveCat('সব') }}>সব পণ্য দেখুন</button></div> : (
          <div className="grid">{filtered.map((p, i) => <ProductCard key={p.id} p={p} settings={settings} qty={qtyOf(p.id)} eager={i < 4} onAdd={() => addOne(p)} onSetQty={(q) => setQty(p, q)} onOpen={() => settings.detailPage && setSelected(p)} />)}</div>
        )}
      </section>

      {pastOrders.length > 0 && (
        <section className="section">
          <h2>আগের অর্ডার</h2>
          <button className="btn btn-ghost btn-block" onClick={() => setShowPast(!showPast)}>{showPast ? 'লুকান' : 'আগের অর্ডার দেখুন'}</button>
          {showPast && pastOrders.slice(0, 5).map((o, i) => (
            <div className="past" key={i}><h4>{o.order_no ? 'অর্ডার #' + o.order_no : 'অর্ডার'} · {toBnDigits(o.items.reduce((s, x) => s + x.qty, 0))}টি আইটেম</h4><small>{o.items.map((x) => x.name).join(', ')}</small><div style={{ marginTop: 8 }}><button className="btn btn-orange" onClick={() => reorder(o)}>আবার অর্ডার করুন</button></div></div>
          ))}
        </section>
      )}

      {settings.showDelivery && (
        <section className="section"><div className="delivery-bar"><span style={{ fontSize: 22 }}>🚚</span><span><b>দ্রুত ডেলিভারি</b><br />ডেলিভারি চার্জ {settings.delivery} · ফোন {settings.phone}</span></div></section>
      )}

      {settings.showFooter && (
        <footer className="footer"><h3>{settings.logoText}</h3><p>{settings.footerText}</p><p>WhatsApp: <a href={waLink('আসসালামু আলাইকুম')}>{settings.whatsapp}</a> · ফোন: <a href={`tel:${cleanPhone(settings.phone)}`}>{settings.phone}</a></p><p style={{ fontSize: 12, opacity: .7 }}>নিত্যপ্রয়োজনীয় সবকিছু, এক ফোনেই</p></footer>
      )}

      {/* ভেসে থাকা কার্ট বার */}
      {cartCount > 0 && (
        <div className="float-bar"><b>কার্ট ({toBnDigits(cartCount)}টি) {settings.showPrice && hasAnyPrice ? '· ' + toBnPrice(cartTotal) : ''}</b><button onClick={() => setCartOpen(true)}>অর্ডার করুন →</button></div>
      )}

      {/* পণ্যের বিবরণ */}
      {selected && (
        <div className="overlay" onClick={() => setSelected(null)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>পণ্যের বিবরণ</h2><button className="close-btn" onClick={() => setSelected(null)}>✕</button></div>
          <div className="card-img" style={{ background: selected.color, borderRadius: 16, marginTop: 12 }}><ProductImage p={selected} eager /></div>
          <h2 style={{ marginTop: 12 }}>{selected.name}</h2>
          <p className="note">পরিমাণ / প্যাকেট: {selected.unit}{selected.brand ? ` · ব্র্যান্ড: ${selected.brand}` : ''}</p>
          {settings.showPrice && selected.price != null && selected.price !== '' && <p className="price">{toBnPrice(selected.price)}</p>}
          {selected.description && <p style={{ lineHeight: 1.6 }}>{selected.description}</p>}
          {!selected.description && <p className="note">এই পণ্য সম্পর্কে আরও জানতে বা অর্ডারের জন্য WhatsApp-এ যোগাযোগ করুন।</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn btn-orange btn-block" onClick={() => { addOne(selected); setSelected(null); setCartOpen(true) }}>কার্টে যোগ করুন</button>
            <a className="btn btn-green btn-block" href={waLink(`এই পণ্যটি সম্পর্কে জানতে চাই: ${selected.name} (${selected.unit})`)}>WhatsApp-এ জিজ্ঞাসা করুন</a>
          </div>
          {products.filter((p) => p.category === selected.category && p.id !== selected.id).slice(0, 4).length > 0 && <><h3 style={{ marginTop: 16 }}>একই ক্যাটাগরির আরও পণ্য</h3><div className="grid">{products.filter((p) => p.category === selected.category && p.id !== selected.id).slice(0, 4).map((p) => <ProductCard key={p.id} p={p} settings={settings} qty={qtyOf(p.id)} onAdd={() => addOne(p)} onSetQty={(q) => setQty(p, q)} onOpen={() => setSelected(p)} />)}</div></>}
        </div></div>
      )}

      {/* কার্ট + অর্ডার ফর্ম */}
      {cartOpen && !orderResult && (
        <div className="overlay" onClick={() => setCartOpen(false)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>কার্ট</h2><button className="close-btn" onClick={() => setCartOpen(false)}>✕</button></div>
          {cart.length === 0 ? <div className="empty" style={{ marginTop: 12 }}>কার্ট এখনো খালি<br /><button className="btn btn-navy" style={{ marginTop: 10 }} onClick={() => setCartOpen(false)}>পণ্য দেখুন</button></div> : <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {cart.map((i) => (
                <div className="cart-item" key={i.id}>
                  {i.image_url ? <img src={i.image_url} alt="" loading="lazy" decoding="async" /> : <span style={{ fontSize: 28 }}>{iconFor(i)}</span>}
                  <div className="ci"><h4>{i.name}</h4><small>{i.unit}{i.price != null && i.price !== '' && settings.showPrice ? ` · ${toBnPrice(i.price)}` : ''}</small></div>
                  <div className="qty-ctl"><button className="qty-btn" aria-label="কমান" onClick={() => setQty(i, i.qty - 1)}>−</button><span className="qty-num">{toBnDigits(i.qty)}</span><button className="qty-btn" aria-label="বাড়ান" onClick={() => setQty(i, i.qty + 1)}>+</button></div>
                  <button className="close-btn" aria-label="মুছুন" onClick={() => setQty(i, 0)}>🗑️</button>
                </div>
              ))}
            </div>
            <div className="field"><label>আপনার নাম *</label><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="আপনার নাম" className={formErrors.name ? 'invalid' : ''} />{formErrors.name && <div className="err">{formErrors.name}</div>}</div>
            <div className="field"><label>ফোন *</label><input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="০১XXXXXXXXX" inputMode="tel" className={formErrors.phone ? 'invalid' : ''} />{formErrors.phone && <div className="err">{formErrors.phone}</div>}<div className="note">বাংলা বা ইংরেজি — যেকোনো সংখ্যায় লিখতে পারেন।</div></div>
            <div className="field"><label>ঠিকানা *</label><input value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} placeholder="বাসা / রোড / এলাকা" className={formErrors.address ? 'invalid' : ''} />{formErrors.address && <div className="err">{formErrors.address}</div>}</div>
            <details className="field" style={{ border: '1.5px solid #E8D9B0', borderRadius: 14, padding: '0 12px 12px', background: '#fff' }}><summary style={{ minHeight: 48, display: 'flex', alignItems: 'center', fontWeight: 800, cursor: 'pointer' }}>মন্তব্য (ঐচ্ছিক)</summary><textarea value={customer.note || ''} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} placeholder="মন্তব্য" /></details>
            <button onClick={() => { clearCustomer(); setCustomer({ name: '', phone: '', address: '', note: '' }) }} style={{ border: 0, background: 'transparent', color: '#7A6F5E', fontSize: 13, marginTop: 10, textDecoration: 'underline' }}>তথ্য মুছুন</button>
            <div className="msg info" style={{ marginTop: 14 }}>
              {settings.showPrice && hasAnyPrice ? <>আনুমানিক মোট: <b>{toBnPrice(cartTotal)}</b><br />ডেলিভারি চার্জ: {settings.delivery}<br /><span className="note">চূড়ান্ত খরচ কল/WhatsApp-এ নিশ্চিত করা হবে।</span></> : 'মোট খরচ WhatsApp-এ জানিয়ে দেওয়া হবে।'}
            </div>
            <button className="btn btn-orange btn-block" style={{ marginTop: 12 }} disabled={placing} onClick={placeOrder}>{placing ? 'পাঠানো হচ্ছে...' : 'অর্ডার করুন'}</button>
            <p className="note" style={{ textAlign: 'center' }}>অর্ডার করলে আমরা শীঘ্রই কল/WhatsApp করব।</p>
          </>}
        </div></div>
      )}

      {/* নিশ্চিতকরণ */}
      {orderResult && (
        <div className="overlay" onClick={() => { setOrderResult(null); setCartOpen(false) }}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="success">
            <div className="big">{orderResult.error ? '⚠️' : '✅'}</div>
            <h2>{orderResult.error ? 'অর্ডার সেভ হয়নি' : 'অর্ডার পেয়ে গেছি!'}</h2>
            {orderResult.error && <div className="msg err">{orderResult.error}</div>}
            {orderResult.orderNo && <div className="order-no">অর্ডার নম্বর: {orderResult.orderNo}</div>}
            <div style={{ textAlign: 'left', marginTop: 14 }}>{orderResult.items.map((i) => <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #F5E8C8' }}><span>{i.name}</span><span>{toBnDigits(i.qty)} × {i.unit}</span></div>)}</div>
            <p>আমরা শীঘ্রই কল/WhatsApp করব।</p>
            <a className="btn btn-green btn-block" href={waLink(buildWaText(orderResult.orderNo, orderResult.items, orderResult.customer))}>WhatsApp-এ অর্ডার পাঠান</a>
            <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { setOrderResult(null); setCartOpen(false) }}>হোমে ফিরুন</button>
          </div>
        </div></div>
      )}
    </div>
  )
}

function ProductCard({ p, settings, qty, onAdd, onSetQty, onOpen, eager }) {
  return (
    <article className="card">
      <div className="card-img" style={{ background: p.color || '#FFF0D6' }} onClick={onOpen} role={settings.detailPage ? 'button' : undefined} tabIndex={settings.detailPage ? 0 : undefined}>
        <ProductImage p={p} eager={eager} />
      </div>
      <div className="card-body">
        <h3 onClick={onOpen} style={{ cursor: settings.detailPage ? 'pointer' : 'default' }}>{p.name}</h3>
        <div className="unit">{p.unit}{p.brand ? ` · ${p.brand}` : ''}</div>
        {settings.showPrice && p.price != null && p.price !== '' && <div className="price">{toBnPrice(p.price)}</div>}
        {settings.detailPage && <button className="detail-link" onClick={onOpen}>বিস্তারিত দেখুন →</button>}
        <div className="qty-row">
          {qty === 0 ? <button className="add-btn" style={{ width: '100%' }} onClick={onAdd}>যোগ করুন +</button> : (
            <div className="qty-ctl" style={{ width: '100%', justifyContent: 'space-between' }}>
              <button className="qty-btn" aria-label="কমান" onClick={() => onSetQty(qty - 1)}>−</button>
              <span className="qty-num">{toBnDigits(qty)}টি</span>
              <button className="qty-btn" aria-label="বাড়ান" onClick={() => onSetQty(qty + 1)}>+</button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
