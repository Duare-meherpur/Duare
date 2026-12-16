import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './lib/supabase.js'
import { toBnDigits, toBnPrice, toEnDigits, cleanPhone, normalizePhone, isValidBdPhone, waPhone, matchesSearch } from './lib/format.js'
import { loadCart, saveCart, loadCustomer, saveCustomer, clearCustomer, loadPastOrders, addPastOrder } from './lib/storage.js'
import AdminPanel from './components/AdminPanel.jsx'
import './index.css'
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
  { id: 'grocery', name: 'মুদি বাজার', desc: 'নিত্যপ্রয়োজনীয় সবকিছু', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_grocery.png', bg: '#FFF0D6' },
  { id: 'medicine', name: 'মেডিসিন', desc: 'ওষুধ ও ফার্মেসি', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_medicine.png', bg: '#E6F7EE' },
  { id: 'bakery', name: 'বেকারি ও মিষ্টি', desc: 'কেক · মিষ্টি', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_bakery.png', bg: '#FFEEDD' },
  { id: 'restaurant', name: 'রেস্টুরেন্ট', desc: 'বিরিয়ানি · ফাস্টফুড', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_restaurant.png', bg: '#FFE9E9' },
]
const ICONS = { rice: '🍚', dal: '🥣', flour: '🌾', sugar: '🍬', salt: '🧂', oil: '🫙', masala: '🌶️', chili: '🌶️', ginger: '🫚', onion: '🧅', potato: '🥔', gas: '🛢️', milk: '🥛', egg: '🥚', bread: '🍞', cleaner: '🧹', broom: '🧹', tissue: '🧻', soap: '🧼', shampoo: '🧴', tea: '🍵', notebook: '📓', pen: '🖊️', biscuit: '🍪' }
const iconFor = (p) => ICONS[p.icon] || '🛒'
const KG_OPTIONS = [1, 2, 3, 5, 10, 25]
function ProductImage({ p, eager = false }) {
  if (p.image_url) {
    return <img src={p.image_url} alt={p.name} loading={eager ? 'eager' : 'lazy'} decoding="async" width="400" height="300" onError={(e) => { e.currentTarget.style.display = 'none' }} />
  }
  return <span className="icon-fallback" aria-hidden>{iconFor(p)}</span>
}
function ProductCard({ p, settings, qty, onAdd, onSetQty, onOpen, eager = false }) {
  const isKg = /কেজি|kg/i.test(p.unit || '')
  return (
    <article className="product-card">
      <button type="button" className="card-img" onClick={onOpen} aria-label={p.name} style={{ background: p.color || '#FFF8EF' }}>
        <ProductImage p={p} eager={eager} />
      </button>
      <div className="card-body">
        <h3 onClick={onOpen}>{p.name}</h3>
        <p className="note">{p.unit}{p.brand ? ` · ব্র্যান্ড: ${p.brand}` : ''}</p>
        {settings.showPrice && p.price != null && p.price !== '' && <p className="price">{toBnPrice(p.price)}</p>}
        {qty === 0 ? (
          <button type="button" className="btn btn-orange btn-add" onClick={onAdd}>+ যোগ করুন</button>
        ) : (
          <>
            <div className="qty-ctl large">
              <button type="button" className="qty-btn" aria-label="কমান" onClick={() => onSetQty(qty - 1)}>−</button>
              <span className="qty-num">{toBnDigits(qty)}</span>
              <button type="button" className="qty-btn" aria-label="বাড়ান" onClick={() => onSetQty(qty + 1)}>+</button>
            </div>
            {isKg && (
              <div className="kg-chips" aria-label="পরিমাণ বেছে নিন">
                {KG_OPTIONS.map((n) => (
                  <button key={n} type="button" className={`kg-chip ${qty === n ? 'active' : ''}`} onClick={() => onSetQty(n)}>{toBnDigits(n)}</button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  )
}
function parseHash(hash) {
  const h = hash || window.location.hash || ''
  if (h === '#/admin' || h === '#/admin/') return { type: 'admin' }
  if (h === '#/cart' || h === '#/cart/') return { type: 'cart' }
  if (h.startsWith('#/product/')) {
    const id = decodeURIComponent(h.slice('#/product/'.length))
    if (id) return { type: 'product', id }
  }
  if (h.startsWith('#/category/')) {
    const label = decodeURIComponent(h.slice('#/category/'.length))
    if (label) return { type: 'category', label }
  }
  return { type: 'home' }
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
  const [orderResult, setOrderResult] = useState(null)
  const [pastOrders, setPastOrders] = useState(() => loadPastOrders())
  const [showPast, setShowPast] = useState(false)
  const [adminMode, setAdminMode] = useState(() => window.location.hash === '#/admin' || new URLSearchParams(window.location.search).get('admin') === '1')
  const tapRef = useRef({ count: 0, last: 0 })
  const [tapHint, setTapHint] = useState('')
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const productsRef = useRef([])
  const pendingProductRef = useRef(null)
  const prevRouteRef = useRef(null)
  const applyRouteRef = useRef(null)
  useEffect(() => { productsRef.current = products }, [products])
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
    if (pendingProductRef.current) {
      const found = (pr.data || []).find((x) => String(x.id) === String(pendingProductRef.current))
      if (found) setSelected(found)
      pendingProductRef.current = null
    }
  }
  const scrollToId = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const applyRoute = (route) => {
    const prev = prevRouteRef.current
    prevRouteRef.current = route
    if (route.type === 'admin') { setAdminMode(true); return }
    if (prev && prev.type === 'admin') {
      setAdminMode(false)
      setTimeout(() => { loadCatalog() }, 60)
    } else {
      setAdminMode(false)
    }
    if (route.type === 'cart') { setCartOpen(true); return }
    if (prev && prev.type === 'cart') { setOrderResult(null) }
    setCartOpen(false)
    if (route.type === 'product') {
      const found = productsRef.current.find((x) => String(x.id) === String(route.id))
      if (found) { setSelected(found); pendingProductRef.current = null }
      else if (productsRef.current.length > 0) { setSelected(null); pendingProductRef.current = null }
      else { pendingProductRef.current = String(route.id) }
      return
    }
    setSelected(null)
    if (route.type === 'category') {
      setActiveCat(route.label); setQuery('')
      if (!prev || prev.type !== 'cart') {
        setTimeout(() => { scrollToId('all-products') }, 90)
      }
      return
    }
    setActiveCat('সব'); setQuery('')
    if (prev && (prev.type === 'category' || prev.type === 'product' || prev.type === 'admin')) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
  const goHome = () => {
    const cur = parseHash(window.location.hash)
    if (cur.type === 'category' || cur.type === 'product') { window.history.back(); return }
    setActiveCat('সব'); setQuery(''); window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const goCategory = () => scrollToId('categories')
  const openCategory = (label) => {
    const cur = parseHash(window.location.hash)
    if (label === 'সব') {
      if (cur.type === 'category' || cur.type === 'product') { window.history.back(); return }
      setActiveCat('সব'); return
    }
    if (cur.type === 'category' && cur.label === label) { window.history.back(); return }
    if (cur.type === 'category' || cur.type === 'product') {
      const nh = '#/category/' + encodeURIComponent(label)
      try { window.history.replaceState(null, '', nh) } catch {}
      if (applyRouteRef.current) applyRouteRef.current({ type: 'category', label })
      else applyRoute({ type: 'category', label })
      return
    }
    if (cur.type === 'cart' || cur.type === 'admin') return
    window.location.hash = '#/category/' + encodeURIComponent(label)
  }
  const openProduct = (p) => {
    if (!p || !settings.detailPage) return
    const cur = parseHash(window.location.hash)
    if (cur.type === 'product' && String(cur.id) === String(p.id)) return
    if (cur.type === 'category' || cur.type === 'product') {
      const nh = '#/product/' + encodeURIComponent(String(p.id))
      try { window.history.replaceState(null, '', nh) } catch {}
      if (applyRouteRef.current) applyRouteRef.current({ type: 'product', id: String(p.id) })
      else applyRoute({ type: 'product', id: String(p.id) })
      return
    }
    if (cur.type === 'cart' || cur.type === 'admin') return
    window.location.hash = '#/product/' + encodeURIComponent(String(p.id))
  }
  const openCart = () => {
    const cur = parseHash(window.location.hash)
    if (cur.type === 'cart') { setCartOpen(true); return }
    if (cur.type === 'admin') return
    window.location.hash = '#/cart'
  }
  const closeCart = () => {
    const cur = parseHash(window.location.hash)
    if (cur.type === 'cart') { window.history.back(); return }
    setCartOpen(false); setOrderResult(null)
  }
  const closeProduct = () => {
    const cur = parseHash(window.location.hash)
    if (cur.type === 'product') { window.history.back(); return }
    setSelected(null)
  }
  useEffect(() => { applyRouteRef.current = applyRoute })
  useEffect(() => {
    const onHash = () => {
      const r = parseHash(window.location.hash)
      if (applyRouteRef.current) applyRouteRef.current(r)
      else applyRoute(r)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    const initialHash = window.location.hash
    const r = parseHash(initialHash)
    if (r.type !== 'home') {
      try {
        window.history.replaceState(null, '', '#/')
        window.history.pushState(null, '', initialHash)
      } catch {}
    }
    applyRoute(r)
  }, [])
  useEffect(() => { loadCatalog() }, [])
  useEffect(() => { saveCart(cart) }, [cart])
  useEffect(() => { saveCustomer(customer) }, [customer])
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
    }
    const onBefore = (e) => { e.preventDefault(); setDeferredPrompt(e) }
    const onInstalled = () => { setIsInstalled(true); setDeferredPrompt(null) }
    window.addEventListener('beforeinstallprompt', onBefore)
    window.addEventListener('appinstalled', onInstalled)
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) setIsInstalled(true)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBefore)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  const handleInstall = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    try { await deferredPrompt.userChoice } catch {}
    setDeferredPrompt(null)
  }
  const onLogoTap = () => {
    const now = Date.now()
    if (now - tapRef.current.last > 2000) tapRef.current.count = 0
    tapRef.current.last = now
    tapRef.current.count += 1
    if (tapRef.current.count >= 10) { tapRef.current.count = 0; setAdminMode(true); window.location.hash = '#/admin' }
    else if (tapRef.current.count >= 7) setTapHint('আর ' + toBnDigits(10 - tapRef.current.count) + ' বার ট্যাপ করুন')
  }
  const cartCount = cart.length
  const cartQtyTotal = cart.reduce((s, i) => s + i.qty, 0)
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
    const qtyTotal = items.reduce((s, i) => s + i.qty, 0)
    return `DUARE অর্ডার${orderNo ? ' #' + orderNo : ''}\n\n${lines}\n\nমোট আইটেম: ${toBnDigits(items.length)}টি\nমোট পরিমাণ: ${toBnDigits(qtyTotal)}টি\nনাম: ${cust.name}\nফোন: ${cust.phone}\nঠিকানা: ${cust.address}${cust.note ? '\nমন্তব্য: ' + cust.note : ''}\n\nদয়া করে মোট খরচ জানাবেন।`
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
      setOrderResult({ orderNo: '', items, customer: cust, error: 'অর্ডার সার্ভারে সেভ হয়নি। নিচের WhatsApp বাটনে চাপ দিলে অর্ডারটা সরাসরি চলে যাবে।' })
    } finally { setPlacing(false) }
  }
  const reorder = (past) => {
    setCart(past.items.map((i) => ({ ...i, qty: i.qty })))
    if (past.customer) setCustomer({ ...past.customer })
    setShowPast(false)
    openCart()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  if (adminMode) {
    return <AdminPanel settings={settings} onClose={() => { setAdminMode(false); if (window.location.hash === '#/admin') window.history.back(); else window.location.hash = ''; loadCatalog() }} onSaved={loadCatalog} />
  }
  if (loading) {
    return <div className="app"><div className="section"><div className="empty">পণ্য লোড হচ্ছে…</div></div></div>
  }
  if (loadError) {
    return <div className="app"><div className="section"><div className="msg err">{loadError}</div><button className="btn btn-navy btn-block" style={{ marginTop: 12 }} onClick={loadCatalog}>আবার চেষ্টা করুন</button></div></div>
  }
  return (
    <div className={`app ${cartCount > 0 ? 'has-cart' : ''}`}>
      <header className="topbar">
        <button type="button" className="logo" onClick={onLogoTap} aria-label="DUARE হোম">
          <span className="logo-icon" aria-hidden>🏠</span>
          <span className="logo-text"><strong>{settings.logoText}</strong><small>নিত্যপ্রয়োজনীয় সবকিছু, এক ফোনেই</small></span>
        </button>
        <div className="top-actions">
          <a className="icon-btn call-btn" aria-label="কল করুন" href={`tel:${cleanPhone(settings.phone)}`}>📞</a>
          <button className="icon-btn cart-btn" onClick={openCart} aria-label="কার্ট খুলুন">🛒<b>{toBnDigits(cartCount)}</b></button>
        </div>
      </header>
      {tapHint && <div style={{ textAlign: 'center', fontSize: 12, color: '#7A6F5E' }}>{tapHint}</div>}
      <div className="delivery-strip"><span className="dot" aria-hidden />এখন ডেলিভারি চলছে · ৩০–৪৫ মিনিট · মেহেরপুর সদর</div>
      {!isInstalled && deferredPrompt && (
        <div className="section" style={{ paddingBottom: 0 }}>
          <button type="button" className="install-btn" onClick={handleInstall}>⬇️ অ্যাপ ইনস্টল করুন</button>
        </div>
      )}
      {settings.showSearch && (
        <div className="section"><div className="search-box"><span>🔍</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="সব পণ্যে খুঁজুন... (নাম, ব্র্যান্ড, ক্যাটাগরি)" aria-label="পণ্য খুঁজুন" />{query && <button onClick={() => setQuery('')} aria-label="খোঁজ মুছুন">✕</button>}</div></div>
      )}
      <section className="section" id="vendors">
        <div className="vendor-grid">
          {VENDORS.map((v) => (
            <button key={v.id} type="button" className="vendor-card" onClick={() => {
              if (v.id === 'grocery') { goHome(); setTimeout(() => scrollToId('all-products'), 120) }
              else { window.open(waLink(`আসসালামু আলাইকুম, ${v.name} থেকে অর্ডার করতে চাই।`), '_blank') }
            }}>
              <span className="vendor-img" style={{ background: v.bg }}><img src={v.img} alt={v.name} loading="lazy" decoding="async" /></span>
              <strong>{v.name}</strong><small>{v.desc}</small>
            </button>
          ))}
        </div>
      </section>
      {settings.showCategories && categories.length > 0 && (
        <section className="section" id="categories">
          <h2>ক্যাটাগরি</h2>
          <div className="cat-grid">
            {categories.map((c) => (
              <button key={c.id} type="button" className={`cat-item ${activeCat === c.label ? 'active' : ''}`} onClick={() => openCategory(activeCat === c.label ? 'সব' : c.label)}>
                <span className="cat-icon" style={{ background: c.bg || '#FFF0D6' }}>{iconFor({ icon: c.label === 'চাল' ? 'rice' : c.label === 'মসলা' ? 'masala' : c.label === 'এলপিজি ও গ্যাস' ? 'gas' : c.icon || '🛒' })}</span>
                <span>{c.short || c.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {settings.showPopular && !query && activeCat === 'সব' && (
        <section className="section">
          <h2>জনপ্রিয় পণ্য</h2>
          <div className="grid">{popular.map((p) => <ProductCard key={p.id} p={p} settings={settings} qty={qtyOf(p.id)} onAdd={() => addOne(p)} onSetQty={(q) => setQty(p, q)} onOpen={() => openProduct(p)} />)}</div>
        </section>
      )}
      <section className="section" id="all-products">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2>{query ? 'খোঁজার ফলাফল' : activeCat === 'সব' ? 'সব পণ্য' : activeCat}</h2><span style={{ color: '#7A6F5E', fontSize: 13 }}>{toBnDigits(filtered.length)}টি পণ্য</span></div>
        <div className="chips" style={{ marginBottom: 10 }}>
          <button className={`chip ${activeCat === 'সব' ? 'active' : ''}`} onClick={() => openCategory('সব')}>সব</button>
          {categories.map((c) => <button key={c.id} className={`chip ${activeCat === c.label ? 'active' : ''}`} onClick={() => openCategory(c.label)}>{c.label}</button>)}
        </div>
        {filtered.length === 0 ? <div className="empty">কোনো পণ্য পাওয়া যায়নি<br /><button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => { setQuery(''); openCategory('সব') }}>সব পণ্য দেখুন</button></div> : (
          <div className="grid">{filtered.map((p, i) => <ProductCard key={p.id} p={p} settings={settings} qty={qtyOf(p.id)} eager={i < 4} onAdd={() => addOne(p)} onSetQty={(q) => setQty(p, q)} onOpen={() => openProduct(p)} />)}</div>
        )}
      </section>
      <section className="section">
        <div className="wa-banner">
          <div><strong>WhatsApp-এ অর্ডার করুন</strong><span>লিস্ট পাঠিয়ে দিন, মোট খরচ জানিয়ে দিবো</span></div>
          <a className="btn btn-green" href={waLink('আসসালামু আলাইকুম, DUARE থেকে অর্ডার করতে চাই।')}>WhatsApp</a>
        </div>
      </section>
      {pastOrders.length > 0 && (
        <section className="section">
          <h2>আগের অর্ডার</h2>
          <button className="btn btn-ghost btn-block" onClick={() => setShowPast(!showPast)}>{showPast ? 'লুকান' : 'আগের অর্ডার দেখুন'}</button>
          {showPast && pastOrders.slice(0, 5).map((o, i) => (
            <div className="past" key={i}><h4>{o.order_no ? 'অর্ডার #' + o.order_no : 'অর্ডার'} · {toBnDigits(o.items.length)}টি আইটেম</h4><small>{o.items.map((x) => x.name).join(', ')}</small><div style={{ marginTop: 8 }}><button className="btn btn-orange" onClick={() => reorder(o)}>আবার অর্ডার করুন</button></div></div>
          ))}
        </section>
      )}
      {settings.showDelivery && (
        <section className="section"><div className="delivery-bar"><span style={{ fontSize: 22 }}>🚚</span><span><b>দ্রুত ডেলিভারি</b><br />ডেলিভারি চার্জ {settings.delivery} · ফোন {settings.phone}</span></div></section>
      )}
      {settings.showFooter && (
        <footer className="footer"><h3>{settings.logoText}</h3><p>{settings.footerText}</p><p>WhatsApp: <a href={waLink('আসসালামু আলাইকুম')}>{settings.whatsapp}</a> · ফোন: <a href={`tel:${cleanPhone(settings.phone)}`}>{settings.phone}</a></p><p style={{ fontSize: 12, opacity: .7 }}>নিত্যপ্রয়োজনীয় সবকিছু, এক ফোনেই</p></footer>
      )}
      {cartCount > 0 && (
        <div className="order-bar"><b>কার্ট ({toBnDigits(cartCount)}টি) {settings.showPrice && hasAnyPrice ? '· ' + toBnPrice(cartTotal) : ''}</b><button onClick={openCart}>অর্ডার করুন →</button></div>
      )}
      <nav className="bottom-nav" aria-label="মূল মেনু">
        <button type="button" className={activeCat === 'সব' && !cartOpen ? 'active' : ''} onClick={goHome}><span>🏠</span>হোম</button>
        <button type="button" onClick={goCategory}><span>▦</span>ক্যাটাগরি</button>
        <button type="button" onClick={openCart}><span>🧺{cartCount > 0 && <b className="nav-badge">{toBnDigits(cartCount)}</b>}</span>কার্ট</button>
        <a href={`tel:${cleanPhone(settings.phone)}`}><span>📞</span>কল</a>
      </nav>
      {selected && (
        <div className="overlay" onClick={closeProduct}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>{selected.name}</h2><button className="close-btn" onClick={closeProduct} aria-label="বন্ধ করুন">✕</button></div>
          <div className="card-img" style={{ background: selected.color || '#FFF8EF', marginTop: 12 }}><ProductImage p={selected} eager /></div>
          <p className="note" style={{ marginTop: 10 }}>{selected.unit}{selected.brand ? ` · ব্র্যান্ড: ${selected.brand}` : ''}</p>
          {selected.description && <p>{selected.description}</p>}
          {settings.showPrice && selected.price != null && selected.price !== '' && <p className="price">{toBnPrice(selected.price)}</p>}
          <div style={{ marginTop: 12 }}>
            {qtyOf(selected.id) === 0 ? <button className="btn btn-orange btn-block" onClick={() => addOne(selected)}>+ যোগ করুন</button> : (
              <div className="qty-ctl large"><button className="qty-btn" onClick={() => setQty(selected, qtyOf(selected.id) - 1)}>−</button><span className="qty-num">{toBnDigits(qtyOf(selected.id))}</span><button className="qty-btn" onClick={() => setQty(selected, qtyOf(selected.id) + 1)}>+</button></div>
            )}
          </div>
        </div></div>
      )}
      {cartOpen && (
        <div className="overlay" onClick={closeCart}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>কার্ট ({toBnDigits(cartCount)}টি)</h2><button className="close-btn" onClick={closeCart} aria-label="বন্ধ করুন">✕</button></div>
          {orderResult ? (
            <div className="success">
              <div className="big">✅</div><h2>অর্ডার পাঠানো হয়েছে</h2>
              {orderResult.orderNo && <div className="order-no">অর্ডার #{orderResult.orderNo}</div>}
              {orderResult.error && <div className="msg err">{orderResult.error}</div>}
              <p className="note">মোট আইটেম: {toBnDigits(orderResult.items.length)}টি · মোট পরিমাণ: {toBnDigits(orderResult.items.reduce((s, i) => s + i.qty, 0))}টি</p>
              <a className="btn btn-green btn-block" href={waLink(buildWaText(orderResult.orderNo, orderResult.items, orderResult.customer))}>WhatsApp-এ অর্ডার পাঠান</a>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={closeCart}>চালিয়ে যান</button>
            </div>
          ) : cart.length === 0 ? (
            <div className="empty" style={{ marginTop: 12 }}>কার্ট খালি। পণ্য যোগ করুন।</div>
          ) : (
            <>
              <p className="note" style={{ marginTop: 8 }}>মোট পণ্য: {toBnDigits(cartCount)}টি · মোট পরিমাণ: {toBnDigits(cartQtyTotal)}টি</p>
              <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                {cart.map((i) => (
                  <div className="cart-item" key={i.id}>
                    {i.image_url ? <img src={i.image_url} alt="" /> : <span style={{ fontSize: 28 }}>{iconFor(i)}</span>}
                    <div className="ci"><h4>{i.name}</h4><small>{i.unit}</small></div>
                    <div className="qty-ctl"><button className="qty-btn" onClick={() => setQty(i, i.qty - 1)}>−</button><span className="qty-num">{toBnDigits(i.qty)}</span><button className="qty-btn" onClick={() => setQty(i, i.qty + 1)}>+</button></div>
                  </div>
                ))}
              </div>
              <div className="field"><label>নাম</label><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="আপনার নাম" />{formErrors.name && <div className="err">{formErrors.name}</div>}</div>
              <div className="field"><label>ফোন</label><input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="০১XXXXXXXXX" inputMode="tel" />{formErrors.phone && <div className="err">{formErrors.phone}</div>}</div>
              <div className="field"><label>ঠিকানা</label><textarea value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} placeholder="বাসা / রোড / এলাকা" />{formErrors.address && <div className="err">{formErrors.address}</div>}</div>
              <div className="field"><label>মন্তব্য (ঐচ্ছিক)</label><textarea value={customer.note || ''} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} placeholder="কিছু জানাতে চাইলে" /></div>
              <button className="btn btn-orange btn-block" style={{ marginTop: 14 }} onClick={placeOrder} disabled={placing}>{placing ? 'পাঠানো হচ্ছে…' : 'অর্ডার কনফার্ম করুন'}</button>
            </>
          )}
        </div></div>
      )}
    </div>
  )
}
