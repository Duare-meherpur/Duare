import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// DUARE হিসাব খাতা ধাপ ৩: Rider, ভাংতি, দিন শেষের হিসাব, খরচ।

export const CF_CSS = `
.cf-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.cf-grid3{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:8px}
.cf-grid2 .field,.cf-grid3 .field{min-width:0!important;margin-bottom:0!important}
.cf-grid2 .field input,.cf-grid2 .field select,.cf-grid2 .field textarea,
.cf-grid3 .field input,.cf-grid3 .field select,.cf-grid3 .field textarea,
.cf-wrap .field input,.cf-wrap .field select,.cf-wrap .field textarea{
  width:100%!important;min-width:0;box-sizing:border-box}
.cf-grid2 .field label,.cf-grid3 .field label{overflow-wrap:anywhere}
`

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
  const text = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  return (n < 0 ? '−৳' : '৳') + toBn(text)
}
const todayDhaka = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
const dhakaDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }) : '')
const scrollToForm = (id) => {
  setTimeout(() => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, 80)
}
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
const orderCode = (o) => o?.public_code || o?.order_no || ('#' + (o?.id || ''))

const ENTRY_KINDS = [
  ['cash_returned', 'Rider টাকা ফেরত দিল (দিন শেষ)'],
  ['wage_paid', 'পাওনা শোধ দিলাম'],
  ['advance', 'আগাম দিলাম'],
  ['advance_return', 'আগাম ফেরত পেলাম'],
  ['wage_due', 'মজুরি / পাওনা যোগ'],
  ['bonus', 'বোনাস পাওনা'],
  ['deduction', 'পাওনা থেকে কাটলাম'],
]
const kindLabel = (key) => (ENTRY_KINDS.find(([k]) => k === key) || [])[1] || key
const NO_METHOD_KINDS = ['wage_due', 'bonus', 'deduction']
const DUE_SIGN = { wage_due: 1, bonus: 1, advance_return: 1, wage_paid: -1, advance: -1, deduction: -1, cash_returned: 0 }

const EXPENSE_CATS = [
  ['packet', 'প্যাকেট / পলি'],
  ['mobile', 'মোবাইল রিচার্জ'],
  ['internet', 'ইন্টারনেট'],
  ['transport', 'রিকশা / যাতায়াত'],
  ['fuel', 'তেল / জ্বালানি'],
  ['printing', 'ছাপা / স্টিকার'],
  ['repair', 'মেরামত'],
  ['shop', 'দোকানের খরচ'],
  ['other', 'অন্য খরচ'],
]
const catLabel = (key) => (EXPENSE_CATS.find(([k]) => k === key) || [])[1] || key

const styles = {
  summaryGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 },
  summaryCard: { background: '#102A4A', color: '#fff', borderRadius: 16, padding: 14 },
  summaryCardLight: { background: '#FFF3E2', color: '#102A4A', border: '1px solid #F3D9B8', borderRadius: 16, padding: 14 },
  summaryLabel: { fontSize: 13, opacity: 0.85, fontWeight: 700 },
  summaryValue: { fontSize: 22, fontWeight: 900, marginTop: 4 },
  card: { background: '#fff', border: '1px solid #E7EDF4', borderRadius: 16, padding: 14, marginBottom: 12 },
  cardHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  title: { fontWeight: 900, fontSize: 17, color: '#102A4A' },
  sub: { color: '#5A6B7F', fontSize: 13, marginTop: 3, lineHeight: 1.5 },
  due: { fontWeight: 900, fontSize: 18, color: '#B45309', whiteSpace: 'nowrap' },
  clear: { fontWeight: 900, fontSize: 15, color: '#15803D', whiteSpace: 'nowrap' },
  advance: { fontWeight: 900, fontSize: 15, color: '#1D5FA8', whiteSpace: 'nowrap' },
  badge: { display: 'inline-block', background: '#F1F5F9', color: '#475569', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 800, marginLeft: 6 },
  line: { display: 'flex', justifyContent: 'space-between', gap: 10, padding: '5px 0', fontSize: 14, lineHeight: 1.5 },
  btnRow: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 },
  smallBtn: { border: '1.5px solid #D8C9AE', background: '#fff', color: '#102A4A', borderRadius: 12, padding: '10px 14px', fontWeight: 800, fontSize: 14, cursor: 'pointer' },
  orangeBtn: { border: 0, background: '#F97316', color: '#fff', borderRadius: 12, padding: '10px 14px', fontWeight: 900, fontSize: 14, cursor: 'pointer' },
  dangerBtn: { border: '1.5px solid #F3C2C2', background: '#FFF5F5', color: '#B91C1C', borderRadius: 12, padding: '8px 12px', fontWeight: 800, fontSize: 13, cursor: 'pointer' },
  cancelled: { opacity: 0.55 },
  chipRow: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 },
}

