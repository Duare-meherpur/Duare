import TrackingLinkPage from './components/TrackingLinkPage.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import LiveBanner from './components/LiveBanner.jsx'
import BakeryPage from './components/BakeryPage.jsx'
import { BAKERY_TITLE, useBakeryData } from './lib/bakery.js'
import { CategoryPage, HomeLayoutStyles, RunningBar, SquareIcons, homeCards, useHomeConfig } from './components/HomeLayoutV2.jsx'
import { DuareV28Home, V29HomeBoxes, CategoryGridPage, SectionPage, V28Description, V28SearchResults, V28StickySearch } from './components/DuareV28.jsx'
import { smartSearchProducts, hasExactMatch } from './lib/smartSearch.js'
import { supabase, BUCKET } from './lib/supabase.js'
import OrderTrack, { parseTrackHash } from './components/OrderTrack.jsx'
import OrderReview from './components/OrderReview.jsx'
import { SubscriptionButton, SubscriptionSheet, useSubscriptions } from './components/Subscription.jsx'
import { toBnDigits, toBnPrice, toEnDigits, cleanPhone, normalizePhone, isValidBdPhone, waPhone, matchesSearch } from './lib/format.js'
import { loadCart, saveCart, loadCustomer, saveCustomer, clearCustomer, loadPastOrders, addPastOrder, forgetPastCustomers } from './lib/storage.js'
import './index.css'

import { placeOrderRpc } from './lib/customerSession.js'
import { customerClient, useCustomerAccount } from './lib/customerAuth.js'
import { AccountSheet, CartLoginHint } from './components/CustomerAccount.jsx'

function __duareSignalCatalogReady() {
  try {
    if (window.__duareCatalogReady) return;
    window.__duareCatalogReady = true;
    window.dispatchEvent(new CustomEvent('duare:catalog-ready'));
  } catch {}
}

