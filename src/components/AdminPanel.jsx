
// DUARE ADMIN FINAL THEME: white and dark blue organized design
import { useEffect, useRef, useState, useCallback } from 'react'
import BannerAdmin from './BannerAdmin.jsx'
import AdminHomeLayout from './AdminHomeLayout.jsx'
import { AdminSections } from './DuareV28.jsx'
import VendorCardAdmin from './VendorCardAdmin.jsx'
import BakeryAdmin from './BakeryAdmin.jsx'
import { supabase } from '../lib/supabase.js'
import { toBnDigits, toEnDigits, cleanPhone, normalizePhone, isValidBdPhone } from '../lib/format.js'
import { uploadProductImage, deleteProductImage, uploadCategoryIcon, deleteCategoryIcon } from '../lib/image.js'
import AdminOrderControls from './AdminOrderControls.jsx'
import SubscriptionAdmin from './SubscriptionAdmin.jsx'
import BlockPanel, { OrderBlockControls, useBlockList } from './BlockNumbers.jsx'
import { OrderTimingLine, OrderTimingSummary } from './OrderTiming.jsx'

import ReportPanel from './ReportPanel.jsx'
import CashflowPanel from './cashflow/CashflowPanel.jsx'
import OrderAccount from './cashflow/OrderAccount.jsx'

const STATUS = { new: 'নতুন', confirmed: 'কনফার্মড', packing: 'প্যাকিং', out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারড', cancelled: 'বাতিল' }
const STATUS_KEYS = Object.keys(STATUS)

const UNIT_OPTIONS = ['১ কেজি', '৫০০ গ্রাম', '২৫০ গ্রাম', '১০০ গ্রাম', '১ লিটার', '১ প্যাকেট', '১টি', '১ ডজন', 'অন্য (নিজে লিখুন)']
const CUSTOM_UNITS = ['গ্রাম', 'কেজি', 'মিলি', 'লিটার', 'পিস', 'ডজন', 'প্যাকেট']
// আইকন ছবি না থাকলে কাস্টমার সাইটে যে ইমোজি দেখায় (App.jsx-এর মতোই), প্রিভিউর জন্য
const CAT_EMOJI = { 'চাল': '🍚', 'চাল, আটা ও মুদি': '🍚', 'ডাল ও মুদি': '🥣', 'মসলা': '🌶️', 'মসলা ও রান্না': '🌶️', 'দুধ, ডিম ও ফ্রেশ': '🥛', 'বেকারি ও নাস্তা': '🍰', 'মিষ্টি ও দই': '🍮', 'স্ন্যাকস ও চকলেট': '🍿', 'পানীয়': '🧃', 'রেস্টুরেন্ট ও তৈরি খাবার': '🍛', 'এলপিজি গ্যাস': '🛢️', 'এলপিজি ও গ্যাস': '🛢️', 'হাউসহোল্ড ও ক্লিনিং': '🧹', 'পার্সোনাল কেয়ার ও বেবি': '🧼', 'স্টেশনারি ও অন্যান্য': '📓' }
const parseCustomUnit = (unit) => { const m = String(unit || '').trim().match(/^([0-9০-৯]+(?:\.[0-9০-৯]+)?)\s*(গ্রাম|কেজি|মিলি|লিটার|পিস|ডজন|প্যাকেট|টি)$/); return m ? { amount: m[1], unit: m[2] === 'টি' ? 'পিস' : m[2] } : { amount: '', unit: 'গ্রাম' } }
const EMPTY_PRODUCT_FORM = { name: '', search_keywords: '', brand: '', category: '', unit: '১ কেজি', sell_mode: 'unit', unit_choice: '১ কেজি', custom_amount: '', custom_unit: 'গ্রাম', price: '', price_mode: 'kg', sack_kg: '', sack_price: '', description: '', icon: 'rice', color: '#e8eff6', image_url: '' }
const parseNumber = (value) => { const text = toEnDigits(String(value ?? '').trim()); return text === '' ? NaN : Number(text) }
const cleanNumberInput = (value) => { const cleaned = String(value).replace(/[^0-9০-৯.]/g, ''); const parts = cleaned.split('.'); return parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : cleaned }
const sackPerKg = (sackKg, sackPrice) => { const kg = parseNumber(sackKg); const price = parseNumber(sackPrice); return kg > 0 && price > 0 ? Math.round((price / kg) * 100) / 100 : null }
const formatCalcPrice = (value) => toBnDigits(String(value).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''))

