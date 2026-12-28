
import { useEffect, useMemo, useRef, useState } from 'react'
import GoogleCustomers from './GoogleCustomers.jsx'
import { useBakeryNames } from '../lib/bakery.js'
import { supabase } from '../lib/supabase.js'
import { toBnDigits } from '../lib/format.js'
import OrderAccount from './cashflow/OrderAccount.jsx'
import { OrderTimingLine, OrderTimingAverage, timingOf, timingAverage } from './OrderTiming.jsx'

// DUARE আলাদা পেজ: রিপোর্ট / কাস্টমার / বিক্রি ও লাভ / 2-step ও ব্যাকআপ
// ডাটা আসে RLS-এর ভেতর দিয়ে, শুধু অ্যাডমিনই সব অর্ডার পায়।

const STATUS = {
  new: 'নতুন', confirmed: 'কনফার্মড', packing: 'প্যাকিং',
  out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারড', cancelled: 'বাতিল',
}
const PAY_METHOD = { cod: 'ক্যাশ অন ডেলিভারি', cash: 'হাতে নগদ', bkash: 'বিকাশ', nagad: 'নগদ অ্যাপ', bank: 'ব্যাংক', other: 'অন্য' }
const PAY_STATUS = { unpaid: 'বাকি', paid: 'পরিশোধিত', partial: 'আংশিক', refunded: 'ফেরত' }

const bn = (v) => { try { return toBnDigits(String(v)) } catch { return String(v) } }
const money = (v) => (v === null || v === undefined || v === '' ? 'দাম বাকি' : '৳' + bn(Math.round(Number(v)).toLocaleString('en-IN')))
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))

function dhakaParts(d) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(d))
  const o = {}
  parts.forEach((p) => { o[p.type] = p.value })
  return o
}
const dateKey = (d) => { const p = dhakaParts(d); return `${p.year}-${p.month}-${p.day}` }
const timeLabel = (d) => { const p = dhakaParts(d); return bn(`${p.hour}:${p.minute}`) }
const dateLabel = (d) => bn(dateKey(d).split('-').reverse().join('/'))
const hourDhaka = (d) => Number(dhakaParts(d).hour) % 24

function addDaysKey(key, days) {
  const [y, m, dd] = key.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, dd + days))
  return dt.toISOString().slice(0, 10)
}
function rangeOf(preset, customFrom, customTo) {
  const today = dateKey(new Date())
  if (preset === 'today') return { from: today, to: today }
  if (preset === 'week') {
    const [y, m, dd] = today.split('-').map(Number)
    const dow = new Date(Date.UTC(y, m - 1, dd)).getUTCDay() // রবি=0 ... শনি=6
    const sinceSaturday = (dow + 1) % 7 // সপ্তাহ শনিবার থেকে
    return { from: addDaysKey(today, -sinceSaturday), to: today }
  }
  if (preset === 'month') return { from: today.slice(0, 8) + '01', to: today }
  if (preset === 'custom') return { from: customFrom || today, to: customTo || customFrom || today }
  return { from: null, to: null }
}
const inRange = (order, r) => {
  if (!r.from) return true
  const k = dateKey(order.created_at)
  return k >= r.from && k <= r.to
}
const normalizePhone = (p) => {
  let d = String(p || '').replace(/[^0-9]/g, '')
  if (d.startsWith('8801') && d.length === 13) d = '0' + d.slice(3)
  return d
}
const serialLabelOf = (o) => '#D' + String(o.serial_no || String(o.order_no || '').replace(/[^0-9]/g, '') || 0).padStart(5, '0')
const labelOf = (o) => o.public_code || serialLabelOf(o)
const itemsOf = (o) => (Array.isArray(o.items_snapshot) ? o.items_snapshot : Array.isArray(o.items) ? o.items : [])
// ঠিকানার ঘরেই পুরো location: আগে আলাদা করে লেখা এলাকা থাকলে সাথে জুড়ে দেয়
const fullAddress = (o) => {
  const address = String(o.address || '').trim()
  const area = String(o.area || '').trim()
  return area && !address.includes(area) ? [address, area].filter(Boolean).join(', ') : address
}
// কাস্টমারের লেখা (=, @ ইত্যাদি দিয়ে শুরু) Excel-এ ফর্মুলা হিসেবে যেন না চলে
const noFormula = (v) => (typeof v === 'string' && /^\s*([=@]|[+-](?![\d\s]*$))/.test(v) ? "'" + v : v)
const esc = (s) => String(noFormula(s) ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.style.display = 'none'
  document.body.appendChild(a); a.click(); a.remove()
  // Mobile Chrome may start reading the Blob after the click handler returns.
  window.setTimeout(() => URL.revokeObjectURL(url), 15000)
}

const S = {
  wrap: { padding: 12, maxWidth: 860, margin: '0 auto', fontFamily: 'inherit' },
  chips: { display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' },
  chip: (on) => ({
    padding: '10px 14px', borderRadius: 999, border: '1px solid #102A4A', minHeight: 44,
    background: on ? '#102A4A' : '#fff', color: on ? '#fff' : '#102A4A', fontWeight: 700, cursor: 'pointer',
  }),
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10 },
  card: { background: '#fff', border: '1px solid #d7e1ec', borderRadius: 16, padding: 14 },
  big: { fontSize: 24, fontWeight: 800, color: '#102A4A' },
  small: { fontSize: 13, color: '#666' },
  input: { width: '100%', padding: '11px 12px', borderRadius: 12, border: '1px solid #ccc', fontSize: 16, minHeight: 44, boxSizing: 'border-box', background: '#fff' },
  btn: { padding: '11px 16px', borderRadius: 12, border: 0, background: '#102A4A', color: '#fff', fontWeight: 700, minHeight: 44, cursor: 'pointer' },
  btnGhost: { padding: '11px 16px', borderRadius: 12, border: '1px solid #102A4A', background: '#fff', color: '#102A4A', fontWeight: 700, minHeight: 44, cursor: 'pointer' },
  badge: (bg) => ({ display: 'inline-block', padding: '3px 10px', borderRadius: 999, background: bg, fontSize: 12, fontWeight: 700 }),
  row: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: 700, color: '#444', display: 'block', margin: '10px 0 4px' },
}

const PRINT_CSS = '<style>@page{size:A4 landscape;margin:8mm}body{font-family:sans-serif}table{border-collapse:collapse;width:100%;font-size:9px}th,td{border:1px solid #999;padding:4px;text-align:left}</style>'

let reportCache = null
// অন্য পাতায় পণ্য/কেনা দাম বদলালে পুরোনো রিপোর্ট যেন না দেখায়
export function resetReportCache() { reportCache = null }
const reportCutoff = () => { const d = new Date(); d.setMonth(d.getMonth() - 13); return d.toISOString() }

