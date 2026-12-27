import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useBakeryNames } from '../../lib/bakery.js'
import OrderAccount, { ManualOrderForm } from './OrderAccount.jsx'
import { RiderPanel, ExpensePanel, CF_CSS } from './RiderExpense.jsx'
import Dashboard from './Dashboard.jsx'

// DUARE Cash Flow Control (হিসাব খাতা)
// ধাপ ১: দোকান ও কেনা। ধাপ ২: অর্ডারের হিসাব ও customer বাকি।
// ধাপ ৩: Rider, ভাংতি, দিন শেষের হিসাব, খরচ।

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']
const toBn = (value) => String(value ?? '').replace(/[0-9]/g, (d) => BN[Number(d)])
const toEn = (value) => String(value ?? '').replace(/[০-৯]/g, (d) => String(BN.indexOf(d)))
const num = (value) => {
  const text = toEn(value).replace(/,/g, '').trim()
  if (text === '') return NaN
  const n = Number(text)
  return Number.isFinite(n) ? n : NaN
}
const cleanInput = (value) => {
  const cleaned = String(value).replace(/[^0-9০-৯.]/g, '')
  const parts = cleaned.split('.')
  return parts.length > 2 ? parts[0] + '.' + parts.slice(1).join('') : cleaned
}
const money = (value) => {
  const n = Number(value || 0)
  const text = n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  return '৳' + toBn(text)
}
const qtyText = (value) => toBn(String(Number(value || 0)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''))
const todayDhaka = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
const dateText = (value) => {
  if (!value) return ''
  const [y, m, d] = String(value).slice(0, 10).split('-')
  return toBn(`${d}/${m}/${y}`)
}

const METHODS = [
  ['cash', 'নগদ (Cash)'],
  ['bkash', 'bKash'],
  ['nagad', 'Nagad'],
  ['bank', 'ব্যাংক'],
  ['other', 'অন্য'],
]
const methodLabel = (key) => (METHODS.find(([k]) => k === key) || [])[1] || ''
const UNITS = ['কেজি', 'গ্রাম', 'লিটার', 'মিলি', 'পিস', 'প্যাকেট', 'ডজন', 'বস্তা', 'কার্টন', 'বোতল']
const STATUS_BN = { new: 'নতুন', confirmed: 'কনফার্মড', packing: 'প্যাকিং', out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারড', cancelled: 'বাতিল' }
const SOURCE_BN = { app: 'অ্যাপ', phone: 'ফোন', whatsapp: 'WhatsApp', other: 'অন্য' }
const orderCode = (o) => o?.public_code || o?.order_no || ('#' + (o?.id || ''))
const orderDateKey = (o) => o?.created_at ? new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }) : ''

const emptyItem = () => ({
  key: `${Date.now()}-${Math.random()}`,
  product_id: '',
  product_name: '',
  qty: '',
  unit: 'পিস',
  unit_cost: '',
})

const styles = {
  summaryGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 },
  summaryCard: { background: '#102A4A', color: '#fff', borderRadius: 16, padding: 14 },
  summaryCardLight: { background: '#FFF3E2', color: '#102A4A', border: '1px solid #F3D9B8', borderRadius: 16, padding: 14 },
  summaryLabel: { fontSize: 13, opacity: 0.85, fontWeight: 700 },
  summaryValue: { fontSize: 22, fontWeight: 900, marginTop: 4 },
  sectionRow: { display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6, marginBottom: 12 },
  card: { background: '#fff', border: '1px solid #E7EDF4', borderRadius: 16, padding: 14, marginBottom: 12 },
  cardHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  title: { fontWeight: 900, fontSize: 17, color: '#102A4A' },
  sub: { color: '#5A6B7F', fontSize: 13, marginTop: 3, lineHeight: 1.5 },
  due: { fontWeight: 900, fontSize: 18, color: '#B45309', whiteSpace: 'nowrap' },
  clear: { fontWeight: 900, fontSize: 15, color: '#15803D', whiteSpace: 'nowrap' },
  advance: { fontWeight: 900, fontSize: 15, color: '#1D5FA8', whiteSpace: 'nowrap' },
  btnRow: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  smallBtn: { border: '1.5px solid #D8E2EE', background: '#F4F8FC', color: '#102A4A', borderRadius: 12, padding: '10px 12px', fontWeight: 800, fontSize: 14 },
  orangeBtn: { border: 0, background: '#F97316', color: '#fff', borderRadius: 12, padding: '10px 12px', fontWeight: 900, fontSize: 14 },
  dangerBtn: { border: '1.5px solid #F3C2C2', background: '#FFF5F5', color: '#B91C1C', borderRadius: 12, padding: '10px 12px', fontWeight: 800, fontSize: 14 },
  line: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderBottom: '1px dashed #E7EDF4', fontSize: 14 },
  itemBox: { border: '1px solid #E7EDF4', borderRadius: 14, padding: 12, marginBottom: 10, background: '#FBFCFE' },
  totalBox: { background: '#FFF8EF', border: '1px solid #F3D9B8', borderRadius: 14, padding: 12, margin: '12px 0' },
  cancelled: { opacity: 0.62 },
  badge: { display: 'inline-block', background: '#FDECEC', color: '#B91C1C', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 800, marginLeft: 6 },
}

// ফর্ম তালিকার উপরে খোলে, তাই খোলার পর স্ক্রিন সেখানে নিয়ে যাওয়া হয়
const jumpTo = (id) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)