export default function AdminPanel({ settings, onClose, onSaved }) {
  const [session, setSession] = useState(null)
  // ধাপ ০: শুধু session থাকলেই panel খুলবে না, is_admin() যাচাই লাগবে।
  // checking = যাচাই চলছে, login = লগইন পর্দা, mfa = 2-step কোডের পর্দা,
  // denied = এই account admin না, ok = panel খুলবে।
  const [adminState, setAdminState] = useState('checking')
  const [mfaFactorId, setMfaFactorId] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [mfaError, setMfaError] = useState('')
  const [mfaBusy, setMfaBusy] = useState(false)
  const adminOkUserRef = useRef('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [tab, setTab] = useState('orders')
  const [msg, setMsg] = useState(null)
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [bakeryShops, setBakeryShops] = useState([])
  const [orders, setOrders] = useState([])
  const [orderActionBusy, setOrderActionBusy] = useState({})
  const [orderMgmtOpen, setOrderMgmtOpen] = useState({}) // নিজে খুললে/বন্ধ করলে সেই অবস্থা
  const [openAccountOrderId, setOpenAccountOrderId] = useState('')
  const [orderSection, setOrderSection] = useState({}) // অর্ডার কার্ডে কোন ট্যাব খোলা
  const [loadingData, setLoadingData] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [orderFilter, setOrderFilter] = useState('all')
  const [visibleOrderCount, setVisibleOrderCount] = useState(20)
  const handleOrderUpdated = useCallback((u) => {
    if (!u || u.id == null) return
    // স্ট্যাটাস বদলালে অর্ডার পরিচালনা আবার নিয়ম অনুযায়ী হবে:
    // ডেলিভারি বাকি থাকলে খোলা, ডেলিভার্ড/বাতিল হলে বন্ধ।
    const before = orders.find((x) => x.id === u.id)
    if (u.status && before && before.status !== u.status) {
      setOrderMgmtOpen((prev) => {
        if (!(u.id in prev)) return prev
        const next = { ...prev }; delete next[u.id]; return next
      })
    }
    setOrders((prev) => prev.map((x) => x.id === u.id ? { ...x, ...u } : x))
  }, [orders])
  const handleOrderMsg = useCallback((m) => setMsg(m), [])
  const blockList = useBlockList(adminState === 'ok', handleOrderMsg)
  const showMoreOrders = useCallback(() => {
    setVisibleOrderCount((count) => count + 20)
  }, [])
  const changeOrderFilter = useCallback((key) => {
    setOrderFilter(key)
    setVisibleOrderCount(20)
  }, [])
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [editing, setEditing] = useState(null) // product form
  const [form, setForm] = useState({ ...EMPTY_PRODUCT_FORM })
  const [imageFile, setImageFile] = useState(null)
  const [imageBusy, setImageBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reportStart, setReportStart] = useState({ tab: 'orders', section: '' })
  // Phone-এর back button: প্রতিটা admin page history-তে থাকবে,
  // তাই back চাপলে আগের page-এ যাবে, সরাসরি app থেকে বের হবে না।
  // একদম প্রথম অর্ডার page-এ back চাপলে তবেই বের হবে।
  const routeRef = useRef({ tab: 'orders', reportPage: 'orders' })
  const navStackRef = useRef([{ tab: 'orders', reportPage: 'orders' }])
  const navIndexRef = useRef(0)
  const applyRoute = useCallback((route) => {
    routeRef.current = route
    setTab(route.tab)
    if (route.tab === 'report') setReportStart({ tab: route.reportPage, section: '' })
    try { window.scrollTo(0, 0) } catch {}
  }, [])
  const goTo = useCallback((nextTab, reportPage) => {
    const current = routeRef.current
    const route = { tab: nextTab, reportPage: nextTab === 'report' ? (reportPage || current.reportPage) : current.reportPage }
    if (route.tab === current.tab && (route.tab !== 'report' || route.reportPage === current.reportPage)) {
      try { window.scrollTo(0, 0) } catch {}
      return
    }
    navStackRef.current.length = navIndexRef.current + 1
    navStackRef.current.push(route)
    navIndexRef.current += 1
    try { window.history.pushState({ duareAdmin: route, duareAdminIndex: navIndexRef.current }, '') } catch {}
    applyRoute(route)
  }, [applyRoute])
  const goBackToMore = useCallback(() => {
    const prev = navStackRef.current[navIndexRef.current - 1]
    if (prev && prev.tab === 'more') { try { window.history.back(); return } catch {} }
    goTo('more')
  }, [goTo])
  useEffect(() => {
    try {
      window.history.scrollRestoration = 'manual'
      window.history.replaceState({ ...(window.history.state || {}), duareAdmin: routeRef.current, duareAdminIndex: 0 }, '')
    } catch {}
    const onPop = (e) => {
      // Sheet বন্ধ করে সাথে সাথে অন্য tab-এ গেলে পুরনো popstate-টা
      // পরে এসে page আবার আগের জায়গায় ফিরিয়ে দিতে পারে, সেটা বাদ।
      const curIndex = window.history.state && window.history.state.duareAdminIndex
      if (typeof curIndex === 'number' && e.state && typeof e.state.duareAdminIndex === 'number' && curIndex !== e.state.duareAdminIndex) return
      const route = e.state && e.state.duareAdmin
      if (!route || !['orders', 'products', 'settings', 'home', 'more', 'report', 'password', 'design', 'follow', 'cashflow', 'bakery', 'block', 'subs'].includes(route.tab)) return
      const next = { tab: route.tab, reportPage: ['orders', 'customers', 'hisab', 'security'].includes(route.reportPage) ? route.reportPage : 'orders' }
      if (typeof e.state.duareAdminIndex === 'number') {
        navIndexRef.current = e.state.duareAdminIndex
        navStackRef.current[navIndexRef.current] = next
      }
      // Product sheet খোলা/বন্ধ হলে page একই থাকে, তখন scroll নাড়ানো হবে না।
      if (next.tab === routeRef.current.tab && next.reportPage === routeRef.current.reportPage) return
      applyRoute(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [applyRoute])
  const [settingsForm, setSettingsForm] = useState(settings)
  const [newCat, setNewCat] = useState({ label: '', short: '', bg: '#e8eff6' })
  const [catIconBusy, setCatIconBusy] = useState('') // যে ক্যাটাগরির আইকন আপলোড হচ্ছে তার id, নতুন ক্যাটাগরিতে 'new'
  const [newCatIconFile, setNewCatIconFile] = useState(null)
  const [newCatIconPreview, setNewCatIconPreview] = useState('')
  const [newPass, setNewPass] = useState('')
  const [newPass2, setNewPass2] = useState('')
  const [soundOn, setSoundOn] = useState(() => { try { return localStorage.getItem('duare-sound') !== '0' } catch { return true } })
  const audioRef = useRef(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // ধাপ ০: admin যাচাই। Customer-এর anonymous session-ও "session", তাই
  // session দেখে panel খোলা যাবে না। 2-step বাধ্যতামূলক থাকলে is_admin()
  // কোড দেওয়ার আগে false দেবে, তখন কোডের পর্দা দেখাবে, আটকে যাবে না।
  useEffect(() => {
    let alive = true
    if (!session || session.user?.is_anonymous) {
      adminOkUserRef.current = ''
      setAdminState('login')
      return undefined
    }
    if (adminOkUserRef.current && adminOkUserRef.current === session.user.id) {
      setAdminState('ok')
      return undefined
    }
    setAdminState('checking')
    ;(async () => {
      const { data, error } = await supabase.rpc('is_admin')
      if (!alive) return
      if (!error && data === true) {
        adminOkUserRef.current = session.user.id
        setAdminState('ok')
        return
      }
      try {
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        const { data: lf } = await supabase.auth.mfa.listFactors()
        if (!alive) return
        const factor = (lf?.totp || []).find((f) => f.status === 'verified')
        if (factor && aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2') {
          setMfaFactorId(factor.id)
          setAdminState('mfa')
          return
        }
      } catch { /* 2-step না থাকলে নিচে denied হবে */ }
      if (alive) setAdminState('denied')
    })()
    return () => { alive = false }
  }, [session])

  const loadAll = async () => {
    setLoadingData(true)
    try {
      const [pr, ct, od] = await Promise.all([
        supabase.from('products').select('*').order('sort'),
        supabase.from('categories').select('*').order('sort'),
        supabase.from('shop_orders').select('*').order('created_at', { ascending: false }).limit(100),
      ])
      const problems = []
      if (!pr.error) setProducts(pr.data || [])
      else problems.push('পণ্য: ' + pr.error.message)
      if (!ct.error) setCategories(ct.data || [])
      else problems.push('ক্যাটাগরি: ' + ct.error.message)
      if (!od.error) setOrders(od.data || [])
      else problems.push('অর্ডার: ' + od.error.message)
      setLoadError(problems.join(' · '))
    } catch (e) {
      setLoadError(e?.message || 'ডাটা আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')
    } finally {
      setLoadingData(false)
    }
  }
  useEffect(() => { if (adminState === 'ok') loadAll() }, [adminState])
  // অর্ডারের তালিকায় বেকারির নাম দেখাতে; টেবিল না থাকলে কিছু দেখাবে না
  useEffect(() => {
    if (adminState !== 'ok') return
    supabase.from('bakery_shops').select('id,name').then(({ data }) => setBakeryShops(data || []))
  }, [adminState, tab])

  // Realtime: নতুন অর্ডার এলে তালিকা রিফ্রেশ + (ঐচ্ছিক) আওয়াজ
  useEffect(() => {
    if (adminState !== 'ok') return
    const ch = supabase.channel('shop_orders_admin').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shop_orders' }, (payload) => {
      setOrders((prev) => [payload.new, ...prev.filter((x) => x.id !== payload.new.id)])
      // নিজে হাতে যোগ করা ফোন/WhatsApp অর্ডারে শব্দ, notification, banner বাজবে না।
      const manualOrder = String(payload.new.admin_note || '').includes('হাতে যোগ')
      if (manualOrder) return
      if (soundOn) { try { if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]); const title = '🔔 নতুন DUARE অর্ডার #' + (payload.new.order_no || ''); const body = (payload.new.name || '') + ' · ' + (payload.new.phone || ''); if ('Notification' in window && Notification.permission === 'granted') { if (navigator.serviceWorker && navigator.serviceWorker.ready) { navigator.serviceWorker.ready.then((r) => r.showNotification(title, { body, tag: 'duare-order-' + payload.new.id })).catch(() => { try { new Notification(title, { body }) } catch {} }) } else { try { new Notification(title, { body }) } catch {} } } const ctx = new (window.AudioContext || window.webkitAudioContext)(); [0, 0.45, 0.9].forEach((delay) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; o.start(ctx.currentTime + delay); o.stop(ctx.currentTime + delay + 0.35) }) } catch {} }
      setMsg({ type: 'ok', text: '🔔 নতুন অর্ডার এসেছে: #' + (payload.new.order_no || '') })
    }).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shop_orders' }, (payload) => {
      // অন্য ফোন বা টাইমার থেকে status বদলালে সময়ও সাথে সাথে দেখাবে
      setOrders((prev) => prev.map((x) => x.id === payload.new.id ? { ...x, ...payload.new } : x))
    }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [adminState, soundOn])

  const login = async (e) => {
    e.preventDefault(); setLoginError(''); setLoggingIn(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setLoginError('লগইন হয়নি: ' + (error.message === 'Invalid login credentials' ? 'ইমেইল বা পাসওয়ার্ড ভুল।' : error.message))
      else setPassword('')
    } catch (error) {
      setLoginError('লগইন করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন। ' + (error?.message || ''))
    } finally { setLoggingIn(false) }
  }
  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut()
      if (error) setMsg({ type: 'err', text: 'লগআউট হয়নি: ' + error.message })
      else { setSession(null); adminOkUserRef.current = ''; setAdminState('login') }
    } catch (error) { setMsg({ type: 'err', text: 'লগআউট হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।' }) }
  }
  // ধাপ ০: gate-এর পর্দা থেকে 2-step কোড যাচাই
  const verifyAdminMfa = async (e) => {
    e.preventDefault(); setMfaError('')
    const cleanCode = mfaCode.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '')
    if (cleanCode.length !== 6) { setMfaError('৬ সংখ্যার কোড বসান। মাঝে গ্যাপ থাকলেও চলবে।'); return }
    setMfaBusy(true)
    try {
      const { data: ch, error: e1 } = await supabase.auth.mfa.challenge({ factorId: mfaFactorId })
      if (e1) throw e1
      const { error: e2 } = await supabase.auth.mfa.verify({ factorId: mfaFactorId, challengeId: ch.id, code: cleanCode })
      if (e2) throw e2
      setMfaCode('')
      const { data, error } = await supabase.rpc('is_admin')
      if (!error && data === true) {
        adminOkUserRef.current = session?.user?.id || ''
        setAdminState('ok')
      } else setAdminState('denied')
    } catch (err) {
      setMfaError('কোড মেলেনি। Authenticator-এর DUARE Admin কোডটা দিন। ফোনের সময় Automatic আছে কি না দেখুন।')
    } finally { setMfaBusy(false) }
  }
  // প্রতিটা বাটন নিজের আলাদা পেজ খুলবে: orders / customers / hisab / security
  const openReport = (page = 'orders') => goTo('report', page)

  const openProductEditor = (product) => {
    const rawUnit = String(product.unit || '১ কেজি')
    const inferredSellMode = product.sell_mode === 'kg' || product.sell_mode === 'unit'
      ? product.sell_mode
      : (/কেজি|kg/i.test(rawUnit) ? 'kg' : 'unit')
    const parsedUnit = parseCustomUnit(rawUnit)
    const unitChoice = UNIT_OPTIONS.includes(rawUnit) ? rawUnit : 'অন্য (নিজে লিখুন)'
    if (routeRef.current.tab !== 'products') goTo('products')
    setEditing(product)
    setImageFile(null)
    setMsg(null)
    setForm({
      ...EMPTY_PRODUCT_FORM,
      name: String(product.name || ''),
      search_keywords: String(product.search_keywords || ''),
      brand: String(product.brand || ''),
      category: String(product.category || categories[0]?.label || ''),
      unit: rawUnit,
      sell_mode: inferredSellMode,
      unit_choice: inferredSellMode === 'kg' ? '১ কেজি' : unitChoice,
      custom_amount: parsedUnit.amount,
      custom_unit: parsedUnit.unit,
      price: product.price != null ? String(product.price) : '',
      price_mode: product.price_mode === 'sack' && Number(product.sack_kg) > 0 && Number(product.sack_price) > 0 ? 'sack' : 'kg',
      sack_kg: product.sack_kg != null ? String(product.sack_kg) : '',
      sack_price: product.sack_price != null ? String(product.sack_price) : '',
      description: String(product.description || ''),
      icon: product.icon || 'rice',
      color: product.color || '#e8eff6',
      image_url: product.image_url || '',
    })
    // State update-এর পর form-এর শুরুতে নিয়ে যাই; sheet UI থাকলেও visible থাকে।
    window.setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      const heading = document.querySelector('.da-product-editor h3, .da-product-form h3')
      heading?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
      heading?.focus?.({ preventScroll: true })
    }, 80)
  }

  const saveProduct = async () => {
    if (saving || imageBusy) return
    if (!form.name.trim()) { setMsg({ type: 'err', text: 'পণ্যের নাম লিখুন' }); return }
    const isKg = form.sell_mode === 'kg'
    const isSackPrice = isKg && form.price_mode === 'sack'
    let priceValue = null
    if (isSackPrice) {
      const hasSackKg = String(form.sack_kg).trim() !== ''
      const hasSackPrice = String(form.sack_price).trim() !== ''
      if (hasSackKg || hasSackPrice) {
        priceValue = sackPerKg(form.sack_kg, form.sack_price)
        if (priceValue == null) { setMsg({ type: 'err', text: 'বস্তা কত কেজি আর বস্তার দাম, দুটোই ঠিকমতো লিখুন। যেমন: ২৫ কেজি, ১৮০০ টাকা' }); return }
      }
    } else if (String(form.price).trim() !== '') {
      priceValue = parseNumber(form.price)
      if (!(priceValue >= 0)) { setMsg({ type: 'err', text: 'দামটা ঠিকমতো লিখুন, যেমন ১২০' }); return }
    }
    if (form.sell_mode !== 'kg' && form.unit_choice === 'অন্য (নিজে লিখুন)' && !(Number(toEnDigits(form.custom_amount)) > 0)) {
      setMsg({ type: 'err', text: 'নিজে লেখা পরিমাণটা ঠিকমতো লিখুন, যেমন ৮০০' }); return
    }

    setSaving(true); setMsg(null)
    let uploadedImageUrl = ''
    let saveCommitted = false
    const previousImageUrl = editing?.image_url || ''
    try {
      let image_url = form.image_url || ''
      if (imageFile) {
        setImageBusy(true)
        uploadedImageUrl = await uploadProductImage(imageFile, editing?.id || form.name)
        image_url = uploadedImageUrl
        setImageBusy(false)
      }
      const payload = {
        name: form.name.trim(),
        // ফাঁকা করলে পুরোনো keyword-ও মুছে যাবে; edit-এ silently ধরে রাখা হবে না।
        search_keywords: String(form.search_keywords || '').trim() || null,
        brand: form.brand.trim() || null,
        category: form.category || categories[0]?.label || 'চাল',
        unit: form.sell_mode === 'kg' ? '১ কেজি' : form.unit_choice === 'অন্য (নিজে লিখুন)' ? `${toBnDigits(Number(toEnDigits(form.custom_amount)))} ${form.custom_unit}` : form.unit_choice,
        sell_mode: form.sell_mode === 'kg' ? 'kg' : 'unit',
        price: priceValue,
        description: form.description || null,
        image_url: image_url || null,
        icon: form.icon,
        color: form.color,
        // Edit করার সময় active/inactive status অপরিবর্তিত থাকবে।
        active: editing ? editing.active !== false : true,
        sort: editing ? editing.sort : (products.length + 1),
      }
      const sackFields = isKg
        ? { price_mode: isSackPrice ? 'sack' : 'kg', sack_kg: isSackPrice && priceValue != null ? parseNumber(form.sack_kg) : null, sack_price: isSackPrice && priceValue != null ? parseNumber(form.sack_price) : null }
        : { price_mode: null, sack_kg: null, sack_price: null }
      const writeProduct = async (extraFields, omittedFields = []) => {
        const row = { ...payload, ...extraFields }
        omittedFields.forEach((field) => { delete row[field] })
        if (editing) {
          return supabase.from('products').update(row).eq('id', editing.id).select('id').maybeSingle()
        }
        const baseId = form.name.trim().toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, '-').replace(/^-|-$/g, '') || 'product'
        const id = products.some((product) => String(product.id) === baseId) ? `${baseId}-${Date.now()}` : baseId
        return supabase.from('products').insert({ id, ...row }).select('id').maybeSingle()
      }
      const optionalProductColumns = new Set(['search_keywords', 'sell_mode', 'price_mode', 'sack_kg', 'sack_price'])
      const omittedFields = []
      let result = await writeProduct(sackFields, omittedFields)
      let sackInfoSaved = true
      // পুরোনো Supabase schema-তে নতুন optional column না থাকলে শুধু সেই field বাদ দিয়ে retry।
      // নাম/দাম/ক্যাটাগরি/ছবি-সহ মূল edit কোনো optional column-এর জন্য আটকে থাকবে না।
      while (result.error) {
        const message = String(result.error.message || '')
        const missing = message.match(/Could not find the '([^']+)' column/i)?.[1]
          || message.match(/column [\w."]*?([a-z_][a-z0-9_]*)[\"]?(?: of relation \"[^\"]+\")? does not exist/i)?.[1]
        if (!missing || !optionalProductColumns.has(missing) || omittedFields.includes(missing)) break
        omittedFields.push(missing)
        if (['price_mode', 'sack_kg', 'sack_price'].includes(missing)) sackInfoSaved = false
        result = await writeProduct(sackFields, omittedFields)
      }
      if (result.error) throw result.error
      if (!result.data?.id) throw new Error('কোনো পণ্য row update/insert হয়নি। Admin-এর database permission (RLS) পরীক্ষা করুন।')

      // এই পয়েন্টের পর database save নিশ্চিতভাবে committed। Storage cleanup ব্যর্থ হলেও save বাতিল দেখাব না।
      saveCommitted = true
      let cleanupWarning = ''
      if (previousImageUrl && previousImageUrl !== image_url) {
        try { await deleteProductImage(previousImageUrl) }
        catch (cleanupError) { cleanupWarning = ' নতুন ছবি/তথ্য সেভ হয়েছে, তবে পুরোনো ছবি Storage থেকে মুছতে পারেনি।' }
      }
      const compatibilityWarning = omittedFields.length
        ? ' কিছু অতিরিক্ত ফিল্ড database-এ নেই (' + omittedFields.join(', ') + '); নিচের SQL migration চালালে সেগুলোও সেভ হবে।'
        : ''
      const sackWarning = !sackInfoSaved && isSackPrice ? ' বস্তার হিসাব database schema না থাকায় সংরক্ষণ হয়নি।' : ''
      setMsg({ type: 'ok', text: (editing ? 'পণ্য বদলে গেছে।' : 'পণ্য যোগ হয়েছে।') + compatibilityWarning + sackWarning + cleanupWarning })
      setEditing(null); setForm({ ...EMPTY_PRODUCT_FORM }); setImageFile(null)
      await loadAll(); onSaved?.()
    } catch (e) {
      setImageBusy(false)
      // Database save না হলে নতুন আপলোড করা image orphan হয়ে থাকবে না।
      if (uploadedImageUrl && !saveCommitted) {
        try { await deleteProductImage(uploadedImageUrl) } catch {}
      }
      setMsg({ type: saveCommitted ? 'ok' : 'err', text: (saveCommitted ? 'পণ্য সেভ হয়েছে, তবে পরের কাজটি সম্পূর্ণ হয়নি: ' : 'সেভ হয়নি: ') + (e?.message || e) })
    } finally {
      setSaving(false); setImageBusy(false)
    }
  }
  const deleteProduct = async (p) => {
    if (!window.confirm('ডিলিট করবেন? ' + p.name)) return
    const { data, error } = await supabase.from('products').delete().eq('id', p.id).select('id').maybeSingle()
    if (error) { setMsg({ type: 'err', text: 'ডিলিট হয়নি: ' + error.message }); return }
    if (!data?.id) { setMsg({ type: 'err', text: 'পণ্য ডিলিট হয়নি। Admin permission পরীক্ষা করুন।' }); return }
    let warning = ''
    if (p.image_url) { try { await deleteProductImage(p.image_url) } catch (e) { warning = ' তবে ছবিটি storage থেকে মুছতে পারেনি: ' + (e?.message || e) } }
    setMsg({ type: 'ok', text: 'পণ্য ডিলিট হয়েছে' + warning }); await loadAll(); onSaved?.()
  }
  const saveSettings = async () => {
    if (!settingsForm.whatsapp.trim() || !settingsForm.phone.trim()) { setMsg({ type: 'err', text: 'WhatsApp ও ফোন নম্বর দিন' }); return }
    if (!settingsForm.logoText.trim()) { setMsg({ type: 'err', text: 'লোগোর লেখা দিন' }); return }
    setSaving(true)
    const { error } = await supabase.from('app_settings').upsert({ key: 'settings', value: settingsForm }, { onConflict: 'key' })
    setSaving(false)
    if (error) setMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
    else { setMsg({ type: 'ok', text: 'পেজের ডিজাইন সেভ হয়েছে' }); onSaved?.() }
  }
  const pickNewCatIcon = (file) => {
    if (newCatIconPreview) URL.revokeObjectURL(newCatIconPreview)
    setNewCatIconFile(file)
    setNewCatIconPreview(file ? URL.createObjectURL(file) : '')
  }
  // image_url কলাম না থাকলে (SQL চালানো হয়নি) আপলোডের আগেই ধরা পড়বে, ভাঙবে না
  const CAT_ICON_SQL_MSG = 'আগে Supabase SQL Editor-এ categories টেবিলে image_url কলাম যোগ করার SQL চালান, তারপর আবার চেষ্টা করুন।'
  const isCatIconColumnMissing = (e) => !!(e && (e.catIconColumnMissing || (/image_url/.test(e.message || '') && /column|schema/i.test(e.message || ''))))
  const ensureCatIconColumn = async () => {
    const { error } = await supabase.from('categories').select('image_url').limit(1)
    if (!error) return
    if (/image_url/.test(error.message || '')) { const e = new Error(error.message); e.catIconColumnMissing = true; throw e }
    throw error
  }
  const changeCategoryIcon = async (c, file) => {
    if (!file) return
    setCatIconBusy(c.id); setMsg(null)
    let uploadedUrl = ''
    let saveCommitted = false
    try {
      await ensureCatIconColumn()
      uploadedUrl = await uploadCategoryIcon(file, c.id)
      const { data, error } = await supabase.from('categories').update({ image_url: uploadedUrl }).eq('id', c.id).select('id')
      if (error) throw error
      if (!data || !data.length) throw new Error('ক্যাটাগরিটা বদলানো যায়নি, অনুমতি আছে কিনা দেখুন')
      saveCommitted = true
      let warning = ''
      if (c.image_url && c.image_url !== uploadedUrl) {
        try { await deleteCategoryIcon(c.image_url) } catch (cleanupError) { warning = ' পুরোনো আইকনটি storage থেকে মুছতে পারেনি; নতুন আইকন ঠিক আছে।' }
      }
      setMsg({ type: 'ok', text: 'ক্যাটাগরির আইকন সেভ হয়েছে' + warning })
      await loadAll(); onSaved?.()
    } catch (e) {
      if (uploadedUrl && !saveCommitted) { try { await deleteCategoryIcon(uploadedUrl) } catch {} }
      setMsg({ type: saveCommitted ? 'ok' : 'err', text: (saveCommitted ? 'আইকন সেভ হয়েছে, তবে পরের কাজটি সম্পূর্ণ হয়নি: ' : isCatIconColumnMissing(e) ? `আইকন সেভ হয়নি। ${CAT_ICON_SQL_MSG}` : 'আইকন সেভ হয়নি: ') + (e?.message || e) })
    }
    setCatIconBusy('')
  }
  const removeCategoryIcon = async (c) => {
    setCatIconBusy(c.id); setMsg(null)
    const { data, error } = await supabase.from('categories').update({ image_url: null }).eq('id', c.id).select('id')
    if (error) setMsg({ type: 'err', text: 'আইকন মোছা যায়নি: ' + error.message })
    else if (!data || !data.length) setMsg({ type: 'err', text: 'আইকন মোছা যায়নি, অনুমতি আছে কিনা দেখুন' })
    else {
      let warning = ''
      if (c.image_url) { try { await deleteCategoryIcon(c.image_url) } catch (e) { warning = ' Storage-এ পুরোনো ফাইল রয়ে গেছে: ' + (e?.message || e) } }
      setMsg({ type: 'ok', text: 'আইকন মুছে গেছে, এখন ইমোজি দেখাবে' + warning })
      await loadAll(); onSaved?.()
    }
    setCatIconBusy('')
  }
  const addCategory = async () => {
    if (!newCat.label.trim()) { setMsg({ type: 'err', text: 'ক্যাটাগরির নাম লিখুন' }); return }
    if (categories.some((c) => c.label === newCat.label.trim())) { setMsg({ type: 'err', text: 'এই ক্যাটাগরি আগেই আছে' }); return }
    setCatIconBusy('new'); setMsg(null)
    const id = crypto.randomUUID()
    let uploadedUrl = ''
    try {
      const payload = { id, label: newCat.label.trim(), short: newCat.short.trim() || newCat.label.trim(), bg: newCat.bg, sort: categories.length + 1 }
      if (newCatIconFile) {
        await ensureCatIconColumn()
        uploadedUrl = await uploadCategoryIcon(newCatIconFile, id)
        payload.image_url = uploadedUrl
      }
      const { error } = await supabase.from('categories').insert(payload)
      if (error) throw error
      setMsg({ type: 'ok', text: 'ক্যাটাগরি যোগ হয়েছে' })
      setNewCat({ label: '', short: '', bg: '#e8eff6' }); pickNewCatIcon(null)
      await loadAll(); onSaved?.()
    } catch (e) {
      if (uploadedUrl) { try { await deleteCategoryIcon(uploadedUrl) } catch {} }
      setMsg({ type: 'err', text: isCatIconColumnMissing(e) ? `ক্যাটাগরি যোগ হয়নি। আইকনসহ যোগ করতে ${CAT_ICON_SQL_MSG} আইকন ছাড়া যোগ করতে চাইলে আইকন মুছে আবার চেষ্টা করুন।` : 'ক্যাটাগরি যোগ হয়নি: ' + e.message })
    }
    setCatIconBusy('')
  }
  const deleteCategory = async (c) => {
    if (products.some((p) => p.category === c.label)) { setMsg({ type: 'err', text: 'এই ক্যাটাগরিতে পণ্য আছে — আগে পণ্যগুলো সরান বা অন্য ক্যাটাগরিতে নিন।' }); return }
    if (!window.confirm('ডিলিট করবেন? ' + c.label)) return
    const { data, error } = await supabase.from('categories').delete().eq('id', c.id).select('id').maybeSingle()
    if (error) setMsg({ type: 'err', text: 'ডিলিট হয়নি: ' + error.message })
    else if (!data?.id) setMsg({ type: 'err', text: 'ক্যাটাগরি ডিলিট হয়নি। Admin permission পরীক্ষা করুন।' })
    else {
      let warning = ''
      if (c.image_url) { try { await deleteCategoryIcon(c.image_url) } catch (e) { warning = ' আইকনের পুরোনো ফাইল storage-এ রয়ে গেছে।' } }
      setMsg({ type: 'ok', text: 'ক্যাটাগরি ডিলিট হয়েছে' + warning }); loadAll(); onSaved?.()
    }
  }
  const changePassword = async () => {
    if (newPass.length < 6) { setMsg({ type: 'err', text: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' }); return }
    if (newPass !== newPass2) { setMsg({ type: 'err', text: 'দুইবার একই পাসওয়ার্ড দিন' }); return }
    const { error } = await supabase.auth.updateUser({ password: newPass })
    if (error) setMsg({ type: 'err', text: 'পাসওয়ার্ড বদলানো যায়নি: ' + error.message })
    else { setMsg({ type: 'ok', text: 'পাসওয়ার্ড বদলে গেছে!' }); setNewPass(''); setNewPass2('') }
  }
  const setOrderStatus = async (o, status) => {
    if (orderActionBusy[o.id]) return
    setOrderActionBusy((prev) => ({ ...prev, [o.id]: true }))
    const stamp = new Date().toISOString()
    const patch = { status, status_updated_at: stamp }
    if (status === 'cancelled') patch.cancelled_at = stamp
    try {
      let result = await supabase.from('shop_orders').update(patch).eq('id', o.id).select('*').maybeSingle()
      // Older schemas may not have status_updated_at yet; keep confirmation usable.
      if (result.error && /status_updated_at.*(column|schema)|column.*status_updated_at/i.test(result.error.message || '')) {
        result = await supabase.from('shop_orders').update({ status }).eq('id', o.id).select('*').maybeSingle()
      }
      if (result.error) setMsg({ type: 'err', text: 'স্ট্যাটাস বদলানো যায়নি: ' + result.error.message })
      else if (!result.data?.id) setMsg({ type: 'err', text: 'অর্ডারটি update হয়নি। Admin database permission পরীক্ষা করুন।' })
      else {
        setOrders((prev) => prev.map((x) => x.id === o.id ? { ...x, ...result.data } : x))
        setOrderMgmtOpen((prev) => { if (!(o.id in prev)) return prev; const next = { ...prev }; delete next[o.id]; return next })
        setMsg({ type: 'ok', text: status === 'cancelled' ? 'অর্ডার বাতিল হয়েছে' : 'অর্ডার কনফার্ম হয়েছে ✅' })
      }
    } catch (error) {
      setMsg({ type: 'err', text: 'স্ট্যাটাস বদলানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।' })
    } finally {
      setOrderActionBusy((prev) => ({ ...prev, [o.id]: false }))
    }
  }
  const notifyCustomer = (o) => {
    const phone = cleanPhone(o.phone)
    const wa = phone.startsWith('+880') ? phone.slice(1) : phone.startsWith('880') ? phone : phone.startsWith('0') ? '880' + phone.slice(1) : phone
    const text = `আসসালামু আলাইকুম, DUARE থেকে বলছি। আপনার অর্ডার #${o.order_no} (${STATUS[o.status] || o.status}) — ${o.items?.map((i) => i.name + ' × ' + toBnDigits(i.qty)).join(', ') || ''}। আমরা শীঘ্রই যোগাযোগ করছি।`
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`, '_blank')
  }

  if (adminState === 'checking') {
    return <div className="admin"><h1>DUARE — অ্যাডমিন</h1><p className="note">যাচাই হচ্ছে…</p></div>
  }

  if (adminState === 'mfa') {
    return <div className="admin"><h1>DUARE — 2-step যাচাই</h1><p className="note">Authenticator অ্যাপের DUARE Admin-এর ৬ সংখ্যার কোড বসান।</p>
      <form onSubmit={verifyAdminMfa}><div className="field"><label>কোড</label><input inputMode="numeric" autoComplete="one-time-code" required value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} placeholder="৬ সংখ্যার কোড" /></div>
      {mfaError && <div className="msg err">{mfaError}</div>}
      <button className="btn btn-navy btn-block" style={{ marginTop: 14 }} disabled={mfaBusy}>{mfaBusy ? 'যাচাই হচ্ছে...' : 'যাচাই করুন'}</button></form>
      <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={logout}>লগআউট</button></div>
  }

  if (adminState === 'denied') {
    return <div className="admin"><h1>DUARE — অ্যাডমিন</h1><p className="note">এই account দিয়ে admin panel খুলবে না। Admin-এর ইমেইল দিয়ে লগইন করুন।</p>
      <button className="btn btn-navy btn-block" style={{ marginTop: 14 }} onClick={logout}>লগআউট করে আবার লগইন</button>
      <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onClose}>← হোমে ফিরুন</button></div>
  }

  if (adminState !== 'ok' || !session) {
    return <div className="admin"><h1>DUARE — অ্যাডমিন লগইন</h1><p className="note">ইমেইল + পাসওয়ার্ড দিয়ে লগইন করুন। সাইন-আপ বন্ধ আছে।</p>
      <form onSubmit={login}><div className="field"><label>ইমেইল</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@example.com" /></div>
      <div className="field"><label>পাসওয়ার্ড</label><input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="পাসওয়ার্ড" /></div>
      {loginError && <div className="msg err">{loginError}</div>}
      <button className="btn btn-navy btn-block" style={{ marginTop: 14 }} disabled={loggingIn}>{loggingIn ? 'লগইন হচ্ছে...' : 'লগইন'}</button></form>
      <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onClose}>← হোমে ফিরুন</button></div>
  }

  // অর্ডার পরিচালনা: ডেলিভারি বাকি থাকলে খোলা থাকবে,
  // ডেলিভার্ড/বাতিল হলে বন্ধ থাকবে। নিজে খুললে/বন্ধ করলে সেটাই থাকবে।
  const isOrderMgmtOpen = (o) => orderMgmtOpen[o.id] ?? !['delivered', 'cancelled'].includes(o.status || 'new')
  const toggleOrderMgmt = (o) => setOrderMgmtOpen((prev) => ({ ...prev, [o.id]: !isOrderMgmtOpen(o) }))
  const filteredOrders = orderFilter === 'all' ? orders : orders.filter((o) => o.status === orderFilter)
  const visibleOrders = filteredOrders.slice(0, visibleOrderCount)
  const filteredProducts = products.filter((p) => {
    const q = (search || '').trim()
    const matchQ = !q || String(p.name || '').includes(q) || String(p.brand || '').includes(q) || String(p.search_keywords || '').includes(q)
    const matchC = catFilter === 'all' || p.category === catFilter
    return matchQ && matchC
  })

  const bakeryOfItem = (i) => {
    const shopId = products.find((p) => String(p.id) === String(i.id))?.shop_id
    return shopId ? (bakeryShops.find((s) => s.id === shopId)?.name || '') : ''
  }

  return <div className="admin">
    <div className="da-react-chrome">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h1>DUARE — অ্যাডমিন</h1><button className="btn btn-ghost" onClick={onClose}>হোম</button></div>
      <p className="note">লগইন: {session.user.email} · <button onClick={logout} style={{ border: 0, background: 'transparent', color: '#1D5FA8', fontWeight: 800 }}>লগআউট</button></p>
    </div>
    <div className="tabs da-react-tabs">
      <button className={`tab ${tab === 'orders' ? 'active' : ''}`} onClick={() => goTo('orders')}>অর্ডার ({toBnDigits(orders.filter((o) => o.status === 'new').length)} নতুন)</button>
      <button className={`tab ${tab === 'products' ? 'active' : ''}`} onClick={() => goTo('products')}>পণ্য</button>
      <button className={`tab ${tab === 'settings' ? 'active' : ''}`} onClick={() => goTo('settings')}>ক্যাটাগরি</button>
      <button className={`tab ${tab === 'home' ? 'active' : ''}`} onClick={() => goTo('home')}>হোম সাজানো</button>
      <button className={`tab ${['more', 'report', 'password', 'design', 'follow', 'cashflow', 'bakery', 'block', 'subs'].includes(tab) ? 'active' : ''}`} onClick={() => goTo('more')}>আরও</button>
    </div>
    {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
    {loadError && <div className="msg err">ডাটা লোডে সমস্যা: {loadError} <button type="button" className="btn btn-ghost" onClick={loadAll}>আবার চেষ্টা</button></div>}
    {loadingData && <p className="note" aria-live="polite">ডাটা আপডেট হচ্ছে…</p>}

    {tab === 'home' && <>
      <div className="da-section-heading"><div><h2>হোম পেজ সাজানো</h2><p>কাস্টমার অ্যাপে কোন অংশ ও কীভাবে দেখাবে, এখান থেকে নিয়ন্ত্রণ করুন।</p></div></div>
      <p className="da-page-hint">এখানে বদলালে অ্যাপে নিজে নিজে দেখা যাবে। অ্যাপ আপডেট লাগবে না।</p>
      <BannerAdmin />
      <AdminHomeLayout />
      <VendorCardAdmin />
      <div className="da-block">
        <h3 className="da-block-title">হোম সেকশন</h3>
        <p className="da-page-hint" style={{ marginBottom: 10 }}>হোম পেজের বিশেষ সেকশন ও বক্স সাজানো।</p>
        <AdminSections products={products} />
      </div>
      <div className="da-block da-custom-box-block">
        <h3 className="da-block-title">হোমের বড় বক্স</h3>
        <p className="da-page-hint">আগের পণ্য অথবা নিজের ছবি ও তথ্য দিয়ে বড় বক্স যোগ করুন।</p>
        <AdminCustomBoxes />
      </div>
    </>}

    {tab === 'more' && <>
      <div className="da-more-hero">
        <div className="da-more-hero-icon">☰</div>
        <div><h2>আরও</h2><p>দোকান পরিচালনার বাকি সব টুল এক জায়গায়। প্রয়োজনীয় বিভাগ বেছে নিন।</p></div>
      </div>
      <section className="da-more-section" aria-labelledby="da-more-business">
        <div className="da-more-section-head"><span>১</span><div><h3 id="da-more-business">ব্যবসার হিসাব ও কাস্টমার</h3><p>রিপোর্ট, অর্ডার ও ক্রেতার তথ্য</p></div></div>
        <div className="da-more-grid">
          <button type="button" className="da-more-tile" onClick={() => openReport('orders')}>
            <span className="da-more-tile-icon">🧾</span><span className="da-more-tile-copy"><strong>রিপোর্ট</strong><small>অর্ডার খোঁজা, Excel ও PDF</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => openReport('customers')}>
            <span className="da-more-tile-icon">👥</span><span className="da-more-tile-copy"><strong>কাস্টমার</strong><small>ক্রেতা, ফোন ও কেনাকাটা</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => openReport('hisab')}>
            <span className="da-more-tile-icon">📊</span><span className="da-more-tile-copy"><strong>বিক্রি ও লাভ</strong><small>দিন/মাস ও পণ্যের হিসাব</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => goTo('cashflow')}>
            <span className="da-more-tile-icon">🧮</span><span className="da-more-tile-copy"><strong>হিসাব খাতা</strong><small>দোকান, কেনা ও বাকি</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => goTo('subs')}>
            <span className="da-more-tile-icon">⭐</span><span className="da-more-tile-copy"><strong>Subscription</strong><small>নম্বর বা Google বেছে চালু করুন</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => goTo('follow')}>
            <span className="da-more-tile-icon">📞</span><span className="da-more-tile-copy"><strong>আজকের খোঁজ নেওয়া</strong><small data-da-follow-count>Delivered order-এর খোঁজ নিন</small></span><span className="da-more-arrow">›</span>
          </button>
        </div>
      </section>
      <section className="da-more-section" aria-labelledby="da-more-security">
        <div className="da-more-section-head"><span>২</span><div><h3 id="da-more-security">নিরাপত্তা ও ব্যাকআপ</h3><p>অ্যাকাউন্ট সুরক্ষা এবং ডেটা সংরক্ষণ</p></div></div>
        <div className="da-more-grid">
          <button type="button" className="da-more-tile" onClick={() => goTo('block')}>
            <span className="da-more-tile-icon">⛔</span><span className="da-more-tile-copy"><strong>ফেক অর্ডার ও ব্লক</strong><small>নম্বর ব্লক ও রেকর্ড</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => openReport('security')}>
            <span className="da-more-tile-icon">🛡️</span><span className="da-more-tile-copy"><strong>2-step ও ব্যাকআপ</strong><small>Authenticator ও backup download</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => goTo('password')}>
            <span className="da-more-tile-icon">🔐</span><span className="da-more-tile-copy"><strong>পাসওয়ার্ড</strong><small>Admin password পরিবর্তন</small></span><span className="da-more-arrow">›</span>
          </button>
        </div>
      </section>
      <section className="da-more-section" aria-labelledby="da-more-store">
        <div className="da-more-section-head"><span>৩</span><div><h3 id="da-more-store">দোকানের ডিজাইন ও অ্যাকাউন্ট</h3><p>কাস্টমার অ্যাপে কীভাবে দোকান দেখাবে</p></div></div>
        <div className="da-more-grid">
          <button type="button" className="da-more-tile" onClick={() => goTo('bakery')}>
            <span className="da-more-tile-icon">🍰</span><span className="da-more-tile-copy"><strong>বেকারি ও মিষ্টি</strong><small>দোকান, সাজানো ও হাইলাইট</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile" onClick={() => goTo('design')}>
            <span className="da-more-tile-icon">🎨</span><span className="da-more-tile-copy"><strong>পেজ ডিজাইন</strong><small>হিরো, যোগাযোগ ও দৃশ্যমান অংশ</small></span><span className="da-more-arrow">›</span>
          </button>
          <button type="button" className="da-more-tile da-more-logout" onClick={logout}>
            <span className="da-more-tile-icon">↪</span><span className="da-more-tile-copy"><strong>লগআউট</strong><small>{session.user.email}</small></span><span className="da-more-arrow">›</span>
          </button>
        </div>
      </section>
    </>}
    {tab === 'bakery' && <><button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button><BakeryAdmin onSaved={() => { loadAll(); onSaved?.() }} /></>}
    {tab === 'block' && <><button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button><div className="da-section-heading"><div><h2>ফেক অর্ডার ও ব্লক</h2><p>ব্লক করা নম্বর থেকে সাইটে অর্ডার করা যাবে না।</p></div></div><BlockPanel store={blockList} /></>}
    {tab === 'subs' && <><button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button><div className="da-section-heading"><div><h2>Subscription</h2><p>যাকে দেবেন শুধু সে-ই পাবে।</p></div></div><SubscriptionAdmin /></>}
    {tab === 'design' && <>
      <button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button>
      <div className="da-section-heading"><div><h2>কাস্টমার পেজ ডিজাইন</h2><p>কাস্টমার অ্যাপের হিরো, যোগাযোগ ও দৃশ্যমান অংশ নিয়ন্ত্রণ করুন।</p></div></div>
      <div className="admin-card da-page-design">
        <div className="field"><label>হিরো শিরোনাম</label><textarea value={settingsForm.heroTitle || ''} onChange={(e) => setSettingsForm({ ...settingsForm, heroTitle: e.target.value })} /></div>
        <div className="field"><label>হিরো নিচের লেখা</label><input value={settingsForm.heroSubtitle || ''} onChange={(e) => setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })} placeholder="যেমন: ঘরে কিছু শেষ? এক ফোনেই পৌঁছে যাবে" /></div>
        <div className="row"><div className="field"><label>WhatsApp নম্বর</label><input value={settingsForm.whatsapp || ''} onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })} /></div><div className="field"><label>ফোন নম্বর</label><input value={settingsForm.phone || ''} onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })} /></div></div>
        <div className="row"><div className="field"><label>লোগোর লেখা</label><input value={settingsForm.logoText || ''} onChange={(e) => setSettingsForm({ ...settingsForm, logoText: e.target.value })} /></div><div className="field"><label>নিচের লেখা (ফুটার)</label><input value={settingsForm.footerText || ''} onChange={(e) => setSettingsForm({ ...settingsForm, footerText: e.target.value })} /></div></div>
        <div className="field"><label>ডেলিভারি চার্জ লেখা</label><input value={settingsForm.delivery || ''} onChange={(e) => setSettingsForm({ ...settingsForm, delivery: e.target.value })} /></div>
        <h3 style={{ marginTop: 14 }}>কোন অংশ দেখাবে</h3>
        {[['showHero', 'উপরের অংশ (হিরো)'], ['showCategories', 'ক্যাটাগরি'], ['showPopular', 'জনপ্রিয় পণ্য'], ['showSearch', 'খোঁজার বাক্স'], ['showDelivery', 'ডেলিভারি চার্জ'], ['showFooter', 'নিচের অংশ (ফুটার)'], ['detailPage', 'পণ্যে ক্লিক করলে আলাদা বিবরণ পাতা খুলুক'], ['quickAdd', 'কার্ডেই সরাসরি + / − বোতাম থাকুক']].map(([k, label]) => <label className="toggle" key={k}><span>{label}</span><input type="checkbox" checked={!!settingsForm[k]} onChange={(e) => setSettingsForm({ ...settingsForm, [k]: e.target.checked })} /></label>)}
        <button className="btn btn-navy" style={{ marginTop: 12 }} disabled={saving} onClick={saveSettings}>{saving ? 'সেভ হচ্ছে...' : 'সেটিংস সেভ করুন'}</button>
      </div>
    </>}

    {tab === 'report' && <><button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button><ReportPanel initialTab={reportStart.tab} initialSection={reportStart.section} onPageChange={(page) => goTo('report', page)} /></>}

    {tab === 'cashflow' && <><button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button><CashflowPanel products={products} orders={orders} /></>}

    {tab === 'follow' && <>
      <button type="button" className="btn btn-ghost da-back-btn" onClick={goBackToMore}>← আরও</button>
      <div className="da-section-heading"><div><h2>আজকের খোঁজ নেওয়া</h2><p>Delivered order-এর গ্রাহককে WhatsApp, SMS বা Call করে খোঁজ নিন।</p></div></div>
      <div data-da-follow-slot></div>
    </>}
      
      {tab === 'products' && <>
      <div className="da-section-heading"><div><h2>পণ্য ব্যবস্থাপনা</h2><p>পণ্য যোগ, দাম, ছবি ও অবস্থান নিয়ন্ত্রণ করুন।</p></div><span className="da-section-count">{toBnDigits(products.length)}টি</span></div>
      <div className="da-search-wrap"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="পণ্য খুঁজুন..." /></div>
      <div className="da-chip-row">
        <button type="button" className={`da-chip ${catFilter === 'all' ? 'on' : ''}`} onClick={() => setCatFilter('all')}>সব</button>
        {categories.map((c) => (
          <button type="button" key={c.id} className={`da-chip ${catFilter === c.label ? 'on' : ''}`} onClick={() => setCatFilter(c.label)}>{c.short || c.label}</button>
        ))}
      </div>
      <div className="da-list-head"><span>মোট পণ্য {toBnDigits(filteredProducts.length)}</span></div>
      <div className={`admin-card da-product-editor${editing ? ' is-editing' : ''}`}><h3 tabIndex={-1}>{editing ? `পণ্য এডিট · ${editing.name}` : 'পণ্য যোগ করুন'}</h3>
        {editing && <div className="da-editing-notice"><span>✏️ {editing.name} পরিবর্তন করছেন</span><button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setForm({ ...EMPTY_PRODUCT_FORM }); setImageFile(null); setMsg(null) }}>এডিট বন্ধ করুন</button></div>}
        <div className="field"><label>পণ্যের নাম</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="যেমন: মিনিকেট চাল" /></div>
        <div className="field"><label>কীভাবে বিক্রি হবে</label><div className="row"><label className="toggle" style={{ flex: '1 1 130px' }}><span>ইউনিট (প্যাকেট / পিস)</span><input type="radio" name="sell_mode" aria-label="কীভাবে বিক্রি হবে: ইউনিট" checked={form.sell_mode !== 'kg'} onChange={() => setForm({ ...form, sell_mode: 'unit' })} /></label><label className="toggle" style={{ flex: '1 1 130px' }}><span>কেজি দরে</span><input type="radio" name="sell_mode" aria-label="কীভাবে বিক্রি হবে: কেজি দরে" checked={form.sell_mode === 'kg'} onChange={() => setForm({ ...form, sell_mode: 'kg' })} /></label></div></div>
        <div className="row"><div className="field"><label>ব্র্যান্ড (ঐচ্ছিক)</label><input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="যেমন: প্রাণ, রাঁধুনী, তীর" /></div><div className="field"><label>Search keywords (বাংলা / English / Banglish)</label><input value={form.search_keywords || ''} onChange={(e) => setForm({ ...form, search_keywords: e.target.value })} placeholder="যেমন: তেল, tel, oil, soyabin" /><p className="note">ক্রেতা এই শব্দগুলো লিখলেও পণ্যটা পাবে।</p></div>
        {form.sell_mode !== 'kg' && <div className="field"><label>দাম (টাকা, ঐচ্ছিক)</label><input value={form.price} onChange={(e) => setForm({ ...form, price: cleanNumberInput(e.target.value) })} placeholder="যেমন: ১২০" inputMode="decimal" /></div>}</div>
        {form.sell_mode === 'kg' && <div className="field"><label>দাম কীভাবে লিখবে? (ঐচ্ছিক)</label><div className="row"><label className="toggle" style={{ flex: '1 1 130px' }}><span>কেজি প্রতি</span><input type="radio" name="price_mode" data-price-basis="kg" aria-label="দাম লেখার ধরন: কেজি প্রতি" checked={form.price_mode !== 'sack'} onChange={() => { const perKg = sackPerKg(form.sack_kg, form.sack_price); setForm({ ...form, price_mode: 'kg', price: perKg != null ? formatCalcPrice(perKg) : form.price }) }} /></label><label className="toggle" style={{ flex: '1 1 130px' }}><span>বস্তা প্রতি</span><input type="radio" name="price_mode" data-price-basis="sack" aria-label="দাম লেখার ধরন: বস্তা প্রতি" checked={form.price_mode === 'sack'} onChange={() => { const kg = parseNumber(form.sack_kg); const perKg = parseNumber(form.price); const sackPrice = form.sack_price || (kg > 0 && perKg > 0 ? formatCalcPrice(Math.round(kg * perKg * 100) / 100) : ''); setForm({ ...form, price_mode: 'sack', sack_price: sackPrice }) }} /></label></div>
        {form.price_mode === 'sack' ? <><div className="row"><div className="field"><label>বস্তা কত কেজি?</label><input data-price-basis="sack-kg" aria-label="বস্তা কত কেজি" value={form.sack_kg} onChange={(e) => setForm({ ...form, sack_kg: cleanNumberInput(e.target.value) })} placeholder="যেমন: ২৫" inputMode="decimal" /></div><div className="field"><label>বস্তার দাম (টাকা)</label><input data-price-basis="sack-price" aria-label="বস্তার দাম টাকা" value={form.sack_price} onChange={(e) => setForm({ ...form, sack_price: cleanNumberInput(e.target.value) })} placeholder="যেমন: ১৮০০" inputMode="decimal" /></div></div><p className="note">{sackPerKg(form.sack_kg, form.sack_price) != null ? `হিসাব: প্রতি কেজি ${formatCalcPrice(sackPerKg(form.sack_kg, form.sack_price))} টাকা। কাস্টমার সাইটে এই কেজি দরই দেখাবে।` : 'বস্তার কেজি আর দাম লিখলেই প্রতি কেজির হিসাব এখানে দেখাবে।'}</p></> : <div className="field"><label>প্রতি কেজির দাম (টাকা)</label><input value={form.price} onChange={(e) => setForm({ ...form, price: cleanNumberInput(e.target.value) })} placeholder="যেমন: ১২০" inputMode="decimal" /></div>}</div>}
        <div className="row"><div className="field"><label>ক্যাটাগরি</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.label}>{c.label}</option>)}</select></div>
        {form.sell_mode !== 'kg' && <div className="field"><label>ইউনিট</label><select value={form.unit_choice} onChange={(e) => setForm({ ...form, unit_choice: e.target.value, unit: e.target.value })}>{UNIT_OPTIONS.map((u) => <option key={u}>{u}</option>)}</select>{form.unit_choice === 'অন্য (নিজে লিখুন)' && <div className="row"><div className="field"><label>পরিমাণ</label><input value={form.custom_amount} aria-label="নিজে লেখা পরিমাণ" onChange={(e) => setForm({ ...form, custom_amount: e.target.value.replace(/[^0-9০-৯.]/g, '') })} placeholder="যেমন: ৮০০" inputMode="decimal" /></div><div className="field"><label>একক</label><select value={form.custom_unit} aria-label="নিজে লেখা একক" onChange={(e) => setForm({ ...form, custom_unit: e.target.value })}>{CUSTOM_UNITS.map((u) => <option key={u}>{u}</option>)}</select></div></div>}</div>}</div>
        <div className="field"><label>পণ্যের বিবরণ (ঐচ্ছিক)</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="এই পণ্য সম্পর্কে কয়েক লাইন লিখুন" /></div>
        <div className="field"><label>পণ্যের ছবি (ঐচ্ছিক)</label>
          {form.image_url && <div><img src={form.image_url} alt="" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 12 }} /><button type="button" className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => { setForm((prev) => ({ ...prev, image_url: '' })); setImageFile(null) }}>সেভের পর ছবিটি মুছুন</button></div>}
          <input type="file" accept="image/*" style={{ marginTop: 8 }} onChange={(e) => setImageFile(e.target.files?.[0] || null)} />
          <p className="note">ছবি স্বয়ংক্রিয়ভাবে সর্বোচ্চ ৪০০px, WebP ~৭৫% করা হবে।</p>
          {imageFile && <p className="note">বেছে নেওয়া: {imageFile.name} — সেভ করলে আপলোড হবে।</p>}
        </div>
        <div className="row"><button className="btn btn-navy" disabled={saving || imageBusy} onClick={saveProduct}>{saving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</button>{editing && <button className="btn btn-ghost" onClick={() => { setEditing(null); setForm({ ...EMPTY_PRODUCT_FORM }); setImageFile(null) }}>বাতিল</button>}</div>
      </div>
      {filteredProducts.map((p) => {
        const letter = (p.name || 'প').trim().charAt(0)
        const priceLine = p.price_mode === 'sack' && p.sack_kg && p.sack_price
          ? `কেজি দরে · বস্তা ${toBnDigits(p.sack_kg)} কেজি · ৳${toBnDigits(p.sack_price)} · প্রতি কেজি ৳${toBnDigits(p.price)}`
          : (p.sell_mode === 'kg' ? `কেজি দরে${p.price != null ? ' · ৳' + toBnDigits(p.price) : ''}` : `${p.unit || ''}${p.price != null ? ' · ৳' + toBnDigits(p.price) : ''}`)
        return (
          <div className="da-prod-row" key={p.id}>
            <div className="da-prod-avatar" style={p.image_url ? undefined : { background: p.color || '#e8eff6' }}>
              {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : letter}
            </div>
            <div className="da-prod-body">
              <div className="da-prod-name">{p.name}{(p.is_popular || p.popular) ? ' ★' : ''}</div>
              <div className="da-prod-sub">{p.category}</div>
              <div className="da-prod-sub">{priceLine}{p.brand ? ' · ' + p.brand : ''}</div>
            </div>
            <button type="button" className="da-icon-btn" data-action="edit" aria-label={`এডিট: ${p.name}`} title={`এডিট: ${p.name}`} onClick={() => openProductEditor(p)}>এডিট</button>
            <button type="button" className="da-icon-btn" data-action="delete" aria-label={`ডিলিট: ${p.name}`} title="ডিলিট" onClick={() => deleteProduct(p)}>মুছুন</button>
          </div>
        )
      })}
    </>}

    {tab === 'settings' && <>
      <div className="da-section-heading"><div><h2>ক্যাটাগরি ব্যবস্থাপনা</h2><p>নাম, আইকন, রঙ ও ক্যাটাগরির পণ্য সাজান।</p></div><span className="da-section-count">{toBnDigits(categories.length)}টি</span></div>
      <p className="da-page-hint">ক্যাটাগরির নাম, আইকন ও রঙ বদলালে কাস্টমার অ্যাপে দেখা যাবে।</p>
      <div className="da-list-head"><span>ক্যাটাগরি</span><span>{toBnDigits(categories.length)}টা</span></div>
      <details className="admin-card da-new-cat">
        <summary>+ নতুন ক্যাটাগরি</summary>
        <div className="field"><label>ক্যাটাগরির নাম</label><input value={newCat.label} onChange={(e) => setNewCat({ ...newCat, label: e.target.value })} placeholder="ক্যাটাগরির নাম" /></div>
        <div className="row"><div className="field"><label>ছোট নাম</label><input value={newCat.short} onChange={(e) => setNewCat({ ...newCat, short: e.target.value })} placeholder="যেমন: চাল" /></div><div className="field"><label>রঙ</label><input type="color" value={newCat.bg} onChange={(e) => setNewCat({ ...newCat, bg: e.target.value })} /></div></div>
        <div className="field"><label>নতুন ক্যাটাগরির আইকন (ঐচ্ছিক)</label>
          <div className="row" style={{ alignItems: 'center' }}>
            <span style={{ width: 48, height: 48, borderRadius: '50%', background: newCat.bg || '#e8eff6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, overflow: 'hidden', flexShrink: 0 }}>{newCatIconPreview ? <img src={newCatIconPreview} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 6, boxSizing: 'border-box' }} /> : '🛒'}</span>
            <button type="button" className="btn btn-ghost" onClick={() => document.getElementById('new-cat-icon')?.click()}>{newCatIconFile ? 'আইকন বদলান' : 'আইকন বাছুন'}</button>
            {newCatIconFile && <button type="button" className="btn btn-ghost" onClick={() => pickNewCatIcon(null)}>আইকন মুছুন</button>}
          </div>
          <input id="new-cat-icon" data-cat-icon="1" type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0] || null; e.target.value = ''; if (f) pickNewCatIcon(f) }} />
          <p className="note">আইকন সর্বোচ্চ ২৫৬px WebP হবে, স্বচ্ছ ব্যাকগ্রাউন্ড স্বচ্ছই থাকবে। না বাছলে ইমোজি দেখাবে।</p>
        </div>
        <button className="btn btn-navy" style={{ marginTop: 10 }} disabled={catIconBusy === 'new'} onClick={addCategory}>ক্যাটাগরি যোগ করুন</button>
      </details>
      <div className="da-cat-list">
        {categories.map((c, idx) => {
          const letter = (c.short || c.label || 'ক').trim().charAt(0)
          const count = products.filter((p) => p.category === c.label).length
          return (
            <div className="da-cat-card" key={c.id}>
              <div className="da-cat-top">
                <div className="da-prod-avatar" style={{ background: c.bg || '#e8eff6' }}>
                  {c.image_url ? <img src={c.image_url} alt="" /> : (CAT_EMOJI[c.label] || letter)}
                </div>
                <div className="da-prod-body">
                  <div className="da-prod-name">{c.label}{c.short ? ` (${c.short})` : ''}</div>
                  <div className="da-prod-sub">{toBnDigits(count)}টা পণ্য{!c.image_url ? ' · আইকন নেই, ইমোজি দেখাচ্ছে' : ''}</div>
                </div>
                <button type="button" className="da-icon-btn" aria-label="ডিলিট" onClick={() => deleteCategory(c)}>🗑️</button>
              </div>
              <div className="da-cat-actions">
                <button type="button" className="btn btn-ghost" disabled={catIconBusy === c.id} onClick={() => document.getElementById(`cat-icon-${idx}`)?.click()}>{c.image_url ? 'আইকন বদলান' : 'আইকন বাছুন'}</button>
                {c.image_url && <button type="button" className="btn btn-ghost" disabled={catIconBusy === c.id} onClick={() => removeCategoryIcon(c)}>আইকন মুছুন</button>}
              </div>
              <input id={`cat-icon-${idx}`} data-cat-icon="1" type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0] || null; e.target.value = ''; changeCategoryIcon(c, f) }} />
            </div>
          )
        })}
      </div>
    </>}

    {tab === 'orders' && <>
      <div className="da-section-heading">
        <div><h2>অর্ডার ব্যবস্থাপনা</h2><p>নতুন অর্ডার, ডেলিভারি ও গ্রাহকের যোগাযোগ এক জায়গায়।</p></div>
        <span className="da-section-count">{toBnDigits(orders.filter((o) => o.status === 'new').length)} নতুন</span>
      </div>
      <div className="da-order-overview" aria-label="অর্ডারের সারাংশ">
        <div className="da-overview-item"><strong>{toBnDigits(orders.length)}</strong><span>মোট অর্ডার</span></div>
        <div className="da-overview-item"><strong>{toBnDigits(orders.filter((o) => o.status === 'new').length)}</strong><span>নতুন</span></div>
        <div className="da-overview-item"><strong>{toBnDigits(orders.filter((o) => o.status === 'delivered').length)}</strong><span>ডেলিভারড</span></div>
      </div>
      <OrderTimingSummary refreshKey={orders.map((o) => o.id + o.status).join()} />
      <div className="da-chip-row da-order-filters">
        <button type="button" className={`da-chip ${orderFilter === 'all' ? 'on' : ''}`} onClick={() => changeOrderFilter('all')}>সব</button>
        {STATUS_KEYS.map((k) => (
          <button type="button" key={k} className={`da-chip ${orderFilter === k ? 'on' : ''}`} onClick={() => changeOrderFilter(k)}>{STATUS[k]}</button>
        ))}
      </div>
      <div className="da-notify-row">
        <label className="da-notify-toggle">
          <span>🔔 নতুন অর্ডারে আওয়াজ + নোটিফিকেশন</span>
          <input type="checkbox" checked={soundOn} onChange={async (e) => { const on = e.target.checked; setSoundOn(on); try { localStorage.setItem('duare-sound', on ? '1' : '0') } catch {} if (on && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission() } catch {} } }} />
        </label>
        <details className="da-notify-more">
          <summary aria-label="আওয়াজ কখন আসবে">ⓘ</summary>
          <p className="da-notify-hint">Admin খোলা বা background-এ থাকলে আওয়াজ আসবে। ফোন বন্ধ থাকলে ntfy লাগবে।</p>
        </details>
      </div>
      {filteredOrders.length === 0 && <div className="empty" style={{ marginTop: 12 }}>এই ফিল্টারে কোনো অর্ডার নেই।</div>}
      {visibleOrders.map((o) => (
        <div className={`order-card da-order-card status-${o.status || 'new'}`} key={o.id}>
          <div className="da-order-head">
            <span className="da-order-id">#{o.order_no}</span>
            <span className={`da-status-pill st-${o.status || 'new'}`}>{STATUS[o.status] || o.status}</span>
          </div>
          <div className="da-order-meta">{o.name} · {o.address}</div>
          <div className="da-order-meta"><a href={`tel:${cleanPhone(o.phone)}`}>{o.phone}</a> · {new Date(o.created_at).toLocaleString('bn-BD')}</div>
          <OrderTimingLine order={o} />
          <OrderBlockControls order={o} store={blockList} onCancelOrder={(x) => setOrderStatus(x, 'cancelled')} />
          {o.note && <div className="da-order-note">মন্তব্য: {o.note}</div>}
          <details className="da-order-items da-order-items-disclosure">
            <summary>পণ্যের তালিকা · {toBnDigits((o.items_snapshot || o.items || []).length)}টি{(o.items_snapshot || o.items)?.[0]?.name ? ' · ' + (o.items_snapshot || o.items)[0].name : ''}</summary>
            {(o.items_snapshot || o.items || []).map((i, idx) => (
              <div className="da-order-item" key={idx}>
                <span>{i.name}{bakeryOfItem(i) ? ' · 🏪 ' + bakeryOfItem(i) : ''}{i.available === false ? ' · পাওয়া যায়নি' : ''}</span>
                <span>{toBnDigits(i.qty)} × {i.unit}</span>
              </div>
            ))}
          </details>
          {o.status === 'new' && <button type="button" className="da-order-quick-confirm" disabled={!!orderActionBusy[o.id]} onClick={() => setOrderStatus(o, 'confirmed')}>{orderActionBusy[o.id] ? 'কনফার্ম হচ্ছে…' : '✓ অর্ডার কনফার্ম করুন'}</button>}
          <details className="da-order-management" open={isOrderMgmtOpen(o)}>
            <summary onClick={(e) => { e.preventDefault(); toggleOrderMgmt(o) }}><span>অর্ডার পরিচালনা</span><small>স্ট্যাটাস · রাইডার · WhatsApp · ট্র্যাকিং · হিসাব</small></summary>
            {(() => {
              const id = String(o.id)
              const accountOpen = openAccountOrderId === id
              const picked = orderSection[id] || 'status'
              // অন্য অর্ডারের হিসাব খুললে এই কার্ড আবার স্ট্যাটাস ট্যাবে ফিরবে
              const section = picked === 'account' && !accountOpen ? 'status' : picked
              const pick = (key) => {
                setOrderSection((prev) => ({ ...prev, [id]: key }))
                if (key === 'account') setOpenAccountOrderId(id)
              }
              return (<>
                <div className="oc-tabs">
                  {[['status', 'স্ট্যাটাস'], ['rider', 'রাইডার'], ['track', 'ট্র্যাকিং'], ['account', 'হিসাব']].map(([key, label]) => (
                    <button type="button" key={key} className={`oc-tab${section === key ? ' on' : ''}`} aria-pressed={section === key} onClick={() => pick(key)}>{label}</button>
                  ))}
                </div>
                <AdminOrderControls order={o} section={section} onUpdated={handleOrderUpdated} onMsg={handleOrderMsg} />
                {/* হিসাব একবার খুললে ট্যাব বদলালেও লেখা তথ্য থাকে */}
                {accountOpen && (
                  <div className={section === 'account' ? '' : 'oc-hide'}>
                    <OrderAccount order={o} onChanged={handleOrderUpdated} />
                  </div>
                )}
              </>)
            })()}
            <div className="row da-order-call-row"><a className="btn btn-green" style={{ flex: 1 }} href={`tel:${cleanPhone(o.phone)}`}>📞 গ্রাহককে কল করুন</a></div>
          </details>
        </div>
      ))}
      {filteredOrders.length > visibleOrders.length && (<button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 12 }} onClick={showMoreOrders}>আরও দেখান</button>)}
    </>}

    {tab === 'password' && <div className="admin-card"><button type="button" className="btn btn-ghost" style={{ marginBottom: 12 }} onClick={goBackToMore}>← আরও</button><h3>পাসওয়ার্ড বদলান</h3>
      <div className="field"><label>নতুন পাসওয়ার্ড</label><input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="কমপক্ষে ৬ অক্ষর" /></div>
      <div className="field"><label>আবার নতুন পাসওয়ার্ড</label><input type="password" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} /></div>
      <button className="btn btn-navy" style={{ marginTop: 12 }} onClick={changePassword}>পাসওয়ার্ড সেভ করুন</button></div>}
  </div>
}



// DUARE-V29 admin: existing product / custom upload boxes
function AdminCustomBoxes() {
  const [sections, setSections] = useState([])
  const [items, setItems] = useState([])
  const [products, setProducts] = useState([])
  const [sectionId, setSectionId] = useState('')
  const [mode, setMode] = useState('existing')
  const [q, setQ] = useState('')
  const [form, setForm] = useState({ name: '', price: '', unit: '', link: '' })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const load = async () => {
    try {
      const [s, i, p] = await Promise.all([
        supabase.from('home_sections').select('*').order('sort_order', { ascending: true }),
        supabase.from('home_section_products').select('*').order('sort_order', { ascending: true }),
        supabase.from('products').select('*'),
      ])
      const errors = [s.error, i.error, p.error].filter(Boolean).map((e) => e.message)
      if (s.data) { setSections(s.data); if (!sectionId && s.data.length) setSectionId(String(s.data[0].id)) }
      if (i.data) setItems(i.data)
      if (p.data) setProducts(p.data)
      setLoadError(errors.join(' · '))
    } catch (e) {
      setLoadError(e?.message || 'ডাটা আনা যায়নি। আবার চেষ্টা করুন।')
    }
  }
  useEffect(() => { load() }, [])
  const byId = {}
  products.forEach((p) => { byId[String(p.id)] = p })
  const imgOf = (p) => (p && (p.image_url || p.image || p.photo || p.img || p.picture)) || ''
  const rows = items.filter((it) => String(it.section_id) === String(sectionId))
  const addExisting = async (p) => {
    if (!sectionId) return
    if (rows.some((it) => String(it.product_id) === String(p.id))) { alert('এই পণ্য আগেই এই সেকশনে আছে'); return }
    setBusy(true)
    const { error } = await supabase.from('home_section_products').insert({ section_id: sectionId, product_id: p.id, sort_order: Date.now() })
    setBusy(false)
    if (error) alert('যোগ হয়নি: ' + error.message); else load()
  }
  const saveCustom = async () => {
    if (busy) return
    if (!sectionId) { alert('আগে একটি Home section তৈরি করুন।'); return }
    if (!form.name.trim()) { alert('নাম লিখুন'); return }
    const price = String(form.price).trim() ? Number(toEnDigits(form.price)) : null
    if (price !== null && (!Number.isFinite(price) || price < 0)) { alert('দাম শূন্য বা তার বেশি সঠিক সংখ্যা দিন।'); return }
    if (file && file.size > 8 * 1024 * 1024) { alert('ছবির সাইজ ৮ MB-এর কম রাখুন।'); return }
    setBusy(true)
    let uploadedUrl = ''
    try {
      if (file) {
        const path = 'home-boxes/' + Date.now() + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const up = await supabase.storage.from('product-images').upload(path, file, { upsert: false })
        if (up.error) throw up.error
        uploadedUrl = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
      }
      const { error } = await supabase.from('home_section_products').insert({
        section_id: sectionId,
        product_id: null,
        custom_name: form.name.trim(),
        custom_image: uploadedUrl || null,
        custom_price: price,
        custom_unit: form.unit || null,
        link_product_id: form.link || null,
        sort_order: Date.now(),
      })
      if (error) throw error
      setForm({ name: '', price: '', unit: '', link: '' }); setFile(null)
      await load()
      alert('Custom box যোগ হয়েছে')
    } catch (e) {
      if (uploadedUrl) { try { await deleteProductImage(uploadedUrl) } catch {} }
      alert('হয়নি: ' + (e.message || e))
    } finally { setBusy(false) }
  }
  const removeItem = async (it) => {
    if (busy || !confirm('এই box-টা বাদ দেবেন?')) return
    setBusy(true)
    try {
      let query = supabase.from('home_section_products').delete()
      query = it.id ? query.eq('id', it.id) : query.eq('section_id', it.section_id).eq('product_id', it.product_id)
      const { data, error } = await query.select('id').maybeSingle()
      if (error) throw error
      if (!data?.id) throw new Error('কোনো box মুছতে পারেনি। Permission পরীক্ষা করুন।')
      let warning = ''
      if (it.custom_image) { try { await deleteProductImage(it.custom_image) } catch (e) { warning = ' ছবিটি storage থেকে মুছতে পারেনি।' } }
      await load()
      if (warning) alert('Box বাদ গেছে; তবে' + warning)
    } catch (e) { alert('বাদ হয়নি: ' + (e.message || e)) }
    finally { setBusy(false) }
  }
  const move = async (idx, dir) => {
    if (busy) return
    const a = rows[idx]; const b = rows[idx + dir]
    if (!a || !b || !a.id || !b.id) return
    setBusy(true)
    const aSort = Number(a.sort_order) || 0
    const bSort = Number(b.sort_order) || 0
    const temporary = Math.min(aSort, bSort) - 1
    try {
      const first = await supabase.from('home_section_products').update({ sort_order: temporary }).eq('id', a.id)
      if (first.error) throw first.error
      const second = await supabase.from('home_section_products').update({ sort_order: aSort }).eq('id', b.id)
      if (second.error) {
        await supabase.from('home_section_products').update({ sort_order: aSort }).eq('id', a.id)
        throw second.error
      }
      const third = await supabase.from('home_section_products').update({ sort_order: bSort }).eq('id', a.id)
      if (third.error) {
        await Promise.all([
          supabase.from('home_section_products').update({ sort_order: aSort }).eq('id', a.id),
          supabase.from('home_section_products').update({ sort_order: bSort }).eq('id', b.id),
        ])
        throw third.error
      }
      await load()
    } catch (e) { alert('ক্রম বদলানো যায়নি: ' + (e.message || e)) }
    finally { setBusy(false) }
  }
  const found = products.filter((p) => !q || ((p.name || '') + ' ' + (p.brand || '') + ' ' + (p.search_keywords || '')).toLowerCase().includes(q.toLowerCase())).slice(0, 30)
  const inputStyle = { width: '100%', padding: 12, border: '1.5px solid #d8e0ec', borderRadius: 12, fontSize: 16, marginBottom: 10 }
  return (
    <div style={{ marginTop: 24, background: '#fff', border: '1px solid #e8eff6', borderRadius: 16, padding: 16 }}>
      <h3 style={{ marginTop: 0 }}>হোমের বড় box (custom / existing)</h3>
      {loadError && <p role="alert" style={{ color: '#9b2c2c' }}>ডাটা আনা যায়নি: {loadError} <button type="button" disabled={busy} onClick={load}>আবার চেষ্টা</button></p>}
      <label>কোন সেকশনে বসবে</label>
      <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} style={inputStyle}>
        {sections.map((s) => <option key={s.id} value={s.id}>{s.title || s.name}</option>)}
      </select>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button type="button" onClick={() => setMode('existing')} style={{ flex: 1, padding: 12, borderRadius: 999, border: 0, fontWeight: 800, background: mode === 'existing' ? '#102A4A' : '#e8eff6', color: mode === 'existing' ? '#fff' : '#102A4A' }}>Existing product</button>
        <button type="button" onClick={() => setMode('custom')} style={{ flex: 1, padding: 12, borderRadius: 999, border: 0, fontWeight: 800, background: mode === 'custom' ? '#3d6184' : '#e8eff6', color: mode === 'custom' ? '#fff' : '#102A4A' }}>Custom upload</button>
      </div>
      {mode === 'existing' ? (
        <div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="পণ্য খুঁজুন: তেল, tel, চাল…" style={inputStyle} />
          {found.map((p) => (
            <button key={p.id} type="button" disabled={busy} onClick={() => addExisting(p)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: 10, marginBottom: 8, border: '1px solid #e8eff6', borderRadius: 12, background: '#fff' }}>
              {imgOf(p) && <img src={imgOf(p)} alt="" style={{ width: 44, height: 44, objectFit: 'contain' }} />}
              <span style={{ flex: 1 }}>{p.name}</span><strong>+ যোগ</strong>
            </button>
          ))}
        </div>
      ) : (
        <div>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Box-এর নিচে যে নাম দেখাবে" style={inputStyle} />
          <div style={{ background: '#e8eff6', border: '1px solid #c9d8e8', borderRadius: 12, padding: 12, marginBottom: 10, lineHeight: 1.6 }}>
            <strong>📐 ছবির মাপ: ৮০০ × ৬০০ pixel</strong> (পাশে লম্বা, 4:3)<br />
            মূল জিনিসটা ছবির মাঝখানে রাখুন, একদম ধার ঘেঁষে রাখবেন না, কেটে যেতে পারে।<br />
            JPG বা PNG, ৩০০KB-এর নিচে হলে ভালো।
          </div>
          
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files && e.target.files[0])} style={inputStyle} />
          {file && <p style={{ margin: '0 0 10px' }}>ছবি বাছাই হয়েছে: {file.name}</p>}
          <input value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="দাম (না দিলেও চলবে)" inputMode="decimal" style={inputStyle} />
          <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="একক: ১ কেজি / ৫ লিটার (না দিলেও চলবে)" style={inputStyle} />
          <label>Box-এ click করলে কোন product খুলবে (না দিলেও চলবে)</label>
          <select value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} style={inputStyle}>
            <option value="">কোনোটা না</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button type="button" disabled={busy} onClick={saveCustom}
            style={{ width: '100%', padding: 14, border: 0, borderRadius: 999, background: '#3d6184', color: '#fff', fontWeight: 800, fontSize: 16 }}>
            {busy ? 'Upload হচ্ছে…' : 'Custom box যোগ করুন'}
          </button>
        </div>
      )}
      <h4>এই সেকশনের box গুলো ({rows.length})</h4>
      {rows.map((it, idx) => {
        const p = it.product_id ? byId[String(it.product_id)] : null
        const name = p ? p.name : (it.custom_name || 'Custom')
        const image = p ? imgOf(p) : it.custom_image
        return (
          <div key={it.id || idx} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, marginBottom: 8, border: '1px solid #e8eff6', borderRadius: 12 }}>
            {image && <img src={image} alt="" style={{ width: 52, height: 40, objectFit: 'cover', borderRadius: 8 }} />}
            <span style={{ flex: 1 }}>{name}<br /><small>{p ? 'Existing product' : 'Custom upload'}</small></span>
            <button type="button" disabled={busy || idx === 0} onClick={() => move(idx, -1)}>↑</button>
            <button type="button" disabled={busy || idx === rows.length - 1} onClick={() => move(idx, 1)}>↓</button>
            <button type="button" disabled={busy} onClick={() => removeItem(it)}>বাদ</button>
          </div>
        )
      })}
    </div>
  )
}