const DEFAULT_SETTINGS = {
  whatsapp: '01340-848175', phone: '01998-179885', delivery: '১০-৩০ টাকা',
  heroTitle: 'নিত্যপ্রয়োজনীয় সবকিছু,\nএক ফোনেই', heroSubtitle: '',
  heroLine: '', logoText: 'DUARE', footerText: 'দুয়ারে পৌঁছে যাবে',
  theme: 'orange', showHero: true, showCategories: true, showPopular: true,
  showSearch: true, showDelivery: true, showFooter: true,
  detailPage: true, quickAdd: true, showPrice: true,
}
const POPULAR_IDS = ['miniket', 'mosur', 'soybean', 'holud', 'lpg-12', 'farm-dim']
const VENDORS = [
  { id: 'grocery', name: 'মুদি বাজার', desc: 'নিত্যপ্রয়োজনীয় সবকিছু', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_grocery.png', bg: '#FFF0D6' },
  { id: 'medicine', name: 'মেডিসিন', desc: 'ওষুধ ও ফার্মেসি', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_medicine.png', bg: '#E6F7EE' },
  { id: 'bakery', name: 'বেকারি ও মিষ্টি', desc: 'কেক · মিষ্টি', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_bakery.png', bg: '#FFEEDD' },
  { id: 'restaurant', name: 'রেস্টুরেন্ট', desc: 'বিরিয়ানি · ফাস্টফুড', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_restaurant.png', bg: '#FFE9E9' },
]

// DUARE-HOME-CARD-ADMIN-V25
const vendorCardImg = (id) => {
  try {
    return supabase.storage.from(BUCKET).getPublicUrl('vendor-cards/' + id + '.webp').data.publicUrl + '?t=' + Math.floor(Date.now() / 1800000)
  } catch { return '' }
}
const ICONS = { rice: '🍚', dal: '🥣', flour: '🌾', sugar: '🍬', salt: '🧂', oil: '🫙', masala: '🌶️', chili: '🌶️', ginger: '🫚', onion: '🧅', potato: '🥔', gas: '🛢️', milk: '🥛', egg: '🥚', bread: '🍞', cleaner: '🧹', broom: '🧹', tissue: '🧻', soap: '🧼', shampoo: '🧴', tea: '🍵', notebook: '📓', pen: '🖊️', biscuit: '🍪', cake: '🍰', sweets: '🍮', snacks: '🍿', drink: '🧃', restaurant: '🍛' }
const iconFor = (p) => ICONS[p.icon] || '🛒'
const KG_OPTIONS = [0.25, 0.5, 1, 2, 3, 5, 10, 25]
const sellModeOf = (p) => p?.sell_mode === 'kg' ? 'kg' : p?.sell_mode === 'unit' ? 'unit' : (/কেজি|kg/i.test(p?.unit || '') ? 'kg' : 'unit')
const weightLabel = (kg) => kg < 1 ? `${toBnDigits(Math.round(kg * 1000))} গ্রাম` : `${toBnDigits(kg)} কেজি`
// কেজির পণ্য: qty = কত কেজি, unit = '১ কেজি', price = প্রতি কেজির দাম। সার্ভারেও ঠিক এভাবেই যায়।
const isWeightItem = (i) => sellModeOf(i) === 'kg' && i.unit === '১ কেজি'
const qtyLabel = (i) => isWeightItem(i) ? weightLabel(i.qty) : `${toBnDigits(i.qty)} × ${i.unit}`
// আগের ভার্সনে জমা থাকা অর্ডারে ওজনটা unit-এর লেখায় আছে ('২৫০ গ্রাম', '৫ কেজি')। সেটা থেকে কেজি বের করা।
const kgFromLabel = (label) => {
  const m = toEnDigits(label).trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(কেজি|গ্রাম)$/)
  if (!m) return null
  return m[2] === 'গ্রাম' ? Number(m[1]) / 1000 : Number(m[1])
}
const priceLabel = (p) => sellModeOf(p) === 'kg' ? `${toBnPrice(p.price)} / কেজি` : toBnPrice(p.price)
const IMO_NUMBER = '01340-848175' // imo নম্বর আলাদা হলে এখানে বদলান

function ProductImage({ p, eager = false }) {
  if (p.image_url) {
    return <img src={p.image_url} alt={p.name} loading={eager ? 'eager' : 'lazy'} decoding="async" width="400" height="300" onError={(e) => { e.currentTarget.style.display = 'none' }} />
  }
  return <span className="icon-fallback" aria-hidden>{iconFor(p)}</span>
}

function ProductCard({ p, settings, qty, onAdd, onSetQty, onOpen, eager = false }) {
  const isKg = sellModeOf(p) === 'kg'
  return (
    <article className="product-card">
      <button type="button" className="card-img" onClick={onOpen} aria-label={p.name} style={{ background: p.color || '#FFF8EF' }}>
        <ProductImage p={p} eager={eager} />
      </button>
      <div className="card-body">
        <h3 onClick={onOpen}>{p.name}</h3>
        <p className="note">{isKg && p.sell_mode === 'kg' ? 'কেজি দরে' : p.unit}{p.brand ? ` · ব্র্যান্ড: ${p.brand}` : ''}</p>
        {p.price != null && p.price !== '' && <p className="price">{priceLabel(p)}</p>}
        {qty === 0 ? (
          <button type="button" className="btn btn-orange btn-add" onClick={onAdd}>+ যোগ করুন</button>
        ) : (
          <>
            <div className="qty-ctl large">
              <button type="button" className="qty-btn" aria-label="কমান" onClick={() => onSetQty(isKg ? Math.round((qty - 0.25) * 100) / 100 : qty - 1)}>−</button>
              <span className="qty-num">{isKg ? weightLabel(qty) : toBnDigits(qty)}</span>
              <button type="button" className="qty-btn" aria-label="বাড়ান" onClick={() => onSetQty(isKg ? Math.round((qty + 0.25) * 100) / 100 : qty + 1)}>+</button>
            </div>
            {isKg && (
              <div className="kg-chips" aria-label="পরিমাণ বেছে নিন">
                {KG_OPTIONS.map((n) => (
                  <button key={n} type="button" className={`kg-chip ${qty === n ? 'active' : ''}`} onClick={() => onSetQty(n)}>{weightLabel(n)}</button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  )
}

function AppOriginal() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
const [splashTimedOut, setSplashTimedOut] = useState(false)
const [splashRetrying, setSplashRetrying] = useState(false)
useEffect(() => {
const start = window.__DUARE_SPLASH_START__ || performance.now()
const wait = Math.min(4000, Math.max(0, 4000 - (performance.now() - start)));const t = window.setTimeout(() => { (__duareSignalCatalogReady(), setSplashTimedOut(true)); if (window.__duareHideSplash) window.__duareHideSplash() }, wait)
return () => window.clearTimeout(t)
}, [])
useEffect(() => { if (!loading) { __duareSignalCatalogReady(); setSplashRetrying(false); if (window.__duareHideSplash) window.__duareHideSplash() } }, [loading])
  const [allProducts, setProducts] = useState([])
  const bakery = useBakeryData()
  const [bakeryView, setBakeryView] = useState(null)
  const [shopWarn, setShopWarn] = useState(null)
  // বন্ধ রাখা বেকারির পণ্য কোথাও দেখাবে না
  const products = useMemo(() => {
    const off = new Set(bakery.shops.filter((s) => !s.active).map((s) => s.id))
    return off.size ? allProducts.filter((p) => !off.has(p.shop_id)) : allProducts
  }, [allProducts, bakery.shops])
  const [categories, setCategories] = useState([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [cart, setCart] = useState(() => loadCart())
  const [query, setQuery] = useState('')
  const [activeCat, setActiveCat] = useState('সব')
  const [pageCat, setPageCat] = useState(null)
  const homeCfg = useHomeConfig()
  useEffect(() => {
    let lastHash = null
    const syncPage = () => {
      const h = window.location.hash
      if (h === lastHash) return
      lastHash = h
      const m = h.match(/^#\/category\/(.+)$/)
      if (m) { setPageCat(decodeURIComponent(m[1])); window.scrollTo(0, 0) }
      else { setPageCat(null); setActiveCat('সব') }
    }
    window.addEventListener('hashchange', syncPage)
    syncPage()
    const timer = window.setInterval(syncPage, 350)
    return () => { window.removeEventListener('hashchange', syncPage); window.clearInterval(timer) }
  }, [])
  const [selected, setSelected] = useState(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [buyNow, setBuyNow] = useState(null)
  const [reviewOpen, setReviewOpen] = useState(false) // কনফার্মের আগের যাচাই পাতা
  const [catGridOpen, setCatGridOpen] = useState(false)
  const [sectionPage, setSectionPage] = useState(null)
const [scrollTab, setScrollTab] = useState('home')
const navLockRef = useRef(null)
const cartOpenRef = useRef(false)
cartOpenRef.current = cartOpen
const wasCartOpenRef = useRef(false)
const updateNavHighlight = () => {
  if (cartOpenRef.current) return
  const el = document.getElementById('categories') || document.getElementById('all-products')
  const next = el && el.getBoundingClientRect().top <= window.innerHeight * 0.45 ? 'category' : 'home'
  const lock = navLockRef.current
  if (lock && Date.now() < lock.until && next !== lock.tab) return
  if (lock && (next === lock.tab || Date.now() >= lock.until)) navLockRef.current = null
  setScrollTab(next)
}
const lockNavHighlight = (tab) => {
  navLockRef.current = { tab, until: Date.now() + 4000 }
  setScrollTab(tab)
  window.setTimeout(() => {
    if (navLockRef.current && navLockRef.current.tab === tab && Date.now() >= navLockRef.current.until) navLockRef.current = null
  }, 4050)
}
useEffect(() => {
  const justClosed = wasCartOpenRef.current && !cartOpen
  wasCartOpenRef.current = cartOpen
  if (cartOpen) return
  if (!justClosed) updateNavHighlight()
  const unlock = (e) => {
    if (!e.target.closest || !e.target.closest('.bottom-nav,.order-bar,.overlay')) navLockRef.current = null
  }
  const unlockNow = () => { navLockRef.current = null }
  window.addEventListener('scroll', updateNavHighlight, { passive: true })
  window.addEventListener('resize', updateNavHighlight)
  window.addEventListener('touchstart', unlock, { passive: true })
  window.addEventListener('wheel', unlockNow, { passive: true })
  window.addEventListener('keydown', unlockNow)
  return () => {
    window.removeEventListener('scroll', updateNavHighlight)
    window.removeEventListener('resize', updateNavHighlight)
    window.removeEventListener('touchstart', unlock)
    window.removeEventListener('wheel', unlockNow)
    window.removeEventListener('keydown', unlockNow)
  }
}, [cartOpen, loading, categories.length])
const navBrowsing = activeCat !== 'সব' || query !== ''
const prevNavBrowsingRef = useRef(false)
useEffect(() => {
  const was = prevNavBrowsingRef.current
  prevNavBrowsingRef.current = navBrowsing
  if (was && !navBrowsing && (!navLockRef.current || navLockRef.current.tab !== 'home')) {
    navLockRef.current = null
    updateNavHighlight()
  }
}, [navBrowsing])
const navHighlight = cartOpen ? 'cart' : scrollTab
  const [medOpen, setMedOpen] = useState(false)
  const [imoCopied, setImoCopied] = useState(false)
  const [customer, setCustomer] = useState(() => loadCustomer())
  const [formErrors, setFormErrors] = useState({})
  const [placing, setPlacing] = useState(false)
  const [orderResult, setOrderResult] = useState(null)
  const [pastOrders, setPastOrders] = useState(() => loadPastOrders())
  const [showPast, setShowPast] = useState(false)
  const [trackRoute, setTrackRoute] = useState(() => parseTrackHash())
  useEffect(() => { const onHash = () => setTrackRoute(parseTrackHash()); window.addEventListener('hashchange', onHash); return () => window.removeEventListener('hashchange', onHash) }, [])
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [installHelp, setInstallHelp] = useState(false)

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
  const account = useCustomerAccount()
  const [accountOpen, setAccountOpen] = useState(false)
  const [subOpen, setSubOpen] = useState(false)
  // নিজের লেখা নম্বর থাকলে সেটা, না থাকলে অর্ডার ফর্মের নম্বর
  const [subPhone, setSubPhone] = useState('')
  const subs = useSubscriptions(subPhone || (cartOpen ? '' : customer.phone), account.user?.id)
  // লগইন করলে ফাঁকা ঘরগুলো অ্যাকাউন্টের তথ্য দিয়ে ভরা (লেখা থাকলে বদলায় না)
  useEffect(() => {
    const u = account.user
    if (!u) return
    const saved = u.user_metadata?.duare || {}
    setCustomer((c) => ({
      ...c,
      name: c.name || saved.name || u.user_metadata?.full_name || '',
      phone: c.phone || saved.phone || '',
      address: c.address || saved.address || '',
    }))
  }, [account.user?.id])

  // PWA: service worker register + install prompt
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
    if (!deferredPrompt) { setInstallHelp((v) => !v); return }
    deferredPrompt.prompt()
    try { await deferredPrompt.userChoice } catch {}
    setDeferredPrompt(null)
  }

  const cartCount = cart.length
  const cartTotal = cart.reduce((s, i) => s + (Number(i.price) || 0) * i.qty, 0)
  const hasAnyPrice = cart.some((i) => i.price != null && i.price !== '')

  const filtered = useMemo(() => {
    let list = products
    if (activeCat !== 'সব') list = list.filter((p) => p.category === activeCat)
    if (query.trim()) list = smartSearchProducts(list, query)
    return list
  }, [products, activeCat, query])

  const popular = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]))
    const list = (products.filter((p) => p.is_popular).sort((a, b) => (a.popular_sort ?? 9999) - (b.popular_sort ?? 9999)).map((p) => p.id)).map((id) => byId.get(id)).filter(Boolean)
    return list.length ? list : products.slice(0, 6)
  }, [products])

  const qtyOf = (id) => cart.find((i) => i.id === id)?.qty || 0
  const setQty = (p, qty) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((i) => i.id !== p.id)
      const found = prev.find((i) => i.id === p.id)
      if (found) return prev.map((i) => i.id === p.id ? { ...i, qty, sell_mode: sellModeOf(p), unit: p.unit || i.unit, price: p.price ?? i.price ?? null } : i)
      return [...prev, { id: p.id, name: p.name, unit: p.unit, sell_mode: sellModeOf(p), price: p.price ?? null, qty, image_url: p.image_url || null, icon: p.icon, color: p.color, category: p.category, brand: p.brand || '' }]
    })
  }
  const addOne = (p) => { setQty(p, qtyOf(p.id) + 1); setSelected(null) }
  const openBuyNow = (p) => { const qty = sellModeOf(p) === 'kg' ? sheetQty : 1; setBuyNow({ id: p.id, name: p.name, unit: p.unit, price: p.price ?? null, qty, image_url: p.image_url || null, icon: p.icon, color: p.color, category: p.category, brand: p.brand || '', sell_mode: p.sell_mode }); setCartOpen(true) }
  const v28SetCheckoutQty = (item, qty) => { if (buyNow) { if (qty <= 0) { setBuyNow(null); setCartOpen(false) } else setBuyNow({ ...item, qty }) } else setQty(item, qty) } // cart করলেও এই পাতাতেই থাকবে, কার্ট নিজে নিজে খুলবে না
  // বিবরণ-শিটে বাছা পরিমাণ: শুধু শিটের ভেতরের বাছাই, কার্টে যাবে "কার্টে যোগ করুন" চাপলেই।
  // ডিফল্ট: কার্টে থাকলে কার্টের পরিমাণ, না থাকলে ১ কেজি। শিট বন্ধ হলে বাছাই মুছে যায়।
  const [sheetPick, setSheetPick] = useState(null)
  useEffect(() => { if (!selected) setSheetPick(null) }, [selected])
  const sheetQty = selected ? (sheetPick?.id === selected.id ? sheetPick.qty : (qtyOf(selected.id) || 1)) : 1

  // পুরনো format-এর কেজির item-কে ঠিক format-এ আনা। অন্য সব item যেমন আছে তেমনই থাকে।
  const fixWeightItem = (item) => {
    if (item.unit === '১ কেজি') return item
    const p = products.find((x) => x.id === item.id)
    if (!p || sellModeOf(p) !== 'kg' || p.unit !== '১ কেজি') return item
    const kg = kgFromLabel(item.unit)
    if (!kg) return item
    return { ...item, unit: '১ কেজি', sell_mode: 'kg', qty: Math.round(kg * item.qty * 1000) / 1000, price: p.price ?? null }
  }

  // পণ্যটি কোন বেকারির (না হলে ফাঁকা)
  const shopNameOf = (item) => {
    const shopId = allProducts.find((p) => p.id === item.id)?.shop_id
    return shopId ? (bakery.shops.find((s) => s.id === shopId)?.name || '') : ''
  }
  const checkoutShops = [...new Set((buyNow ? [buyNow] : cart).map(shopNameOf).filter(Boolean))]
  const multiShop = checkoutShops.length > 1

  const waLink = (text) => `https://wa.me/${waPhone(settings)}?text=${encodeURIComponent(text)}`
  const buildWaText = (orderNo, items, cust) => {
    const lines = items.map((i) => `• ${i.name}${shopNameOf(i) ? ' (' + shopNameOf(i) + ')' : ''} — ${qtyLabel(i)}`).join('\n')
    return `DUARE অর্ডার${orderNo ? ' #' + orderNo : ''}\n\n${lines}\n\nমোট আইটেম: ${toBnDigits(items.length)}টি\nনাম: ${cust.name}\nফোন: ${cust.phone}\nঠিকানা: ${cust.address}${cust.note ? '\nমন্তব্য: ' + cust.note : ''}\n\nদয়া করে মোট খরচ জানাবেন।`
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
    const orderItems = buyNow ? [buyNow] : cart
    if (!orderItems.length) return
    if (!validateForm()) return
    setPlacing(true)
    const cust = { ...customer, phone: cleanPhone(customer.phone) }
    const items = orderItems.map(fixWeightItem).map((i) => ({ id: i.id, name: i.name, unit: i.unit, qty: i.qty, price: i.price ?? null, sell_mode: sellModeOf(i) }))
    try {
      const args = {
        p_name: cust.name.trim(), p_phone: normalizePhone(cust.phone), p_address: cust.address.trim(),
        p_note: cust.note?.trim() || '', p_items: items,
      }
      const { data, error } = account.user ? await customerClient.rpc('place_order', args) : await placeOrderRpc(supabase, args)
      if (error) throw error
      account.saveProfile({ name: cust.name.trim(), phone: cust.phone, address: cust.address.trim() })
      let orderNo = ''
      let trackToken = ''
      const row = Array.isArray(data) ? data[0] : data
      if (typeof data === 'string') orderNo = data
      else if (row && typeof row === 'object') { orderNo = row.order_no || row.orderNo || row.order_number || ''; trackToken = row.track_token || '' }
      const record = { order_no: orderNo, track_token: trackToken, items, customer: cust, at: new Date().toISOString() }
      addPastOrder(record); setPastOrders(loadPastOrders())
      setOrderResult({ orderNo, trackToken, items, customer: cust })
      if (buyNow) { setBuyNow(null) } else { setCart([]); saveCart([]) }
    } catch (e) {
      if (String(e?.message || '').includes('DUARE_BLOCKED')) setOrderResult({ orderNo: '', items, customer: cust, blocked: true, error: 'দুঃখিত, এই নম্বর থেকে অনলাইনে অর্ডার নেওয়া যাচ্ছে না। ভুল মনে হলে ' + settings.phone + ' নম্বরে কল করুন।' })
      else setOrderResult({ orderNo: '', items, customer: cust, error: 'অর্ডার সার্ভারে সেভ হয়নি। কারণ: ' + ((e && (e.message || e.code)) || 'জানা যায়নি') + '। নিচের WhatsApp বাটনে চাপ দিলে অর্ডারটা সরাসরি চলে যাবে।' })
    } finally { setPlacing(false); setReviewOpen(false) }
  }

  const reorder = (past) => {
    setCart(past.items.map(fixWeightItem))
    if (past.customer) setCustomer({ ...past.customer })
    { setBuyNow(null); setCartOpen(true) }; setShowPast(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const scrollToId = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const goHome = () => { lockNavHighlight('home'); setPageCat(null); setCatGridOpen(false); setSectionPage(null); setActiveCat('সব'); setQuery(''); if (window.location.hash.startsWith('#/category/')) window.history.replaceState({ duare: window.history.state?.duare || 0 }, '', window.location.pathname + window.location.search); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const goCategory = () => { lockNavHighlight('category'); setPageCat(null); setSectionPage(null); setActiveCat('সব'); setCatGridOpen(true); window.scrollTo(0, 0) }
  const openCategory = (label, keepGrid) => { if (!keepGrid) setCatGridOpen(false); setSectionPage(null); setPageCat(label); window.scrollTo(0, 0); setActiveCat(label) }

  // ফোনের Back বাটন: খোলা প্রতিটি স্তরের (ক্যাটাগরি/সার্চ, পণ্য, কার্ট) জন্য একটি করে history entry
  const browsing = activeCat !== 'সব' || query !== ''
  const sheetOpen = cartOpen || !!orderResult || medOpen || !!trackRoute || accountOpen || subOpen
  useEffect(() => { if (pageCat !== BAKERY_TITLE) setBakeryView(null) }, [pageCat])
  useEffect(() => { if (!cartOpen) { setShopWarn(null); setReviewOpen(false) } }, [cartOpen])
  const depth = (reviewOpen ? 1 : 0) + (bakeryView ? 1 : 0) + (sheetOpen ? 1 : 0) + (selected ? 1 : 0) + (pageCat ? 1 : 0) + (sectionPage ? 1 : 0) + (catGridOpen ? 1 : 0) + ((query.trim() && !pageCat && !catGridOpen && !sectionPage) ? 1 : 0)
  const layersRef = useRef({})
  layersRef.current = { reviewOpen, bakeryView: !!bakeryView, browsing, selected: !!selected, sheetOpen, pageCat: !!pageCat, sectionPage: !!sectionPage, catGridOpen, depth }
  const goingBackRef = useRef(false)

  const syncHistory = () => {
    const { depth } = layersRef.current
    if (goingBackRef.current) return
    const current = window.history.state?.duare || 0
    if (depth > current) {
      for (let n = current + 1; n <= depth; n++) window.history.pushState({ duare: n }, '')
    } else if (depth < current) {
      goingBackRef.current = true
      window.history.go(depth - current)
    }
  }

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    window.history.replaceState({ duare: 0 }, '')
    const onPop = (e) => {
      if (goingBackRef.current) { goingBackRef.current = false; syncHistory(); return }
      const now = layersRef.current
      let extra = now.depth - (e.state?.duare || 0)
      if (extra <= 0) { syncHistory(); return }
      if (now.reviewOpen) { setReviewOpen(false); extra-- }
      if (extra > 0 && now.sheetOpen) { setCartOpen(false); setOrderResult(null); setMedOpen(false); setTrackRoute(null); setAccountOpen(false); setSubOpen(false); extra-- }
      if (extra > 0 && now.selected) { setSelected(null); extra-- }
      if (extra > 0 && now.bakeryView) { setBakeryView(null); extra-- }
      if (extra > 0 && now.pageCat) { setPageCat(null); setActiveCat('সব'); if (window.location.hash.startsWith('#/category/')) window.history.replaceState({ duare: e.state?.duare || 0 }, '', window.location.pathname + window.location.search); extra-- }
      if (extra > 0 && now.sectionPage) { setSectionPage(null); extra-- }
      if (extra > 0 && now.catGridOpen) { setCatGridOpen(false); extra-- }
      if (extra > 0 && now.browsing) { setActiveCat('সব'); setQuery(''); window.scrollTo({ top: 0 }) }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => { syncHistory() }, [depth])
  useEffect(() => { const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (!capApp || !capApp.addListener) return; let handle; const p = capApp.addListener('backButton', () => { if (layersRef.current.depth > 0) window.history.back(); else if (capApp.exitApp) capApp.exitApp() }); if (p && p.then) p.then((h) => { handle = h }); return () => { if (handle && handle.remove) handle.remove() } }, [])

  if (trackRoute) return <OrderTrack orderNo={trackRoute.orderNo} token={trackRoute.token} phone={settings.phone} onHome={() => { setTrackRoute(null); if (window.location.hash.startsWith('#/track/')) window.history.replaceState({ duare: 0 }, '', window.location.pathname + window.location.search) }} />

  if (loading && !splashTimedOut && !loadError) {
return null
}

if (loadError || (loading && splashTimedOut)) {
return (
<div className="app">
<div className="section">
<div className="msg err" role="alert">{loadError || 'পণ্য লোড হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'}</div>
<button type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }} disabled={splashRetrying} onClick={() => { setSplashRetrying(true); loadCatalog() }}>{splashRetrying ? 'আবার চেষ্টা হচ্ছে…' : 'আবার চেষ্টা করুন'}</button>
</div>
</div>
)
}

return (
    <div className="app" data-duare="floating-bar-original">
      {/* 1. সাদা sticky header */}
      

      {/* 2. লাইভ বার সেকশন: ডেলিভারি লেখা + অ্যাডমিন ব্যানার */}
      <div className="live-section">
        <header className="topbar">
        <button type="button" className="logo" aria-label="DUARE হোম">
          <span className="logo-icon" aria-hidden>🏠</span>
          <span className="logo-text"><strong>{settings.logoText}</strong><small>নিত্যপ্রয়োজনীয় সবকিছু, এক ফোনেই</small></span>
        </button>
        <div className="top-actions">
          <a className="icon-btn call-btn" aria-label="কল করুন" href={`tel:${cleanPhone(settings.phone)}`}>📞</a>
          <button className="icon-btn cart-btn" onClick={() => { setBuyNow(null); setCartOpen(true) }} aria-label="কার্ট খুলুন">🛒<b>{toBnDigits(cartCount)}</b></button>
        </div>
      </header>
        <div className="delivery-strip" data-duare-live-section="1"><span className="dot" aria-hidden />এখন ডেলিভারি চলছে · ৩০–৪৫ মিনিট · মেহেরপুর সদর</div>
        <LiveBanner hidden={Boolean(query.trim())} />
      </div>

      {/* 3. সার্চ বার */}
      {settings.showSearch && (
        <div className="section"><div className="search-box" data-duare-search-wrap="1"><span>🔍</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="চাল, তেল, ডিম খুঁজুন..." aria-label="পণ্য খুঁজুন"  data-duare-search-input="1" />{query && <button onClick={() => setQuery('')} aria-label="খোঁজ মুছুন">✕</button>}</div></div>
      )}

      {/* এক চাপে অর্ডার: WhatsApp খুলবে, কাস্টমার ছবি পাঠাবে, অ্যাডমিন কনফার্ম করবে */}
      {!query.trim() && (
        <div className="section" style={{ paddingBottom: 0 }}>
          <a className="btn btn-green btn-block" style={{ minHeight: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'left' }}
            href={waLink(`আসসালামু আলাইকুম, ছবি দিয়ে অর্ডার করতে চাই।\nনাম: ${customer.name || ''}\nঠিকানা: ${customer.address || ''}\n(এখন ছবি পাঠাচ্ছি)`)}>
            <span style={{ fontSize: 28 }} aria-hidden>📷</span>
            <span><b style={{ fontSize: 17, display: 'block' }}>ছবি পাঠিয়ে অর্ডার করুন</b><small style={{ display: 'block', fontWeight: 500 }}>ফর্দ বা পণ্যের ছবি WhatsApp-এ দিন</small></span>
          </a>
        </div>
      )}

      {!query.trim() && (
        <div className="section" style={{ paddingBottom: 0 }}><SubscriptionButton subs={subs} onOpen={() => setSubOpen(true)} /></div>
      )}

      {/* অ্যাপ ইনস্টল - শুধু ইনস্টল সম্ভব হলে */}
      {!isInstalled && (
        <div className="section" style={{ paddingBottom: 0 }}>
          <button type="button" className="install-btn" onClick={handleInstall}>⬇️ অ্যাপ ইনস্টল করুন</button>
          {installHelp && !deferredPrompt && (
            <p className="note" role="status" style={{ marginTop: 8, fontSize: 14 }}>
              {/iphone|ipad|ipod/i.test(navigator.userAgent)
                ? 'Safari-তে সাইটটি খুলুন → নিচের Share বাটন চাপুন → "Add to Home Screen" বেছে নিন।'
                : 'ব্রাউজারের ⋮ মেনু চাপুন → "Add to Home screen" বা "Install app" বেছে নিন। Facebook বা Messenger থেকে খুললে আগে Chrome-এ খুলুন।'}
            </p>
          )}
        </div>
      )}

      {/* ঐচ্ছিক Google লগইন (উপরের topbar লুকানো, তাই এখানে) */}
      {(account.enabled || account.user || account.error) && (
        <div className="section" style={{ paddingBottom: 0, textAlign: 'right' }}>
          <button type="button" className="btn btn-ghost" onClick={() => setAccountOpen(true)}>👤 {account.user ? 'আমার অ্যাকাউন্ট ✓' : 'লগইন (ঐচ্ছিক)'}</button>
        </div>
      )}

      {/* 4. ২×২ বড় Vendor কার্ড */}
      <section className="section" id="vendors">
        <HomeLayoutStyles /><div className="duare-2x2-box"><div className="vendor-grid">
          {homeCards(homeCfg, VENDORS, settings, vendorCardImg).map((v) => (
            <button key={v.id} type="button" className="vendor-card" onClick={() => openCategory(v.link || v.name)}>
              <span className="vendor-img" style={{ background: v.bg }}>
                <img src={v.img} alt={v.name} onError={(e) => { if (e.currentTarget.dataset.fb !== '1') { e.currentTarget.dataset.fb = '1'; e.currentTarget.src = v.img } }} loading="lazy" decoding="async" />
              </span>
              <strong>{v.name}</strong>
              <small>{v.desc}</small>
            </button>
          ))}
        </div></div>
      </section>
        {pageCat === BAKERY_TITLE && bakery.ready && (
          <BakeryPage
            bakery={bakery}
            view={bakeryView}
            onView={setBakeryView}
            config={homeCfg}
            products={products}
            cartCount={cartCount}
            settings={settings}
            onBack={() => { if (window.location.hash.startsWith('#/category/')) window.history.back(); else setPageCat(null) }}
            onCart={() => { setBuyNow(null); setCartOpen(true) }}
            onAdd={addOne}
            onSetQty={setQty}
            qtyOf={qtyOf}
            onOpenProduct={(p) => settings.detailPage && setSelected(p)}
          />
        )}
        {pageCat && !(pageCat === BAKERY_TITLE && bakery.ready) && (
          <CategoryPage
            title={pageCat}
            config={homeCfg}
            products={products}
            categories={categories}
            cartCount={cartCount}
            settings={settings}
            onBack={() => { if (window.location.hash.startsWith('#/category/')) window.history.back(); else setPageCat(null) }}
            onCart={() => { setBuyNow(null); setCartOpen(true) }}
            onAdd={addOne}
            onSetQty={setQty}
            qtyOf={qtyOf}
            onOpenProduct={(p) => settings.detailPage && setSelected(p)}
            onMedicine={() => { setImoCopied(false); setMedOpen(true) }}
          />
        )}
        <RunningBar config={homeCfg} products={products} onOpenProduct={(p) => settings.detailPage && setSelected(p)} hidden={Boolean(query.trim())} />
        <SquareIcons config={homeCfg} categories={categories} onOpen={openCategory} hidden={Boolean(query.trim())} />
        <V29HomeBoxes products={products} hidden={Boolean(query.trim()) || !!pageCat} onAdd={addOne} qtyOf={qtyOf} onOpenProduct={(p) => settings.detailPage && setSelected(p)} onSeeAll={(sec, items) => setSectionPage({ title: sec.title, items })} onTrack={() => { setShowPast(true); setTimeout(() => scrollToId('past-orders'), 80) }} hasPast={pastOrders.length > 0} />
        {query.trim() && !pageCat && <V28SearchResults products={filtered} query={query} exact={hasExactMatch(products, query)} onAdd={addOne} qtyOf={qtyOf} onOpenProduct={(p) => settings.detailPage && setSelected(p)} />}
        <V28StickySearch query={query} setQuery={setQuery} hidden={!!pageCat || catGridOpen || !!sectionPage || !!selected || cartOpen} />
        <CategoryGridPage open={catGridOpen && !pageCat} categories={categories} onBack={() => setCatGridOpen(false)} onOpenCategory={(label) => openCategory(label, true)} />
        <SectionPage page={sectionPage} onBack={() => setSectionPage(null)} onAdd={addOne} qtyOf={qtyOf} onOpenProduct={(p) => settings.detailPage && setSelected(p)} />

      {/* DUARE-CATEGORY-REMOVED-V26: হোম পেজের ক্যাটাগরি গ্রিড বাদ দেওয়া হয়েছে */}

      <>{/*home-popular-off*/}</>

      <section className="section" id="all-products">
        <>{/*home-all-heading-off*/}</>
        <>{/*home-chips-row-off*/}</>
        {filtered.length === 0 ? <div className="empty">কোনো পণ্য পাওয়া যায়নি<br /><button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => { setQuery(''); setActiveCat('সব') }}>সব পণ্য দেখুন</button></div> : (
          <>{/*home-all-products-off*/}</>
        )}
      </section>

      {/* 6. WhatsApp ব্যানার */}
      <>{/*home-whatsapp-banner-off*/}</>

      {pastOrders.length > 0 && (
        <section className="section">
          <span id="past-orders"></span><h2>আগের অর্ডার</h2>
          <button className="btn btn-ghost btn-block" onClick={() => setShowPast(!showPast)}>{showPast ? 'লুকান' : 'আগের অর্ডার দেখুন'}</button>
          {showPast && pastOrders.slice(0, 5).map((o, i) => (
            <div className="past" key={i}><h4>{o.order_no ? 'অর্ডার #' + o.order_no : 'অর্ডার'} · {toBnDigits(o.items.length)}টি আইটেম</h4><small>{o.items.map((x) => x.name).join(', ')}</small><div style={{ marginTop: 8 }}><button className="btn btn-orange" onClick={() => reorder(o)}>আবার অর্ডার করুন</button>{o.track_token && <button className="btn btn-navy" style={{ marginLeft: 8 }} onClick={() => setTrackRoute({ orderNo: o.order_no, token: o.track_token })}>📍 ট্র্যাক করুন</button>}</div></div>
          ))}
        </section>
      )}

      {settings.showDelivery && (
        <>{/*home-delivery-card-off*/}</>
      )}

      {settings.showFooter && (
        <footer className="footer"><p>{settings.footerText}</p><p>WhatsApp: <a href={waLink('আসসালামু আলাইকুম')}>{settings.whatsapp}</a> · ফোন: <a href={`tel:${cleanPhone(settings.phone)}`}>{settings.phone}</a></p><p style={{ fontSize: 12, opacity: .7 }}>নিত্যপ্রয়োজনীয় সবকিছু, এক ফোনেই</p></footer>
      )}

      {/* floating bar আগের মতো: কার্ট ওখানেই */}

      {/* 7. নিচে fixed menu */}
      <nav className="bottom-nav" aria-label="মূল মেনু">
        <button type="button" className={navHighlight === 'home' ? 'active' : ''} onClick={goHome}><span>🏠</span>হোম</button>
        <button type="button" className={navHighlight === 'category' ? 'active' : ''} onClick={goCategory}><span>▦</span>ক্যাটাগরি</button>
        <button type="button" className={navHighlight === 'cart' ? 'active' : ''} onClick={() => { setBuyNow(null); setCartOpen(true) }}><span>🧺{cartCount > 0 && <b className="nav-badge">{toBnDigits(cartCount)}</b>}</span>কার্ট</button>
        <a href={`tel:${cleanPhone(settings.phone)}`}><span>📞</span>কল</a>
      </nav>

      {subOpen && <SubscriptionSheet subs={subs} phone={subPhone || customer.phone} onPhone={setSubPhone} onClose={() => setSubOpen(false)} />}

      {accountOpen && <AccountSheet account={account} onClose={() => setAccountOpen(false)} onLogout={async () => { await account.logout(); setSubPhone(''); forgetPastCustomers(); setPastOrders(loadPastOrders()); setCustomer({ name: '', phone: '', address: '', note: '' }); setAccountOpen(false) }} />}

      {/* ওষুধ অর্ডারের নিয়ম */}
      {medOpen && (
        <div className="overlay" onClick={() => setMedOpen(false)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>ওষুধ অর্ডার করবেন যেভাবে</h2><button className="close-btn" onClick={() => setMedOpen(false)} aria-label="বন্ধ করুন">✕</button></div>
          <ol style={{ paddingLeft: 22, lineHeight: 1.7, fontSize: 15 }}>
            <li><b>প্রেসক্রিপশনের ছবি</b> পরিষ্কার করে তুলুন।</li>
            <li>WhatsApp বা imo-তে ছবি, আপনার <b>নাম, ফোন ও ঠিকানা</b> পাঠান।</li>
            <li>ছবি পাওয়ার পর আমরা খুব শীঘ্রই আপনাকে <b>দাম</b> জানিয়ে দেব।</li>
            <li>কনফার্ম করলে ওষুধ আপনার ঠিকানায় পৌঁছে দেব ইনশাআল্লাহ 🌿।</li>
          </ol>
          <a className="btn btn-green btn-block" style={{ marginTop: 14 }} href={waLink('আসসালামু আলাইকুম, ওষুধ অর্ডার করতে চাই। প্রেসক্রিপশনের ছবি পাঠাচ্ছি।\nনাম: \nফোন: \nঠিকানা: ')}>WhatsApp-এ ছবি পাঠান</a>
          <button type="button" className="btn btn-navy btn-block" style={{ marginTop: 8 }} onClick={async () => { try { await navigator.clipboard.writeText(cleanPhone(IMO_NUMBER)); setImoCopied(true) } catch {} }}>{imoCopied ? '✅ নম্বর কপি হয়েছে' : 'imo নম্বর কপি করুন'}</button>
          <p className="note" style={{ textAlign: 'center', marginTop: 6 }}>imo নম্বর: <b style={{ userSelect: 'all' }}>{IMO_NUMBER}</b> · imo খুলে এই নম্বরে ছবি পাঠান</p>
          <a className="btn btn-ghost btn-block" style={{ marginTop: 8 }} href={`tel:${cleanPhone(settings.phone)}`}>📞 বুঝতে সমস্যা? কল করুন</a>
          <p className="note" style={{ textAlign: 'center', marginTop: 10 }}>আপনার প্রেসক্রিপশন শুধু এই অর্ডারের কাজে ব্যবহার হবে।</p>
        </div></div>
      )}

      {/* পণ্যের বিবরণ */}
      {selected && (
        <div className="overlay" onClick={() => setSelected(null)}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>পণ্যের বিবরণ</h2><button className="close-btn" onClick={() => setSelected(null)}>✕</button></div>
          <div className="card-img" style={{ background: selected.color, borderRadius: 16, marginTop: 12 }}><ProductImage p={selected} eager /></div>
          <h2 style={{ marginTop: 12 }}>{selected.name}</h2>
          <p className="note">{sellModeOf(selected) === 'kg' && selected.sell_mode === 'kg' ? 'কেজি দরে বিক্রি' : `পরিমাণ / প্যাকেট: ${selected.unit}`}{selected.brand ? ` · ব্র্যান্ড: ${selected.brand}` : ''}</p>
          <div className="v28-price-row">{selected.price != null && selected.price !== '' ? <p className="price" style={{ margin: 0 }}>{priceLabel(selected)}</p> : <span></span>}<a className="v28-wa-small" href={waLink(`এই পণ্যটি সম্পর্কে জানতে চাই: ${selected.name} (${selected.unit})`)}><span className="v28-wa-icon v28-wa-svg"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5z"/><path fill="#fff" transform="translate(4.6 4.6) scale(0.62)" d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg></span> জিজ্ঞাসা করুন</a></div>
          <V28Description text={selected.description} />
          {!selected.description && <p className="note">এই পণ্য সম্পর্কে আরও জানতে বা অর্ডারের জন্য WhatsApp-এ যোগাযোগ করুন।</p>}
          {sellModeOf(selected) === 'kg' && (
            <div><p className="note" style={{ marginTop: 12 }}>পরিমাণ বেছে নিন:</p><div className="kg-chips">{KG_OPTIONS.map((n) => <button key={n} type="button" className={`kg-chip ${sheetQty === n ? 'active' : ''}`} onClick={() => setSheetPick({ id: selected.id, qty: n })}>{weightLabel(n)}</button>)}</div></div>
          )}
          <div className="row" style={{ marginTop: 12 }}>
            <div className="v28-sheet-actions"><button className="btn btn-orange" onClick={() => { if (sellModeOf(selected) === 'kg') { setQty(selected, sheetQty); setSelected(null) } else addOne(selected) }}>কার্টে যোগ করুন</button><button className="btn btn-navy" onClick={() => openBuyNow(selected)}>এখনই অর্ডার করুন</button></div>
            <></>
          </div>
          {products.filter((p) => p.category === selected.category && p.id !== selected.id).slice(0, 4).length > 0 && <><h3 style={{ marginTop: 16 }}>একই ক্যাটাগরির আরও পণ্য</h3><div className="grid">{products.filter((p) => p.category === selected.category && p.id !== selected.id).slice(0, 4).map((p) => <ProductCard key={p.id} p={p} settings={settings} qty={qtyOf(p.id)} onAdd={() => addOne(p)} onSetQty={(q) => setQty(p, q)} onOpen={() => setSelected(p)} />)}</div></>}
        </div></div>
      )}

      {/* কার্ট + অর্ডার ফর্ম */}
      {cartOpen && !orderResult && (
        <div className="overlay" onClick={() => setCartOpen(false)}>{reviewOpen ? <div className="sheet" key="review" onClick={(e) => e.stopPropagation()}>
          <OrderReview
            items={(buyNow ? [buyNow] : cart).map(fixWeightItem)}
            customer={customer}
            delivery={settings.delivery}
            qtyLabel={qtyLabel}
            placing={placing}
            warning={multiShop && <div className="msg err" role="alert" style={{ marginTop: 12 }}>⚠️ আপনি {toBnDigits(checkoutShops.length)}টি বেকারি থেকে পণ্য নিচ্ছেন ({checkoutShops.join(', ')})। ডেলিভারিতে সময় বেশি লাগবে এবং ডেলিভারি চার্জ বেশি লাগতে পারে।</div>}
            onEdit={() => setReviewOpen(false)}
            onClose={() => setCartOpen(false)}
            onConfirm={() => { if (!multiShop) placeOrder(); else setShopWarn('order') }}
          />
        </div> : <div className="sheet" key="cart" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>{buyNow ? 'এখনই অর্ডার' : 'কার্ট'}</h2><button className="close-btn" onClick={() => setCartOpen(false)}>✕</button></div>
          {(buyNow ? [buyNow] : cart).length === 0 ? <div className="empty" style={{ marginTop: 12 }}>কার্ট এখনো খালি<br /><button className="btn btn-navy" style={{ marginTop: 10 }} onClick={() => setCartOpen(false)}>পণ্য দেখুন</button></div> : <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {(buyNow ? [buyNow] : cart).map((i) => (
                <div className={`cart-item${sellModeOf(i) === 'kg' && i.unit === '১ কেজি' ? ' cart-item-kg' : ''}`} key={i.id}>
                  {i.image_url ? <img src={i.image_url} alt="" loading="lazy" decoding="async" /> : <span style={{ fontSize: 28 }}>{iconFor(i)}</span>}
                  <div className="ci"><h4>{i.name}</h4><small>{sellModeOf(i) === 'kg' && i.unit === '১ কেজি' ? <span className="ci-nowrap">{weightLabel(i.qty)}{i.price != null && i.price !== '' ? ` · ${toBnPrice(Math.round(Number(i.price) * i.qty))}` : ''}</span> : <>{i.unit}{i.price != null && i.price !== '' ? ` · ${toBnPrice(i.price)}` : ''}</>}</small></div>
                  <div className="qty-ctl"><button className="qty-btn" aria-label="কমান" onClick={() => v28SetCheckoutQty(i, sellModeOf(i) === 'kg' && i.unit === '১ কেজি' ? Math.round((i.qty - 0.25) * 100) / 100 : i.qty - 1)}>−</button><span className="qty-num">{sellModeOf(i) === 'kg' && i.unit === '১ কেজি' ? weightLabel(i.qty) : toBnDigits(i.qty)}</span><button className="qty-btn" aria-label="বাড়ান" onClick={() => v28SetCheckoutQty(i, sellModeOf(i) === 'kg' && i.unit === '১ কেজি' ? Math.round((i.qty + 0.25) * 100) / 100 : i.qty + 1)}>+</button></div>
                  <button className="close-btn" aria-label="মুছুন" onClick={() => v28SetCheckoutQty(i, 0)}>🗑️</button>
                </div>
              ))}
            </div>
            {!buyNow && <CartLoginHint account={account} />}
            <div className="field"><label>আপনার নাম *</label><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="আপনার নাম" className={formErrors.name ? 'invalid' : ''} />{formErrors.name && <div className="err">{formErrors.name}</div>}</div>
            <div className="field"><label>ফোন *</label><input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="০১XXXXXXXXX" inputMode="tel" className={formErrors.phone ? 'invalid' : ''} />{formErrors.phone && <div className="err">{formErrors.phone}</div>}<div className="note">বাংলা বা ইংরেজি — যেকোনো সংখ্যায় লিখতে পারেন।</div></div>
            <div className="field"><label>ঠিকানা *</label><input value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} placeholder="বাসা / রোড / এলাকা, মেহেরপুর সদর" className={formErrors.address ? 'invalid' : ''} />{formErrors.address && <div className="err">{formErrors.address}</div>}</div>
            <div className="field"><label>মন্তব্য (ঐচ্ছিক)</label><input value={customer.note || ''} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} placeholder="যেমন: প্রেসক্রিপশন আছে, বিকালে দিবেন" /></div>
            <div className="order-summary">
              <span>মোট আইটেম: <b>{toBnDigits(buyNow ? 1 : cartCount)}টি</b></span>
              {(buyNow ? [buyNow] : cart).some((i) => i.price != null && i.price !== '') ? <span>মোট: <b>{toBnPrice(Math.round((buyNow ? [buyNow] : cart).reduce((sum, i) => sum + (i.price != null && i.price !== '' ? Number(i.price) * (sellModeOf(i) === 'kg' && i.unit === '১ কেজি' ? i.qty : i.qty) : 0), 0)))}</b></span> : <span className="note">মোট খরচ WhatsApp-এ জানিয়ে দেওয়া হবে</span>}
            </div>
            {multiShop && <div className="msg err" role="alert" style={{ marginTop: 12 }}>⚠️ আপনি {toBnDigits(checkoutShops.length)}টি বেকারি থেকে পণ্য নিচ্ছেন ({checkoutShops.join(', ')})। ডেলিভারিতে সময় বেশি লাগবে এবং ডেলিভারি চার্জ বেশি লাগতে পারে।</div>}
            <button className="btn btn-orange btn-block" disabled={placing} onClick={() => { if (validateForm()) setReviewOpen(true) }} style={{ marginTop: 12, minHeight: 50 }}>পরের ধাপ: অর্ডার যাচাই করুন →</button>
            <a className="btn btn-green btn-block" style={{ marginTop: 8 }} href={waLink(buildWaText('', buyNow ? [buyNow] : cart, { ...customer, phone: cleanPhone(customer.phone) }))} onClick={(e) => { if (!validateForm()) { e.preventDefault(); return } if (multiShop) { e.preventDefault(); setShopWarn('wa') } }}>WhatsApp-এ অর্ডার পাঠান</a>
            {buyNow ? <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => { setBuyNow(null); setCartOpen(false) }}>বাতিল করুন</button> : <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => { setCart([]); saveCart([]) }}>কার্ট খালি করুন</button>}
            <p className="note" style={{ textAlign: 'center', marginTop: 10 }}>পেমেন্ট: Cash on Delivery · ডেলিভারি: মেহেরপুর সদর</p>
          </>}
        </div>}</div>
      )}

      {/* একাধিক বেকারি: অর্ডারের আগে সতর্কতা */}
      {shopWarn && cartOpen && !orderResult && (
        <div className="overlay" onClick={() => setShopWarn(null)}><div className="sheet" role="alertdialog" aria-label="সতর্কতা" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>⚠️ একটু খেয়াল করুন</h2><button className="close-btn" onClick={() => setShopWarn(null)} aria-label="বন্ধ করুন">✕</button></div>
          <p style={{ marginTop: 12, lineHeight: 1.7 }}>আপনার অর্ডারে <b>{toBnDigits(checkoutShops.length)}টি আলাদা বেকারির</b> পণ্য আছে: {checkoutShops.join(', ')}।</p>
          <p style={{ marginTop: 8, lineHeight: 1.7 }}>তাই <b>ডেলিভারিতে সময় বেশি লাগবে</b> এবং <b>ডেলিভারি চার্জ বেশি লাগতে পারে</b>।</p>
          {shopWarn === 'order'
            ? <button type="button" className="btn btn-orange btn-block" style={{ marginTop: 14 }} disabled={placing} onClick={() => { setShopWarn(null); placeOrder() }}>বুঝেছি, অর্ডার করুন</button>
            : <a className="btn btn-green btn-block" style={{ marginTop: 14 }} href={waLink(buildWaText('', buyNow ? [buyNow] : cart, { ...customer, phone: cleanPhone(customer.phone) }))} onClick={() => setShopWarn(null)}>বুঝেছি, WhatsApp-এ পাঠান</a>}
          <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => setShopWarn(null)}>ফিরে গিয়ে পণ্য বদলাই</button>
        </div></div>
      )}

      {/* অর্ডার রেজাল্ট */}
      {orderResult && (
        <div className="overlay" onClick={() => { setOrderResult(null); setCartOpen(false) }}><div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-head"><h2>{orderResult.blocked ? 'অর্ডার নেওয়া যায়নি' : orderResult.error ? 'WhatsApp দিয়ে পাঠান' : 'অর্ডার পাওয়া গেছে ✅'}</h2><button className="close-btn" onClick={() => { setOrderResult(null); setCartOpen(false) }}>✕</button></div>
          {orderResult.orderNo && <p style={{ marginTop: 12 }}><b>অর্ডার #{orderResult.orderNo}</b></p>}
          {orderResult.error && <div className="msg err" style={{ marginTop: 12 }}>{orderResult.error}</div>}
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {orderResult.items.map((i, idx) => <div key={idx} className="cart-item"><div className="ci"><h4>{i.name}</h4><small>{qtyLabel(i)}</small></div></div>)}
          </div>
          <p className="note" style={{ marginTop: 12 }}>নাম: {orderResult.customer.name} · ফোন: {orderResult.customer.phone} · ঠিকানা: {orderResult.customer.address}</p>
          {orderResult.trackToken && <button type="button" className="btn btn-navy btn-block" style={{ marginTop: 12 }} onClick={() => { const r = { orderNo: orderResult.orderNo, token: orderResult.trackToken }; setOrderResult(null); setCartOpen(false); setTrackRoute(r) }}>📍 অর্ডার ট্র্যাক করুন</button>}
      {orderResult.error && !orderResult.blocked && <button type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }} onClick={() => { setOrderResult(null); { setBuyNow(null); setCartOpen(true) } }}>🔁 আবার চেষ্টা করুন</button>}
      {!orderResult.blocked && <a className="btn btn-green btn-block" style={{ marginTop: 12 }} href={waLink(buildWaText(orderResult.orderNo, orderResult.items, orderResult.customer))}>WhatsApp-এ অর্ডার পাঠান</a>}
          <button className="btn btn-navy btn-block" style={{ marginTop: 8 }} onClick={() => { setOrderResult(null); setCartOpen(false) }}>আরও কেনাকাটা করুন</button>
        </div></div>
      )}
    </div>
  )
}

/* DUARE_TRACKING_LINK */
export default function App(props) {
  const token = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('track') : null
  if (token) return <TrackingLinkPage token={token} />
  return <AppOriginal {...props} />
}
