import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// DUARE Cash Flow Control (হিসাব খাতা)
// ধাপ ১: দোকান ও কেনা। বাকি অংশ পরের ধাপে আসবে।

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
const qtyText = (value) => toBn(String(Number(value || 0)).replace(/\.?0+$/, ''))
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

export default function CashflowPanel({ products = [], orders = [] }) {
  const [section, setSection] = useState('supplier')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [suppliers, setSuppliers] = useState([])
  const [purchases, setPurchases] = useState([])
  const [items, setItems] = useState([])
  const [entries, setEntries] = useState([])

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

  const load = useCallback(async () => {
    setLoading(true)
    const [s, p, i, e] = await Promise.all([
      supabase.from('cf_suppliers').select('*').order('name'),
      supabase.from('cf_purchases').select('*').order('purchase_date', { ascending: false }).order('created_at', { ascending: false }).limit(500),
      supabase.from('cf_purchase_items').select('*').limit(2000),
      supabase.from('cf_supplier_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000),
    ])
    const err = s.error || p.error || i.error || e.error
    if (err) {
      setMsg({ type: 'err', text: 'হিসাবের তথ্য আনা যায়নি। ধাপ ১-এর SQL চালানো হয়েছে কি না দেখো। (' + err.message + ')' })
    } else {
      setSuppliers(s.data || [])
      setPurchases(p.data || [])
      setItems(i.data || [])
      setEntries(e.data || [])
    }
    setLoading(false)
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

  const purchaseDue = useCallback((purchase) => {
    if (purchase.cancelled_at) return 0
    let due = purchaseTotal(purchase.id) - Number(purchase.paid_amount || 0)
    entries.forEach((en) => {
      if (en.cancelled_at || en.purchase_id !== purchase.id) return
      if (en.kind === 'payment') due -= Number(en.amount || 0)
      if (en.kind === 'return') due -= Number(en.amount || 0)
      if (en.kind === 'return' && en.settlement === 'refund') due += Number(en.amount || 0)
    })
    return Math.round(due * 100) / 100
  }, [entries, purchaseTotal])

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

  const supplierName = (id) => (suppliers.find((s) => s.id === id) || {}).name || 'দোকান'
  const orderLabel = (orderId) => {
    const o = orders.find((x) => String(x.id) === String(orderId))
    if (!o) return orderId ? 'Order #' + toBn(orderId) : ''
    return (o.public_code || o.order_no || ('#' + o.id)) + (o.name ? ' · ' + o.name : '')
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
    ['supplier', '🏪 দোকান ও কেনা'],
    ['rider', '🛵 Rider ও দিন শেষ'],
    ['expense', '🧾 খরচ'],
    ['dashboard', '📊 Dashboard'],
  ]

  return (
    <div>
      <div className="da-section-heading">
        <div>
          <h2>হিসাব খাতা</h2>
          <p>দোকান থেকে কেনা, বাকি আর শোধের হিসাব এক জায়গায়।</p>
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

      {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
      {loading && <p className="note">হিসাব আনা হচ্ছে…</p>}

      {section !== 'supplier' && (
        <div style={styles.card}>
          <div style={styles.title}>
            {section === 'rider' ? 'Rider ও দিন শেষ' : section === 'expense' ? 'খরচ' : 'Dashboard'}
          </div>
          <p style={styles.sub}>
            {section === 'rider'
              ? 'এটা ধাপ ৩-এ আসবে: rider-এর তালিকা, ভাংতি, দিন শেষের হিসাব আর rider-এর পাওনা।'
              : section === 'expense'
                ? 'এটা ধাপ ৩-এ আসবে: প্যাকেট, মোবাইল, রিকশা ভাড়াসহ অন্য খরচ।'
                : 'এটা ধাপ ৪-এ আসবে: দিন/সপ্তাহ/মাসের বিক্রি, কেনা, খরচ, লাভ আর CSV।'}
          </p>
        </div>
      )}

      {section === 'supplier' && !loading && (
        <>
          <div style={styles.summaryGrid}>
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
            <div style={styles.card}>
              <div style={styles.title}>{editingSupplier ? 'দোকানের তথ্য বদলান' : 'নতুন দোকান যোগ করুন'}</div>
              <div className="field" style={{ marginTop: 12 }}>
                <label>দোকানের নাম *</label>
                <input value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} placeholder="যেমন: মেহেরপুর পাইকারি বাজার" />
              </div>
              <div className="row">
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
            <div style={styles.card}>
              <div style={styles.title}>কেনা লিখুন</div>
              <div className="row" style={{ marginTop: 12 }}>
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
                {products.map((p) => <option key={p.id} value={p.name} />)}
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
                          const found = products.find((p) => p.name === name)
                          updateItem(it.key, {
                            product_name: name,
                            product_id: found ? found.id : '',
                            unit: found && found.sell_mode === 'kg' ? 'কেজি' : it.unit,
                          })
                        }}
                        placeholder="যেমন: মিনিকেট চাল"
                      />
                    </div>
                    <div className="row">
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
                <div className="row" style={{ marginTop: 10 }}>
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
            <div style={styles.card}>
              <div style={styles.title}>
                {entryForm.kind === 'payment' ? 'বাকি শোধ লিখুন' : 'মাল ফেরত লিখুন'} · {supplierName(entryForm.supplier_id)}
              </div>
              {entryForm.purchase_id && <p style={styles.sub}>এই entry-টা নির্দিষ্ট একটা কেনার সঙ্গে যুক্ত থাকবে।</p>}
              <div className="row" style={{ marginTop: 12 }}>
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
            <div style={styles.card}>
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
              <div key={s.id} style={{ ...styles.card, ...(s.active === false ? styles.cancelled : {}) }}>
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
                <div style={styles.btnRow}>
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
                              onClick={() => setCancelBox({ type: 'entry', id: en.id, reason: '' })}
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
              <div key={p.id} style={{ ...styles.card, ...(p.cancelled_at ? styles.cancelled : {}) }}>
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
                <div style={{ marginTop: 10 }}>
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
                </div>
                {!p.cancelled_at && (
                  <div style={styles.btnRow}>
                    {due > 0 && <button type="button" style={styles.smallBtn} onClick={() => openEntryForm('payment', p.supplier_id, p.id)}>এই কেনার বাকি শোধ</button>}
                    <button type="button" style={styles.smallBtn} onClick={() => openEntryForm('return', p.supplier_id, p.id)}>মাল ফেরত</button>
                    <button type="button" style={styles.dangerBtn} onClick={() => setCancelBox({ type: 'purchase', id: p.id, reason: '' })}>বাতিল করুন</button>
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
