import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useBakeryNames } from '../../lib/bakery.js'
import { CF_CSS } from './RiderExpense.jsx'

// DUARE হিসাব খাতা ধাপ ২+৩: একটা অর্ডারের হিসাব, rider ও মজুরি।
// AdminPanel, ReportPanel আর CashflowPanel—তিন জায়গাতেই এই একই component।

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
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return 'দাম বাকি'
  const text = Number(value).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  return '৳' + toBn(text)
}
const qtyText = (value) => toBn(String(Number(value || 0)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''))
const todayDhaka = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
const dateText = (value) => {
  if (!value) return ''
  const [y, m, d] = String(value).slice(0, 10).split('-')
  return toBn(`${d}/${m}/${y}`)
}
const orderCode = (order) => order?.public_code || order?.order_no || ('#' + (order?.id || ''))

const METHODS = [
  ['cash', 'নগদ (Cash)'],
  ['bkash', 'bKash'],
  ['nagad', 'Nagad'],
  ['bank', 'ব্যাংক'],
  ['other', 'অন্য'],
]
const methodLabel = (key) => (METHODS.find(([k]) => k === key) || [])[1] || ''
const VEHICLES = [
  ['', 'বাহন বাছা হয়নি'],
  ['bicycle', 'সাইকেল'],
  ['rickshaw', 'রিকশা'],
  ['van', 'ভ্যান'],
  ['walk', 'হেঁটে'],
  ['other', 'অন্য বাহন'],
]
const SOURCES = [
  ['app', 'অ্যাপ / আগের অর্ডার'],
  ['phone', 'ফোন'],
  ['whatsapp', 'WhatsApp'],
  ['other', 'অন্য'],
]
const STATUS_BN = {
  new: 'নতুন', confirmed: 'কনফার্মড', packing: 'প্যাকিং',
  out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারড', cancelled: 'বাতিল',
}
const PAY_BN = { unpaid: 'টাকা পাওয়া বাকি', partial: 'কিছু টাকা পাওয়া', paid: 'পুরো টাকা পাওয়া', refunded: 'টাকা ফেরত দেওয়া' }
const UNITS = ['কেজি', 'গ্রাম', 'লিটার', 'মিলি', 'পিস', 'প্যাকেট', 'ডজন', 'বস্তা', 'কার্টন', 'বোতল']

const styles = {
  box: { background: '#FBFCFE', border: '1px solid #DCE7F2', borderRadius: 16, padding: 14, marginTop: 12 },
  title: { fontWeight: 900, fontSize: 17, color: '#102A4A' },
  sub: { color: '#5A6B7F', fontSize: 13, marginTop: 3, lineHeight: 1.55 },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, margin: '12px 0' },
  card: { background: '#fff', border: '1px solid #E7EDF4', borderRadius: 14, padding: 12 },
  dark: { background: '#102A4A', color: '#fff', borderRadius: 14, padding: 12 },
  label: { fontSize: 12, fontWeight: 800, opacity: 0.82 },
  value: { fontSize: 20, fontWeight: 900, marginTop: 3 },
  item: { background: '#fff', border: '1px solid #E7EDF4', borderRadius: 14, padding: 12, marginBottom: 10 },
  itemOff: { background: '#FFF7F7', border: '1px solid #F3C2C2', borderRadius: 14, padding: 12, marginBottom: 10 },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  badge: { display: 'inline-block', background: '#FDECEC', color: '#B91C1C', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 900 },
  testBadge: { display: 'inline-block', background: '#EDE9FE', color: '#6D28D9', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 900 },
  btnRow: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  smallBtn: { border: '1.5px solid #D8E2EE', background: '#F4F8FC', color: '#102A4A', borderRadius: 12, padding: '10px 12px', fontWeight: 800, fontSize: 14 },
  orangeBtn: { border: 0, background: '#F97316', color: '#fff', borderRadius: 12, padding: '10px 12px', fontWeight: 900, fontSize: 14 },
  dangerBtn: { border: '1.5px solid #F3C2C2', background: '#FFF5F5', color: '#B91C1C', borderRadius: 12, padding: '9px 11px', fontWeight: 800, fontSize: 13 },
  line: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderBottom: '1px dashed #E7EDF4', fontSize: 14 },
  warn: { background: '#FFF8E8', border: '1px solid #F0DFB6', borderRadius: 14, padding: 12, margin: '12px 0', lineHeight: 1.55 },
  cancelled: { opacity: 0.62 },
}

// অর্ডারের হিসাব: ৩ ভাগের ট্যাব আর ছোট মাপ (শুধু .oa-box-এর ভেতরে)
const OA_CSS = `
body .oa-box .oa-hide{display:none!important}
body .oa-box .oa-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;margin:8px 0 10px;background:#e8eff6;border-radius:12px}
body .oa-box .oa-tabs button.oa-tab{min-width:0!important;min-height:42px!important;margin:0!important;padding:5px 2px!important;border:0!important;border-radius:9px!important;background:transparent!important;box-shadow:none!important;color:#102a4a!important;font-family:inherit!important;font-size:13px!important;font-weight:800!important;line-height:1.25!important}
body .oa-box .oa-tabs button.oa-tab.on{background:#102a4a!important;color:#fff!important}
body .oa-box .field{margin:0 0 8px!important}
body .oa-box .field label{margin:0 0 2px!important;font-size:12px!important}
body.duare-admin-page .oa-box .field input:not([type=checkbox]):not([type=radio]),body.duare-admin-page .oa-box .field select{min-height:40px!important;margin:0!important;padding:7px 9px!important;font-size:14px!important}
body .oa-box label.toggle{margin:0!important;padding:6px 0!important;min-height:0!important}
body.duare-admin-page .oa-box details.oa-more{padding:0!important;margin:0 0 8px!important;border:1px solid #dce7f2;border-radius:12px;background:#fff}
body .oa-box details.oa-more>summary{min-height:40px!important;margin:0!important;padding:10px 12px!important;display:list-item!important;list-style-position:inside!important;line-height:20px;cursor:pointer;font-weight:800;font-size:13px;color:#102a4a}
body .oa-box details.oa-more>div{padding:4px 10px 8px}
body .oa-box .cf-grid2{margin-top:0!important;margin-bottom:0!important}
body.duare-admin-page .da-order-management .oa-box{padding:0!important;border:0!important;background:transparent!important;margin-top:8px!important}
`