export function RiderPanel({ orders = [], purchases = [], supplierEntries = [], onChanged }) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useEffect(() => {
    if (!msg) return undefined
    const timer = setTimeout(() => setMsg(null), 5000)
    return () => clearTimeout(timer)
  }, [msg])
  const [riders, setRiders] = useState([])
  const [days, setDays] = useState([])
  const [entries, setEntries] = useState([])
  const [expenses, setExpenses] = useState([])
  const [accounts, setAccounts] = useState([])
  const [payments, setPayments] = useState([])
  const [deliveredOrders, setDeliveredOrders] = useState([])
  const [date, setDate] = useState(todayDhaka())
  const [riderForm, setRiderForm] = useState(null)
  const [dayForm, setDayForm] = useState(null)
  const [entryForm, setEntryForm] = useState(null)
  const [cancelBox, setCancelBox] = useState(null)
  const [closes, setCloses] = useState([])
  const [statusTimes, setStatusTimes] = useState({})
  const [closeForm, setCloseForm] = useState(null)
  const [closeCancelBox, setCloseCancelBox] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [r, d, e, x, a, p, o, cl, tm] = await Promise.all([
      supabase.from('cf_riders').select('*').order('name'),
      supabase.from('cf_rider_days').select('*').order('work_date', { ascending: false }).limit(1000),
      supabase.from('cf_rider_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000),
      supabase.from('cf_expenses').select('*').order('expense_date', { ascending: false }).limit(2000),
      supabase.from('cf_order_accounts').select('*').limit(2000),
      supabase.from('cf_order_payments').select('*').order('payment_date', { ascending: false }).limit(2000),
      supabase.from('shop_orders').select('id,public_code,order_no,name,phone,status,total_amount,created_at,status_updated_at')
        .eq('status', 'delivered').order('status_updated_at', { ascending: false }).limit(500),
      supabase.from('cf_rider_day_closes').select('*').order('work_date', { ascending: false }).limit(1000),
      supabase.rpc('cf_order_status_times'),
    ])
    setLoading(false)
    if (r.error) {
      setMsg({ type: 'err', text: 'Rider-এর হিসাব আনা যায়নি। ধাপ ৩-এর SQL চালানো হয়েছে কি না দেখো। (' + r.error.message + ')' })
      return
    }
    setRiders(r.data || [])
    setDays(d.data || [])
    setEntries(e.data || [])
    setExpenses(x.data || [])
    setAccounts(a.data || [])
    setPayments(p.data || [])
    setDeliveredOrders(o.data || [])
    setCloses(cl.error ? [] : (cl.data || []))
    const times = {}
    if (!tm.error) (tm.data || []).forEach((row) => { times[row.order_id] = row })
    setStatusTimes(times)
    if (cl.error || tm.error) {
      setMsg({ type: 'err', text: 'ধাপ ৫-এর SQL চালালে দিনের হিসাব বন্ধ আর পৌঁছানোর সময়ের হিসাব চালু হবে। বাকি হিসাব চলবে।' })
    }
  }, [])

  useEffect(() => { load() }, [load])

  const orderById = useMemo(() => {
    const map = {}
    ;[...deliveredOrders, ...orders].forEach((o) => { if (o?.id) map[o.id] = o })
    return map
  }, [deliveredOrders, orders])
  const accountByOrder = useMemo(() => {
    const map = {}
    accounts.forEach((a) => { map[a.order_id] = a })
    return map
  }, [accounts])
  const deliveredDateOf = useCallback((account) => {
    const fromHistory = dhakaDate(statusTimes[account?.order_id]?.delivered_at)
    if (fromHistory) return fromHistory
    if (account?.delivery_date) return account.delivery_date
    const order = orderById[account?.order_id]
    return order ? dhakaDate(order.status_updated_at || order.created_at) : ''
  }, [statusTimes, orderById])
  const riderName = (id) => (riders.find((r) => r.id === id) || {}).name || 'Rider'
  const firstRiderId = (riders.find((r) => r.active !== false) || riders[0] || {}).id || ''

  const riderDue = useCallback((riderId) => {
    const orderWage = accounts.reduce((sum, a) => {
      if (a.rider_id !== riderId || a.is_test) return sum
      const order = orderById[a.order_id]
      if (!order || order.status !== 'delivered') return sum
      return sum + Number(a.wage_amount || 0)
    }, 0)
    const entryNet = entries.reduce((sum, e) => {
      if (e.rider_id !== riderId || e.cancelled_at) return sum
      return sum + (DUE_SIGN[e.kind] || 0) * Number(e.amount || 0)
    }, 0)
    return { due: Math.round((orderWage + entryNet) * 100) / 100, orderWage }
  }, [accounts, entries, orderById])

  const dayCalc = useCallback((riderId, day) => {
    const deliveryAccounts = accounts.filter((a) => {
      if (a.rider_id !== riderId || a.is_test || deliveredDateOf(a) !== day) return false
      const order = orderById[a.order_id]
      return order && order.status === 'delivered'
    })
    const wageDay = deliveryAccounts.reduce((s, a) => s + Number(a.wage_amount || 0), 0)
    const fareDay = accounts.reduce((s, a) => {
      if (a.rider_id !== riderId || a.is_test || deliveredDateOf(a) !== day) return s
      if (a.fare_paid_by !== 'rider') return s
      const order = orderById[a.order_id]
      if (!order || order.status === 'cancelled') return s
      return s + Number(a.vehicle_fare || 0)
    }, 0)
    const floatRow = days.find((d) => d.rider_id === riderId && d.work_date === day)
    const riderPayments = payments.filter((p) => {
      if (p.cancelled_at || p.payment_date !== day || p.handled_by !== 'rider') return false
      if (p.kind !== 'payment' && p.kind !== 'refund') return false
      return accountByOrder[p.order_id]?.rider_id === riderId
    })
    const riderExpenses = expenses.filter((x) => !x.cancelled_at && x.expense_date === day && x.paid_by === 'rider' && x.rider_id === riderId)
    const returned = entries.filter((e) => !e.cancelled_at && e.rider_id === riderId && e.entry_date === day && e.kind === 'cash_returned')
    const byMethod = {}
    METHODS.forEach(([method]) => {
      const floatAmt = floatRow && floatRow.float_method === method ? Number(floatRow.float_given || 0) : 0
      const pay = riderPayments.reduce((s, p) => s + (p.method === method ? (p.kind === 'refund' ? -1 : 1) * Number(p.amount || 0) : 0), 0)
      const exp = riderExpenses.reduce((s, x) => s + (x.method === method ? Number(x.amount || 0) : 0), 0)
      const ret = returned.reduce((s, e) => s + (e.method === method ? Number(e.amount || 0) : 0), 0)
      const fare = method === 'cash' ? fareDay : 0
      byMethod[method] = Math.round((floatAmt + pay - exp - ret - fare) * 100) / 100
    })
    const collectedCash = riderPayments.reduce((s, p) => s + (p.method === 'cash' ? (p.kind === 'refund' ? -1 : 1) * Number(p.amount || 0) : 0), 0)
    const expenseCash = riderExpenses.reduce((s, x) => s + (x.method === 'cash' ? Number(x.amount || 0) : 0), 0)
    const floatCash = floatRow && floatRow.float_method === 'cash' ? Number(floatRow.float_given || 0) : 0
    const returnedCash = returned.reduce((s, e) => s + (e.method === 'cash' ? Number(e.amount || 0) : 0), 0)
    return {
      deliveries: deliveryAccounts.length,
      goodsTotal: deliveryAccounts.reduce((s, a) => s + Number(orderById[a.order_id]?.total_amount || 0), 0),
      wageDay,
      fareDay,
      floatRow,
      collected: riderPayments.reduce((s, p) => s + (p.kind === 'refund' ? -1 : 1) * Number(p.amount || 0), 0),
      collectedCash,
      expenseDay: riderExpenses.reduce((s, x) => s + Number(x.amount || 0), 0),
      returnedDay: returned.reduce((s, e) => s + Number(e.amount || 0), 0),
      returnedCash,
      expectedCash: Math.round((floatCash + collectedCash - expenseCash - fareDay) * 100) / 100,
      byMethod,
    }
  }, [accounts, days, entries, expenses, payments, accountByOrder, orderById, deliveredDateOf])

  const totals = useMemo(() => {
    let due = 0
    let deliveries = 0
    let cashInHand = 0
    let returned = 0
    riders.forEach((r) => {
      const d = riderDue(r.id).due
      if (d > 0) due += d
      const c = dayCalc(r.id, date)
      deliveries += c.deliveries
      cashInHand += c.byMethod.cash || 0
      returned += c.returnedDay
    })
    return { due, deliveries, cashInHand, returned }
  }, [riders, riderDue, dayCalc, date])

  const ownerDay = useMemo(() => {
    const ownerPay = payments.reduce((s, p) => {
      if (p.cancelled_at || p.payment_date !== date || p.handled_by !== 'owner') return s
      if (p.kind !== 'payment' && p.kind !== 'refund') return s
      return s + (p.kind === 'refund' ? -1 : 1) * Number(p.amount || 0)
    }, 0)
    const returned = entries.reduce((s, e) => (!e.cancelled_at && e.entry_date === date && e.kind === 'cash_returned' ? s + Number(e.amount || 0) : s), 0)
    const ownerExpenses = expenses.reduce((s, x) => (!x.cancelled_at && x.expense_date === date && x.paid_by === 'owner' ? s + Number(x.amount || 0) : s), 0)
    const supplierPaid = supplierEntries.reduce((s, e) => (!e.cancelled_at && e.entry_date === date && e.kind === 'payment' ? s + Number(e.amount || 0) : s), 0)
      + purchases.reduce((s, p) => (!p.cancelled_at && p.purchase_date === date ? s + Number(p.paid_amount || 0) : s), 0)
    const riderPaidOut = entries.reduce((s, e) => (!e.cancelled_at && e.entry_date === date && (e.kind === 'wage_paid' || e.kind === 'advance') ? s + Number(e.amount || 0) : s), 0)
    const unassigned = payments.reduce((s, p) => {
      if (p.cancelled_at || p.payment_date !== date || p.handled_by !== 'rider') return s
      if (p.kind !== 'payment' && p.kind !== 'refund') return s
      if (accountByOrder[p.order_id]?.rider_id) return s
      return s + (p.kind === 'refund' ? -1 : 1) * Number(p.amount || 0)
    }, 0)
    return {
      ownerPay, returned, ownerExpenses, supplierPaid, riderPaidOut, unassigned,
      net: Math.round((ownerPay + returned - ownerExpenses - supplierPaid - riderPaidOut) * 100) / 100,
    }
  }, [payments, entries, expenses, supplierEntries, purchases, accountByOrder, date])

  const runRpc = async (fn, args, okText, after) => {
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) {
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
      return false
    }
    setMsg({ type: 'ok', text: okText })
    if (after) after()
    await load()
    if (onChanged) onChanged()
    return true
  }

  const saveRider = async () => {
    if (!riderForm.name.trim()) {
      setMsg({ type: 'err', text: 'Rider-এর নাম লিখো।' })
      return
    }
    const rate = riderForm.rate_per_delivery === '' ? 0 : num(riderForm.rate_per_delivery)
    if (!Number.isFinite(rate) || rate < 0) {
      setMsg({ type: 'err', text: 'প্রতি delivery মজুরি ঠিক সংখ্যায় লিখো।' })
      return
    }
    await runRpc('cf_save_rider', {
      p_id: riderForm.id || null,
      p_name: riderForm.name,
      p_phone: riderForm.phone,
      p_note: riderForm.note,
      p_active: !!riderForm.active,
      p_rate_per_delivery: riderForm.is_owner ? 0 : rate,
      p_is_owner: !!riderForm.is_owner,
    }, 'Rider সেভ হয়েছে।', () => setRiderForm(null))
  }

  const closeDay = async () => {
    const received = closeForm.received_cash === '' ? NaN : num(closeForm.received_cash)
    if (!Number.isFinite(received) || received < 0) {
      setMsg({ type: 'err', text: 'ফেরত পাওয়া নগদ টাকার পরিমাণ লিখো।' })
      return
    }
    const c = dayCalc(closeForm.rider_id, closeForm.work_date)
    await runRpc('cf_close_rider_day', {
      p_rider_id: closeForm.rider_id,
      p_work_date: closeForm.work_date,
      p_float_given: c.floatRow ? Number(c.floatRow.float_given || 0) : 0,
      p_float_method: c.floatRow?.float_method || null,
      p_deliveries: c.deliveries,
      p_goods_total: c.goodsTotal,
      p_collected_total: c.collected,
      p_collected_cash: c.collectedCash,
      p_expense_total: c.expenseDay,
      p_fare_total: c.fareDay,
      p_wage_total: c.wageDay,
      p_expected_cash: c.expectedCash,
      p_received_cash: received,
      p_note: closeForm.note,
    }, 'দিনের হিসাব বন্ধ হয়েছে।', () => setCloseForm(null))
  }

  const saveDay = async () => {
    const floatAmt = dayForm.float_given === '' ? 0 : num(dayForm.float_given)
    if (!dayForm.rider_id || !Number.isFinite(floatAmt) || floatAmt < 0) {
      setMsg({ type: 'err', text: 'Rider আর ভাংতির পরিমাণ ঠিক করে লিখো।' })
      return
    }
    await runRpc('cf_set_rider_day', {
      p_rider_id: dayForm.rider_id,
      p_work_date: dayForm.work_date,
      p_float_given: floatAmt,
      p_float_method: floatAmt > 0 ? dayForm.float_method : null,
      p_note: dayForm.note,
    }, 'ভাংতি সেভ হয়েছে।', () => setDayForm(null))
  }

  const saveEntry = async () => {
    const amount = num(entryForm.amount)
    if (!entryForm.rider_id || !Number.isFinite(amount) || amount <= 0) {
      setMsg({ type: 'err', text: 'Rider আর টাকার পরিমাণ ঠিক করে লিখো।' })
      return
    }
    await runRpc('cf_add_rider_entry', {
      p_rider_id: entryForm.rider_id,
      p_entry_date: entryForm.entry_date,
      p_kind: entryForm.kind,
      p_amount: amount,
      p_method: NO_METHOD_KINDS.includes(entryForm.kind) ? null : entryForm.method,
      p_order_id: entryForm.order_id ? Number(entryForm.order_id) : null,
      p_note: entryForm.note,
    }, 'Entry সেভ হয়েছে।', () => setEntryForm(null))
  }

  const sortedRiders = [...riders].sort((a, b) => Number(b.active !== false) - Number(a.active !== false) || a.name.localeCompare(b.name))

  const riderFormBox = riderForm && (
            <div id="cf-rider-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
              <div style={styles.title}>{riderForm.id ? 'Rider-এর তথ্য বদল' : 'নতুন rider'}</div>
              <div className="cf-grid2" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>নাম *</label>
                  <input value={riderForm.name} onChange={(e) => setRiderForm({ ...riderForm, name: e.target.value })} />
                </div>
                <div className="field">
                  <label>মোবাইল নম্বর</label>
                  <input value={riderForm.phone} onChange={(e) => setRiderForm({ ...riderForm, phone: e.target.value })} inputMode="tel" placeholder="01XXXXXXXXX" />
                </div>
              </div>
              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={riderForm.note} onChange={(e) => setRiderForm({ ...riderForm, note: e.target.value })} placeholder="যেমন: সাইকেল, বিকেলে আসে" />
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>প্রতি delivery মজুরি (টাকা)</label>
                  <input value={riderForm.rate_per_delivery} disabled={!!riderForm.is_owner} onChange={(e) => setRiderForm({ ...riderForm, rate_per_delivery: cleanInput(e.target.value) })} inputMode="decimal" placeholder="যেমন: ৩০" />
                </div>
                <div className="field">
                  <label>&nbsp;</label>
                  <label className="toggle">
                    <span>আমি নিজে delivery দিই</span>
                    <input type="checkbox" checked={!!riderForm.is_owner} onChange={(e) => setRiderForm({ ...riderForm, is_owner: e.target.checked })} />
                  </label>
                </div>
              </div>
              <p style={styles.sub}>অর্ডারে এই rider বাছলে মজুরি এই rate থেকে নিজে বসবে। চাইলে অর্ডারে বদলাতে পারবে। আমি নিজে হলে মজুরি ০।</p>
              {riderForm.id && (
                <label className="toggle">
                  <span>এই rider এখন কাজ করে</span>
                  <input type="checkbox" checked={!!riderForm.active} onChange={(e) => setRiderForm({ ...riderForm, active: e.target.checked })} />
                </label>
              )}
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={saveRider}>{busy ? 'সেভ হচ্ছে…' : 'সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setRiderForm(null)}>বন্ধ করুন</button>
              </div>
            </div>
          )

  const dayFormBox = dayForm && (
            <div id="cf-day-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
              <div style={styles.title}>ভাংতি বসান</div>
              <p style={styles.sub}>সকালে rider-কে খুচরা টাকা দিলে এখানে লিখো। একই দিনে আবার বসালে আগেরটাই বদলে যাবে।</p>
              <div className="cf-grid2" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>Rider</label>
                  <select value={dayForm.rider_id} onChange={(e) => setDayForm({ ...dayForm, rider_id: e.target.value })}>
                    {sortedRiders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>তারিখ</label>
                  <input type="date" max={todayDhaka()} value={dayForm.work_date} onChange={(e) => setDayForm({ ...dayForm, work_date: e.target.value })} />
                </div>
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>কত টাকা ভাংতি</label>
                  <input value={dayForm.float_given} onChange={(e) => setDayForm({ ...dayForm, float_given: cleanInput(e.target.value) })} placeholder="যেমন: ৫০০" inputMode="decimal" />
                </div>
                <div className="field">
                  <label>কীভাবে দিলে</label>
                  <select value={dayForm.float_method} onChange={(e) => setDayForm({ ...dayForm, float_method: e.target.value })}>
                    {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={dayForm.note} onChange={(e) => setDayForm({ ...dayForm, note: e.target.value })} />
              </div>
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={saveDay}>{busy ? 'সেভ হচ্ছে…' : 'ভাংতি সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setDayForm(null)}>বন্ধ করুন</button>
              </div>
            </div>
          )

  const entryFormBox = entryForm && (
            <div id="cf-entry-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
              <div style={styles.title}>Rider টাকার entry</div>
              <p style={styles.sub}>অর্ডারে মজুরি বসানো থাকলে সেটা পাওনায় নিজে যোগ হয়। এখানে “মজুরি / পাওনা যোগ” শুধু তখনই দিও যখন অর্ডারে মজুরি বসাওনি।</p>
              <div className="cf-grid2" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>Rider</label>
                  <select value={entryForm.rider_id} onChange={(e) => setEntryForm({ ...entryForm, rider_id: e.target.value })}>
                    {sortedRiders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>তারিখ</label>
                  <input type="date" max={todayDhaka()} value={entryForm.entry_date} onChange={(e) => setEntryForm({ ...entryForm, entry_date: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>কী ধরনের entry</label>
                <select value={entryForm.kind} onChange={(e) => setEntryForm({ ...entryForm, kind: e.target.value })}>
                  {ENTRY_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>কত টাকা *</label>
                  <input value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: cleanInput(e.target.value) })} inputMode="decimal" />
                </div>
                {!NO_METHOD_KINDS.includes(entryForm.kind) && (
                  <div className="field">
                    <label>কীভাবে</label>
                    <select value={entryForm.method} onChange={(e) => setEntryForm({ ...entryForm, method: e.target.value })}>
                      {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div className="field">
                <label>কোন অর্ডারের জন্য (ঐচ্ছিক)</label>
                <select value={entryForm.order_id} onChange={(e) => setEntryForm({ ...entryForm, order_id: e.target.value })}>
                  <option value="">কোনো নির্দিষ্ট অর্ডার না</option>
                  {orders.slice(0, 100).map((o) => (
                    <option key={o.id} value={o.id}>{orderCode(o)} · {o.name || ''} · {money(o.total_amount)}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={entryForm.note} onChange={(e) => setEntryForm({ ...entryForm, note: e.target.value })} placeholder="যেমন: দিন শেষে ফেরত" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={saveEntry}>{busy ? 'সেভ হচ্ছে…' : 'Entry সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setEntryForm(null)}>বন্ধ করুন</button>
              </div>
            </div>
          )

  const closeFormBox = closeForm && (() => {
            const c = dayCalc(closeForm.rider_id, closeForm.work_date)
            const received = closeForm.received_cash === '' ? NaN : num(closeForm.received_cash)
            const diff = Number.isFinite(received) ? Math.round((received - c.expectedCash) * 100) / 100 : null
            return (
              <div id="cf-close-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
                <div style={styles.title}>🔒 {riderName(closeForm.rider_id)} · {dateText(closeForm.work_date)} দিনের হিসাব বন্ধ</div>
                <p style={styles.sub}>বন্ধ করলে এই দিনের ভাংতি, টাকা ফেরত, rider-এর হাতের খরচ আর rider-এর তোলা payment বদলানো যাবে না। ভুল হলে কারণ লিখে বন্ধ বাতিল করে আবার বন্ধ করতে হবে। মজুরি শোধ পরে দেওয়া যাবে।</p>
                <div style={{ marginTop: 8 }}>
                  <div style={styles.line}><span>Delivery</span><strong>{toBn(c.deliveries)}টা · মাল {money(c.goodsTotal)}</strong></div>
                  <div style={styles.line}><span>ভাংতি + customer নগদ − খরচ − ভাড়া</span><strong>থাকার কথা {money(c.expectedCash)}</strong></div>
                  {c.returnedCash > 0 && <div style={styles.line}><span>আগেই ফেরত লেখা আছে</span><strong>{money(c.returnedCash)}</strong></div>}
                </div>
                <div className="field" style={{ marginTop: 10 }}>
                  <label>মোট কত নগদ ফেরত পেলে * (আগের ফেরতসহ)</label>
                  <input value={closeForm.received_cash} onChange={(e) => setCloseForm({ ...closeForm, received_cash: cleanInput(e.target.value) })} inputMode="decimal" placeholder="যেমন: ১২৫০" />
                </div>
                {diff !== null && (
                  <div className={`msg ${diff === 0 ? 'ok' : 'err'}`} style={{ marginTop: 10 }}>
                    {diff === 0 ? 'হিসাব পুরো মিলেছে ✓' : diff < 0 ? 'কম আছে (ঘাটতি) ' + money(Math.abs(diff)) : 'বেশি আছে ' + money(diff)}
                  </div>
                )}
                <div className="field">
                  <label>Note (ঐচ্ছিক)</label>
                  <input value={closeForm.note} onChange={(e) => setCloseForm({ ...closeForm, note: e.target.value })} placeholder="যেমন: ২০ টাকা কম, কাল দেবে" />
                </div>
                <div style={styles.btnRow}>
                  <button type="button" style={styles.orangeBtn} disabled={busy} onClick={closeDay}>{busy ? 'বন্ধ হচ্ছে…' : 'হিসাব বন্ধ করুন'}</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setCloseForm(null)}>ফিরে যান</button>
                </div>
              </div>
            )
          })()

  const closeCancelFormBox = closeCancelBox && (
            <div id="cf-close-cancel-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
              <div style={styles.title}>বন্ধ বাতিলের কারণ লিখুন</div>
              <p style={styles.sub}>বন্ধ করা হিসাব মুছে যাবে না, বাতিল হিসেবে থেকে যাবে। তারপর ঠিক করে আবার বন্ধ করতে হবে।</p>
              <div className="field" style={{ marginTop: 10 }}>
                <label>কারণ *</label>
                <input value={closeCancelBox.reason} onChange={(e) => setCloseCancelBox({ ...closeCancelBox, reason: e.target.value })} placeholder="যেমন: ভুল টাকা লিখেছিলাম" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" style={styles.dangerBtn} disabled={busy} onClick={async () => {
                  if (!closeCancelBox.reason.trim()) { setMsg({ type: 'err', text: 'বাতিলের কারণ লিখো।' }); return }
                  await runRpc('cf_cancel_rider_day_close', { p_id: closeCancelBox.id, p_reason: closeCancelBox.reason }, 'বন্ধ বাতিল হয়েছে। ঠিক করে আবার বন্ধ করো।', () => setCloseCancelBox(null))
                }}>বন্ধ বাতিল করুন</button>
                <button type="button" className="btn btn-ghost" onClick={() => setCloseCancelBox(null)}>ফিরে যান</button>
              </div>
            </div>
          )

  const cancelEntryBox = cancelBox && (
            <div id="cf-cancel-entry-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
              <div style={styles.title}>বাতিলের কারণ লিখুন</div>
              <p style={styles.sub}>Entry মুছে যাবে না, বাতিল হিসেবে থেকে যাবে। হিসাব থেকে বাদ যাবে।</p>
              <div className="field" style={{ marginTop: 10 }}>
                <label>কারণ *</label>
                <input value={cancelBox.reason} onChange={(e) => setCancelBox({ ...cancelBox, reason: e.target.value })} placeholder="যেমন: ভুল টাকা লিখেছিলাম" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" style={styles.dangerBtn} disabled={busy} onClick={async () => {
                  if (!cancelBox.reason.trim()) { setMsg({ type: 'err', text: 'বাতিলের কারণ লিখো।' }); return }
                  await runRpc('cf_cancel_rider_entry', { p_id: cancelBox.id, p_reason: cancelBox.reason }, 'Entry বাতিল হয়েছে।', () => setCancelBox(null))
                }}>বাতিল করুন</button>
                <button type="button" className="btn btn-ghost" onClick={() => setCancelBox(null)}>ফিরে যান</button>
              </div>
            </div>
          )


  return (
    <div className="cf-wrap cfo cfs" data-da-own="1">
      <style>{CF_CSS}</style>
      {msg && <div className={`msg cfs-msg ${msg.type}`}>{msg.text}</div>}
      {loading && <p className="note">Rider-এর হিসাব আনা হচ্ছে…</p>}

      {!loading && (
        <>
          <div className="cfo-summary" style={styles.summaryGrid}>
            <div style={styles.summaryCard}>
              <div style={styles.summaryLabel}>Rider-দের মোট পাওনা</div>
              <div style={styles.summaryValue}>{money(totals.due)}</div>
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>{date === todayDhaka() ? 'আজ' : dateText(date)} rider-এর হাতে নগদ থাকার কথা</div>
              <div style={styles.summaryValue}>{money(totals.cashInHand)}</div>
              <div style={{ fontSize: 12 }}>{toBn(totals.deliveries)}টা delivery · ফেরত পেয়েছি {money(totals.returned)}</div>
            </div>
          </div>

          <div className="cf-grid2" style={{ marginBottom: 12 }}>
            <div className="field">
              <label>কোন দিনের হিসাব</label>
              <input type="date" max={todayDhaka()} value={date} onChange={(e) => setDate(e.target.value || todayDhaka())} />
            </div>
            <div className="field">
              <label>&nbsp;</label>
              <button type="button" style={{ ...styles.smallBtn, width: '100%' }} onClick={load}>↻ আবার আনো</button>
            </div>
          </div>

          <div style={styles.chipRow}>
            <button type="button" style={styles.orangeBtn} onClick={() => { setRiderForm({ id: null, name: '', phone: '', note: '', active: true, rate_per_delivery: '', is_owner: false }); scrollToForm('cf-rider-form') }}>+ নতুন rider</button>
            <button type="button" style={styles.smallBtn} disabled={!riders.length} onClick={() => { setDayForm({ rider_id: firstRiderId, work_date: date, float_given: '', float_method: 'cash', note: '' }); scrollToForm('cf-day-form') }}>ভাংতি বসান</button>
            <button type="button" style={styles.smallBtn} disabled={!riders.length} onClick={() => { setEntryForm({ rider_id: firstRiderId, entry_date: date, kind: 'cash_returned', amount: '', method: 'cash', order_id: '', note: '' }); scrollToForm('cf-entry-form') }}>+ Rider টাকার entry</button>
          </div>




          {!riderForm?.anchor && riderFormBox}
          {!dayForm?.anchor && dayFormBox}
          {!entryForm?.anchor && entryFormBox}

          {!riders.length && (
            <div style={styles.card}>
              <div style={styles.title}>এখনো কোনো rider যোগ হয়নি</div>
              <p style={styles.sub}>ওপরে “+ নতুন rider” চেপে প্রথম rider যোগ করো। তারপর অর্ডারের হিসাব থেকে rider বাছা যাবে।</p>
            </div>
          )}

          {sortedRiders.map((r) => {
            const { due, orderWage } = riderDue(r.id)
            const c = dayCalc(r.id, date)
            const dayClose = closes.find((cl) => cl.rider_id === r.id && cl.work_date === date && !cl.cancelled_at)
            const cancelledCloses = closes.filter((cl) => cl.rider_id === r.id && cl.work_date === date && cl.cancelled_at)
            const otherMethods = METHODS.filter(([k]) => k !== 'cash' && (c.byMethod[k] || 0) !== 0)
            const formHere = [riderForm, dayForm, entryForm, closeForm, closeCancelBox].some((f) => f?.anchor === r.id)
            return (
              <div key={r.id} className="cfo-card" style={{ ...styles.card, ...(r.active === false && !formHere ? styles.cancelled : {}) }}>
                <div style={styles.cardHead}>
                  <div>
                    <div style={styles.title}>
                      🛵 {r.name}
                      {r.active === false && <span style={styles.badge}>বন্ধ</span>}
                    </div>
                    <div style={styles.sub}>
                      {r.phone ? toBn(r.phone) : 'ফোন লেখা নেই'}
                      {r.note ? ' · ' + r.note : ''}
                      {' · ' + (r.is_owner ? 'আমি নিজে, মজুরি ০' : 'প্রতি delivery মজুরি ' + money(r.rate_per_delivery || 0))}
                    </div>
                  </div>
                  {due > 0
                    ? <div style={styles.due}>পাওনা {money(due)}</div>
                    : due < 0
                      ? <div style={styles.advance}>আগাম আছে {money(Math.abs(due))}</div>
                      : <div style={styles.clear}>পাওনা নেই ✓</div>}
                </div>
                <details className="cfs-items">
                  <summary>{date === todayDhaka() ? 'আজ' : dateText(date)} {toBn(c.deliveries)}টা delivery · হাতে নগদ {money(c.byMethod.cash || 0)}</summary>
                  <div style={styles.line}><span>{date === todayDhaka() ? 'আজ' : dateText(date)} delivery</span><strong>{toBn(c.deliveries)}টা · মজুরি {money(c.wageDay)}</strong></div>
                  <div style={styles.line}><span>পৌঁছানো মালের মোট দাম</span><strong>{money(c.goodsTotal)}</strong></div>
                  <div style={styles.line}><span>ভাংতি দেওয়া</span><strong>{c.floatRow ? money(c.floatRow.float_given) + (c.floatRow.float_method ? ' · ' + methodLabel(c.floatRow.float_method) : '') : 'বসানো হয়নি'}</strong></div>
                  <div style={styles.line}><span>customer টাকা rider-এর হাতে এসেছে</span><strong>{money(c.collected)}</strong></div>
                  {c.fareDay > 0 && <div style={styles.line}><span>রিকশা/বাহন ভাড়া rider দিয়েছে</span><strong>−{money(c.fareDay)}</strong></div>}
                  {c.expenseDay > 0 && <div style={styles.line}><span>rider-এর হাত থেকে খরচ</span><strong>−{money(c.expenseDay)}</strong></div>}
                  {c.returnedDay > 0 && <div style={styles.line}><span>ফেরত দিয়েছে</span><strong>−{money(c.returnedDay)}</strong></div>}
                  <div style={{ ...styles.line, borderTop: '1px solid #EEF2F7', marginTop: 4, paddingTop: 8 }}>
                    <span><strong>নগদ হাতে থাকার কথা</strong></span><strong>{money(c.byMethod.cash || 0)}</strong>
                  </div>
                  {otherMethods.map(([k, label]) => (
                    <div key={k} style={styles.line}><span>{label}-এ থাকার কথা</span><strong>{money(c.byMethod[k])}</strong></div>
                  ))}
                  {orderWage > 0 && <div style={styles.sub}>অর্ডার থেকে মোট মজুরি পাওনা {money(orderWage)} (delivered অর্ডারগুলো)</div>}
                </details>
                {dayClose && (
                  <div style={{ background: '#EEF7EE', border: '1px solid #BFE3BF', borderRadius: 12, padding: 10, marginTop: 10 }}>
                    <div style={styles.line}><span><strong>🔒 এই দিনের হিসাব বন্ধ</strong></span><strong>{money(dayClose.received_cash)} ফেরত পেয়েছি</strong></div>
                    <div style={styles.line}><span>থাকার কথা ছিল</span><strong>{money(dayClose.expected_cash)}</strong></div>
                    <div style={styles.line}><span>{Number(dayClose.difference) < 0 ? 'কম (ঘাটতি)' : Number(dayClose.difference) > 0 ? 'বেশি' : 'হিসাব মিলেছে'}</span><strong>{money(Math.abs(Number(dayClose.difference || 0)))}</strong></div>
                    {dayClose.note ? <div style={styles.sub}>{dayClose.note}</div> : null}
                    <div style={styles.btnRow}>
                      <button type="button" style={styles.dangerBtn} onClick={() => { setCloseCancelBox({ id: dayClose.id, reason: '', anchor: r.id }); scrollToForm('cf-close-cancel-form') }}>কারণ লিখে বন্ধ বাতিল</button>
                    </div>
                  </div>
                )}
                {cancelledCloses.map((cl) => (
                  <div key={cl.id} style={styles.sub}>বন্ধ বাতিল হয়েছিল: {cl.cancel_reason || ''}</div>
                ))}
                <div className="cfs-actions" style={styles.btnRow}>
                  <button type="button" style={styles.smallBtn} disabled={!!dayClose} onClick={() => { setDayForm({ rider_id: r.id, work_date: date, float_given: c.floatRow ? String(c.floatRow.float_given) : '', float_method: c.floatRow?.float_method || 'cash', note: c.floatRow?.note || '', anchor: r.id }); scrollToForm('cf-day-form') }}>ভাংতি</button>
                  <button type="button" style={styles.smallBtn} disabled={!!dayClose} onClick={() => { setEntryForm({ rider_id: r.id, entry_date: date, kind: 'cash_returned', amount: '', method: 'cash', order_id: '', note: '', anchor: r.id }); scrollToForm('cf-entry-form') }}>টাকা ফেরত</button>
                  {!dayClose && <button type="button" style={styles.orangeBtn} onClick={() => { setCloseForm({ rider_id: r.id, work_date: date, received_cash: c.returnedCash ? String(c.returnedCash) : '', note: '', anchor: r.id }); scrollToForm('cf-close-form') }}>🔒 দিনের হিসাব বন্ধ করো</button>}
                  <button type="button" style={styles.smallBtn} onClick={() => { setEntryForm({ rider_id: r.id, entry_date: date, kind: 'wage_paid', amount: due > 0 ? String(due) : '', method: 'cash', order_id: '', note: '', anchor: r.id }); scrollToForm('cf-entry-form') }}>পাওনা শোধ</button>
                  <button type="button" style={styles.smallBtn} onClick={() => { setRiderForm({ id: r.id, name: r.name, phone: r.phone || '', note: r.note || '', active: r.active !== false, rate_per_delivery: r.rate_per_delivery ? String(r.rate_per_delivery) : '', is_owner: !!r.is_owner, anchor: r.id }); scrollToForm('cf-rider-form') }}>তথ্য বদল</button>
                </div>
                {riderForm?.anchor === r.id && riderFormBox}
                {dayForm?.anchor === r.id && dayFormBox}
                {entryForm?.anchor === r.id && entryFormBox}
                {closeForm?.anchor === r.id && closeFormBox}
                {closeCancelBox?.anchor === r.id && closeCancelFormBox}
              </div>
            )
          })}

          <div className="cfo-card" style={styles.card}>
            <details className="cfs-items" style={{ marginTop: 0 }}>
            <summary>🌙 দিন শেষের হিসাব · নিট {money(ownerDay.net)}</summary>
            <div style={styles.title}>{dateText(date)}</div>
            <p style={styles.sub}>এটা ব্যাংকের balance না। শুধু এই দিনে টাকা আসা-যাওয়ার হিসাব।</p>
            <div style={{ marginTop: 8 }}>
              <div style={styles.line}><span>customer টাকা আমার হাতে এসেছে</span><strong>{money(ownerDay.ownerPay)}</strong></div>
              <div style={styles.line}><span>rider ফেরত দিয়েছে</span><strong>{money(ownerDay.returned)}</strong></div>
              <div style={styles.line}><span>আমার হাত থেকে খরচ</span><strong>−{money(ownerDay.ownerExpenses)}</strong></div>
              <div style={styles.line}><span>দোকানে শোধ / কেনার সময় দেওয়া</span><strong>−{money(ownerDay.supplierPaid)}</strong></div>
              <div style={styles.line}><span>rider-কে শোধ / আগাম</span><strong>−{money(ownerDay.riderPaidOut)}</strong></div>
              <div style={{ ...styles.line, borderTop: '1px solid #EEF2F7', marginTop: 4, paddingTop: 8 }}>
                <span><strong>এই দিনে নিট হাতে বদল</strong></span><strong>{money(ownerDay.net)}</strong>
              </div>
            </div>
            </details>
            {ownerDay.unassigned !== 0 && (
              <div className="msg err" style={{ marginTop: 10 }}>
                এই দিনে rider বাছা হয়নি এমন অর্ডারে rider-এর হাতে {money(ownerDay.unassigned)} এসেছে। ওই অর্ডারের হিসাব থেকে rider বাছলে দিন শেষের হিসাবে যোগ হবে।
              </div>
            )}
          </div>




          {!closeForm?.anchor && closeFormBox}
          {!closeCancelBox?.anchor && closeCancelFormBox}
          {cancelEntryBox}

          <details className="cfs-items" style={{ marginBottom: 8 }}>
          <summary>Rider টাকার entry ({toBn(Math.min(entries.length, 30))}টা)</summary>
          <div style={{ height: 8 }} />
          {!entries.length && <p className="note">এখনো কোনো entry নেই।</p>}
          {entries.slice(0, 30).map((e) => (
            <div key={e.id} className="cfo-card" style={{ ...styles.card, ...(e.cancelled_at ? styles.cancelled : {}) }}>
              <div style={styles.cardHead}>
                <div>
                  <div style={styles.title}>{kindLabel(e.kind)}</div>
                  <div style={styles.sub}>
                    {riderName(e.rider_id)} · {dateText(e.entry_date)}
                    {e.method ? ' · ' + methodLabel(e.method) : ''}
                    {e.order_id && orderById[e.order_id] ? ' · ' + orderCode(orderById[e.order_id]) : ''}
                    {e.note ? ' · ' + e.note : ''}
                    {e.cancelled_at ? ' · বাতিল: ' + (e.cancel_reason || '') : ''}
                  </div>
                </div>
                <div style={styles.due}>{money(e.amount)}</div>
              </div>
              {!e.cancelled_at && (
                <div className="cfs-actions" style={styles.btnRow}>
                  <button type="button" style={styles.dangerBtn} onClick={() => { setCancelBox({ id: e.id, reason: '' }); scrollToForm('cf-cancel-entry-form') }}>বাতিল</button>
                </div>
              )}
            </div>
          ))}
          </details>
        </>
      )}
    </div>
  )
}

export function ExpensePanel({ orders = [], onChanged }) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useEffect(() => {
    if (!msg) return undefined
    const timer = setTimeout(() => setMsg(null), 5000)
    return () => clearTimeout(timer)
  }, [msg])
  const [expenses, setExpenses] = useState([])
  const [riders, setRiders] = useState([])
  const [formOpen, setFormOpen] = useState(false)
  const [filter, setFilter] = useState('month')
  const [cancelBox, setCancelBox] = useState(null)
  const [form, setForm] = useState({
    expense_date: todayDhaka(), category: 'packet', amount: '', method: 'cash',
    paid_by: 'owner', rider_id: '', order_id: '', note: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    const [x, r] = await Promise.all([
      supabase.from('cf_expenses').select('*').order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000),
      supabase.from('cf_riders').select('*').order('name'),
    ])
    setLoading(false)
    if (x.error) {
      setMsg({ type: 'err', text: 'খরচের হিসাব আনা যায়নি। ধাপ ৩-এর SQL চালানো হয়েছে কি না দেখো। (' + x.error.message + ')' })
      return
    }
    setExpenses(x.data || [])
    if (!r.error) setRiders(r.data || [])
  }, [])

  useEffect(() => { load() }, [load])

  const riderName = (id) => (riders.find((r) => r.id === id) || {}).name || 'Rider'
  const orderById = useMemo(() => {
    const map = {}
    orders.forEach((o) => { if (o?.id) map[o.id] = o })
    return map
  }, [orders])

  const summary = useMemo(() => {
    const today = todayDhaka()
    const month = today.slice(0, 7)
    let todayTotal = 0
    let monthTotal = 0
    let riderMonth = 0
    expenses.forEach((x) => {
      if (x.cancelled_at) return
      const amount = Number(x.amount || 0)
      if (x.expense_date === today) todayTotal += amount
      if (String(x.expense_date).startsWith(month)) {
        monthTotal += amount
        if (x.paid_by === 'rider') riderMonth += amount
      }
    })
    return { todayTotal, monthTotal, riderMonth }
  }, [expenses])

  const shown = useMemo(() => {
    const today = todayDhaka()
    const month = today.slice(0, 7)
    return expenses.filter((x) => {
      if (filter === 'today') return x.expense_date === today
      if (filter === 'month') return String(x.expense_date).startsWith(month)
      return true
    }).slice(0, 60)
  }, [expenses, filter])

  const runRpc = async (fn, args, okText, after) => {
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) {
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
      return false
    }
    setMsg({ type: 'ok', text: okText })
    if (after) after()
    await load()
    if (onChanged) onChanged()
    return true
  }

  const saveExpense = async () => {
    const amount = num(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setMsg({ type: 'err', text: 'খরচের পরিমাণ ঠিক করে লিখো।' })
      return
    }
    if (form.paid_by === 'rider' && !form.rider_id) {
      setMsg({ type: 'err', text: 'কোন rider-এর হাত থেকে খরচ গেল তা বাছো।' })
      return
    }
    await runRpc('cf_add_expense', {
      p_expense_date: form.expense_date,
      p_category: form.category,
      p_amount: amount,
      p_method: form.method,
      p_paid_by: form.paid_by,
      p_rider_id: form.paid_by === 'rider' ? form.rider_id : null,
      p_order_id: form.order_id ? Number(form.order_id) : null,
      p_note: form.note,
    }, 'খরচ সেভ হয়েছে।', () => {
      setFormOpen(false)
      setForm({ ...form, amount: '', note: '', order_id: '' })
    })
  }

  return (
    <div className="cf-wrap cfo cfs" data-da-own="1">
      <style>{CF_CSS}</style>
      {msg && <div className={`msg cfs-msg ${msg.type}`}>{msg.text}</div>}
      {loading && <p className="note">খরচের হিসাব আনা হচ্ছে…</p>}

      {!loading && (
        <>
          <div className="cfo-summary" style={styles.summaryGrid}>
            <div style={styles.summaryCard}>
              <div style={styles.summaryLabel}>আজকের খরচ</div>
              <div style={styles.summaryValue}>{money(summary.todayTotal)}</div>
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>এই মাসের খরচ</div>
              <div style={styles.summaryValue}>{money(summary.monthTotal)}</div>
              <div style={{ fontSize: 12 }}>rider-এর হাত থেকে {money(summary.riderMonth)}</div>
            </div>
          </div>

          <div style={styles.chipRow}>
            <button type="button" style={styles.orangeBtn} onClick={() => { setFormOpen(!formOpen); if (!formOpen) scrollToForm('cf-expense-form') }}>+ খরচ লিখুন</button>
            {[['today', 'আজ'], ['month', 'এই মাস'], ['all', 'সব']].map(([key, label]) => (
              <button
                type="button"
                key={key}
                className={`da-chip ${filter === key ? 'on' : ''}`}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {formOpen && (
            <div id="cf-expense-form" style={{ ...styles.card, scrollMarginTop: 96 }}>
              <div style={styles.title}>নতুন খরচ</div>
              <p style={styles.sub}>দোকান থেকে কেনা আর rider-এর মজুরি এখানে লিখো না। ওগুলোর আলাদা হিসাব আছে, এখানে লিখলে দুইবার ধরা হবে।</p>
              <div className="cf-grid2" style={{ marginTop: 12 }}>
                <div className="field">
                  <label>তারিখ</label>
                  <input type="date" max={todayDhaka()} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>খরচের ধরন</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {EXPENSE_CATS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>কত টাকা *</label>
                  <input value={form.amount} onChange={(e) => setForm({ ...form, amount: cleanInput(e.target.value) })} inputMode="decimal" placeholder="যেমন: ১২০" />
                </div>
                <div className="field">
                  <label>কীভাবে দিলে</label>
                  <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                    {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>কার হাত থেকে গেল</label>
                  <select value={form.paid_by} onChange={(e) => setForm({ ...form, paid_by: e.target.value })}>
                    <option value="owner">আমার হাত থেকে</option>
                    <option value="rider">Rider-এর হাত থেকে</option>
                  </select>
                </div>
                {form.paid_by === 'rider' && (
                  <div className="field">
                    <label>কোন rider</label>
                    <select value={form.rider_id} onChange={(e) => setForm({ ...form, rider_id: e.target.value })}>
                      <option value="">Rider বাছো</option>
                      {riders.filter((r) => r.active !== false).map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="field">
                <label>কোন অর্ডারের জন্য (ঐচ্ছিক)</label>
                <select value={form.order_id} onChange={(e) => setForm({ ...form, order_id: e.target.value })}>
                  <option value="">কোনো নির্দিষ্ট অর্ডার না</option>
                  {orders.slice(0, 100).map((o) => (
                    <option key={o.id} value={o.id}>{orderCode(o)} · {o.name || ''} · {money(o.total_amount)}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Note (ঐচ্ছিক)</label>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="যেমন: ৫০টা পলি" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" className="btn btn-navy" disabled={busy} onClick={saveExpense}>{busy ? 'সেভ হচ্ছে…' : 'খরচ সেভ করুন'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setFormOpen(false)}>বন্ধ করুন</button>
              </div>
            </div>
          )}

          {cancelBox && (
            <div id="cf-expense-cancel-form" style={{ ...styles.card, scrollMarginTop: 96, marginTop: 12 }}>
              <div style={styles.title}>বাতিলের কারণ লিখুন</div>
              <p style={styles.sub}>খরচ মুছে যাবে না, বাতিল হিসেবে থেকে যাবে। হিসাব থেকে বাদ যাবে।</p>
              <div className="field" style={{ marginTop: 10 }}>
                <label>কারণ *</label>
                <input value={cancelBox.reason} onChange={(e) => setCancelBox({ ...cancelBox, reason: e.target.value })} placeholder="যেমন: ভুল টাকা লিখেছিলাম" />
              </div>
              <div style={styles.btnRow}>
                <button type="button" style={styles.dangerBtn} disabled={busy} onClick={async () => {
                  if (!cancelBox.reason.trim()) { setMsg({ type: 'err', text: 'বাতিলের কারণ লিখো।' }); return }
                  await runRpc('cf_cancel_expense', { p_id: cancelBox.id, p_reason: cancelBox.reason }, 'খরচ বাতিল হয়েছে।', () => setCancelBox(null))
                }}>বাতিল করুন</button>
                <button type="button" className="btn btn-ghost" onClick={() => setCancelBox(null)}>ফিরে যান</button>
              </div>
            </div>
          )}

          {!shown.length && <p className="note">এই সময়ে কোনো খরচ লেখা হয়নি।</p>}
          {shown.map((x) => (
            <div key={x.id} className="cfo-card" style={{ ...styles.card, ...(x.cancelled_at ? styles.cancelled : {}) }}>
              <div style={styles.cardHead}>
                <div>
                  <div style={styles.title}>{catLabel(x.category)}</div>
                  <div style={styles.sub}>
                    {dateText(x.expense_date)} · {methodLabel(x.method)}
                    {x.paid_by === 'rider' ? ' · ' + riderName(x.rider_id) + '-এর হাত থেকে' : ' · আমার হাত থেকে'}
                    {x.order_id && orderById[x.order_id] ? ' · ' + orderCode(orderById[x.order_id]) : ''}
                    {x.note ? ' · ' + x.note : ''}
                    {x.cancelled_at ? ' · বাতিল: ' + (x.cancel_reason || '') : ''}
                  </div>
                </div>
                <div style={styles.due}>{money(x.amount)}</div>
              </div>
              {!x.cancelled_at && (
                <div className="cfs-actions" style={styles.btnRow}>
                  <button type="button" style={styles.dangerBtn} onClick={() => { setCancelBox({ id: x.id, reason: '' }); scrollToForm('cf-expense-cancel-form') }}>বাতিল</button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