export default function CashflowPanel({ products = [], orders = [] }) {
  const bakeryNameOf = useBakeryNames()
  // দুই বেকারিতে একই নামের পণ্য থাকলে যেন আলাদা বোঝা যায়
  const purchaseName = (p) => (bakeryNameOf(p) ? `${p.name} (${bakeryNameOf(p)})` : p.name)
  const [section, setSection] = useState('order')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  // বার্তাটা স্ক্রিনের উপরে ভেসে থাকে, কিছুক্ষণ পর নিজে সরে যায়
  useEffect(() => {
    if (!msg) return undefined
    const timer = setTimeout(() => setMsg(null), 5000)
    return () => clearTimeout(timer)
  }, [msg])
  const [suppliers, setSuppliers] = useState([])
  const [purchases, setPurchases] = useState([])
  const [items, setItems] = useState([])
  const [entries, setEntries] = useState([])
  const [orderAccounts, setOrderAccounts] = useState([])
  const [orderPayments, setOrderPayments] = useState([])
  const [riders, setRiders] = useState([])
  const [orderDataError, setOrderDataError] = useState('')
  const [orderSearch, setOrderSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState('all')
  const [selectedOrderId, setSelectedOrderId] = useState('')
  const [manualOpen, setManualOpen] = useState(false)
  const [extraOrders, setExtraOrders] = useState([])
  const [orderOverrides, setOrderOverrides] = useState({})

  const [supplierFormOpen, setSupplierFormOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState(null)
  const [supplierForm, setSupplierForm] = useState({ name: '', phone: '', note: '', opening_due: '', opening_date: todayDhaka(), active: true })

  const [purchaseFormOpen, setPurchaseFormOpen] = useState(false)
  const [purchaseForm, setPurchaseForm] = useState({
    supplier_id: '', purchase_date: todayDhaka(), order_id: '', paid_amount: '', paid_method: 'cash', note: '', items: [emptyItem()],
  })

  const [entryForm, setEntryForm] = useState(null) // {kind, supplier_id, purchase_id, entry_date, amount, method, settlement, note}
  const [openSupplierId, setOpenSupplierId] = useState('')
  const [cancelBox, setCancelBox] = useState(null) // {type: 'purchase'|'entry', id, reason}

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    const [s, p, i, e, oa, op, rd] = await Promise.all([
      supabase.from('cf_suppliers').select('*').order('name'),
      supabase.from('cf_purchases').select('*').order('purchase_date', { ascending: false }).order('created_at', { ascending: false }).limit(500),
      supabase.from('cf_purchase_items').select('*').limit(2000),
      supabase.from('cf_supplier_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000),
      supabase.from('cf_order_accounts').select('*').limit(2000),
      supabase.from('cf_order_payments').select('*').order('payment_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000),
      supabase.from('cf_riders').select('*').order('name'),
    ])
    if (!rd.error) setRiders(rd.data || [])
    const supplierErr = s.error || p.error || i.error || e.error
    if (supplierErr) {
      setMsg({ type: 'err', text: 'দোকানের হিসাব আনা যায়নি। ধাপ ১-এর SQL চালানো হয়েছে কি না দেখো। (' + supplierErr.message + ')' })
    } else {
      setSuppliers(s.data || [])
      setPurchases(p.data || [])
      setItems(i.data || [])
      setEntries(e.data || [])
    }
    const orderErr = oa.error || op.error
    if (orderErr) {
      setOrderDataError('অর্ডারের হিসাব আনা যায়নি। ধাপ ২-এর SQL চালানো হয়েছে কি না দেখো। (' + orderErr.message + ')')
    } else {
      setOrderDataError('')
      setOrderAccounts(oa.data || [])
      setOrderPayments(op.data || [])
    }
    if (!silent) setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const itemsByPurchase = useMemo(() => {
    const map = {}
    items.forEach((it) => {
      if (!map[it.purchase_id]) map[it.purchase_id] = []
      map[it.purchase_id].push(it)
    })
    return map
  }, [items])

  const purchaseTotal = useCallback((purchaseId) => {
    return (itemsByPurchase[purchaseId] || []).reduce((sum, it) => sum + Number(it.line_total || 0), 0)
  }, [itemsByPurchase])

  const purchaseDueMap = useMemo(() => {
    const map = {}
    purchases.forEach((purchase) => {
      if (purchase.cancelled_at) { map[purchase.id] = 0; return }
      let due = purchaseTotal(purchase.id) - Number(purchase.paid_amount || 0)
      entries.forEach((en) => {
        if (en.cancelled_at || en.purchase_id !== purchase.id) return
        if (en.kind === 'payment') due -= Number(en.amount || 0)
        if (en.kind === 'return' && en.settlement !== 'refund') due -= Number(en.amount || 0)
      })
      map[purchase.id] = due
    })
    // নির্দিষ্ট কেনার সঙ্গে যুক্ত নয় এমন শোধ/ফেরত সবচেয়ে পুরনো কেনা থেকে আগে কাটবে।
    // নাহলে দোকানের মোট বাকি আর কেনার কার্ডের বাকি মিলত না।
    const unlinkedBySupplier = {}
    entries.forEach((en) => {
      if (en.cancelled_at || en.purchase_id) return
      const amount = en.kind === 'payment' || (en.kind === 'return' && en.settlement !== 'refund')
        ? Number(en.amount || 0) : 0
      if (amount > 0) unlinkedBySupplier[en.supplier_id] = (unlinkedBySupplier[en.supplier_id] || 0) + amount
    })
    Object.entries(unlinkedBySupplier).forEach(([supplierId, amount]) => {
      let left = amount
      purchases
        .filter((purchase) => String(purchase.supplier_id) === String(supplierId) && !purchase.cancelled_at)
        .sort((a, b) => String(a.purchase_date || '').localeCompare(String(b.purchase_date || ''))
          || String(a.created_at || '').localeCompare(String(b.created_at || '')))
        .forEach((purchase) => {
          if (left <= 0) return
          const cut = Math.min(Math.max(map[purchase.id] || 0, 0), left)
          map[purchase.id] -= cut
          left -= cut
        })
    })
    Object.keys(map).forEach((id) => { map[id] = Math.round(map[id] * 100) / 100 })
    return map
  }, [entries, purchases, purchaseTotal])

  const purchaseDue = useCallback((purchase) => purchaseDueMap[purchase.id] || 0, [purchaseDueMap])

  const supplierCalc = useCallback((supplierId) => {
    let opening = 0
    let bought = 0
    let returned = 0
    let paid = 0
    purchases.forEach((p) => {
      if (p.supplier_id !== supplierId || p.cancelled_at) return
      bought += purchaseTotal(p.id)
      paid += Number(p.paid_amount || 0)
    })
    entries.forEach((en) => {
      if (en.supplier_id !== supplierId || en.cancelled_at) return
      if (en.kind === 'opening_due') opening += Number(en.amount || 0)
      if (en.kind === 'payment') paid += Number(en.amount || 0)
      if (en.kind === 'return') {
        returned += Number(en.amount || 0)
        if (en.settlement === 'refund') paid -= Number(en.amount || 0)
      }
    })
    const due = Math.round((opening + bought - returned - paid) * 100) / 100
    return { opening, bought, returned, paid, due }
  }, [entries, purchases, purchaseTotal])

  const summary = useMemo(() => {
    let totalDue = 0
    let totalAdvance = 0
    suppliers.forEach((s) => {
      const due = supplierCalc(s.id).due
      if (due > 0) totalDue += due
      if (due < 0) totalAdvance += Math.abs(due)
    })
    const month = todayDhaka().slice(0, 7)
    let monthBuy = 0
    purchases.forEach((p) => {
      if (!p.cancelled_at && String(p.purchase_date).slice(0, 7) === month) monthBuy += purchaseTotal(p.id)
    })
    return { totalDue, totalAdvance, monthBuy }
  }, [suppliers, purchases, purchaseTotal, supplierCalc])

  const allOrders = useMemo(() => {
    const map = new Map()
    ;[...extraOrders, ...orders].forEach((o) => {
      if (o?.id === undefined || o?.id === null) return
      const key = String(o.id)
      if (!map.has(key)) map.set(key, orderOverrides[key] ? { ...o, ...orderOverrides[key] } : o)
    })
    Object.values(orderOverrides).forEach((o) => {
      if (o?.id !== undefined && o?.id !== null && !map.has(String(o.id))) map.set(String(o.id), o)
    })
    return [...map.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }, [extraOrders, orders, orderOverrides])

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

  const orderInfo = useCallback((o) => {
    const account = accountByOrder[String(o.id)] || null
    const paid = Math.round((paidByOrder[String(o.id)] || 0) * 100) / 100
    const total = o.total_amount === null || o.total_amount === undefined ? null : Number(o.total_amount)
    const tracked = !account || account.payment_tracking !== false || paid !== 0
    const due = total === null ? null : Math.round((total - paid) * 100) / 100
    return { account, paid, total, tracked, due, isTest: !!account?.is_test }
  }, [accountByOrder, paidByOrder])

  const orderSummary = useMemo(() => {
    let customerDue = 0
    let dueOrders = 0
    let legacyOrders = 0
    allOrders.forEach((o) => {
      const info = orderInfo(o)
      if (!info.tracked) legacyOrders += 1
      if (o.status === 'cancelled' || info.isTest || !info.tracked || info.due === null) return
      if (info.due > 0) { customerDue += info.due; dueOrders += 1 }
    })
    const today = todayDhaka()
    let todayPaid = 0
    orderPayments.forEach((p) => {
      if (p.cancelled_at || String(p.payment_date).slice(0, 10) !== today) return
      if (accountByOrder[String(p.order_id)]?.is_test) return
      if (p.kind === 'payment') todayPaid += Number(p.amount || 0)
      if (p.kind === 'refund') todayPaid -= Number(p.amount || 0)
    })
    return { customerDue, dueOrders, legacyOrders, todayPaid }
  }, [allOrders, orderInfo, orderPayments, accountByOrder])

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    const today = todayDhaka()
    return allOrders.filter((o) => {
      const info = orderInfo(o)
      if (orderFilter === 'due' && !(info.tracked && !info.isTest && o.status !== 'cancelled' && info.due > 0)) return false
      if (orderFilter === 'today' && orderDateKey(o) !== today) return false
      if (orderFilter === 'manual' && !['phone', 'whatsapp', 'other'].includes(info.account?.source)) return false
      if (orderFilter === 'legacy' && info.tracked) return false
      if (orderFilter === 'test' && !info.isTest) return false
      if (!q) return true
      return [orderCode(o), o.name, o.phone, o.phone_norm, o.address, o.area]
        .some((x) => String(x || '').toLowerCase().includes(q))
    })
  }, [allOrders, orderFilter, orderInfo, orderSearch])

  const handleOrderChanged = useCallback((freshOrder, freshAccount) => {
    if (freshOrder?.id !== undefined && freshOrder?.id !== null) {
      setOrderOverrides((prev) => ({ ...prev, [String(freshOrder.id)]: freshOrder }))
    }
    if (freshAccount?.order_id !== undefined && freshAccount?.order_id !== null) {
      setOrderAccounts((prev) => {
        const rest = prev.filter((a) => String(a.order_id) !== String(freshAccount.order_id))
        return [freshAccount, ...rest]
      })
    }
    load(true)
  }, [load])

  const handleManualCreated = useCallback(async (result) => {
    setManualOpen(false)
    setMsg({ type: 'ok', text: 'অর্ডার যোগ হয়েছে: ' + (result?.public_code || result?.order_no || '') })
    if (result?.id) {
      const { data } = await supabase.from('shop_orders').select('*').eq('id', result.id).single()
      if (data) {
        setExtraOrders((prev) => [data, ...prev.filter((o) => String(o.id) !== String(data.id))])
        setSelectedOrderId(String(data.id))
      }
    }
    load(true)
  }, [load])

  const supplierName = (id) => (suppliers.find((s) => s.id === id) || {}).name || 'দোকান'
  const orderLabel = (orderId) => {
    const o = orders.find((x) => String(x.id) === String(orderId))
    if (!o) return orderId ? 'Order #' + toBn(orderId) : ''
    return orderCode(o) + (o.name ? ' · ' + o.name : '')
  }

  const runRpc = async (fn, args, okText) => {
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) {
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
      return false
    }
    setMsg({ type: 'ok', text: okText })
    await load()
    return true
  }

  const openSupplierForm = (supplier) => {
    jumpTo('cfs-supplier-form')
    if (supplier) {
      setEditingSupplier(supplier)
      setSupplierForm({ name: supplier.name || '', phone: supplier.phone || '', note: supplier.note || '', opening_due: '', opening_date: todayDhaka(), active: supplier.active !== false })
    } else {
      setEditingSupplier(null)
      setSupplierForm({ name: '', phone: '', note: '', opening_due: '', opening_date: todayDhaka(), active: true })
    }
    setSupplierFormOpen(true)
  }

  const saveSupplier = async () => {
    if (!supplierForm.name.trim()) { setMsg({ type: 'err', text: 'দোকানের নাম লিখো।' }); return }
    if (editingSupplier) {
      const ok = await runRpc('cf_update_supplier', {
        p_id: editingSupplier.id,
        p_name: supplierForm.name,
        p_phone: supplierForm.phone || null,
        p_note: supplierForm.note || null,
        p_active: supplierForm.active,
      }, 'দোকানের তথ্য সেভ হয়েছে ✅')
      if (ok) setSupplierFormOpen(false)
      return
    }
    const opening = supplierForm.opening_due === '' ? 0 : num(supplierForm.opening_due)
    if (Number.isNaN(opening) || opening < 0) { setMsg({ type: 'err', text: 'আগের বাকির টাকা ঠিক করে লিখো। না থাকলে ফাঁকা রাখো।' }); return }
    const ok = await runRpc('cf_create_supplier', {
      p_name: supplierForm.name,
      p_phone: supplierForm.phone || null,
      p_note: supplierForm.note || null,
      p_opening_due: opening,
      p_opening_date: supplierForm.opening_date || todayDhaka(),
    }, 'দোকান যোগ হয়েছে ✅')
    if (ok) setSupplierFormOpen(false)
  }

  const openPurchaseForm = (supplierId) => {
    jumpTo('cfs-purchase-form')
    setPurchaseForm({
      supplier_id: supplierId || (suppliers.find((s) => s.active !== false) || {}).id || '',
      purchase_date: todayDhaka(),
      order_id: '',
      paid_amount: '',
      paid_method: 'cash',
      note: '',
      items: [emptyItem()],
    })
    setPurchaseFormOpen(true)
  }

  const purchaseFormTotal = purchaseForm.items.reduce((sum, it) => {
    const q = num(it.qty)
    const c = num(it.unit_cost)
    return sum + (Number.isNaN(q) || Number.isNaN(c) ? 0 : Math.round(q * c * 100) / 100)
  }, 0)
  const purchaseFormPaid = purchaseForm.paid_amount === '' ? 0 : num(purchaseForm.paid_amount)

  const updateItem = (key, patch) => {
    setPurchaseForm((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.key === key ? { ...it, ...patch } : it)),
    }))
  }

  const savePurchase = async () => {
    if (!purchaseForm.supplier_id) { setMsg({ type: 'err', text: 'আগে দোকান বাছো। দোকান না থাকলে আগে দোকান যোগ করো।' }); return }
    const cleanItems = []
    for (const it of purchaseForm.items) {
      if (!it.product_name.trim() && it.qty === '' && it.unit_cost === '') continue
      const q = num(it.qty)
      const c = num(it.unit_cost)
      if (!it.product_name.trim()) { setMsg({ type: 'err', text: 'পণ্যের নাম লিখো।' }); return }
      if (Number.isNaN(q) || q <= 0) { setMsg({ type: 'err', text: it.product_name + ': পরিমাণ ঠিক করে লিখো।' }); return }
      if (Number.isNaN(c) || c < 0) { setMsg({ type: 'err', text: it.product_name + ': কেনা দাম ঠিক করে লিখো।' }); return }
      cleanItems.push({ product_id: it.product_id || null, product_name: it.product_name.trim(), qty: q, unit: it.unit || 'পিস', unit_cost: c })
    }
    if (!cleanItems.length) { setMsg({ type: 'err', text: 'অন্তত একটা পণ্য লিখো।' }); return }
    if (Number.isNaN(purchaseFormPaid) || purchaseFormPaid < 0 || purchaseFormPaid > purchaseFormTotal) {
      setMsg({ type: 'err', text: 'কত দিলে তা মোটের বেশি হতে পারে না।' })
      return
    }
    const ok = await runRpc('cf_create_purchase', {
      p_supplier_id: purchaseForm.supplier_id,
      p_purchase_date: purchaseForm.purchase_date || todayDhaka(),
      p_order_id: purchaseForm.order_id ? Number(purchaseForm.order_id) : null,
      p_paid_amount: purchaseFormPaid,
      p_paid_method: purchaseFormPaid > 0 ? purchaseForm.paid_method : null,
      p_note: purchaseForm.note || null,
      p_items: cleanItems,
    }, 'কেনার হিসাব সেভ হয়েছে ✅')
    if (ok) setPurchaseFormOpen(false)
  }

  const openEntryForm = (kind, supplierId, purchaseId) => {
    jumpTo('cfs-entry-form')
    setEntryForm({
      kind,
      supplier_id: supplierId,
      purchase_id: purchaseId || '',
      entry_date: todayDhaka(),
      amount: '',
      method: 'cash',
      settlement: 'due',
      note: '',
    })
  }

  const saveEntry = async () => {
    const amount = num(entryForm.amount)
    if (Number.isNaN(amount) || amount <= 0) { setMsg({ type: 'err', text: 'টাকার পরিমাণ ঠিক করে লিখো।' }); return }
    const ok = await runRpc('cf_add_supplier_entry', {
      p_supplier_id: entryForm.supplier_id,
      p_purchase_id: entryForm.purchase_id || null,
      p_entry_date: entryForm.entry_date || todayDhaka(),
      p_kind: entryForm.kind,
      p_amount: amount,
      p_method: entryForm.kind === 'payment' || entryForm.settlement === 'refund' ? entryForm.method : null,
      p_settlement: entryForm.kind === 'return' ? entryForm.settlement : null,
      p_note: entryForm.note || null,
    }, entryForm.kind === 'payment' ? 'বাকি শোধ সেভ হয়েছে ✅' : 'মাল ফেরতের হিসাব সেভ হয়েছে ✅')
    if (ok) setEntryForm(null)
  }

  const doCancel = async () => {
    if (!cancelBox.reason.trim()) { setMsg({ type: 'err', text: 'বাতিলের কারণ লিখো।' }); return }
    const ok = cancelBox.type === 'purchase'
      ? await runRpc('cf_cancel_purchase', { p_id: cancelBox.id, p_reason: cancelBox.reason }, 'কেনার হিসাব বাতিল হয়েছে।')
      : await runRpc('cf_cancel_supplier_entry', { p_id: cancelBox.id, p_reason: cancelBox.reason }, 'Entry বাতিল হয়েছে।')
    if (ok) setCancelBox(null)
  }

  const entryTitle = (en) => {
    if (en.kind === 'opening_due') return 'শুরুর আগের বাকি'
    if (en.kind === 'payment') return 'বাকি শোধ' + (en.method ? ' · ' + methodLabel(en.method) : '')
    if (en.kind === 'return') return en.settlement === 'refund'
      ? 'মাল ফেরত · টাকা হাতে ফেরত' + (en.method ? ' · ' + methodLabel(en.method) : '')
      : 'মাল ফেরত · বাকি থেকে কমল'
    return en.kind
  }

  const sections = [
    ['order', '🧾 অর্ডারের হিসাব'],
    ['supplier', '🏪 দোকান ও কেনা'],
    ['rider', '🛵 Rider ও দিন শেষ'],
    ['expense', '🧾 খরচ'],
    ['dashboard', '📊 Dashboard'],
  ]

  return (
    <div data-da-own="1">
      <style>{CF_CSS}</style>
      <div className="da-section-heading">
        <div>
          <h2>হিসাব খাতা</h2>
          <p>অর্ডার, customer বাকি, দোকান থেকে কেনা আর শোধের হিসাব এক জায়গায়।</p>
        </div>
      </div>

      <div style={styles.sectionRow}>
        {sections.map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={`da-chip ${section === key ? 'on' : ''}`}
            onClick={() => setSection(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && <div className={`msg cfs-msg ${msg.type}`}>{msg.text}</div>}
      {loading && <p className="note">হিসাব আনা হচ্ছে…</p>}

      {section === 'rider' && (
        <RiderPanel orders={allOrders} purchases={purchases} supplierEntries={entries} onChanged={() => load(true)} />
      )}

      {section === 'expense' && (
        <ExpensePanel orders={allOrders} onChanged={() => load(true)} />
      )}

      {section === 'dashboard' && <Dashboard />}

      {section === 'order' && !loading && (
        <div className="cfo">
          {orderDataError && <div className="msg err">{orderDataError}</div>}
          <div className="cfo-summary" style={styles.summaryGrid}>
            <div style={styles.summaryCard}>
              <div style={styles.summaryLabel}>customer বাকি</div>
              <div style={styles.summaryValue}>{money(orderSummary.customerDue)}</div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>{toBn(orderSummary.dueOrders)}টা অর্ডারে বাকি</div>
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>আজ customer টাকা</div>
              <div style={styles.summaryValue}>{money(orderSummary.todayPaid)}</div>
              {orderSummary.legacyOrders > 0 && <div style={styles.sub}>আগের {toBn(orderSummary.legacyOrders)}টা অর্ডার বাকিতে ধরা হয়নি</div>}
            </div>
          </div>
          <p style={styles.sub}>এখানে সাম্প্রতিক অর্ডারগুলো দেখা যাচ্ছে। পুরনো অর্ডার খুঁজতে Report পেজ থেকে অর্ডার খুলে হিসাব দেখো।</p>
          <div style={styles.btnRow}>
            <button type="button" style={styles.orangeBtn} onClick={() => setManualOpen(!manualOpen)}>
              {manualOpen ? 'ফোন অর্ডার বন্ধ করুন' : '+ ফোন/WhatsApp অর্ডার'}
            </button>
            <button type="button" style={styles.smallBtn} onClick={() => load()}>↻ আবার আনুন</button>
          </div>
          <div style={{ height: 12 }} />
          {manualOpen && (
            <ManualOrderForm products={products} riders={riders} onCreated={handleManualCreated} onCancel={() => setManualOpen(false)} />
          )}
          <div className="field" style={{ marginTop: 14 }}>
            <label>অর্ডার খুঁজুন</label>
            <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="নাম, ফোন, ঠিকানা বা অর্ডার নম্বর" />
          </div>
          <div style={styles.sectionRow}>
            {[['all','সব'],['due','বাকি আছে'],['today','আজকের'],['manual','ফোন/WhatsApp'],['legacy','আগের অর্ডার'],['test','Test']].map(([key, label]) => (
              <button type="button" key={key} className={`da-chip ${orderFilter === key ? 'on' : ''}`} onClick={() => setOrderFilter(key)}>{label}</button>
            ))}
          </div>
          {filteredOrders.length === 0 && <div className="empty">এই খোঁজে কোনো অর্ডার নেই।</div>}
          {filteredOrders.slice(0, 60).map((o) => {
            const info = orderInfo(o)
            const open = selectedOrderId === String(o.id)
            return (
              <div key={o.id} className="cfo-card" style={styles.card}>
                <div style={styles.cardHead}>
                  <div>
                    <div style={styles.title}>
                      {orderCode(o)} · {o.name || 'customer'}
                      {info.isTest && <span style={{ ...styles.badge, background: '#EDE9FE', color: '#6D28D9' }}>Test</span>}
                    </div>
                    <div style={styles.sub}>
                      {o.phone} · {o.address}
                      <br />
                      {dateText(orderDateKey(o))} · {STATUS_BN[o.status] || o.status}
                      {info.account?.source ? ' · ' + (SOURCE_BN[info.account.source] || info.account.source) : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={info.tracked && info.due > 0 ? styles.due : styles.clear}>
                      {!info.tracked ? 'আগের হিসাব' : info.due === null ? 'দাম বাকি' : info.due > 0 ? 'বাকি ' + money(info.due) : 'বাকি নেই'}
                    </div>
                    <div style={styles.sub}>মোট {money(info.total)} · পাওয়া {money(info.paid)}</div>
                  </div>
                </div>
                <div className="cfo-open" style={styles.btnRow}>
                  <button type="button" style={open ? styles.orangeBtn : styles.smallBtn} onClick={() => setSelectedOrderId(open ? '' : String(o.id))}>
                    {open ? 'হিসাব বন্ধ করুন' : '🧾 হিসাব খুলুন'}
                  </button>
                </div>
                {open && <OrderAccount order={o} onChanged={handleOrderChanged} />}
              </div>
            )
          })}
          {filteredOrders.length > 60 && <p style={styles.sub}>প্রথম ৬০টা দেখানো হচ্ছে। খুঁজে নির্দিষ্ট অর্ডার বের করো।</p>}
        </div>
      )}

      {section === 'supplier' && !loading && (
        <div className="cfo cfs">
          <div className="cfo-summary" style={styles.summaryGrid}>
            <div style={styles.summaryCard}>
              <div style={styles.summaryLabel}>দোকানে মোট বাকি</div>
              <div style={styles.summaryValue}>{money(summary.totalDue)}</div>
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>এই মাসে কেনা</div>
              <div style={styles.summaryValue}>{money(summary.monthBuy)}</div>
              {summary.totalAdvance > 0 && <div style={styles.sub}>দোকানে অগ্রিম আছে {money(summary.totalAdvance)}</div>}
            </div>
          </div>

          <div style={styles.btnRow}>
            <button type="button" style={styles.orangeBtn} onClick={() => openSupplierForm(null)}>+ নতুন দোকান</button>
            <button type="button" style={styles.smallBtn} onClick={() => openPurchaseForm('')}>+ কেনা লিখুন</button>
            <button type="button" style={styles.smallBtn} onClick={load}>↻ আবার আনুন</button>
          </div>
          <div style={{ height: 12 }} />

          {supplierFormOpen && (
            <div id="cfs-supplier-form" className="cfs-form" style={styles.card}>
              <div style={styles.title}>{editingSupplier ? 'দোকানের তথ্য বদলান' : 'নতুন দোকান যোগ করুন'}</div>
              <div className="field" style={{ marginTop: 12 }}>
                <label>দোকানের নাম *</label>
                <input value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} placeholder="যেমন: মেহেরপুর পাইকারি বাজার" />
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>ফোন (ঐচ্ছিক)</label>
                  <input value={supplierForm.phone} onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })} placeholder="01XXXXXXXXX" inputMode="tel" />
                </div>
                {!editingSupplier && (
                  <div className="field">
                    <label>আগের বাকি থাকলে (টাকা)</label>
                    <input value={supplierForm.opening_due} onChange={(e) => setSupplierForm({ ...supplierForm, opening_due: cleanInput(e.target.value) })} placeholder="না থাকলে ফাঁকা" inputMode="decimal" />
                  </div>
                )}
              </div>
              {!editingSupplier && supplierForm.opening_due !== '' && num(supplierForm.opening_due) > 0 && (
                <div className="field">
                  <label>আগের বাকির তারিখ</label>
                  <input type="date" value={supplierForm.opening_date} onChange={(e) => setSupplierForm({ ...supplierForm, opening_date: e.target.value })} />
                </div>
              )}
              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={supplierForm.note} onChange={(e) => setSupplierForm({ ...supplierForm, note: e.target.value })} placeholder="যেমন: চাল-ডালের দোকান" />
              </div>
              {editingSupplier && (
                <label className="toggle">
                  <span>এই দোকান এখন চালু আছে</span>
                  <input type="checkbox" checked={supplierForm.active} onChange={(e) => setSupplierForm({ ...supplierForm, active: e.target.checked })} />
                </label>
              )}
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={saveSupplier}>{busy ? 'সেভ হচ্ছে…' : 'সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setSupplierFormOpen(false)}>বন্ধ করুন</button>
              </div>
            </div>
          )}

          {purchaseFormOpen && (
            <div id="cfs-purchase-form" className="cfs-form" style={styles.card}>
              <div style={styles.title}>কেনা লিখুন</div>
              <div className="cf-grid2" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>কোন দোকান থেকে *</label>
                  <select value={purchaseForm.supplier_id} onChange={(e) => setPurchaseForm({ ...purchaseForm, supplier_id: e.target.value })}>
                    <option value="">দোকান বাছুন</option>
                    {suppliers.filter((s) => s.active !== false).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>তারিখ</label>
                  <input type="date" value={purchaseForm.purchase_date} onChange={(e) => setPurchaseForm({ ...purchaseForm, purchase_date: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>কোন order-এর জন্য (ঐচ্ছিক)</label>
                <select value={purchaseForm.order_id} onChange={(e) => setPurchaseForm({ ...purchaseForm, order_id: e.target.value })}>
                  <option value="">কোনো নির্দিষ্ট order না</option>
                  {orders.slice(0, 100).map((o) => (
                    <option key={o.id} value={o.id}>
                      {(o.public_code || o.order_no || ('#' + o.id))} · {o.name || ''} · {money(o.total_amount)} · {STATUS_BN[o.status] || o.status}
                    </option>
                  ))}
                </select>
              </div>

              <datalist id="cf-product-names">
                {products.map((p) => <option key={p.id} value={purchaseName(p)} />)}
              </datalist>
              <datalist id="cf-units">
                {UNITS.map((u) => <option key={u} value={u} />)}
              </datalist>

              {purchaseForm.items.map((it, idx) => {
                const q = num(it.qty)
                const c = num(it.unit_cost)
                const line = Number.isNaN(q) || Number.isNaN(c) ? 0 : Math.round(q * c * 100) / 100
                return (
                  <div key={it.key} style={styles.itemBox}>
                    <div style={styles.cardHead}>
                      <strong>পণ্য {toBn(idx + 1)}</strong>
                      {purchaseForm.items.length > 1 && (
                        <button
                          type="button"
                          style={styles.dangerBtn}
                          onClick={() => setPurchaseForm((prev) => ({ ...prev, items: prev.items.filter((x) => x.key !== it.key) }))}
                        >
                          বাদ দিন
                        </button>
                      )}
                    </div>
                    <div className="field" style={{ marginTop: 10 }}>
                      <label>পণ্যের নাম *</label>
                      <input
                        value={it.product_name}
                        list="cf-product-names"
                        onChange={(e) => {
                          const name = e.target.value
                          const found = products.find((p) => purchaseName(p) === name)
                          updateItem(it.key, {
                            product_name: name,
                            product_id: found ? found.id : '',
                            unit: found && found.sell_mode === 'kg' ? 'কেজি' : it.unit,
                          })
                        }}
                        placeholder="যেমন: মিনিকেট চাল"
                      />
                    </div>
                    <div className="cf-grid3">
                      <div className="field">
                        <label>পরিমাণ *</label>
                        <input value={it.qty} onChange={(e) => updateItem(it.key, { qty: cleanInput(e.target.value) })} placeholder="যেমন: ২৫" inputMode="decimal" />
                      </div>
                      <div className="field">
                        <label>Unit</label>
                        <input value={it.unit} list="cf-units" onChange={(e) => updateItem(it.key, { unit: e.target.value })} placeholder="কেজি / পিস / বস্তা" />
                      </div>
                      <div className="field">
                        <label>কেনা দাম (প্রতি unit) *</label>
                        <input value={it.unit_cost} onChange={(e) => updateItem(it.key, { unit_cost: cleanInput(e.target.value) })} placeholder="যেমন: ৬৮" inputMode="decimal" />
                      </div>
                    </div>
                    <div style={styles.sub}>এই পণ্যের মোট: <strong>{money(line)}</strong></div>
                  </div>
                )
              })}
              <button
                type="button"
                style={styles.smallBtn}
                onClick={() => setPurchaseForm((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }))}
              >
                + আরেকটা পণ্য
              </button>

              <div style={styles.totalBox}>
                <div style={styles.line}><span>সব মিলিয়ে মোট</span><strong>{money(purchaseFormTotal)}</strong></div>
                <div className="cf-grid2" style={{ marginTop: 10 }}>
                  <div className="field">
                    <label>এখন কত দিলে (টাকা)</label>
                    <input value={purchaseForm.paid_amount} onChange={(e) => setPurchaseForm({ ...purchaseForm, paid_amount: cleanInput(e.target.value) })} placeholder="পুরোটা বাকি হলে ফাঁকা" inputMode="decimal" />
                  </div>
                  <div className="field">
                    <label>কীভাবে দিলে</label>
                    <select value={purchaseForm.paid_method} onChange={(e) => setPurchaseForm({ ...purchaseForm, paid_method: e.target.value })}>
                      {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </div>
                </div>
                <div style={styles.line}>
                  <span>বাকি থাকবে</span>
                  <strong>{money(Math.max(0, purchaseFormTotal - (Number.isNaN(purchaseFormPaid) ? 0 : purchaseFormPaid)))}</strong>
                </div>
              </div>

              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={purchaseForm.note} onChange={(e) => setPurchaseForm({ ...purchaseForm, note: e.target.value })} placeholder="যেমন: সকালের বাজার" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={savePurchase}>{busy ? 'সেভ হচ্ছে…' : 'কেনা সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setPurchaseFormOpen(false)}>বন্ধ করুন</button>
              </div>
            </div>
          )}

          {entryForm && (
            <div id="cfs-entry-form" className="cfs-form" style={styles.card}>
              <div style={styles.title}>
                {entryForm.kind === 'payment' ? 'বাকি শোধ লিখুন' : 'মাল ফেরত লিখুন'} · {supplierName(entryForm.supplier_id)}
              </div>
              {entryForm.purchase_id && <p style={styles.sub}>এই entry-টা নির্দিষ্ট একটা কেনার সঙ্গে যুক্ত থাকবে।</p>}
              <div className="cf-grid2" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>তারিখ</label>
                  <input type="date" value={entryForm.entry_date} onChange={(e) => setEntryForm({ ...entryForm, entry_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>টাকার পরিমাণ *</label>
                  <input value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: cleanInput(e.target.value) })} placeholder="যেমন: ৫০০" inputMode="decimal" />
                </div>
              </div>
              {entryForm.kind === 'return' && (
                <div className="field">
                  <label>ফেরতের হিসাব কীভাবে হবে</label>
                  <select value={entryForm.settlement} onChange={(e) => setEntryForm({ ...entryForm, settlement: e.target.value })}>
                    <option value="due">বাকি থেকে কমবে</option>
                    <option value="refund">টাকা হাতে ফেরত পেয়েছি</option>
                  </select>
                </div>
              )}
              {(entryForm.kind === 'payment' || entryForm.settlement === 'refund') && (
                <div className="field">
                  <label>{entryForm.kind === 'payment' ? 'কীভাবে দিলে' : 'কীভাবে ফেরত পেলে'}</label>
                  <select value={entryForm.method} onChange={(e) => setEntryForm({ ...entryForm, method: e.target.value })}>
                    {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
              )}
              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={entryForm.note} onChange={(e) => setEntryForm({ ...entryForm, note: e.target.value })} placeholder={entryForm.kind === 'return' ? 'যেমন: ২ প্যাকেট নষ্ট ছিল' : 'যেমন: বিকেলে দিয়ে এলাম'} />
              </div>
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={saveEntry}>{busy ? 'সেভ হচ্ছে…' : 'সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setEntryForm(null)}>বন্ধ করুন</button>
              </div>
            </div>
          )}

          {cancelBox && (
            <div id="cfs-cancel-form" className="cfs-form" style={styles.card}>
              <div style={styles.title}>বাতিলের কারণ লিখুন</div>
              <p style={styles.sub}>Entry মুছে যাবে না, বাতিল হিসেবে থেকে যাবে। হিসাব থেকে বাদ যাবে।</p>
              <div className="field" style={{ marginTop: 10 }}>
                <label>কারণ *</label>
                <input value={cancelBox.reason} onChange={(e) => setCancelBox({ ...cancelBox, reason: e.target.value })} placeholder="যেমন: ভুল টাকা লিখেছিলাম" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" style={styles.dangerBtn} disabled={busy} onClick={doCancel}>{busy ? 'হচ্ছে…' : 'বাতিল করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setCancelBox(null)}>ফিরে যান</button>
              </div>
            </div>
          )}

          <h3 style={{ margin: '18px 0 10px' }}>দোকানের তালিকা</h3>
          {!suppliers.length && (
            <div style={styles.card}>
              <div style={styles.title}>এখনো কোনো দোকান যোগ হয়নি</div>
              <p style={styles.sub}>ওপরে "+ নতুন দোকান" চেপে প্রথম পাইকারি দোকানটা যোগ করো। আগের বাকি না থাকলে ওই ঘর ফাঁকা রাখলেই শূন্য থেকে শুরু হবে।</p>
            </div>
          )}
          {suppliers.map((s) => {
            const calc = supplierCalc(s.id)
            const open = openSupplierId === s.id
            const supplierEntries = entries.filter((en) => en.supplier_id === s.id)
            return (
              <div key={s.id} className="cfo-card" style={{ ...styles.card, ...(s.active === false ? styles.cancelled : {}) }}>
                <div style={styles.cardHead}>
                  <div>
                    <div style={styles.title}>
                      {s.name}
                      {s.active === false && <span style={styles.badge}>বন্ধ</span>}
                    </div>
                    <div style={styles.sub}>
                      {s.phone ? toBn(s.phone) : 'ফোন লেখা নেই'}
                      {s.note ? ' · ' + s.note : ''}
                    </div>
                  </div>
                  {calc.due > 0
                    ? <div style={styles.due}>বাকি {money(calc.due)}</div>
                    : calc.due < 0
                      ? <div style={styles.advance}>অগ্রিম {money(Math.abs(calc.due))}</div>
                      : <div style={styles.clear}>বাকি নেই ✓</div>}
                </div>
                <div className="cfs-actions" style={styles.btnRow}>
                  <button type="button" style={styles.smallBtn} onClick={() => openPurchaseForm(s.id)}>কেনা লিখুন</button>
                  <button type="button" style={styles.smallBtn} onClick={() => openEntryForm('payment', s.id, '')}>বাকি শোধ</button>
                  <button type="button" style={styles.smallBtn} onClick={() => openEntryForm('return', s.id, '')}>মাল ফেরত</button>
                  <button type="button" style={styles.smallBtn} onClick={() => setOpenSupplierId(open ? '' : s.id)}>{open ? 'হিসাব বন্ধ করুন' : 'হিসাব দেখুন'}</button>
                  <button type="button" style={styles.smallBtn} onClick={() => openSupplierForm(s)}>তথ্য বদলান</button>
                </div>
                {open && (
                  <div style={{ marginTop: 12 }}>
                    <div style={styles.line}><span>শুরুর আগের বাকি</span><strong>{money(calc.opening)}</strong></div>
                    <div style={styles.line}><span>মোট কেনা</span><strong>{money(calc.bought)}</strong></div>
                    <div style={styles.line}><span>মাল ফেরত</span><strong>{money(calc.returned)}</strong></div>
                    <div style={styles.line}><span>মোট পরিশোধ</span><strong>{money(calc.paid)}</strong></div>
                    <div style={styles.line}>
                      <span>{calc.due >= 0 ? 'এখন বাকি' : 'দোকানে অগ্রিম'}</span>
                      <strong>{money(Math.abs(calc.due))}</strong>
                    </div>
                    {!!supplierEntries.length && <h4 style={{ margin: '14px 0 6px' }}>শোধ ও ফেরতের entry</h4>}
                    {supplierEntries.map((en) => (
                      <div key={en.id} style={{ ...styles.line, ...(en.cancelled_at ? styles.cancelled : {}) }}>
                        <span>
                          {dateText(en.entry_date)} · {entryTitle(en)}
                          {en.note ? ' · ' + en.note : ''}
                          {en.cancelled_at ? ' · বাতিল: ' + (en.cancel_reason || '') : ''}
                        </span>
                        <span style={{ whiteSpace: 'nowrap' }}>
                          <strong>{money(en.amount)}</strong>
                          {!en.cancelled_at && (
                            <button
                              type="button"
                              style={{ ...styles.dangerBtn, padding: '4px 8px', marginLeft: 8, fontSize: 12 }}
                              onClick={() => { setCancelBox({ type: 'entry', id: en.id, reason: '' }); jumpTo('cfs-cancel-form') }}
                            >
                              বাতিল
                            </button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          <h3 style={{ margin: '18px 0 10px' }}>কেনার তালিকা</h3>
          {!purchases.length && (
            <div style={styles.card}>
              <p style={styles.sub}>এখনো কোনো কেনা লেখা হয়নি। দোকান যোগ করে "কেনা লিখুন" চাপো।</p>
            </div>
          )}
          {purchases.map((p) => {
            const total = purchaseTotal(p.id)
            const due = purchaseDue(p)
            const pItems = itemsByPurchase[p.id] || []
            return (
              <div key={p.id} className="cfo-card" style={{ ...styles.card, ...(p.cancelled_at ? styles.cancelled : {}) }}>
                <div style={styles.cardHead}>
                  <div>
                    <div style={styles.title}>
                      {supplierName(p.supplier_id)}
                      {p.cancelled_at && <span style={styles.badge}>বাতিল</span>}
                    </div>
                    <div style={styles.sub}>
                      {dateText(p.purchase_date)}
                      {p.order_id ? ' · Order: ' + orderLabel(p.order_id) : ''}
                      {p.note ? ' · ' + p.note : ''}
                      {p.cancelled_at ? ' · কারণ: ' + (p.cancel_reason || '') : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 900, fontSize: 18 }}>{money(total)}</div>
                    {!p.cancelled_at && (due > 0
                      ? <div style={styles.due}>বাকি {money(due)}</div>
                      : due < 0
                        ? <div style={styles.advance}>বেশি দেওয়া {money(Math.abs(due))}</div>
                        : <div style={styles.clear}>শোধ ✓</div>)}
                  </div>
                </div>
                <details className="cfs-items">
                  <summary>পণ্য {toBn(pItems.length)}টা · দেওয়া {money(p.paid_amount)}</summary>
                  {pItems.map((it) => (
                    <div key={it.id} style={styles.line}>
                      <span>{it.product_name} · {qtyText(it.qty)} {it.unit} × {money(it.unit_cost)}</span>
                      <strong>{money(it.line_total)}</strong>
                    </div>
                  ))}
                  <div style={styles.line}>
                    <span>কেনার সময় দেওয়া{p.paid_method ? ' · ' + methodLabel(p.paid_method) : ''}</span>
                    <strong>{money(p.paid_amount)}</strong>
                  </div>
                </details>
                {!p.cancelled_at && (
                  <div className="cfs-actions" style={styles.btnRow}>
                    {due > 0 && <button type="button" style={styles.smallBtn} onClick={() => openEntryForm('payment', p.supplier_id, p.id)}>এই কেনার বাকি শোধ</button>}
                    <button type="button" style={styles.smallBtn} onClick={() => openEntryForm('return', p.supplier_id, p.id)}>মাল ফেরত</button>
                    <button type="button" style={styles.dangerBtn} onClick={() => { setCancelBox({ type: 'purchase', id: p.id, reason: '' }); jumpTo('cfs-cancel-form') }}>বাতিল করুন</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