export default function ReportPanel({ initialTab = 'orders', initialSection = '', onPageChange } = {}) {
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [costs, setCosts] = useState({})
  const [orderAccounts, setOrderAccounts] = useState([])
  const [orderPayments, setOrderPayments] = useState([])
  const bakeryNameOf = useBakeryNames()
  const [loading, setLoading] = useState(true)
  const [backupLoading, setBackupLoading] = useState(false)
  const [error, setError] = useState('')
  const [dataWarning, setDataWarning] = useState('')
  const [toast, setToast] = useState('')
  // কোন বাটন থেকে এসেছে, সেই পেজটাই প্রথমে দেখাবে।
  // ভেতরের chip দিয়েও আগের মতোই পেজ বদলানো যাবে, তবে নাম আর
  // content আলাদা থাকবে, তাই একই পেজ মনে হবে না।
  const pageFromProps = initialSection === 'security' || initialTab === 'security'
    ? 'security'
    : (['orders', 'customers', 'hisab'].includes(initialTab) ? initialTab : 'orders')
  const [tab, setTab] = useState(pageFromProps)
  useEffect(() => { setTab(pageFromProps) }, [pageFromProps])
  const changePage = (page) => {
    if (page === tab) return
    setTab(page)
    if (onPageChange) onPageChange(page)
  }
  const [preset, setPreset] = useState('today')
  const [customFrom, setCustomFrom] = useState(dateKey(new Date()))
  const [customTo, setCustomTo] = useState(dateKey(new Date()))
  const [search, setSearch] = useState('')
  const [custSearch, setCustSearch] = useState('')
  const [googleOnly, setGoogleOnly] = useState(false)
  const [google, setGoogle] = useState({ accounts: null, error: '' })
  useEffect(() => {
    if (tab !== 'customers') return
    let alive = true
    supabase.rpc('admin_google_customers').then(({ data, error: e }) => {
      if (alive) setGoogle({ accounts: e ? null : (data || []), error: e ? e.message : '' })
    })
    return () => { alive = false }
  }, [tab])
  const [statusF, setStatusF] = useState('')
  const [paymentF, setPaymentF] = useState('')
  const [accountF, setAccountF] = useState('')
  const [openAccountUuid, setOpenAccountUuid] = useState(null)
  const [monthF, setMonthF] = useState('')
  const [applyRange, setApplyRange] = useState(false)
  const [expanded, setExpanded] = useState(null)
  const [expandedCust, setExpandedCust] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [history, setHistory] = useState({})
  const [saving, setSaving] = useState('')
  const [soundOn, setSoundOn] = useState(() => { try { return localStorage.getItem('duare-sound') !== '0' } catch { return true } })
  const [chartMode, setChartMode] = useState('daily')
  const [olderLoaded, setOlderLoaded] = useState(false)
  const [costSearch, setCostSearch] = useState('')
  const [costDraft, setCostDraft] = useState({})
  const [mfa, setMfa] = useState({ aal: '', next: '', factors: [], qr: '', secret: '', factorId: '', code: '', msg: '' })
  const soundRef = useRef(soundOn)
  useEffect(() => { soundRef.current = soundOn; try { localStorage.setItem('duare-sound', soundOn ? '1' : '0') } catch {} }, [soundOn])
  const knownIds = useRef(new Set())
  const audioRef = useRef(null)
  const olderLoadingRef = useRef(false)
  const ordersRef = useRef([])

  const range = useMemo(() => rangeOf(preset, customFrom, customTo), [preset, customFrom, customTo])

  const accountByOrder = useMemo(() => {
    const map = {}
    orderAccounts.forEach((a) => { map[String(a.order_id)] = a })
    return map
  }, [orderAccounts])
  const paidByOrder = useMemo(() => {
    const map = {}
    orderPayments.forEach((p) => {
      if (p.cancelled_at) return
      const key = String(p.order_id)
      map[key] = (map[key] || 0) + (p.kind === 'refund' ? -Number(p.amount || 0) : Number(p.amount || 0))
    })
    return map
  }, [orderPayments])
  const accountOf = (o) => accountByOrder[String(o.id)] || null
  const isTestOrder = (o) => !!accountOf(o)?.is_test
  const paidOf = (o) => Math.round((paidByOrder[String(o.id)] || 0) * 100) / 100
  const isTrackedOrder = (o) => {
    const account = accountOf(o)
    return !account || account.payment_tracking !== false || paidOf(o) !== 0
  }
  const dueOf = (o) => {
    const total = num(o.total_amount)
    return total === null ? null : Math.round((total - paidOf(o)) * 100) / 100
  }
  const displayItems = (o) => {
    const states = Array.isArray(accountOf(o)?.item_states) ? accountOf(o).item_states : []
    return itemsOf(o).map((item, index) => {
      const state = states[index] || {}
      const available = item.available !== undefined ? item.available !== false : state.available !== false
      return {
        ...item,
        available,
        original_unit_price: item.original_unit_price ?? state.original_unit_price ?? null,
        original_cost_price: item.original_cost_price ?? state.original_cost_price ?? null,
      }
    })
  }
  const refreshOrderAccountData = async (orderId) => {
    const [a, p] = await Promise.all([
      supabase.from('cf_order_accounts').select('*').eq('order_id', orderId).maybeSingle(),
      supabase.from('cf_order_payments').select('*').eq('order_id', orderId),
    ])
    if (!a.error && a.data) setOrderAccounts((prev) => [a.data, ...prev.filter((x) => String(x.order_id) !== String(orderId))])
    if (!p.error) setOrderPayments((prev) => [...(p.data || []), ...prev.filter((x) => String(x.order_id) !== String(orderId))])
  }

  const beep = () => {
    try {
      audioRef.current = audioRef.current || new (window.AudioContext || window.webkitAudioContext)()
      const ctx = audioRef.current
      ;[0, 0.25].forEach((t) => {
        const o = ctx.createOscillator(); const g = ctx.createGain()
        o.frequency.value = 880; g.gain.value = 0.15
        o.connect(g); g.connect(ctx.destination)
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.18)
      })
    } catch { /* শব্দ না বাজলেও অর্ডার আসবে */ }
  }

  const fetchAll = async (force = false) => {
    if (reportCache && !force && Date.now() - (reportCache.at || 0) < 120000) {
      setOrders(reportCache.orders); ordersRef.current = reportCache.orders
      setProducts(reportCache.products); setCosts(reportCache.costs)
      setOrderAccounts(reportCache.orderAccounts || []); setOrderPayments(reportCache.orderPayments || [])
      setOlderLoaded(reportCache.olderLoaded)
      knownIds.current = new Set(reportCache.orders.map((o) => o.public_uuid))
      setLoading(false)
      return
    }
    setLoading(true); setError('')
    try {
      const cutoff = reportCutoff()
      const wasOlder = !!(force && reportCache && reportCache.olderLoaded)
      const keepOlder = wasOlder ? reportCache.orders.filter((o) => new Date(o.created_at) < new Date(cutoff)) : []
      let all = []
      for (let from = 0; ; from += 1000) {
        const { data, error: e } = await supabase.from('shop_orders')
          .select('*').gte('created_at', cutoff).order('created_at', { ascending: false }).range(from, from + 999)
        if (e) throw e
        all = all.concat(data || [])
        if (!data || data.length < 1000) break
      }
      const merged = [...all, ...keepOlder]
      setOrders(merged); ordersRef.current = merged
      setOlderLoaded(wasOlder)
      knownIds.current = new Set(merged.map((o) => o.public_uuid))
      const { data: prods, error: prodError } = await supabase.from('products').select('*')
      if (prodError) throw prodError
      setProducts(prods || [])
      const { data: cs, error: costError } = await supabase.from('product_costs').select('*')
      const map = {}
      ;(cs || []).forEach((c) => { map[String(c.product_id)] = c.cost_price })
      setCosts(map)
      let cfAccounts = []
      let cfPayments = []
      let cfError = null
      for (const table of ['cf_order_accounts', 'cf_order_payments', 'cf_riders', 'cf_rider_days', 'cf_rider_entries', 'cf_expenses', 'cf_rider_day_closes']) {
        const rows = []
        for (let from = 0; ; from += 1000) {
          const { data, error: tableError } = await supabase.from(table).select('*').range(from, from + 999)
          if (tableError) { cfError = tableError; break }
          rows.push(...(data || []))
          if (!data || data.length < 1000) break
        }
        if (table === 'cf_order_accounts') cfAccounts = rows
        else cfPayments = rows
        if (cfError) break
      }
      setOrderAccounts(cfAccounts)
      setOrderPayments(cfPayments)
      const warnings = []
      if (costError) warnings.push('পণ্যের কেনা দামের টেবিল থেকে ডাটা আনা যায়নি: ' + costError.message + '। বিক্রির রিপোর্ট চলবে, তবে লাভের হিসাব অসম্পূর্ণ হতে পারে।')
      if (cfError) warnings.push('অর্ডারের হিসাব আনা যায়নি। ধাপ ২-এর SQL চালানো হয়েছে কি না দেখুন। (' + cfError.message + ')')
      setDataWarning(warnings.join(' '))
      reportCache = { orders: merged, products: prods || [], costs: map, orderAccounts: cfAccounts, orderPayments: cfPayments, olderLoaded: wasOlder, cutoff, at: Date.now() }
      if (merged.length === 0) {
        setError('কোনো অর্ডার দেখা যাচ্ছে না। SQL-এ অ্যাডমিন ইমেইল ঠিক বসেছে কিনা, আর 2-step চালু থাকলে কোড দিয়ে ঢুকেছেন কিনা দেখুন।')
      }
    } catch (e) {
      setError('ডাটা আনা যায়নি: ' + (e.message || e))
    } finally { setLoading(false) }
  }

  const fetchOlder = async (failOnError = false) => {
    if (olderLoaded || olderLoadingRef.current) return ordersRef.current
    olderLoadingRef.current = true; setLoading(true)
    try {
      const cutoff = (reportCache && reportCache.cutoff) || reportCutoff()
      let older = []
      for (let from = 0; ; from += 1000) {
        const { data, error: e } = await supabase.from('shop_orders')
          .select('*').lt('created_at', cutoff).order('created_at', { ascending: false }).range(from, from + 999)
        if (e) throw e
        older = older.concat(data || [])
        if (!data || data.length < 1000) break
      }
      const seen = new Set(ordersRef.current.map((o) => o.public_uuid))
      const merged = [...ordersRef.current, ...older.filter((o) => !seen.has(o.public_uuid))]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      ordersRef.current = merged; setOrders(merged); setOlderLoaded(true)
      older.forEach((o) => knownIds.current.add(o.public_uuid))
      if (reportCache) reportCache = { ...reportCache, orders: merged, olderLoaded: true, at: Date.now() }
      return merged
    } catch (e) {
      setError('পুরনো অর্ডার আনা যায়নি: ' + (e.message || e))
      if (failOnError) throw e
      return ordersRef.current
    } finally { olderLoadingRef.current = false; setLoading(false) }
  }

  const checkMfa = async () => {
    try {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      const { data: lf } = await supabase.auth.mfa.listFactors()
      setMfa((m) => ({ ...m, aal: aal?.currentLevel || '', next: aal?.nextLevel || '', factors: lf?.totp || [] }))
    } catch { /* MFA না থাকলেও রিপোর্ট চলবে */ }
  }

  useEffect(() => { fetchAll(); checkMfa() }, [])
  useEffect(() => {
    const cutoffKey = dateKey((reportCache && reportCache.cutoff) || reportCutoff())
    if (preset === 'all' || tab === 'customers' || search.trim().length >= 3 || custSearch.trim().length >= 3
      || (preset === 'custom' && customFrom && customFrom < cutoffKey)) fetchOlder()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, tab, search, custSearch, customFrom])

  // নতুন অর্ডার সাথে সাথে
  useEffect(() => {
    const ch = supabase.channel('duare-report-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shop_orders' }, (payload) => {
        const row = payload.new
        if (!row?.public_uuid) return
        setOrders((prev) => {
          const rest = prev.filter((o) => o.public_uuid !== row.public_uuid)
          const next = [row, ...rest].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          ordersRef.current = next
          if (reportCache) reportCache = { ...reportCache, orders: next, at: Date.now() }
          return next
        })
        if (payload.eventType === 'INSERT' && !knownIds.current.has(row.public_uuid) && !String(row.admin_note || '').includes('হাতে যোগ')) {
          knownIds.current.add(row.public_uuid)
          setToast('নতুন অর্ডার এসেছে: ' + labelOf(row))
          if (soundRef.current) beep()
          setTimeout(() => setToast(''), 6000)
        }
      }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  const summary = useMemo(() => {
    const inR = orders.filter((o) => !isTestOrder(o) && inRange(o, range))
    const live = inR.filter((o) => o.status !== 'cancelled')
    const sales = live.reduce((s, o) => s + (num(o.total_amount) || 0), 0)
    const priced = live.filter((o) => num(o.total_amount) !== null).length
    const firstByPhone = {}
    ;[...orders].filter((o) => !isTestOrder(o)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).forEach((o) => {
      const ph = o.phone_norm || normalizePhone(o.phone)
      if (ph && !firstByPhone[ph]) firstByPhone[ph] = dateKey(o.created_at)
    })
    const uniq = new Set(inR.map((o) => o.phone_norm || normalizePhone(o.phone)).filter(Boolean))
    const newCust = [...uniq].filter((ph) => {
      const f = firstByPhone[ph]
      return f && (!range.from || (f >= range.from && f <= range.to))
    }).length
    let customerDue = 0
    let dueOrders = 0
    let legacyOrders = 0
    orders.forEach((o) => {
      if (isTestOrder(o)) return
      if (!isTrackedOrder(o)) legacyOrders += 1
      if (o.status === 'cancelled' || !isTrackedOrder(o)) return
      const due = dueOf(o)
      if (due !== null && due > 0) { customerDue += due; dueOrders += 1 }
    })
    return {
      orders: inR.length, uniq: uniq.size, newCust, sales,
      aov: priced ? sales / priced : null,
      cancelled: inR.filter((o) => o.status === 'cancelled').length,
      pricePending: live.filter((o) => num(o.total_amount) === null).length,
      customerDue, dueOrders, legacyOrders,
    }
  }, [orders, range, accountByOrder, paidByOrder])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d))
    const qDigits = q.replace(/[^0-9]/g, '')
    return orders.filter((o) => {
      if (accountF === 'test' && !isTestOrder(o)) return false
      if (accountF !== 'test' && isTestOrder(o)) return false
      if (accountF === 'due' && !(isTrackedOrder(o) && o.status !== 'cancelled' && dueOf(o) > 0)) return false
      if (accountF === 'legacy' && isTrackedOrder(o)) return false
      if (accountF === 'manual' && !['phone', 'whatsapp', 'other'].includes(accountOf(o)?.source)) return false
      if (applyRange && !inRange(o, range)) return false
      if (statusF && o.status !== statusF) return false
      if (monthF && dateKey(o.created_at).slice(0, 7) !== monthF) return false
      if (paymentF.startsWith('m:') && o.payment_method !== paymentF.slice(2)) return false
      if (paymentF.startsWith('s:') && o.payment_status !== paymentF.slice(2)) return false
      if (q) {
        const hay = `${o.name || ''} ${labelOf(o)} ${serialLabelOf(o)} ${o.public_code || ''} ${o.order_no || ''}`.toLowerCase()
        const ph = o.phone_norm || normalizePhone(o.phone)
        if (!hay.includes(q) && !(qDigits && ph.includes(qDigits))) return false
      }
      return true
    })
  }, [orders, search, statusF, paymentF, accountF, monthF, applyRange, range, accountByOrder, paidByOrder])

  const customers = useMemo(() => {
    const map = new Map()
    ;[...orders].filter((o) => !isTestOrder(o)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).forEach((o) => {
      const ph = o.phone_norm || normalizePhone(o.phone) || 'অজানা'
      if (!map.has(ph)) map.set(ph, { phone: ph, name: o.name, address: o.address, list: [] })
      map.get(ph).list.push(o)
    })
    return [...map.values()].map((c) => {
      const dates = c.list.map((o) => o.created_at).sort()
      return {
        ...c,
        total: c.list.length,
        spent: c.list.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (num(o.total_amount) || 0), 0),
        due: c.list.reduce((s, o) => {
          if (o.status === 'cancelled' || !isTrackedOrder(o)) return s
          const due = dueOf(o)
          return s + (due !== null && due > 0 ? due : 0)
        }, 0),
        first: dates[0], last: dates[dates.length - 1],
      }
    }).sort((a, b) => new Date(b.last) - new Date(a.last))
  }, [orders, accountByOrder, paidByOrder])

  // Repeat কাস্টমার = একই ফোনে বাতিল বাদে ২ বা তার বেশি অর্ডার (test অর্ডার আগেই বাদ)
  const repeatCustomers = useMemo(() => customers
    .filter((c) => c.phone !== 'অজানা')
    .map((c) => {
      const valid = c.list.filter((o) => o.status !== 'cancelled')
      const dates = valid.map((o) => o.created_at).sort()
      const qty = new Map()
      valid.forEach((o) => displayItems(o).filter((i) => i.available !== false)
        .forEach((i) => qty.set(i.name, (qty.get(i.name) || 0) + Number(i.qty || 0))))
      return {
        ...c, count: valid.length, first: dates[0], last: dates[dates.length - 1],
        favourite: [...qty].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name).join(', '),
      }
    })
    .filter((c) => c.count >= 2)
    .sort((a, b) => b.count - a.count || b.spent - a.spent), [customers, accountByOrder])
  const [repeatOnly, setRepeatOnly] = useState(false)
  const repeatByPhone = useMemo(() => new Map(repeatCustomers.map((c) => [c.phone, c.count])), [repeatCustomers])

  const REPEAT_HEAD = ['ক্রম', 'নাম', 'ফোন', 'ঠিকানা', 'কতবার অর্ডার', 'মোট কেনা (টাকা)', 'গড় অর্ডার', 'প্রথম অর্ডার', 'শেষ অর্ডার', 'বাকি', 'বেশি কেনেন']
  const repeatRows = () => repeatCustomers.map((c, i) => [
    i + 1, c.name || '', c.phone, c.address || '', c.count, c.spent, Math.round(c.spent / c.count),
    dateLabel(c.first), dateLabel(c.last), c.due, c.favourite,
  ])
  const tableHtml = (head, rows) => '<table border="1"><tr>' + head.map((h) => `<th>${esc(h)}</th>`).join('') + '</tr>'
    + rows.map((r) => '<tr>' + r.map((c) => `<td>${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>'
  const exportRepeatExcel = () => {
    const html = '<html><head><meta charset="utf-8"></head><body>' + tableHtml(REPEAT_HEAD, repeatRows()) + '</body></html>'
    downloadBlob(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }), 'duare-repeat-customer-' + dateKey(new Date()) + '.xls')
  }
  const exportRepeatPdf = () => {
    const w = window.open('', '_blank')
    if (!w) { alert('পপআপ বন্ধ আছে। ব্রাউজারে পপআপ চালু করে আবার চাপুন।'); return }
    w.document.write('<html><head><meta charset="utf-8"><title>DUARE Repeat কাস্টমার</title>' + PRINT_CSS + '</head><body>'
      + '<h2>DUARE Repeat কাস্টমার</h2><p>মোট ' + bn(repeatCustomers.length) + ' জন · তৈরি ' + esc(dateLabel(new Date().toISOString())) + '</p>'
      + tableHtml(REPEAT_HEAD, repeatRows()) + '</body></html>')
    w.document.close(); w.focus(); setTimeout(() => w.print(), 400)
  }

  const hisab = useMemo(() => {
    const inR = orders.filter((o) => !isTestOrder(o) && inRange(o, range) && o.status !== 'cancelled')
    const byProduct = new Map()
    let itemCount = 0; let costKnown = 0
    inR.forEach((o) => displayItems(o).filter((i) => i.available !== false).forEach((i) => {
      itemCount += 1
      const price = num(i.unit_price ?? i.price); const cost = num(i.cost_price)
      if (price !== null && cost !== null) costKnown += 1
      const key = String(i.product_id ?? i.id ?? i.name)
      const cur = byProduct.get(key) || { name: i.name, unit: i.unit || '', shop: bakeryNameOf(i), qty: 0, revenue: 0 }
      cur.qty += Number(i.qty || 0)
      cur.revenue += (price || 0) * Number(i.qty || 0)
      byProduct.set(key, cur)
    }))
    const soldIds = new Set([...byProduct.keys()])
    const soldNames = new Set([...byProduct.values()].map((x) => x.name))
    const unsold = products.filter((p) => p.active !== false && !soldIds.has(String(p.id)) && !soldNames.has(p.name))
    const byHour = Array(24).fill(0)
    inR.forEach((o) => {
      byHour[hourDhaka(o.created_at)] += 1
    })
    const custMap = new Map()
    inR.forEach((o) => {
      const ph = o.phone_norm || normalizePhone(o.phone)
      const cur = custMap.get(ph) || { name: o.name, phone: ph, orders: 0, spent: 0 }
      cur.orders += 1; cur.spent += num(o.total_amount) || 0
      custMap.set(ph, cur)
    })
    return {
      best: [...byProduct.values()].sort((a, b) => b.qty - a.qty).slice(0, 10),
      unsold,
      hours: byHour.map((n, h) => ({ h, n })).sort((a, b) => b.n - a.n).slice(0, 6),
      topCust: [...custMap.values()].sort((a, b) => b.spent - a.spent).slice(0, 10),
      profit: inR.reduce((s, o) => s + (num(o.profit_amount) || 0), 0),
      vehicleFare: inR.reduce((s, o) => s + (num(accountOf(o)?.vehicle_fare) || 0), 0),
      vehicleFareOwner: inR.reduce((s, o) => s + (accountOf(o)?.fare_paid_by === 'owner' ? (num(accountOf(o)?.vehicle_fare) || 0) : 0), 0),
      vehicleFareRider: inR.reduce((s, o) => s + (accountOf(o)?.fare_paid_by === 'rider' ? (num(accountOf(o)?.vehicle_fare) || 0) : 0), 0),
      profitOrders: inR.filter((o) => num(o.profit_amount) !== null).length,
      delivery: inR.reduce((s, o) => s + (num(o.delivery_charge) || 0), 0),
      discount: inR.reduce((s, o) => s + (num(o.discount) || 0), 0),
      itemCount, costKnown,
    }
  }, [orders, range, products, accountByOrder, bakeryNameOf])

  // বেকারি অনুযায়ী বিক্রি ও পণ্যের লাভ (উপরের হিসাবের মতো একই অর্ডারগুলো থেকে)
  const bakeryHisab = useMemo(() => {
    const map = new Map()
    orders.filter((o) => !isTestOrder(o) && inRange(o, range) && o.status !== 'cancelled').forEach((o) => {
      displayItems(o).filter((i) => i.available !== false).forEach((i) => {
        const shop = bakeryNameOf(i)
        if (!shop) return
        const cur = map.get(shop) || { shop, orders: new Set(), sales: 0, cost: 0, profit: 0, missing: 0 }
        const price = num(i.unit_price ?? i.price); const cost = num(i.cost_price); const qty = Number(i.qty || 0)
        cur.orders.add(o.public_uuid || o.id)
        cur.sales += (price || 0) * qty
        if (price === null || cost === null) cur.missing += 1
        else { cur.cost += cost * qty; cur.profit += (price - cost) * qty }
        map.set(shop, cur)
      })
    })
    return [...map.values()].sort((a, b) => b.sales - a.sales)
  }, [orders, range, accountByOrder, bakeryNameOf])

  const chart = useMemo(() => {
    const live = orders.filter((o) => !isTestOrder(o) && o.status !== 'cancelled')
    if (chartMode === 'daily') {
      const today = dateKey(new Date())
      return Array.from({ length: 30 }, (_, i) => {
        const k = addDaysKey(today, i - 29)
        const list = live.filter((o) => dateKey(o.created_at) === k)
        return { label: bn(k.slice(8) + '/' + k.slice(5, 7)), sales: list.reduce((s, o) => s + (num(o.total_amount) || 0), 0), n: list.length }
      })
    }
    const thisMonth = dateKey(new Date()).slice(0, 7)
    return Array.from({ length: 12 }, (_, i) => {
      const [y, m] = thisMonth.split('-').map(Number)
      const dt = new Date(Date.UTC(y, m - 1 - (11 - i), 1))
      const k = dt.toISOString().slice(0, 7)
      const list = live.filter((o) => dateKey(o.created_at).slice(0, 7) === k)
      return { label: bn(k.slice(5) + '/' + k.slice(2, 4)), sales: list.reduce((s, o) => s + (num(o.total_amount) || 0), 0), n: list.length }
    })
  }, [orders, chartMode, accountByOrder])

  const openOrder = async (o) => {
    if (expanded === o.public_uuid) { setExpanded(null); return }
    setExpanded(o.public_uuid)
    setDrafts((d) => ({
      ...d,
      [o.public_uuid]: d[o.public_uuid] || {
        items: displayItems(o).map((i) => ({
          ...i,
          unit_price: i.available === false ? (i.original_unit_price ?? '') : (i.unit_price ?? i.price ?? ''),
          cost_price: i.available === false ? (i.original_cost_price ?? '') : (i.cost_price ?? ''),
        })),
        delivery_charge: o.delivery_charge ?? 0, discount: o.discount ?? 0,
        payment_method: o.payment_method || 'cod',
        payment_status: o.payment_status || 'unpaid', status: o.status || 'new',
      },
    }))
    if (!history[o.public_uuid]) {
      const { data } = await supabase.rpc('admin_order_history', { p_order_uuid: o.public_uuid })
      if (data) setHistory((h) => ({ ...h, [o.public_uuid]: data }))
    }
  }

  const saveOrder = async (o) => {
    const d = drafts[o.public_uuid]
    if (!d) return
    setSaving(o.public_uuid)
    try {
      const items = d.items.map((i) => {
        const qty = Number(i.qty || 0)
        const unitPrice = i.unit_price === '' || i.unit_price == null ? null : Number(i.unit_price)
        const costPrice = i.cost_price === '' || i.cost_price == null ? null : Number(i.cost_price)
        if (!Number.isFinite(qty) || qty <= 0) throw new Error(`${i.name || 'পণ্য'}-র পরিমাণ শূন্যের বেশি দিন।`)
        if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) throw new Error(`${i.name || 'পণ্য'}-র বিক্রির দাম ঠিক নয়।`)
        if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) throw new Error(`${i.name || 'পণ্য'}-র কেনা দাম ঠিক নয়।`)
        if (i.available === false) {
          return {
            product_id: i.product_id ?? i.id ?? null, name: i.name, brand: i.brand || '', unit: i.unit || '',
            qty, available: false, unit_price: 0, price: 0, cost_price: 0, line_total: 0,
            original_unit_price: unitPrice, original_cost_price: costPrice,
          }
        }
        return {
          product_id: i.product_id ?? i.id ?? null, name: i.name, brand: i.brand || '', unit: i.unit || '',
          qty, available: true, unit_price: unitPrice, price: unitPrice, cost_price: costPrice,
          line_total: unitPrice === null ? null : unitPrice * qty,
          original_unit_price: null, original_cost_price: null,
        }
      })
      const deliveryCharge = Number(d.delivery_charge || 0)
      const discount = Number(d.discount || 0)
      if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0 || !Number.isFinite(discount) || discount < 0) {
        throw new Error('ডেলিভারি চার্জ ও ছাড় শূন্য বা তার বেশি সঠিক সংখ্যা হতে হবে।')
      }
      const patch = {
        items_snapshot: items, delivery_charge: deliveryCharge,
        discount, status: d.status,
      }
      if (!isTrackedOrder(o) && paidOf(o) === 0) {
        patch.payment_method = d.payment_method
        patch.payment_status = d.payment_status
      }
      const { data, error: e } = await supabase.from('shop_orders').update(patch)
        .eq('public_uuid', o.public_uuid).select().single()
      if (e) throw e
      // কেনা দাম পণ্যের খাতাতেও রাখা, পরের অর্ডারে নিজে নিজে বসবে
      const { data: userData } = await supabase.auth.getUser()
      const costRows = items.filter((i) => i.available !== false && i.product_id && i.cost_price !== null)
        .map((i) => ({ product_id: String(i.product_id), cost_price: i.cost_price, updated_by: userData?.user?.id, updated_at: new Date().toISOString() }))
      let costSaveWarning = ''
      if (costRows.length) {
        const { error: costError } = await supabase.from('product_costs').upsert(costRows)
        if (costError) costSaveWarning = ' অর্ডার সেভ হয়েছে, তবে পণ্যের কেনা দাম আলাদা খাতায় সেভ হয়নি: ' + costError.message
        else {
          const nextCosts = { ...costs }
          costRows.forEach((row) => { nextCosts[String(row.product_id)] = row.cost_price })
          setCosts(nextCosts)
          if (reportCache) reportCache = { ...reportCache, costs: nextCosts }
        }
      }
      setOrders((prev) => prev.map((x) => (x.public_uuid === o.public_uuid ? data : x)))
      setHistory((h) => { const c = { ...h }; delete c[o.public_uuid]; return c })
      setToast('সেভ হয়েছে: ' + labelOf(o) + costSaveWarning); setTimeout(() => setToast(''), 6500)
    } catch (e) { alert('সেভ হয়নি: ' + (e.message || e)) }
    finally { setSaving('') }
  }

  // প্রতিটি অর্ডার সেই কাস্টমারের কততম অর্ডার
  const ordinalsOf = (list) => {
    const seen = {}
    const map = {}
    ;[...list].filter((o) => !isTestOrder(o) && o.status !== 'cancelled')
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .forEach((o) => {
        const ph = o.phone_norm || normalizePhone(o.phone)
        if (!ph) return
        seen[ph] = (seen[ph] || 0) + 1
        map[o.public_uuid || o.id] = seen[ph]
      })
    return map
  }
  const ordinalText = (n) => (!n ? '' : n === 1 ? '১ম (নতুন)' : bn(n) + ' নম্বর (Repeat)')
  const repeatText = (ordinals) => {
    const n = filtered.filter((o) => ordinals[o.public_uuid || o.id] > 1).length
    return `Repeat অর্ডার: ${bn(n)}টা (মোট ${bn(filtered.length)}টা অর্ডারের মধ্যে)`
  }

  const exportRows = (ordinals) => filtered.map((o) => [
    labelOf(o), dateLabel(o.created_at), timeLabel(o.created_at), o.name || '',
    o.phone_norm || o.phone || '', ordinalText(ordinals[o.public_uuid || o.id]), fullAddress(o),
    displayItems(o).map((i) => `${i.name}${bakeryNameOf(i) ? ' (' + bakeryNameOf(i) + ')' : ''} x${i.qty}${i.available === false ? ' (পাওয়া যায়নি)' : ''}`).join('; '),
    o.total_amount ?? '', PAY_METHOD[o.payment_method] || o.payment_method || '',
    PAY_STATUS[o.payment_status] || '', STATUS[o.status] || o.status || '',
    ({ app: 'অ্যাপ', phone: 'ফোন', whatsapp: 'WhatsApp', other: 'অন্য' })[accountOf(o)?.source] || '',
    paidOf(o), isTrackedOrder(o) ? (dueOf(o) ?? '') : 'আগের হিসাব',
    ...timingCells(o),
  ])
  const stamp = (v) => (v ? `${dateLabel(v)} ${timeLabel(v)}` : '')
  const timingCells = (o) => {
    const t = timingOf(o)
    return [
      stamp(o.confirmed_at), t.confirm ?? '', stamp(o.delivered_at), t.delivery ?? '',
      [t.confirmLate && 'Confirm', t.deliveryLate && 'Delivery'].filter(Boolean).join(', '),
    ]
  }
  const HEAD = ['অর্ডার', 'তারিখ', 'সময়', 'নাম', 'ফোন', 'কততম অর্ডার', 'ঠিকানা', 'পণ্য', 'মোট (টাকা)', 'পেমেন্ট', 'পরিশোধ', 'অবস্থা', 'উৎস', 'পাওয়া টাকা', 'বাকি', 'Confirm হয়েছে', 'Confirm হতে (মিনিট)', 'Delivery হয়েছে', 'Delivery হতে (মিনিট)', 'দেরি']

  const averageText = () => {
    const a = timingAverage(filtered)
    const value = (v) => (v === null ? 'তথ্য নেই' : bn(v) + ' মিনিট')
    return `গড় সময় — Confirm হতে: ${value(a.confirm)} (দেরি ${bn(a.confirmLate)}টা) · Delivery হতে: ${value(a.delivery)} (দেরি ${bn(a.deliveryLate)}টা)`
  }

  const exportExcel = async () => {
    // কততম অর্ডার গুনতে পুরোনো সব অর্ডার লাগে
    let all
    try { all = await fetchOlder(true) } catch { alert('পুরোনো অর্ডার আনা যায়নি। আবার চেষ্টা করুন।'); return }
    const ordinals = ordinalsOf(all)
    const html = '<html><head><meta charset="utf-8"></head><body><table border="1"><tr>'
      + HEAD.map((h) => `<th>${esc(h)}</th>`).join('') + '</tr>'
      + exportRows(ordinals).map((r) => '<tr>' + r.map((c) => `<td>${esc(c)}</td>`).join('') + '</tr>').join('')
      + `<tr><td colspan="${HEAD.length}"><b>${esc(averageText())}</b></td></tr>`
      + `<tr><td colspan="${HEAD.length}"><b>${esc(repeatText(ordinals))}</b></td></tr>`
      + '</table></body></html>'
    downloadBlob(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }), 'duare-report-' + dateKey(new Date()) + '.xls')
  }

  const exportPdf = async () => {
    const w = window.open('', '_blank')
    if (!w) { alert('পপআপ বন্ধ আছে। ব্রাউজারে পপআপ চালু করে আবার চাপুন।'); return }
    let all
    try { all = await fetchOlder(true) } catch { w.close(); alert('পুরোনো অর্ডার আনা যায়নি। আবার চেষ্টা করুন।'); return }
    const ordinals = ordinalsOf(all)
    w.document.write('<html><head><meta charset="utf-8"><title>DUARE রিপোর্ট</title>'
      + PRINT_CSS + '</head><body>'
      + '<h2>DUARE রিপোর্ট</h2><p>' + esc(averageText()) + '</p><p>' + esc(repeatText(ordinals)) + '</p><table><tr>' + HEAD.map((h) => `<th>${esc(h)}</th>`).join('') + '</tr>'
      + exportRows(ordinals).map((r) => '<tr>' + r.map((c) => `<td>${esc(c)}</td>`).join('') + '</tr>').join('')
      + '</table></body></html>')
    w.document.close(); w.focus(); setTimeout(() => w.print(), 400)
  }

  const downloadBackup = async () => {
    if (backupLoading) return
    setBackupLoading(true)
    try {
      const allOrders = await fetchOlder(true)
      const tableNames = ['products', 'categories', 'app_settings', 'banners', 'home_sections', 'home_section_products', 'product_costs', 'cf_suppliers', 'cf_purchases', 'cf_purchase_items', 'cf_supplier_entries', 'cf_order_accounts', 'cf_order_payments', 'cf_riders', 'cf_rider_days', 'cf_rider_entries', 'cf_expenses', 'cf_rider_day_closes', 'bakery_shops', 'bakery_highlights']
      const tables = {}
      for (const table of tableNames) {
        let rows = []
        for (let from = 0; ; from += 1000) {
          const { data, error: tableError } = await supabase.from(table).select('*').range(from, from + 999)
          // বেকারির SQL না চালানো থাকলে বাকি ব্যাকআপ আটকাবে না
          if (tableError && table.startsWith('bakery_') && /does not exist|schema cache/i.test(tableError.message)) break
          if (tableError) throw new Error(`${table}: ${tableError.message}`)
          rows = rows.concat(data || [])
          if (!data || data.length < 1000) break
        }
        tables[table] = rows
      }
      const backup = {
        format: 'duare-admin-backup-v2',
        exported_at: new Date().toISOString(),
        timezone: 'Asia/Dhaka',
        orders: allOrders,
        tables,
      }
      downloadBlob(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), 'duare-backup-' + dateKey(new Date()) + '.json')
      setToast('সম্পূর্ণ ব্যাকআপ ডাউনলোড শুরু হয়েছে')
      setTimeout(() => setToast(''), 5000)
    } catch (e) {
      alert('সম্পূর্ণ ব্যাকআপ তৈরি হয়নি: ' + (e?.message || e) + '। কোনো অসম্পূর্ণ backup download করা হয়নি।')
    } finally {
      setBackupLoading(false)
    }
  }

  const saveCost = async (p) => {
    const v = costDraft[String(p.id)]
    if (v === undefined || v === '') return
    const value = Number(String(v).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)))
    if (!Number.isFinite(value) || value < 0) { alert('কেনা দাম শূন্য বা তার বেশি সঠিক সংখ্যা দিন।'); return }
    const { data: userData } = await supabase.auth.getUser()
    const { error: e } = await supabase.from('product_costs').upsert({
      product_id: String(p.id), cost_price: value,
      updated_by: userData?.user?.id, updated_at: new Date().toISOString(),
    })
    if (e) { alert('সেভ হয়নি: ' + e.message); return }
    setCosts((c) => { const next = { ...c, [String(p.id)]: value }; if (reportCache) reportCache = { ...reportCache, costs: next }; return next })
    setToast('কেনা দাম সেভ হয়েছে: ' + p.name); setTimeout(() => setToast(''), 4000)
  }

  const saveAllCosts = async () => {
    const rows = []
    for (const [id, v] of Object.entries(costDraft)) {
      if (v === undefined || v === '') continue
      const value = Number(String(v).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)))
      const p = products.find((x) => String(x.id) === id)
      if (!Number.isFinite(value) || value <= 0) {
        alert((p?.name || 'পণ্য') + ': কেনা দাম ঠিক সংখ্যায় লিখুন।')
        return
      }
      if (costs[id] !== undefined && Number(costs[id]) === value) continue
      rows.push({ product_id: id, cost_price: value })
    }
    if (!rows.length) { alert('আগে কেনা দাম লিখুন।'); return }
    const { data: userData } = await supabase.auth.getUser()
    const now = new Date().toISOString()
    const { error: e } = await supabase.from('product_costs').upsert(
      rows.map((r) => ({ ...r, updated_by: userData?.user?.id, updated_at: now }))
    )
    if (e) { alert('সেভ হয়নি: ' + e.message); return }
    setCosts((c) => {
      const next = { ...c }
      rows.forEach((r) => { next[r.product_id] = r.cost_price })
      if (reportCache) reportCache = { ...reportCache, costs: next }
      return next
    })
    setCostDraft({})
    setToast(bn(rows.length) + 'টা পণ্যের কেনা দাম সেভ হয়েছে ✅'); setTimeout(() => setToast(''), 4000)
  }

  const mfaEnroll = async () => {
    setMfa((m) => ({ ...m, msg: 'কোড তৈরি হচ্ছে…' }))
    try {
      const { data: lf } = await supabase.auth.mfa.listFactors()
      for (const f of (lf?.all || [])) {
        if (f.factor_type === 'totp' && f.status !== 'verified') {
          await supabase.auth.mfa.unenroll({ factorId: f.id })
        }
      }
    } catch { /* অর্ধেক চেষ্টা পরিষ্কার না হলেও নতুন চেষ্টা চলবে */ }
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'DUARE Admin' })
    if (e) { setMfa((m) => ({ ...m, msg: 'কোড তৈরি হয়নি: ' + e.message + '। একটু পরে আবার চাপুন।' })); return }
    setMfa((m) => ({ ...m, qr: data.totp.qr_code, secret: data.totp.secret, factorId: data.id, msg: 'নিচের কপি বোতামে গোপন কোড কপি করে Authenticator অ্যাপে নতুন করে বসান। আগের DUARE Admin থাকলে আগে মুছুন। ৫ মিনিটের মধ্যে যাচাই শেষ করুন, এই পেজ refresh করবেন না।' }))
  }
  const mfaVerify = async () => {
    const factorId = mfa.factorId || mfa.factors.find((f) => f.status === 'verified')?.id
    if (!factorId) { setMfa((m) => ({ ...m, msg: 'আগে 2-step চালু করুন' })); return }
    const cleanCode = mfa.code.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '')
    if (cleanCode.length !== 6) { setMfa((m) => ({ ...m, msg: '৬ সংখ্যার কোড বসান। মাঝে গ্যাপ থাকলেও চলবে।' })); return }
    const { data: ch, error: e1 } = await supabase.auth.mfa.challenge({ factorId })
    if (e1) { setMfa((m) => ({ ...m, msg: 'যাচাই শুরু হয়নি: ' + e1.message + '। আবার 2-step চালু করুন চেপে নতুন কোড নিন।' })); return }
    const { error: e2 } = await supabase.auth.mfa.verify({ factorId, challengeId: ch.id, code: cleanCode })
    if (e2) { setMfa((m) => ({ ...m, msg: 'কোড মেলেনি (' + e2.message + ')। Authenticator-এর পুরনো DUARE Admin-এর কোড হলে মিলবে না, নতুনটার কোড দিন। ফোনের সময় Automatic আছে কিনা দেখুন।' })); return }
    setMfa((m) => ({ ...m, qr: '', secret: '', code: '', msg: 'হয়ে গেছে। এবার Setup পেজের শেষ ধাপের SQL চালান।' }))
    await checkMfa(); await fetchAll(true)
  }

  useEffect(() => { window.scrollTo(0, 0) }, [tab])

  const maxChart = Math.max(...chart.map((c) => c.sales), 1)
  const presetBtn = (key, text) => (
    <button style={S.chip(preset === key)} onClick={() => setPreset(key)}>{text}</button>
  )
  const PAGE = {
    orders: ['রিপোর্ট', 'অর্ডার খোঁজা, Excel ও PDF'],
    customers: ['কাস্টমার', 'ক্রেতা, ফোন ও কেনাকাটা'],
    hisab: ['বিক্রি ও লাভ', 'দিন/মাস ও পণ্যের হিসাব'],
    security: ['2-step ও ব্যাকআপ', 'নিরাপত্তা ও ব্যাকআপ'],
  }[tab] || ['রিপোর্ট', '']
  // তারিখ আর উপরের হিসাবের কার্ড শুধু রিপোর্ট আর বিক্রি ও লাভ পেজে।
  // কাস্টমার তালিকা সব সময়ের, তাই সেখানে তারিখের হিসাব দেখানো হয় না।
  const showSummary = tab === 'orders' || tab === 'hisab'

  return (
    <div className="rp" style={S.wrap}>
      <div className="rp-head" style={{ ...S.row, justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0, color: '#102A4A' }}>{PAGE[0]}</h2>
        </div>
        <button style={S.btnGhost} onClick={() => fetchAll(true)}>↻ আবার আনুন</button>
      </div>
      {tab !== 'security' && (
        <div className="rp-chips" style={S.chips}>
          <button style={S.chip(tab === 'orders')} onClick={() => changePage('orders')}>রিপোর্ট</button>
          <button style={S.chip(tab === 'customers')} onClick={() => changePage('customers')}>কাস্টমার</button>
          <button style={S.chip(tab === 'hisab')} onClick={() => changePage('hisab')}>বিক্রি ও লাভ</button>
        </div>
      )}
      {toast && <div className="rp-toast" style={{ background: '#102A4A', color: '#fff', padding: 12, borderRadius: 12, marginTop: 10, fontWeight: 700 }}>{toast}</div>}
      {error && <div style={{ background: '#fff3cd', padding: 12, borderRadius: 12, marginTop: 10 }}>{error}</div>}
      {dataWarning && <div style={{ background: '#fff8e8', border: '1px solid #f0dfb6', padding: 12, borderRadius: 12, marginTop: 10 }}>{dataWarning}</div>}
      {loading && <p>আনা হচ্ছে…</p>}

      {showSummary && (<>
      <div className="rp-chips" style={S.chips}>
        {presetBtn('today', 'আজ')}{presetBtn('week', 'এই সপ্তাহ')}{presetBtn('month', 'এই মাস')}
        {presetBtn('all', 'সব সময়')}{presetBtn('custom', 'তারিখ বেছে নিন')}
      </div>
      {preset === 'custom' && (
        <div style={S.row}>
          <input style={{ ...S.input, width: 'auto', flex: 1 }} type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
          <span>থেকে</span>
          <input style={{ ...S.input, width: 'auto', flex: 1 }} type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
        </div>
      )}
      <details className="rp-fold rp-note">
        <summary>ⓘ সময় ও ডাটা নিয়ে</summary>
      <p style={S.small}>সময় বাংলাদেশের (Asia/Dhaka), সপ্তাহ শনিবার থেকে।</p>
      {!olderLoaded && <p style={S.small}>শেষ ১৩ মাসের অর্ডার আনা হয়েছে, যাতে ডাটা কম খরচ হয়। সব সময়, কাস্টমার বা পুরনো অর্ডার খুঁজলেই বাকিগুলো আসবে।</p>}
      </details>

      <div className="rp-grid" style={S.grid}>
        <div style={S.card}><div style={S.small}>অর্ডার</div><div style={S.big}>{bn(summary.orders)}</div></div>
        <div style={S.card}><div style={S.small}>কাস্টমার</div><div style={S.big}>{bn(summary.uniq)}</div></div>
        <div style={S.card}><div style={S.small}>নতুন কাস্টমার</div><div style={S.big}>{bn(summary.newCust)}</div></div>
        <div style={S.card}><div style={S.small}>বিক্রি</div><div style={S.big}>{money(summary.sales)}</div></div>
        <div style={S.card}><div style={S.small}>গড় অর্ডার</div><div style={S.big}>{money(summary.aov)}</div></div>
        <div style={S.card}><div style={S.small}>বাতিল</div><div style={S.big}>{bn(summary.cancelled)}</div></div>
        <div style={S.card}><div style={S.small}>customer বাকি (সব মিলিয়ে)</div><div style={S.big}>{money(summary.customerDue)}</div>
          <div style={S.small}>{bn(summary.dueOrders)}টা অর্ডারে বাকি</div></div>
        <div style={S.card}><div style={S.small}>আগের অর্ডার</div><div style={S.big}>{bn(summary.legacyOrders)}</div>
          <div style={S.small}>বাকিতে ধরা হয়নি</div></div>
      </div>
      <p style={S.small}>
        বিক্রি আর গড়ে বাতিল ও test অর্ডার ধরা হয়নি।
        {summary.pricePending > 0 && <> {bn(summary.pricePending)}টা অর্ডারে দাম বসানো বাকি, সেগুলো বিক্রিতে আসেনি।</>}
      </p>

      </>)}
      {tab === 'security' && (
      <details open style={{ ...S.card, marginBottom: 12, scrollMarginTop: 84 }}>
        <summary style={{ fontWeight: 800, cursor: 'pointer', minHeight: 44 }}>নিরাপত্তা ও ব্যাকআপ</summary>
        <p style={S.small}>
          2-step অবস্থা: {mfa.factors.some((f) => f.status === 'verified') ? 'চালু আছে' : 'চালু হয়নি'}
          {mfa.aal && <> · এই লগইন: {mfa.aal === 'aal2' ? 'কোড দিয়ে ঢুকেছেন' : 'শুধু পাসওয়ার্ডে ঢুকেছেন'}</>}
          <br />১৫ মিনিট কিছু না করলে নিজে নিজে লগআউট হবে।
        </p>
        {!mfa.factors.some((f) => f.status === 'verified') && !mfa.qr && (
          <button style={S.btn} onClick={mfaEnroll}>2-step চালু করুন</button>
        )}
        {mfa.qr && (
          <div>
            <img src={mfa.qr} alt="QR" width="180" height="180" />
            <p style={S.small}>QR না হলে নিচের বোতামে চেপে গোপন কোড কপি করে Authenticator অ্যাপে পেস্ট করুন। হাতে লিখবেন না, একটা অক্ষর ভুল হলেই error আসবে।</p>
            <div style={{ ...S.row, marginTop: 8 }}>
              <code style={{ flex: 1, wordBreak: 'break-all', fontSize: 15, background: '#f2f6fa', padding: 10, borderRadius: 10 }}>{mfa.secret}</code>
              <button style={S.btn} onClick={async () => { try { await navigator.clipboard.writeText(mfa.secret.replace(/[^A-Za-z2-7]/g, '').toUpperCase()); setMfa((m) => ({ ...m, msg: 'গোপন কোড কপি হয়েছে। এবার Authenticator অ্যাপে পেস্ট করুন।' })) } catch { setMfa((m) => ({ ...m, msg: 'কপি হয়নি। কোডটায় লম্বা চাপ দিয়ে কপি করুন।' })) } }}>কপি করুন</button>
            </div>
          </div>
        )}
        {(mfa.qr || (mfa.aal === 'aal1' && mfa.next === 'aal2')) && (
          <div style={{ ...S.row, marginTop: 8 }}>
            <input style={{ ...S.input, width: 'auto', flex: 1 }} inputMode="numeric" placeholder="৬ সংখ্যার কোড"
              value={mfa.code} onChange={(e) => setMfa((m) => ({ ...m, code: e.target.value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '').slice(0, 6) }))} />
            <button style={S.btn} onClick={mfaVerify}>যাচাই করুন</button>
          </div>
        )}
        {mfa.msg && <p style={S.small}>{mfa.msg}</p>}
        <div style={{ ...S.row, marginTop: 10 }}>
          <button style={S.btnGhost} disabled={backupLoading} onClick={downloadBackup}>{backupLoading ? 'ব্যাকআপ তৈরি হচ্ছে…' : 'সম্পূর্ণ ব্যাকআপ ডাউনলোড'}</button>
        </div>
        <p style={S.small}>ব্যাকআপে অর্ডার, কাস্টমারের নাম-ফোন, পণ্য, ক্যাটাগরি, হোম সেটিংস, বেকারি, কেনা দাম ও হিসাব খাতার তথ্য থাকে। ফাইলটি গোপন রাখুন, কাউকে পাঠাবেন না।</p>
      </details>
      )}


      {tab === 'orders' && (
        <div>
          <div className="rp-tools" style={S.row}>
            <button style={soundOn ? S.btn : S.btnGhost} onClick={() => {
              const next = !soundOn; setSoundOn(next)
              if (next) beep()
            }}>{soundOn ? '🔊 শব্দ চালু' : '🔇 নতুন অর্ডারে শব্দ বাজান'}</button>
            <button style={S.btnGhost} disabled={loading} onClick={exportExcel}>Excel</button>
            <button style={S.btnGhost} disabled={loading} onClick={exportPdf}>PDF</button>
          </div>
          <input style={{ ...S.input, marginTop: 10 }} placeholder="নাম, ফোন বা অর্ডার নম্বর খুঁজুন"
            value={search} onChange={(e) => setSearch(e.target.value)} />
          <details className="rp-fold">
            <summary>ফিল্টার{[statusF, paymentF, monthF, accountF].filter(Boolean).length > 0 ? ' · ' + bn([statusF, paymentF, monthF, accountF].filter(Boolean).length) + 'টা চালু' : ''}</summary>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
            <select style={S.input} value={statusF} onChange={(e) => setStatusF(e.target.value)}>
              <option value="">সব অবস্থা</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select style={S.input} value={paymentF} onChange={(e) => setPaymentF(e.target.value)}>
              <option value="">সব পেমেন্ট</option>
              {Object.entries(PAY_METHOD).map(([k, v]) => <option key={k} value={'m:' + k}>{v}</option>)}
              {Object.entries(PAY_STATUS).map(([k, v]) => <option key={k} value={'s:' + k}>{v}</option>)}
            </select>
            <input style={S.input} type="month" value={monthF} onChange={(e) => setMonthF(e.target.value)} />
            <select style={S.input} value={accountF} onChange={(e) => setAccountF(e.target.value)}>
              <option value="">সব হিসাব (test বাদে)</option>
              <option value="due">বাকি আছে</option>
              <option value="manual">ফোন/WhatsApp অর্ডার</option>
              <option value="legacy">আগের অর্ডার</option>
              <option value="test">শুধু test order</option>
            </select>
          </div>
          <label style={{ ...S.row, marginTop: 10, minHeight: 44 }}>
            <input type="checkbox" checked={applyRange} onChange={(e) => setApplyRange(e.target.checked)} />
            উপরের সময়ের হিসাব এই তালিকাতেও মানুন
          </label>
          </details>
          <p style={S.small}>{bn(filtered.length)}টা অর্ডার দেখাচ্ছে (নতুন আগে)। কার্ডে চাপ দিলে বিস্তারিত খুলবে।</p>
          <OrderTimingAverage orders={filtered} />

          {filtered.map((o) => {
            const d = drafts[o.public_uuid]
            const open = expanded === o.public_uuid
            return (
              <div key={o.public_uuid} className="rp-card" style={{ ...S.card, marginBottom: 10 }}>
                <div onClick={() => openOrder(o)} style={{ cursor: 'pointer' }}>
                  <div style={{ ...S.row, justifyContent: 'space-between' }}>
                    <b style={{ color: '#102A4A' }}>{labelOf(o)} <span style={{ color: '#888', fontSize: 12, fontWeight: 400 }}>{bn(serialLabelOf(o))}</span></b>
                    <span style={S.badge(o.status === 'cancelled' ? '#f8d7da' : o.status === 'delivered' ? '#d4edda' : '#fff3cd')}>
                      {STATUS[o.status] || o.status}
                    </span>
                  </div>
                  <div style={S.small}>{dateLabel(o.created_at)} · {timeLabel(o.created_at)}</div>
                  <div style={S.small}><OrderTimingLine order={o} /></div>
                  <div style={{ fontWeight: 700, marginTop: 6 }}>{o.name} · {bn(o.phone_norm || o.phone || '')}</div>
                  <div style={S.small}>{fullAddress(o)}</div>
                  <div style={{ marginTop: 6 }}>{displayItems(o).map((i) => `${i.name} ×${bn(i.qty)}${i.available === false ? ' (পাওয়া যায়নি)' : ''}`).join(', ')}</div>
                  <div style={{ ...S.row, marginTop: 8 }}>
                    <b>{money(o.total_amount)}</b>
                    <span style={S.badge('#eef2f7')}>{PAY_METHOD[o.payment_method] || o.payment_method}</span>
                    <span style={S.badge(o.payment_status === 'paid' ? '#d4edda' : '#f8d7da')}>{PAY_STATUS[o.payment_status] || o.payment_status}</span>
                    {isTestOrder(o) && <span style={S.badge('#ede9fe')}>Test</span>}
                    {accountOf(o)?.source && accountOf(o).source !== 'app' && <span style={S.badge('#e0f2fe')}>{({ phone: 'ফোন', whatsapp: 'WhatsApp', other: 'অন্য' })[accountOf(o).source]}</span>}
                    {!isTrackedOrder(o)
                      ? <span style={S.badge('#fef3c7')}>আগের হিসাব</span>
                      : dueOf(o) > 0 && <span style={S.badge('#ffedd5')}>বাকি {money(dueOf(o))}</span>}
                  </div>
                </div>
                <button
                  className="rp-account"
                  style={{ ...S.btnGhost, marginTop: 10 }}
                  onClick={() => setOpenAccountUuid(openAccountUuid === o.public_uuid ? null : o.public_uuid)}
                >
                  {openAccountUuid === o.public_uuid ? '🧾 অর্ডারের হিসাব বন্ধ করুন' : '🧾 অর্ডারের হিসাব'}
                </button>
                {openAccountUuid === o.public_uuid && (
                  <OrderAccount
                    order={o}
                    onChanged={(freshOrder) => {
                      setOrders((prev) => prev.map((x) => x.public_uuid === freshOrder.public_uuid ? freshOrder : x))
                      setDrafts((prev) => { const c = { ...prev }; delete c[o.public_uuid]; return c })
                      refreshOrderAccountData(freshOrder.id)
                    }}
                  />
                )}

                {open && d && (
                  <div style={{ borderTop: '1px solid #eee', marginTop: 12, paddingTop: 8 }}>
                    <div style={S.row}>
                      <a style={{ ...S.btnGhost, textDecoration: 'none' }} href={'tel:' + (o.phone_norm || o.phone)}>কল করুন</a>
                      <a style={{ ...S.btnGhost, textDecoration: 'none' }} target="_blank" rel="noreferrer"
                        href={'https://wa.me/88' + (o.phone_norm || normalizePhone(o.phone))}>WhatsApp</a>
                    </div>
                    {o.note && <p><b>কাস্টমারের কথা:</b> {o.note}</p>}

                    <span style={S.label}>পণ্য, পরিমাণ, দাম, কেনা দাম</span>
                    {d.items.map((i, idx) => (
                      <div key={idx} style={{ background: '#ffffff', borderRadius: 12, padding: 10, marginBottom: 8 }}>
                        <b>{i.name}</b> <span style={S.small}>{bakeryNameOf(i) ? '🏪 ' + bakeryNameOf(i) + ' · ' : ''}{i.unit} · পরিমাণ {bn(i.qty)}</span>{i.available === false && <span style={S.badge('#fdecec')}>পাওয়া যায়নি</span>}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
                          <label style={S.small}>{i.available === false ? 'আগের একক দাম' : 'একক দাম (টাকা)'}
                            <input style={S.input} inputMode="decimal" value={i.unit_price} disabled={i.available === false}
                              onChange={(e) => setDrafts((prev) => {
                                const c = { ...prev[o.public_uuid] }
                                c.items = c.items.map((x, j) => j === idx ? { ...x, unit_price: e.target.value } : x)
                                return { ...prev, [o.public_uuid]: c }
                              })} />
                          </label>
                          <label style={S.small}>{i.available === false ? 'আগের কেনা দাম' : 'কেনা দাম (ঐচ্ছিক)'}
                            <input style={S.input} inputMode="decimal" value={i.cost_price} disabled={i.available === false}
                              onChange={(e) => setDrafts((prev) => {
                                const c = { ...prev[o.public_uuid] }
                                c.items = c.items.map((x, j) => j === idx ? { ...x, cost_price: e.target.value } : x)
                                return { ...prev, [o.public_uuid]: c }
                              })} />
                          </label>
                        </div>
                        <div style={S.small}>{i.available === false ? 'মোট টাকায় ধরা হয়নি। বদলাতে অর্ডারের হিসাব খুলুন।' : 'লাইনের মোট: ' + (i.unit_price === '' ? 'দাম বাকি' : money(Number(i.unit_price) * Number(i.qty || 0)))}</div>
                      </div>
                    ))}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <label style={S.small}>ডেলিভারি চার্জ
                        <input style={S.input} inputMode="decimal" value={d.delivery_charge}
                          onChange={(e) => setDrafts((p) => ({ ...p, [o.public_uuid]: { ...d, delivery_charge: e.target.value } }))} />
                      </label>
                      <label style={S.small}>ছাড়
                        <input style={S.input} inputMode="decimal" value={d.discount}
                          onChange={(e) => setDrafts((p) => ({ ...p, [o.public_uuid]: { ...d, discount: e.target.value } }))} />
                      </label>
                      <label style={S.small}>অবস্থা
                        <select style={S.input} value={d.status}
                          onChange={(e) => setDrafts((p) => ({ ...p, [o.public_uuid]: { ...d, status: e.target.value } }))}>
                          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </label>
                      <label style={S.small}>পেমেন্টের ধরন
                        <select style={S.input} value={d.payment_method} disabled={isTrackedOrder(o) || paidOf(o) !== 0}
                          onChange={(e) => setDrafts((p) => ({ ...p, [o.public_uuid]: { ...d, payment_method: e.target.value } }))}>
                          {Object.entries(PAY_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </label>
                      <label style={S.small}>পরিশোধ
                        <select style={S.input} value={d.payment_status} disabled={isTrackedOrder(o) || paidOf(o) !== 0}
                          onChange={(e) => setDrafts((p) => ({ ...p, [o.public_uuid]: { ...d, payment_status: e.target.value } }))}>
                          {Object.entries(PAY_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </label>
                    </div>
                    <p style={S.small}>
                      উপমোট {money(o.subtotal)} · ডেলিভারি {money(o.delivery_charge)} · ছাড় {money(o.discount)}
                      {' '}· মোট <b>{money(o.total_amount)}</b>
                      {num(o.profit_amount) !== null && <> · লাভ {money(o.profit_amount)}</>}
                      <br />মোটের হিসাব সার্ভারেই হয়, এখানে বদলালে সেভের পর নতুন মোট আসবে।
                    </p>
                    {(isTrackedOrder(o) || paidOf(o) !== 0) && <p style={S.small}>পরিশোধের অবস্থা টাকার entry থেকে হিসাব হবে। বদলাতে উপরের “অর্ডারের হিসাব” খুলুন।</p>}
                    <button style={S.btn} disabled={saving === o.public_uuid} onClick={() => saveOrder(o)}>
                      {saving === o.public_uuid ? 'সেভ হচ্ছে…' : 'সেভ করুন'}
                    </button>
                    <p style={S.small}>অর্ডার মোছা যায় না। ভুল হলে অবস্থা “বাতিল” করে সেভ করুন।</p>

                    {history[o.public_uuid] && (
                      <div>
                        <span style={S.label}>অবস্থার ইতিহাস</span>
                        {(history[o.public_uuid].status || []).map((h, i) => (
                          <div key={i} style={S.small}>
                            {dateLabel(h.created_at)} {timeLabel(h.created_at)} · {STATUS[h.status] || h.status}
                            {h.note ? ' · ' + h.note : ''}
                          </div>
                        ))}
                        <span style={S.label}>কে কখন বদলেছে</span>
                        {(history[o.public_uuid].audit || []).slice(-10).map((a, i) => (
                          <div key={i} style={S.small}>
                            {dateLabel(a.created_at)} {timeLabel(a.created_at)} · {a.action}
                            {a.actor_id ? ' · ' + String(a.actor_id).slice(0, 8) : ' · কাস্টমার/সিস্টেম'}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {filtered.length === 0 && !loading && <p>এই খোঁজে কোনো অর্ডার নেই।</p>}
        </div>
      )}

      {tab === 'customers' && (
        <div>
          <input style={S.input} placeholder="নাম বা ফোন খুঁজুন" value={custSearch}
            onChange={(e) => setCustSearch(e.target.value)} />
          <div className="rp-chips" style={S.chips}>
            <button style={S.chip(!repeatOnly && !googleOnly)} onClick={() => { setRepeatOnly(false); setGoogleOnly(false) }}>{repeatOnly || googleOnly ? '' : '✓ '}সব কাস্টমার</button>
            <button style={S.chip(repeatOnly && !googleOnly)} onClick={() => { setRepeatOnly(true); setGoogleOnly(false) }}>{repeatOnly && !googleOnly ? '✓ ' : ''}🔁 Repeat ({bn(repeatCustomers.length)}জন)</button>
            <button style={S.chip(googleOnly)} onClick={() => setGoogleOnly(true)}>{googleOnly ? '✓ ' : ''}🔑 Google লগইন{google.accounts ? ` (${bn(google.accounts.length)}জন)` : ''}</button>
          </div>
          <div style={S.row}>
            <button style={S.btn} disabled={loading || !repeatCustomers.length} onClick={exportRepeatPdf}>Repeat কাস্টমার PDF</button>
            <button style={S.btnGhost} disabled={loading || !repeatCustomers.length} onClick={exportRepeatExcel}>Excel</button>
          </div>
          {googleOnly && (
            <GoogleCustomers accounts={google.accounts} error={google.error} phoneRows={customers} search={custSearch} S={S}
              h={{ bn, money, dateLabel, timeLabel, labelOf, STATUS, displayItems, normalizePhone }} />
          )}
          <p style={{ ...S.small, display: googleOnly ? 'none' : undefined }}>এক ফোন নম্বরে এক সারি, সব সময়ের হিসাব। বাতিল বাদে ২ বা বেশি অর্ডার হলে Repeat। কার্ডে চাপ দিলে পুরো ইতিহাস।</p>
          {!googleOnly && customers
            .filter((c) => !repeatOnly || repeatByPhone.has(c.phone))
            .filter((c) => !custSearch || (c.name || '').toLowerCase().includes(custSearch.toLowerCase()) || c.phone.includes(custSearch.replace(/[^0-9]/g, '')))
            .map((c) => (
              <div key={c.phone} className="rp-card" style={{ ...S.card, marginBottom: 10 }}>
                <div onClick={() => setExpandedCust(expandedCust === c.phone ? null : c.phone)} style={{ cursor: 'pointer' }}>
                  <b>{c.name}</b> · {bn(c.phone)}
                  {repeatByPhone.has(c.phone) && <> <span style={S.badge('#FFF0D6')}>🔁 Repeat · {bn(repeatByPhone.get(c.phone))} বার</span></>}
                  <div style={S.small}>{c.address}</div>
                  <div style={{ marginTop: 6 }}>
                    অর্ডার <b>{bn(c.total)}</b> · মোট কেনা <b>{money(c.spent)}</b>{c.due > 0 && <> · বাকি <b>{money(c.due)}</b></>}
                  </div>
                  <div style={S.small}>প্রথম {dateLabel(c.first)} · শেষ {dateLabel(c.last)}</div>
                </div>
                {expandedCust === c.phone && (
                  <div style={{ borderTop: '1px solid #eee', marginTop: 10, paddingTop: 8 }}>
                    {c.list.map((o) => (
                      <div key={o.public_uuid} style={{ marginBottom: 8 }}>
                        <b>{labelOf(o)}</b> · {dateLabel(o.created_at)} {timeLabel(o.created_at)} · {STATUS[o.status] || o.status} · {money(o.total_amount)}
                        <div style={S.small}>{displayItems(o).map((i) => `${i.name} ×${bn(i.qty)}${i.available === false ? ' (পাওয়া যায়নি)' : ''}`).join(', ')}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      )}

      {tab === 'hisab' && (
        <div>
          <div className="rp-chips" style={S.chips}>
            <button style={S.chip(chartMode === 'daily')} onClick={() => setChartMode('daily')}>প্রতিদিন (৩০ দিন)</button>
            <button style={S.chip(chartMode === 'monthly')} onClick={() => setChartMode('monthly')}>প্রতি মাস (১২ মাস)</button>
          </div>
          <div style={{ ...S.card, overflowX: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 150, minWidth: chart.length * 26 }}>
              {chart.map((c, i) => (
                <div key={i} title={`${c.label}: ${money(c.sales)}, ${bn(c.n)} অর্ডার`}
                  style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{ fontSize: 10 }}>{c.sales ? bn(Math.round(c.sales)) : ''}</div>
                  <div style={{ background: '#102A4A', borderRadius: '6px 6px 0 0', height: Math.max(3, (c.sales / maxChart) * 105) }} />
                  <div style={{ fontSize: 10, color: '#666' }}>{c.label}</div>
                </div>
              ))}
            </div>
          </div>
          <p style={S.small}>নিচের হিসাবগুলো উপরে বেছে নেওয়া সময়ের, বাতিল অর্ডার বাদে।</p>

          <div className="rp-grid" style={S.grid}>
            <div style={S.card}><div style={S.small}>লাভ (কেনা দাম জানা অর্ডারে)</div><div style={S.big}>{money(hisab.profit)}</div>
              <div style={S.small}>{bn(hisab.profitOrders)}টা অর্ডারে হিসাব হয়েছে · {bn(hisab.costKnown)}/{bn(hisab.itemCount)} পণ্যে কেনা দাম আছে</div></div>
            <div style={S.card}><div style={S.small}>ডেলিভারি চার্জ পাওয়া</div><div style={S.big}>{money(hisab.delivery)}</div></div>
            <div style={S.card}><div style={S.small}>ছাড় দেওয়া</div><div style={S.big}>{money(hisab.discount)}</div></div>
            <div style={S.card}><div style={S.small}>বাহন/রিকশা ভাড়া</div><div style={S.big}>{money(hisab.vehicleFare)}</div>
              <div style={S.small}>আমি {money(hisab.vehicleFareOwner)} · Rider {money(hisab.vehicleFareRider)}</div></div>
            <div style={S.card}><div style={S.small}>ভাড়া বাদে লাভ</div><div style={S.big}>{money(hisab.profit - hisab.vehicleFare)}</div></div>
          </div>

          {bakeryHisab.length > 0 && (
            <details className="rp-fold" open>
              <summary>বেকারি অনুযায়ী বিক্রি ও লাভ</summary>
              <p style={S.small}>শুধু পণ্যের লাভ। ডেলিভারি চার্জ, ছাড় ও ভাড়া এখানে ধরা হয়নি।</p>
              {bakeryHisab.map((b) => (
                <div key={b.shop} className="rp-card" style={{ ...S.card, marginBottom: 8 }}>
                  <b>🏪 {b.shop}</b>
                  <div style={S.small}>অর্ডার {bn(b.orders.size)} · বিক্রি {money(b.sales)} · কেনা {money(b.cost)} · লাভ <b>{money(b.profit)}</b></div>
                  {b.missing > 0 && <div style={S.small}>⚠️ {bn(b.missing)}টা আইটেমে দাম বা কেনা দাম নেই, তাই লাভে ধরা হয়নি।</div>}
                </div>
              ))}
            </details>
          )}
          <details className="rp-fold">
            <summary>বেশি বিক্রি হওয়া পণ্য</summary>
          {hisab.best.map((p, i) => (
            <div key={i} className="rp-card" style={{ ...S.card, marginBottom: 8 }}>
              <b>{bn(i + 1)}. {p.name}</b> {p.unit && <span style={S.small}>({p.unit})</span>}{p.shop && <span style={S.small}> · 🏪 {p.shop}</span>}
              <div style={S.small}>পরিমাণ {bn(p.qty)} · বিক্রি {money(p.revenue)}</div>
            </div>
          ))}
          {hisab.best.length === 0 && <p style={S.small}>এই সময়ে বিক্রি নেই।</p>}
          </details>
          <details className="rp-fold">
            <summary>বিক্রি হয়নি এমন পণ্য</summary>
          <p style={S.small}>{hisab.unsold.length ? hisab.unsold.map((p) => p.name + (bakeryNameOf(p) ? ' (' + bakeryNameOf(p) + ')' : '')).join(', ') : 'সব পণ্যই বিক্রি হয়েছে।'}</p>
          </details>
          <details className="rp-fold">
            <summary>বড় কাস্টমার</summary>
          {hisab.topCust.map((c, i) => (
            <div key={i} className="rp-card" style={{ ...S.card, marginBottom: 8 }}>
              <b>{c.name}</b> · {bn(c.phone || '')}
              <div style={S.small}>অর্ডার {bn(c.orders)} · কেনা {money(c.spent)}</div>
            </div>
          ))}
          </details>
          <details className="rp-fold">
            <summary>ব্যস্ত সময়</summary>
          {hisab.hours.map((x) => (
            <div key={x.h} style={S.small}>{bn(String(x.h).padStart(2, '0'))}:০০–{bn(String((x.h + 1) % 24).padStart(2, '0'))}:০০ · {bn(x.n)}টা অর্ডার</div>
          ))}
          </details>
          <details className="rp-fold">
            <summary>পণ্যের কেনা দাম বসান</summary>
          <p style={S.small}>এটা কাস্টমার দেখতে পাবে না। বসালে পরের অর্ডারে লাভ নিজে নিজে হিসাব হবে। পুরনো অর্ডারের দাম বদলাবে না।</p>
          <p style={S.small}><b>একক মিলিয়ে লিখুন:</b> ১ কেজি লেখা থাকলে ১ কেজির কেনা দাম, ৫ লিটার লেখা থাকলে পুরো ৫ লিটার বোতলের কেনা দাম।</p>
          <p style={S.small}>কেনা দাম বাকি আছে <b>{bn(products.filter((p) => p.active !== false && costs[String(p.id)] === undefined).length)}টা</b> · বসানো হয়েছে <b>{bn(products.filter((p) => p.active !== false && costs[String(p.id)] !== undefined).length)}টা</b></p>
          <input style={S.input} placeholder="পণ্য খুঁজুন" value={costSearch} onChange={(e) => setCostSearch(e.target.value)} />
          <button style={{ ...S.btn, width: '100%', marginTop: 10, padding: '12px 14px' }} onClick={saveAllCosts}>লেখা সব কেনা দাম একসঙ্গে সেভ করুন</button>
          {products
            .filter((p) => p.active !== false)
            .filter((p) => !costSearch || ((p.name || '') + ' ' + bakeryNameOf(p)).toLowerCase().includes(costSearch.toLowerCase()))
            .sort((a, b) => {
              const am = costs[String(a.id)] === undefined ? 0 : 1
              const bm = costs[String(b.id)] === undefined ? 0 : 1
              return am - bm || String(a.name || '').localeCompare(String(b.name || ''), 'bn')
            })
            .slice(0, 100)
            .map((p) => (
              <div key={String(p.id)} style={{ ...S.row, marginTop: 8 }}>
                <div style={{ flex: 1, minWidth: 140 }}>
                  <b>{p.name}</b>
                  <div style={S.small}>{bakeryNameOf(p) ? '🏪 ' + bakeryNameOf(p) + ' · ' : ''}{p.unit} · বিক্রির দাম {money(p.price)} · কেনা দাম {costs[String(p.id)] !== undefined ? money(costs[String(p.id)]) : 'বসানো হয়নি'}</div>
                </div>
                <input style={{ ...S.input, width: 120 }} inputMode="decimal" placeholder="কেনা দাম"
                  value={costDraft[String(p.id)] ?? costs[String(p.id)] ?? ''}
                  onChange={(e) => setCostDraft((d) => ({ ...d, [String(p.id)]: e.target.value }))} />
                <button style={S.btn} onClick={() => saveCost(p)}>সেভ</button>
              </div>
            ))}
          </details>
        </div>
      )}
    </div>
  )
}