function snapshotOf(order) {
  if (Array.isArray(order?.items_snapshot)) return order.items_snapshot
  if (Array.isArray(order?.items)) return order.items
  return []
}

function draftItems(order, account) {
  const states = Array.isArray(account?.item_states) ? account.item_states : []
  return snapshotOf(order).map((item, index) => {
    const state = states[index] || {}
    const available = item.available !== undefined ? item.available !== false : state.available !== false
    const price = available
      ? (item.unit_price ?? item.price ?? '')
      : (item.original_unit_price ?? state.original_unit_price ?? '')
    const cost = available
      ? (item.cost_price ?? '')
      : (item.original_cost_price ?? state.original_cost_price ?? '')
    return {
      ...item,
      available,
      unit_price: price === null ? '' : String(price),
      cost_price: cost === null ? '' : String(cost),
    }
  })
}

export default function OrderAccount({ order, onChanged }) {
  const [localOrder, setLocalOrder] = useState(order)
  const bakeryNameOf = useBakeryNames()
  const [account, setAccount] = useState(null)
  const [payments, setPayments] = useState([])
  const [items, setItems] = useState(() => draftItems(order, null))
  const [form, setForm] = useState({
    delivery_charge: String(order?.delivery_charge ?? 0),
    discount: String(order?.discount ?? 0),
    area: order?.area || '',
    vehicle: '',
    vehicle_fare: '',
    fare_paid_by: 'owner',
    is_test: false,
    source: 'app',
    note: '',
    start_tracking: false,
    rider_id: '',
    delivery_date: '',
    wage_amount: '',
    discovery: '',
    problem_note: '',
  })
  const [riders, setRiders] = useState([])
  const [paymentForm, setPaymentForm] = useState({
    kind: 'payment', payment_date: todayDhaka(), amount: '', method: 'cash', handled_by: 'rider', note: '',
  })
  const [legacyMethod, setLegacyMethod] = useState('other')
  const [cancelBox, setCancelBox] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [part, setPart] = useState('items') // কোন ভাগ খোলা: items | delivery | money
  const onChangedRef = useRef(onChanged)
  useEffect(() => { onChangedRef.current = onChanged }, [onChanged])

  const applyData = useCallback((freshOrder, freshAccount, freshPayments) => {
    setLocalOrder(freshOrder)
    setAccount(freshAccount || null)
    setPayments(freshPayments || [])
    setItems(draftItems(freshOrder, freshAccount))
    setForm({
      delivery_charge: String(freshOrder?.delivery_charge ?? 0),
      discount: String(freshOrder?.discount ?? 0),
      area: freshOrder?.area || '',
      vehicle: freshAccount?.vehicle || '',
      vehicle_fare: freshAccount?.vehicle_fare ? String(freshAccount.vehicle_fare) : '',
      fare_paid_by: freshAccount?.fare_paid_by || 'owner',
      is_test: !!freshAccount?.is_test,
      source: freshAccount?.source || 'app',
      note: freshAccount?.note || '',
      start_tracking: false,
      rider_id: freshAccount?.rider_id || '',
      delivery_date: freshAccount?.delivery_date || '',
      wage_amount: freshAccount?.wage_amount ? String(freshAccount.wage_amount) : '',
      discovery: freshAccount?.discovery || '',
      problem_note: freshAccount?.problem_note || '',
    })
  }, [])

  const load = useCallback(async (notifyParent = false) => {
    if (!order?.id) return null
    setLoading(true)
    const [orderRes, accountRes, paymentRes, riderRes] = await Promise.all([
      supabase.from('shop_orders').select('*').eq('id', order.id).single(),
      supabase.from('cf_order_accounts').select('*').eq('order_id', order.id).maybeSingle(),
      supabase.from('cf_order_payments').select('*').eq('order_id', order.id)
        .order('payment_date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('cf_riders').select('id,name,active,rate_per_delivery,is_owner').order('name'),
    ])
    if (!riderRes.error) setRiders(riderRes.data || [])
    setLoading(false)
    const err = orderRes.error || accountRes.error || paymentRes.error
    if (err) {
      setMsg({ type: 'err', text: 'অর্ডারের হিসাব আনা যায়নি। ধাপ ২-এর SQL চালানো হয়েছে কি না দেখো। (' + err.message + ')' })
      return null
    }
    applyData(orderRes.data, accountRes.data, paymentRes.data || [])
    if (notifyParent && onChangedRef.current) onChangedRef.current(orderRes.data, accountRes.data)
    return { order: orderRes.data, account: accountRes.data, payments: paymentRes.data || [] }
  }, [order?.id, applyData])

  useEffect(() => { load(false) }, [load])

  const paidNet = useMemo(() => payments.reduce((sum, p) => {
    if (p.cancelled_at) return sum
    return sum + (p.kind === 'refund' ? -Number(p.amount || 0) : Number(p.amount || 0))
  }, 0), [payments])

  const preview = useMemo(() => {
    let subtotal = 0
    let priceMissing = false
    items.forEach((item) => {
      if (!item.available) return
      const price = item.unit_price === '' ? NaN : num(item.unit_price)
      if (!Number.isFinite(price)) priceMissing = true
      else subtotal += price * Number(item.qty || 0)
    })
    const delivery = form.delivery_charge === '' ? 0 : num(form.delivery_charge)
    const discount = form.discount === '' ? 0 : num(form.discount)
    const total = priceMissing || !Number.isFinite(delivery) || !Number.isFinite(discount)
      ? null
      : Math.round((subtotal + delivery - discount) * 100) / 100
    return { subtotal: priceMissing ? null : Math.round(subtotal * 100) / 100, total }
  }, [items, form.delivery_charge, form.discount])

  const tracked = !account || account.payment_tracking !== false || payments.some((p) => !p.cancelled_at)
  const due = preview.total === null ? null : Math.round((preview.total - paidNet) * 100) / 100

  const runRpc = async (fn, args, okText) => {
    setBusy(true)
    setMsg(null)
    const { data, error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) {
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
      return null
    }
    setMsg({ type: 'ok', text: okText })
    await load(true)
    return data || true
  }

  const saveAccount = async () => {
    const delivery = form.delivery_charge === '' ? 0 : num(form.delivery_charge)
    const discount = form.discount === '' ? 0 : num(form.discount)
    const fare = form.vehicle_fare === '' ? 0 : num(form.vehicle_fare)
    const wage = form.wage_amount === '' ? 0 : num(form.wage_amount)
    if (![delivery, discount, fare, wage].every((n) => Number.isFinite(n) && n >= 0)) {
      setMsg({ type: 'err', text: 'Delivery charge, ছাড়, ভাড়া আর মজুরি ঠিক সংখ্যায় লিখো।' })
      return
    }
    const payloadItems = []
    for (const item of items) {
      const price = item.unit_price === '' ? null : num(item.unit_price)
      const cost = item.cost_price === '' ? null : num(item.cost_price)
      if ((price !== null && (!Number.isFinite(price) || price < 0))
        || (cost !== null && (!Number.isFinite(cost) || cost < 0))) {
        setMsg({ type: 'err', text: (item.name || 'পণ্য') + '-র দাম ঠিক নেই।' })
        return
      }
      payloadItems.push({ available: !!item.available, unit_price: price, cost_price: cost })
    }
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.rpc('cf_save_order_account', {
      p_order_id: localOrder.id,
      p_items: payloadItems,
      p_delivery_charge: delivery,
      p_discount: discount,
      p_area: form.area,
      p_vehicle: form.vehicle || null,
      p_vehicle_fare: fare,
      p_fare_paid_by: fare > 0 ? form.fare_paid_by : null,
      p_is_test: !!form.is_test,
      p_source: form.source,
      p_note: form.note,
      p_start_payment_tracking: !!form.start_tracking,
    })
    if (error) {
      setBusy(false)
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
      return
    }
    const riderDirty = (form.rider_id || '') !== (account?.rider_id || '')
      || (form.delivery_date || '') !== (account?.delivery_date || '')
      || wage !== Number(account?.wage_amount || 0)
    if (riderDirty || form.rider_id) {
      const { error: riderError } = await supabase.rpc('cf_set_order_rider', {
        p_order_id: localOrder.id,
        p_rider_id: form.rider_id || null,
        p_delivery_date: form.delivery_date || null,
        p_wage_amount: form.wage_amount === '' ? null : wage,
      })
      if (riderError) {
        setBusy(false)
        setMsg({ type: 'err', text: 'অর্ডারের হিসাব সেভ হয়েছে, কিন্তু rider/মজুরি সেভ হয়নি। ধাপ ৩-এর SQL চালানো হয়েছে কি না দেখো। (' + riderError.message + ')' })
        await load(true)
        return
      }
    }
    const metaDirty = (form.discovery || '') !== (account?.discovery || '')
      || (form.problem_note || '') !== (account?.problem_note || '')
    if (metaDirty) {
      const { error: metaError } = await supabase.rpc('cf_set_order_meta', {
        p_order_id: localOrder.id,
        p_discovery: form.discovery || null,
        p_problem_note: form.problem_note || null,
      })
      if (metaError) {
        setBusy(false)
        setMsg({ type: 'err', text: 'অর্ডারের হিসাব সেভ হয়েছে, কিন্তু কীভাবে জানল/সমস্যা সেভ হয়নি। ধাপ ৪-এর SQL চালানো হয়েছে কি না দেখো। (' + metaError.message + ')' })
        await load(true)
        return
      }
    }
    setBusy(false)
    setMsg({ type: 'ok', text: 'অর্ডারের হিসাব সেভ হয়েছে।' })
    await load(true)
  }

  const savePayment = async () => {
    const amount = num(paymentForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setMsg({ type: 'err', text: 'টাকার পরিমাণ লিখো।' })
      return
    }
    const ok = await runRpc('cf_add_order_payment', {
      p_order_id: localOrder.id,
      p_payment_date: paymentForm.payment_date,
      p_kind: paymentForm.kind,
      p_amount: amount,
      p_method: paymentForm.method,
      p_handled_by: paymentForm.handled_by,
      p_note: paymentForm.note,
    }, paymentForm.kind === 'refund' ? 'টাকা ফেরতের entry সেভ হয়েছে।' : 'টাকা পাওয়ার entry সেভ হয়েছে।')
    if (ok) setPaymentForm({ ...paymentForm, amount: '', note: '' })
  }

  const markLegacy = async () => {
    await runRpc('cf_mark_legacy_paid', {
      p_order_id: localOrder.id,
      p_method: legacyMethod,
    }, 'আগের টাকা পাওয়া হিসেবে লেখা হয়েছে।')
  }

  const cancelPayment = async () => {
    if (!cancelBox?.reason?.trim()) {
      setMsg({ type: 'err', text: 'বাতিলের কারণ লিখো।' })
      return
    }
    const ok = await runRpc('cf_cancel_order_payment', {
      p_id: cancelBox.id,
      p_reason: cancelBox.reason,
    }, 'টাকার entry বাতিল হয়েছে।')
    if (ok) setCancelBox(null)
  }

  const paymentTitle = (p) => {
    if (p.kind === 'legacy') return 'আগের হিসাব · টাকা আগেই পাওয়া'
    if (p.kind === 'refund') return 'টাকা ফেরত দিলাম'
    return 'টাকা পেলাম'
  }

  if (!localOrder) return null

  return (
    <div className="oa-box" style={styles.box} data-da-own="1">
      <style>{CF_CSS + OA_CSS}</style>
      <div style={styles.row}>
        <div>
          <div style={styles.title}>🧾 অর্ডারের হিসাব · {orderCode(localOrder)}</div>
          <div style={styles.sub}>
            {localOrder.name} · {localOrder.phone} · {STATUS_BN[localOrder.status] || localOrder.status}
            {' · '}{PAY_BN[localOrder.payment_status] || localOrder.payment_status || ''}
          </div>
        </div>
        {form.is_test && <span style={styles.testBadge}>Test order</span>}
      </div>

      {msg && <div className={`msg ${msg.type}`} style={{ marginTop: 10 }}>{msg.text}</div>}
      {loading && <p className="note">হিসাব আনা হচ্ছে…</p>}

      {!loading && (
        <>
          <div style={{ ...styles.grid, margin: '8px 0 0' }}>
            <div style={styles.dark}>
              <div style={styles.label}>মোট দিতে হবে</div>
              <div style={styles.value}>{money(preview.total)}</div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>পণ্য {money(preview.subtotal)}</div>
            </div>
            <div style={styles.card}>
              <div style={styles.label}>{tracked ? 'বাকি' : 'আগের অর্ডার'}</div>
              <div style={{ ...styles.value, color: tracked && due > 0 ? '#B45309' : '#15803D' }}>
                {tracked ? money(due) : 'বাকি ধরা হয়নি'}
              </div>
              <div style={styles.sub}>পাওয়া গেছে {money(paidNet)}</div>
            </div>
          </div>

          <div className="oa-tabs">
            {[['items', 'পণ্য ও দাম'], ['delivery', 'ডেলিভারি'], ['money', tracked ? 'টাকা' : 'টাকা •']].map(([key, label]) => (
              <button type="button" key={key} className={`oa-tab${part === key ? ' on' : ''}`} aria-pressed={part === key} onClick={() => setPart(key)}>{label}</button>
            ))}
          </div>

          <div className={part === 'items' ? '' : 'oa-hide'}>
          <details className="oa-more">
            <summary>ⓘ পণ্য না পাওয়া গেলে কী হবে</summary>
            <div style={styles.sub}>“পাওয়া যায়নি” করলে পণ্যটা record-এ থাকবে, কিন্তু মোট টাকা থেকে বাদ যাবে। আগের দামও থেকে যাবে।</div>
          </details>
          {items.map((item, index) => (
            <div key={index} style={{ ...(item.available ? styles.item : styles.itemOff), padding: 10, marginBottom: 8 }}>
              <div style={{ ...styles.row, marginBottom: 6 }}>
                <div>
                  <strong>{item.name || 'পণ্য'}</strong>{bakeryNameOf(item) && <span style={styles.sub}> · 🏪 {bakeryNameOf(item)}</span>}
                  <div style={styles.sub}>{qtyText(item.qty)} × {item.unit || ''}{item.brand ? ' · ' + item.brand : ''}</div>
                </div>
                {item.available
                  ? <strong style={{ whiteSpace: 'nowrap' }}>{money(item.unit_price === '' ? null : num(item.unit_price) * Number(item.qty || 0))}</strong>
                  : <span style={styles.badge}>বাদ</span>}
              </div>
              <div className="cf-grid2">
                <div className="field">
                  <label>{item.available ? 'বিক্রির দাম' : 'আগের বিক্রির দাম'}</label>
                  <input
                    value={item.unit_price}
                    onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, unit_price: cleanInput(e.target.value) } : x))}
                    placeholder="ফাঁকা = দাম বাকি"
                    inputMode="decimal"
                  />
                </div>
                <div className="field">
                  <label>{item.available ? 'কেনা দাম' : 'আগের কেনা দাম'}</label>
                  <input
                    value={item.cost_price}
                    onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, cost_price: cleanInput(e.target.value) } : x))}
                    placeholder="জানা না থাকলে ফাঁকা"
                    inputMode="decimal"
                  />
                </div>
              </div>
              <label className="toggle">
                <span>{item.available ? 'পাওয়া গেছে' : 'পাওয়া যায়নি (মোটে ধরা হবে না)'}</span>
                <input
                  type="checkbox"
                  checked={!!item.available}
                  onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, available: e.target.checked } : x))}
                />
              </label>
            </div>
          ))}

          </div>

          <div className={part === 'delivery' ? '' : 'oa-hide'}>
          <div className="cf-grid2">
            <div className="field">
              <label>Delivery charge</label>
              <input value={form.delivery_charge} onChange={(e) => setForm({ ...form, delivery_charge: cleanInput(e.target.value) })} inputMode="decimal" />
            </div>
            <div className="field">
              <label>ছাড়</label>
              <input value={form.discount} onChange={(e) => setForm({ ...form, discount: cleanInput(e.target.value) })} inputMode="decimal" />
            </div>
          </div>
          <div className="cf-grid2">
            <div className="field">
              <label>Rider কে দিলো</label>
              <select value={form.rider_id} onChange={(e) => {
                const rider = riders.find((r) => r.id === e.target.value)
                setForm({
                  ...form,
                  rider_id: e.target.value,
                  wage_amount: rider && !rider.is_owner && Number(rider.rate_per_delivery || 0) > 0
                    ? String(rider.rate_per_delivery) : '',
                })
              }}>
                <option value="">Rider বাছা হয়নি</option>
                {riders.filter((r) => r.active !== false || r.id === form.rider_id).map((r) => (
                  <option key={r.id} value={r.id}>{r.name}{r.is_owner ? ' (আমি নিজে)' : ''}{r.active === false ? ' (বন্ধ)' : ''}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>এই অর্ডারের মজুরি</label>
              <input value={form.wage_amount} onChange={(e) => setForm({ ...form, wage_amount: cleanInput(e.target.value) })} placeholder="না থাকলে ফাঁকা" inputMode="decimal" />
            </div>
          </div>
          <div className="field">
            <label>Delivery-র তারিখ</label>
            <input type="date" max={todayDhaka()} value={form.delivery_date} onChange={(e) => setForm({ ...form, delivery_date: e.target.value })} />
          </div>
          <details className="oa-more">
            <summary>আরও তথ্য (ভাড়া, note, test order)</summary>
            <div>
          <div className="cf-grid2">
            <div className="field">
              <label>অর্ডার কোথা থেকে</label>
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                {SOURCES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
          </div>
          <div className="cf-grid2">
            <div className="field">
              <label>বাহন</label>
              <select value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })}>
                {VEHICLES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
            <div className="field">
              <label>বাহন/রিকশা ভাড়া</label>
              <input value={form.vehicle_fare} onChange={(e) => setForm({ ...form, vehicle_fare: cleanInput(e.target.value) })} placeholder="না থাকলে ফাঁকা" inputMode="decimal" />
            </div>
          </div>
          {form.vehicle_fare !== '' && num(form.vehicle_fare) > 0 && (
            <div className="field">
              <label>ভাড়া কে দিয়েছে</label>
              <select value={form.fare_paid_by} onChange={(e) => setForm({ ...form, fare_paid_by: e.target.value })}>
                <option value="owner">আমি দিয়েছি</option>
                <option value="rider">Rider দিয়েছে</option>
              </select>
            </div>
          )}
          <div className="cf-grid2">
            <div className="field">
              <label>customer কীভাবে জানল (ঐচ্ছিক)</label>
              <select value={form.discovery} onChange={(e) => setForm({ ...form, discovery: e.target.value })}>
                <option value="">বাছা হয়নি</option>
                <option value="facebook">Facebook</option>
                <option value="friend">পরিচিতের কাছে শুনে</option>
                <option value="leaflet">লিফলেট</option>
                <option value="shop">দোকানে দেখে</option>
                <option value="repeat">আগের customer</option>
                <option value="other">অন্য</option>
              </select>
            </div>
            <div className="field">
              <label>সমস্যা ও কারণ (ঐচ্ছিক)</label>
              <input value={form.problem_note} onChange={(e) => setForm({ ...form, problem_note: e.target.value })} placeholder="যেমন: পণ্য পাওয়া যায়নি" />
            </div>
          </div>
          <div className="field">
            <label>হিসাবের note (ঐচ্ছিক)</label>
            <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="যেমন: customer পরে বাকি দেবে" />
          </div>
          <label className="toggle">
            <span>এটা test order, আসল হিসাবে ধরবে না</span>
            <input type="checkbox" checked={form.is_test} onChange={(e) => setForm({ ...form, is_test: e.target.checked })} />
          </label>
            </div>
          </details>
          <details className="oa-more">
            <summary>ⓘ Rider ও মজুরি কীভাবে কাজ করে</summary>
            <div style={styles.sub}>Rider বাছলে মজুরি তার rate থেকে নিজে বসবে আর tracking-এ rider-এর নাম-ফোন দেখাবে। Delivered করলেই তারিখ নিজে বসবে। মজুরি পাওনায় নিজে যোগ হবে, আলাদা করে আর মজুরি entry দিও না।</div>
          </details>
          </div>

          <div className={part !== 'money' || !tracked ? '' : 'oa-hide'}>
          <div style={styles.btnRow}>
            <button type="button" className="btn btn-navy" disabled={busy} onClick={saveAccount}>
              {busy ? 'সেভ হচ্ছে…' : 'অর্ডারের হিসাব সেভ করুন'}
            </button>
            <button type="button" style={styles.smallBtn} disabled={busy} onClick={() => load(false)}>↻ আবার আনুন</button>
          </div>

          </div>

          <div className={part === 'money' ? '' : 'oa-hide'}>
          {!tracked && (
            <div style={styles.warn}>
              <strong>এটা ধাপ ২ চালুর আগের অর্ডার।</strong>
              <div>তাই নিজে থেকে customer বাকিতে যোগ হয়নি। টাকা আগেই পেয়ে থাকলে নিচের বোতাম চাপো। সত্যিই বাকি থাকলে টাকা পাওয়ার entry দিলেই বাকি হিসাব শুরু হবে।</div>
              <div className="cf-grid2" style={{ marginTop: 10 }}>
                <div className="field">
                  <label>আগে টাকা কীভাবে পেয়েছিলে</label>
                  <select value={legacyMethod} onChange={(e) => setLegacyMethod(e.target.value)}>
                    <option value="other">মনে নেই / অন্য</option>
                    {METHODS.filter(([k]) => k !== 'other').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
                <div className="field" style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="button" style={styles.orangeBtn} disabled={busy} onClick={markLegacy}>টাকা আগেই পেয়েছি</button>
                </div>
              </div>
              <label className="toggle" style={{ marginTop: 8 }}>
                <span>এই অর্ডারের বাকি হিসাব এখন থেকে ধরব</span>
                <input
                  type="checkbox"
                  checked={form.start_tracking}
                  onChange={(e) => setForm({ ...form, start_tracking: e.target.checked })}
                />
              </label>
            </div>
          )}

          <div style={styles.title}>customer-এর টাকা</div>
          <p style={styles.sub}>একাধিকবার টাকা পেলে প্রতিবার আলাদা entry দাও। পরিশোধের অবস্থা নিজে নিজে বদলাবে।</p>
          <div className="cf-grid2" style={{ marginTop: 10 }}>
            <div className="field">
              <label>ধরন</label>
              <select value={paymentForm.kind} onChange={(e) => setPaymentForm({ ...paymentForm, kind: e.target.value })}>
                <option value="payment">টাকা পেলাম</option>
                <option value="refund">টাকা ফেরত দিলাম</option>
              </select>
            </div>
            <div className="field">
              <label>তারিখ</label>
              <input type="date" max={todayDhaka()} value={paymentForm.payment_date} onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })} />
            </div>
          </div>
          <div className="cf-grid2">
            <div className="field">
              <label>টাকার পরিমাণ</label>
              <input value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: cleanInput(e.target.value) })} placeholder="যেমন: ৫০০" inputMode="decimal" />
            </div>
            <div className="field">
              <label>কীভাবে</label>
              <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}>
                {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
          </div>
          <div className="cf-grid2">
            <div className="field">
              <label>{paymentForm.kind === 'refund' ? 'কার হাত দিয়ে গেল' : 'কার হাতে এলো'}</label>
              <select value={paymentForm.handled_by} onChange={(e) => setPaymentForm({ ...paymentForm, handled_by: e.target.value })}>
                <option value="rider">Rider-এর হাতে</option>
                <option value="owner">আমার হাতে</option>
              </select>
            </div>
            <div className="field">
              <label>Note (ঐচ্ছিক)</label>
              <input value={paymentForm.note} onChange={(e) => setPaymentForm({ ...paymentForm, note: e.target.value })} placeholder="যেমন: বাকির প্রথম কিস্তি" />
            </div>
          </div>
          <div style={styles.btnRow}>
            {tracked && due !== null && due > 0 && paymentForm.kind === 'payment' && (
              <button type="button" style={styles.smallBtn} onClick={() => setPaymentForm({ ...paymentForm, amount: String(due) })}>
                পুরো বাকি {money(due)} বসান
              </button>
            )}
            <button type="button" style={styles.orangeBtn} disabled={busy} onClick={savePayment}>
              {busy ? 'সেভ হচ্ছে…' : 'টাকার entry সেভ করুন'}
            </button>
          </div>

          {payments.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <strong>টাকার entry</strong>
              {payments.map((p) => (
                <div key={p.id} style={p.cancelled_at ? styles.cancelled : undefined}>
                  <div style={styles.line}>
                    <span>
                      {dateText(p.payment_date)} · {paymentTitle(p)}
                      {p.method ? ' · ' + methodLabel(p.method) : ''}
                      {p.handled_by ? ' · ' + (p.handled_by === 'rider' ? 'Rider-এর হাতে' : 'আমার হাতে') : ''}
                      {p.note ? <span style={styles.sub}> · {p.note}</span> : null}
                      {p.cancelled_at ? <span style={styles.badge}>বাতিল: {p.cancel_reason}</span> : null}
                    </span>
                    <span style={{ fontWeight: 900, whiteSpace: 'nowrap' }}>
                      {p.kind === 'refund' ? '−' : '+'}{money(p.amount)}
                    </span>
                  </div>
                  {!p.cancelled_at && (
                    <button type="button" style={{ ...styles.dangerBtn, margin: '6px 0 8px' }} onClick={() => setCancelBox({ id: p.id, reason: '' })}>
                      ভুল entry বাতিল
                    </button>
                  )}
                  {cancelBox?.id === p.id && (
                    <div style={styles.card}>
                      <div className="field">
                        <label>বাতিলের কারণ *</label>
                        <input value={cancelBox.reason} onChange={(e) => setCancelBox({ ...cancelBox, reason: e.target.value })} placeholder="যেমন: ভুল অর্ডারে entry হয়েছে" />
                      </div>
                      <div style={styles.btnRow}>
                        <button type="button" style={styles.dangerBtn} disabled={busy} onClick={cancelPayment}>কারণসহ বাতিল করুন</button>
                        <button type="button" style={styles.smallBtn} onClick={() => setCancelBox(null)}>বন্ধ করুন</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          </div>
        </>
      )}
    </div>
  )
}

const emptyManualItem = () => ({
  key: `${Date.now()}-${Math.random()}`,
  product_id: '',
  name: '',
  brand: '',
  unit: 'পিস',
  qty: '1',
  unit_price: '',
  cost_price: '',
  available: true,
})

export function ManualOrderForm({ products = [], riders = [], onCreated, onCancel }) {
  const [form, setForm] = useState({
    name: '', phone: '', address: '', area: '', note: '',
    source: 'phone', order_date: todayDhaka(), status: 'new',
    delivery_charge: '', discount: '', vehicle: '', vehicle_fare: '', fare_paid_by: 'owner',
    initial_payment: '', initial_method: 'cash', initial_handled_by: 'owner',
    rider_id: '', wage_amount: '', is_test: false,
  })
  const [items, setItems] = useState([emptyManualItem()])
  const bakeryNameOf = useBakeryNames()
  const [costs, setCosts] = useState({})
  useEffect(() => {
    supabase.from('product_costs').select('*').then(({ data }) => {
      setCosts(Object.fromEntries((data || []).map((c) => [String(c.product_id), c.cost_price])))
    })
  }, [])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const totalPreview = useMemo(() => {
    let subtotal = 0
    let missing = false
    items.forEach((item) => {
      if (!item.available) return
      const price = item.unit_price === '' ? NaN : num(item.unit_price)
      const qty = num(item.qty)
      if (!Number.isFinite(price) || !Number.isFinite(qty)) missing = true
      else subtotal += price * qty
    })
    const delivery = form.delivery_charge === '' ? 0 : num(form.delivery_charge)
    const discount = form.discount === '' ? 0 : num(form.discount)
    if (missing || !Number.isFinite(delivery) || !Number.isFinite(discount)) return null
    return Math.round((subtotal + delivery - discount) * 100) / 100
  }, [items, form.delivery_charge, form.discount])

  const pickProduct = (index, productId) => {
    const product = products.find((p) => String(p.id) === String(productId))
    setItems(items.map((item, i) => {
      if (i !== index) return item
      if (!product) return { ...item, product_id: '', cost_price: '' }
      return {
        ...item,
        product_id: String(product.id),
        name: product.name || item.name,
        brand: product.brand || '',
        unit: product.unit || item.unit,
        unit_price: product.price === null || product.price === undefined ? '' : String(product.price),
        cost_price: costs[String(product.id)] == null ? '' : String(costs[String(product.id)]),
      }
    }))
  }

  const submit = async () => {
    if (!form.name.trim() || !form.phone.trim() || !form.address.trim()) {
      setMsg({ type: 'err', text: 'নাম, মোবাইল নম্বর আর ঠিকানা লিখো।' })
      return
    }
    const payloadItems = []
    for (const item of items) {
      const qty = num(item.qty)
      const price = item.unit_price === '' ? null : num(item.unit_price)
      const cost = item.cost_price === '' ? null : num(item.cost_price)
      if (!item.name.trim() || !Number.isFinite(qty) || qty <= 0 || qty > 999) {
        setMsg({ type: 'err', text: 'প্রতিটি পণ্যের নাম আর ঠিক পরিমাণ লিখো।' })
        return
      }
      if ((price !== null && (!Number.isFinite(price) || price < 0))
        || (cost !== null && (!Number.isFinite(cost) || cost < 0))) {
        setMsg({ type: 'err', text: item.name + '-র দাম ঠিক নেই।' })
        return
      }
      payloadItems.push({
        product_id: item.product_id || null,
        name: item.name.trim(),
        brand: item.brand || '',
        unit: item.unit || 'পিস',
        qty,
        unit_price: price,
        cost_price: cost,
        available: !!item.available,
      })
    }
    const delivery = form.delivery_charge === '' ? 0 : num(form.delivery_charge)
    const discount = form.discount === '' ? 0 : num(form.discount)
    const fare = form.vehicle_fare === '' ? 0 : num(form.vehicle_fare)
    const initial = form.initial_payment === '' ? 0 : num(form.initial_payment)
    const wage = form.wage_amount === '' ? 0 : num(form.wage_amount)
    if (![delivery, discount, fare, initial, wage].every((n) => Number.isFinite(n) && n >= 0)) {
      setMsg({ type: 'err', text: 'টাকার পরিমাণ ঠিক সংখ্যায় লিখো।' })
      return
    }

    setBusy(true)
    setMsg(null)
    const { data, error } = await supabase.rpc('cf_create_manual_order', {
      p_name: form.name,
      p_phone: form.phone,
      p_address: form.address,
      p_area: form.area,
      p_note: form.note,
      p_source: form.source,
      p_order_date: form.order_date,
      p_status: form.status,
      p_items: payloadItems,
      p_delivery_charge: delivery,
      p_discount: discount,
      p_vehicle: form.vehicle || null,
      p_vehicle_fare: fare,
      p_fare_paid_by: fare > 0 ? form.fare_paid_by : null,
      p_initial_payment: initial,
      p_initial_method: initial > 0 ? form.initial_method : null,
      p_initial_handled_by: initial > 0 ? form.initial_handled_by : null,
    })
    if (error) {
      setBusy(false)
      setMsg({ type: 'err', text: 'অর্ডার যোগ হয়নি: ' + error.message })
      return
    }
    let riderWarn = ''
    if (data?.id && (form.rider_id || wage > 0 || form.status === 'delivered')) {
      const { error: riderError } = await supabase.rpc('cf_set_order_rider', {
        p_order_id: data.id,
        p_rider_id: form.rider_id || null,
        p_delivery_date: form.status === 'delivered' ? form.order_date : null,
        p_wage_amount: form.wage_amount === '' ? null : wage,
      })
      if (riderError) riderWarn = ' তবে rider/মজুরি সেভ হয়নি, ধাপ ৩-এর SQL দেখো।'
    }
    if (data?.id && form.is_test) {
      const { error: testError } = await supabase.rpc('cf_set_order_test', {
        p_order_id: data.id,
        p_is_test: true,
      })
      if (testError) riderWarn += ' তবে test হিসেবে চিহ্ন দেওয়া যায়নি, ধাপ ৪-এর SQL দেখো।'
    }
    setBusy(false)
    setMsg({ type: riderWarn ? 'err' : 'ok', text: 'অর্ডার যোগ হয়েছে: ' + (data?.public_code || data?.order_no || '') + riderWarn })
    if (onCreated) onCreated(data)
  }

  return (
    <div className="oa-box mo-box" style={styles.box} data-da-own="1">
      <style>{CF_CSS + OA_CSS}</style>
      <div style={styles.title}>📞 ফোন/WhatsApp অর্ডার যোগ করুন</div>
      <details className="oa-more">
        <summary>ⓘ timer ও alert নিয়ে</summary>
        <div style={styles.sub}>পুরনো দিনের অর্ডার যোগ করলে timer বা alert বাজবে না। আজকের নতুন অর্ডারেও Telegram alert যাবে না, কারণ তুমি নিজেই যোগ করছো।</div>
      </details>
      {msg && <div className={`msg ${msg.type}`} style={{ marginTop: 10 }}>{msg.text}</div>}

      <div className="cf-grid2" style={{ marginTop: 12 }}>
        <div className="field">
          <label>কোথা থেকে অর্ডার</label>
          <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
            <option value="phone">ফোন</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="other">অন্য</option>
          </select>
        </div>
        <div className="field">
          <label>অর্ডারের তারিখ</label>
          <input type="date" max={todayDhaka()} value={form.order_date} onChange={(e) => setForm({ ...form, order_date: e.target.value })} />
        </div>
      </div>
      <div className="cf-grid2">
        <div className="field">
          <label>customer-এর নাম *</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="field">
          <label>মোবাইল নম্বর *</label>
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" inputMode="tel" />
        </div>
      </div>
      <div className="field">
        <label>ঠিকানা *</label>
        <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      </div>
      <div className="cf-grid2">
        <div className="field">
          <label>অর্ডারের অবস্থা</label>
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="new">নতুন</option>
            <option value="confirmed">কনফার্মড</option>
            <option value="delivered">ডেলিভারড</option>
          </select>
        </div>
      </div>

      <details className="oa-more">
        <summary>Note (ঐচ্ছিক)</summary>
        <div>
      <div className="field">
        <label>Note (ঐচ্ছিক)</label>
        <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </div>
        </div>
      </details>
      <div style={{ ...styles.title, marginTop: 8, marginBottom: 6 }}>পণ্য</div>
      {items.map((item, index) => (
        <div key={item.key} style={{ ...(item.available ? styles.item : styles.itemOff), padding: 10, marginBottom: 8 }}>
          <div className="field">
            <label>তালিকা থেকে পণ্য (ঐচ্ছিক)</label>
            <select value={item.product_id} onChange={(e) => pickProduct(index, e.target.value)}>
              <option value="">হাতে লিখব</option>
              {products.map((p) => (
                <option key={p.id} value={String(p.id)}>{p.name}{p.unit ? ' · ' + p.unit : ''}{bakeryNameOf(p) ? ' · ' + bakeryNameOf(p) : ''}</option>
              ))}
            </select>
          </div>
          <div className="cf-grid2">
            <div className="field">
              <label>পণ্যের নাম *</label>
              <input value={item.name} onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, name: e.target.value } : x))} />
            </div>
            <div className="field">
              <label>পরিমাণ *</label>
              <input value={item.qty} onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, qty: cleanInput(e.target.value) } : x))} inputMode="decimal" />
            </div>
          </div>
          <div className="cf-grid2">
            <div className="field">
              <label>Unit</label>
              <select value={UNITS.includes(item.unit) ? item.unit : 'পিস'} onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, unit: e.target.value } : x))}>
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
              {!UNITS.includes(item.unit) && <div style={styles.sub}>আগের unit: {item.unit}</div>}
            </div>
            <div className="field">
              <label>বিক্রির দাম</label>
              <input value={item.unit_price} onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, unit_price: cleanInput(e.target.value) } : x))} placeholder="ফাঁকা = পরে বসাব" inputMode="decimal" />
            </div>
          </div>
          <div className="field">
            <label>কেনা দাম (ঐচ্ছিক)</label>
            <input value={item.cost_price} onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, cost_price: cleanInput(e.target.value) } : x))} placeholder="জানা না থাকলে ফাঁকা" inputMode="decimal" />
          </div>
          <label className="toggle">
            <span>{item.available ? 'পাওয়া গেছে' : 'পাওয়া যায়নি'}</span>
            <input type="checkbox" checked={!!item.available} onChange={(e) => setItems(items.map((x, i) => i === index ? { ...x, available: e.target.checked } : x))} />
          </label>
          {items.length > 1 && (
            <button type="button" style={styles.dangerBtn} onClick={() => setItems(items.filter((_, i) => i !== index))}>এই পণ্য বাদ দিন</button>
          )}
        </div>
      ))}
      <button type="button" style={styles.smallBtn} onClick={() => setItems([...items, emptyManualItem()])}>+ আরেকটা পণ্য</button>

      <div className="cf-grid2" style={{ marginTop: 12 }}>
        <div className="field">
          <label>Delivery charge</label>
          <input value={form.delivery_charge} onChange={(e) => setForm({ ...form, delivery_charge: cleanInput(e.target.value) })} inputMode="decimal" />
        </div>
        <div className="field">
          <label>ছাড়</label>
          <input value={form.discount} onChange={(e) => setForm({ ...form, discount: cleanInput(e.target.value) })} inputMode="decimal" />
        </div>
      </div>
      <details className="oa-more">
        <summary>বাহন, rider, আগে পাওয়া টাকা, test order</summary>
        <div>
      <div className="cf-grid2">
        <div className="field">
          <label>বাহন</label>
          <select value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })}>
            {VEHICLES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
        <div className="field">
          <label>বাহন/রিকশা ভাড়া</label>
          <input value={form.vehicle_fare} onChange={(e) => setForm({ ...form, vehicle_fare: cleanInput(e.target.value) })} inputMode="decimal" />
        </div>
      </div>
      {form.vehicle_fare !== '' && num(form.vehicle_fare) > 0 && (
        <div className="field">
          <label>ভাড়া কে দিয়েছে</label>
          <select value={form.fare_paid_by} onChange={(e) => setForm({ ...form, fare_paid_by: e.target.value })}>
            <option value="owner">আমি দিয়েছি</option>
            <option value="rider">Rider দিয়েছে</option>
          </select>
        </div>
      )}

      <div className="cf-grid2" style={{ marginTop: 12 }}>
        <div className="field">
          <label>Rider কে দিলো</label>
          <select value={form.rider_id} onChange={(e) => {
            const rider = riders.find((r) => r.id === e.target.value)
            setForm({
              ...form,
              rider_id: e.target.value,
              wage_amount: rider && !rider.is_owner && Number(rider.rate_per_delivery || 0) > 0
                ? String(rider.rate_per_delivery) : '',
            })
          }}>
            <option value="">Rider বাছা হয়নি</option>
            {riders.filter((r) => r.active !== false).map((r) => (
              <option key={r.id} value={r.id}>{r.name}{r.is_owner ? ' (আমি নিজে)' : ''}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>এই অর্ডারের মজুরি</label>
          <input value={form.wage_amount} onChange={(e) => setForm({ ...form, wage_amount: cleanInput(e.target.value) })} placeholder="না থাকলে ফাঁকা" inputMode="decimal" />
        </div>
      </div>

      <div style={{ ...styles.title, marginTop: 14 }}>প্রথমে টাকা পেয়ে থাকলে</div>
      <div className="cf-grid2" style={{ marginTop: 8 }}>
        <div className="field">
          <label>কত টাকা পেয়েছি</label>
          <input value={form.initial_payment} onChange={(e) => setForm({ ...form, initial_payment: cleanInput(e.target.value) })} placeholder="না পেলে ফাঁকা" inputMode="decimal" />
        </div>
        <div className="field">
          <label>কীভাবে</label>
          <select value={form.initial_method} onChange={(e) => setForm({ ...form, initial_method: e.target.value })}>
            {METHODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
      </div>
      {form.initial_payment !== '' && num(form.initial_payment) > 0 && (
        <div className="field">
          <label>কার হাতে এলো</label>
          <select value={form.initial_handled_by} onChange={(e) => setForm({ ...form, initial_handled_by: e.target.value })}>
            <option value="owner">আমার হাতে</option>
            <option value="rider">Rider-এর হাতে</option>
          </select>
        </div>
      )}

      <label className="toggle" style={{ marginTop: 12 }}>
        <span>এটা test order, আসল হিসাবে ধরবে না</span>
        <input type="checkbox" checked={form.is_test} onChange={(e) => setForm({ ...form, is_test: e.target.checked })} />
      </label>

        </div>
      </details>
      <div style={{ ...styles.card, marginTop: 8 }}>
        <div style={styles.label}>মোট দিতে হবে</div>
        <div style={styles.value}>{money(totalPreview)}</div>
      </div>

      <div style={styles.btnRow}>
        <button type="button" className="btn btn-navy" disabled={busy} onClick={submit}>
          {busy ? 'যোগ হচ্ছে…' : 'অর্ডার যোগ করুন'}
        </button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>বন্ধ করুন</button>}
      </div>
    </div>
  )
}
