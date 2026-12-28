import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useBakeryNames } from '../../lib/bakery.js'
import { CF_CSS } from './RiderExpense.jsx'

// DUARE হিসাব খাতা ধাপ ৪: Dashboard, report, CSV/Excel/PDF।
// লাভ = delivered অর্ডারের profit_amount + delivery charge
//        − rider মজুরি − মালিকের দেওয়া রিকশা ভাড়া − অন্য খরচ।
// পাইকারি কেনা সরাসরি লাভ থেকে বাদ যায় না। ভাংতি আয়ও না, খরচও না।
// Test অর্ডার কোনো হিসাবেই ধরা হয় না।

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']
const toBn = (value) => String(value ?? '').replace(/[0-9]/g, (d) => BN[Number(d)])
const money = (value) => {
  const n = Number(value || 0)
  const text = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
  return (n < 0 ? '−৳' : '৳') + toBn(text)
}
const todayDhaka = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
const dhakaDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }) : '')
const addDays = (dateStr, n) => {
  const d = new Date(dateStr + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dateText = (value) => {
  if (!value) return ''
  const [y, m, d] = String(value).slice(0, 10).split('-')
  return toBn(`${d}/${m}/${y}`)
}
const timeText = (iso) => (iso
  ? toBn(new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: true }).replace('am', 'সকাল').replace('pm', 'বিকাল'))
  : '—')
const minutesBetween = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null)
const METHODS = [['cash', 'নগদ (Cash)'], ['bkash', 'bKash'], ['nagad', 'Nagad'], ['bank', 'ব্যাংক'], ['other', 'অন্য']]
const DUE_SIGN = { wage_due: 1, bonus: 1, advance_return: 1, wage_paid: -1, advance: -1, deduction: -1, cash_returned: 0 }
const DISCOVERY_BN = { facebook: 'Facebook', friend: 'পরিচিতের কাছে শুনে', leaflet: 'লিফলেট', shop: 'দোকানে দেখে', repeat: 'আগের customer', other: 'অন্য' }
const orderCode = (o) => o?.public_code || o?.order_no || ('#' + (o?.id || ''))
const itemsOf = (o) => (Array.isArray(o.items_snapshot) ? o.items_snapshot : Array.isArray(o.items) ? o.items : [])

const styles = {
  summaryGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 },
  summaryCard: { background: '#102A4A', color: '#fff', borderRadius: 16, padding: 14 },
  summaryCardLight: { background: '#FFF3E2', color: '#102A4A', border: '1px solid #F3D9B8', borderRadius: 16, padding: 14 },
  summaryLabel: { fontSize: 13, opacity: 0.85, fontWeight: 700 },
  summaryValue: { fontSize: 22, fontWeight: 900, marginTop: 4 },
  card: { background: '#fff', border: '1px solid #E7EDF4', borderRadius: 16, padding: 14, marginBottom: 12 },
  title: { fontWeight: 900, fontSize: 17, color: '#102A4A', marginBottom: 6 },
  sub: { color: '#5A6B7F', fontSize: 13, marginTop: 3, lineHeight: 1.5 },
  line: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderBottom: '1px dashed #E7EDF4', fontSize: 14 },
  btnRow: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  smallBtn: { border: '1.5px solid #D8E2EE', background: '#F4F8FC', color: '#102A4A', borderRadius: 12, padding: '10px 12px', fontWeight: 800, fontSize: 14, cursor: 'pointer' },
  chipRow: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 },
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

// কাস্টমারের লেখা (=, @ ইত্যাদি দিয়ে শুরু) Excel-এ ফর্মুলা হিসেবে যেন না চলে
const noFormula = (v) => (typeof v === 'string' && /^\s*([=@]|[+-](?![\d\s]*$))/.test(v) ? "'" + v : v)

export default function Dashboard() {
  const bakeryNameOf = useBakeryNames()
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  // সফল কাজ নয়, শুধু ভুলের বার্তাই আসে; তাই উপরে ভেসে থেকে কিছুক্ষণ পর সরে যায়
  useEffect(() => {
    if (!msg) return undefined
    const timer = setTimeout(() => setMsg(null), 5000)
    return () => clearTimeout(timer)
  }, [msg])
  const [mode, setMode] = useState('today')
  const [customFrom, setCustomFrom] = useState(todayDhaka())
  const [customTo, setCustomTo] = useState(todayDhaka())
  const [data, setData] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    const tables = [
      ['orders', supabase.from('shop_orders').select('*').order('created_at', { ascending: false }).limit(2000)],
      ['accounts', supabase.from('cf_order_accounts').select('*').limit(3000)],
      ['payments', supabase.from('cf_order_payments').select('*').limit(5000)],
      ['suppliers', supabase.from('cf_suppliers').select('*')],
      ['purchases', supabase.from('cf_purchases').select('*').limit(2000)],
      ['purchaseItems', supabase.from('cf_purchase_items').select('*').limit(5000)],
      ['supplierEntries', supabase.from('cf_supplier_entries').select('*').limit(3000)],
      ['expenses', supabase.from('cf_expenses').select('*').limit(3000)],
      ['riders', supabase.from('cf_riders').select('*')],
      ['riderEntries', supabase.from('cf_rider_entries').select('*').limit(3000)],
      ['riderDays', supabase.from('cf_rider_days').select('*').limit(2000)],
      ['statusTimes', supabase.rpc('cf_order_status_times')],
    ]
    const results = await Promise.all(tables.map(([, q]) => q))
    const out = {}
    let firstErr = null
    tables.forEach(([key], i) => {
      if (results[i].error && !firstErr) firstErr = results[i].error
      out[key] = results[i].data || []
    })
    if (firstErr) setMsg({ type: 'err', text: 'Dashboard-এর হিসাব আনা যায়নি। আগের ধাপের SQL চালানো হয়েছে কি না দেখো। (' + firstErr.message + ')' })
    else setMsg(null)
    setData(out)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const range = useMemo(() => {
    const today = todayDhaka()
    if (mode === 'today') return { from: today, to: today, label: 'আজ' }
    if (mode === 'week') {
      const day = new Date(today + 'T12:00:00Z').getUTCDay()
      const from = addDays(today, -((day + 1) % 7))
      return { from, to: addDays(from, 6), label: 'এই সপ্তাহ (শনিবার থেকে)' }
    }
    if (mode === 'month') return { from: today.slice(0, 8) + '01', to: today, label: 'এই মাস' }
    const from = customFrom <= customTo ? customFrom : customTo
    const to = customFrom <= customTo ? customTo : customFrom
    return { from, to, label: 'বেছে নেওয়া তারিখ' }
  }, [mode, customFrom, customTo])

  const calc = useMemo(() => {
    if (!data) return null
    const inRange = (d) => d && d >= range.from && d <= range.to
    const accountByOrder = {}
    data.accounts.forEach((a) => { accountByOrder[String(a.order_id)] = a })
    const isTest = (o) => !!accountByOrder[String(o.id)]?.is_test
    const timesByOrder = {}
    ;(data.statusTimes || []).forEach((row) => { timesByOrder[String(row.order_id)] = row })
    const deliveredDate = (o) => dhakaDate(timesByOrder[String(o.id)]?.delivered_at)
      || accountByOrder[String(o.id)]?.delivery_date || o.delivery_date || dhakaDate(o.status_updated_at || o.created_at)
    const wageOf = (o) => Number(accountByOrder[String(o.id)]?.wage_amount ?? o.wage_amount ?? 0)
    const fareOf = (o) => Number(accountByOrder[String(o.id)]?.vehicle_fare || 0)
    const delivered = data.orders.filter((o) => o.status === 'delivered' && !isTest(o) && inRange(deliveredDate(o)))
    const sales = delivered.reduce((s, o) => s + Number(o.total_amount || 0), 0)
    const deliveryIncome = delivered.reduce((s, o) => s + Number(o.delivery_charge || 0), 0)
    const profitKnownOrders = delivered.filter((o) => o.profit_amount !== null && o.profit_amount !== undefined)
    const profitKnown = profitKnownOrders.reduce((s, o) => s + Number(o.profit_amount || 0), 0)
    const costMissing = (o) => itemsOf(o).some((i) => i.available !== false
      && (i.cost_price === null || i.cost_price === undefined || i.cost_price === ''))
    const profitMissing = delivered.filter((o) => o.profit_amount === null || o.profit_amount === undefined || costMissing(o)).length
    const wage = delivered.reduce((s, o) => s + wageOf(o), 0)
    const fare = delivered.reduce((s, o) => s + fareOf(o), 0)
    const expenseRows = data.expenses.filter((e) => !e.cancelled_at && inRange(String(e.expense_date).slice(0, 10)))
    const expenseTotal = expenseRows.reduce((s, e) => s + Number(e.amount || 0), 0)
    const netProfit = profitKnown + deliveryIncome - wage - fare - expenseTotal

    const purchaseTotalById = {}
    data.purchaseItems.forEach((it) => { purchaseTotalById[it.purchase_id] = (purchaseTotalById[it.purchase_id] || 0) + Number(it.line_total || 0) })
    const purchaseRows = data.purchases.filter((p) => !p.cancelled_at && inRange(String(p.purchase_date).slice(0, 10)))
    const buyTotal = purchaseRows.reduce((s, p) => s + (purchaseTotalById[p.id] || 0), 0)

    const testOrderIds = new Set(data.accounts.filter((a) => a.is_test).map((a) => String(a.order_id)))
    const paymentRows = data.payments.filter((p) => !p.cancelled_at && !testOrderIds.has(String(p.order_id)) && inRange(String(p.payment_date).slice(0, 10)))
    const supplierEntryRows = data.supplierEntries.filter((e) => !e.cancelled_at && inRange(String(e.entry_date).slice(0, 10)))
    const riderEntryRows = data.riderEntries.filter((e) => !e.cancelled_at && inRange(String(e.entry_date).slice(0, 10)))

    const cashIn = {}; const cashOut = {}
    METHODS.forEach(([k]) => { cashIn[k] = 0; cashOut[k] = 0 })
    const addIn = (method, amount) => { if (cashIn[method] !== undefined) cashIn[method] += Number(amount || 0) }
    const addOut = (method, amount) => { if (cashOut[method] !== undefined) cashOut[method] += Number(amount || 0) }
    paymentRows.forEach((p) => { if (p.kind === 'payment') addIn(p.method, p.amount); if (p.kind === 'refund') addOut(p.method, p.amount) })
    purchaseRows.forEach((p) => addOut(p.paid_method, p.paid_amount))
    supplierEntryRows.forEach((e) => {
      if (e.kind === 'payment') addOut(e.method, e.amount)
      if (e.kind === 'return' && e.settlement === 'refund') addIn(e.method, e.amount)
    })
    expenseRows.forEach((e) => addOut(e.method, e.amount))
    riderEntryRows.forEach((e) => {
      if (e.kind === 'wage_paid' || e.kind === 'advance') addOut(e.method, e.amount)
      if (e.kind === 'advance_return') addIn(e.method, e.amount)
    })
    const bkashToRider = paymentRows.filter((p) => p.kind === 'payment' && p.method === 'bkash' && p.handled_by === 'rider')
      .reduce((s, p) => s + Number(p.amount || 0), 0)

    const paidByOrder = {}
    data.payments.forEach((p) => {
      if (p.cancelled_at) return
      const key = String(p.order_id)
      paidByOrder[key] = (paidByOrder[key] || 0) + (p.kind === 'refund' ? -Number(p.amount || 0) : Number(p.amount || 0))
    })
    let customerDue = 0; let dueOrders = 0
    data.orders.forEach((o) => {
      const a = accountByOrder[String(o.id)]
      if (o.status === 'cancelled' || isTest(o) || o.total_amount === null || o.total_amount === undefined) return
      if (a && a.payment_tracking === false && !(paidByOrder[String(o.id)])) return
      const due = Number(o.total_amount) - (paidByOrder[String(o.id)] || 0)
      if (due > 0) { customerDue += due; dueOrders += 1 }
    })

    let supplierDue = 0
    data.suppliers.forEach((sup) => {
      let opening = 0; let bought = 0; let returned = 0; let paid = 0
      data.purchases.forEach((p) => {
        if (p.supplier_id !== sup.id || p.cancelled_at) return
        bought += purchaseTotalById[p.id] || 0
        paid += Number(p.paid_amount || 0)
      })
      data.supplierEntries.forEach((e) => {
        if (e.supplier_id !== sup.id || e.cancelled_at) return
        if (e.kind === 'opening_due') opening += Number(e.amount || 0)
        if (e.kind === 'payment') paid += Number(e.amount || 0)
        if (e.kind === 'return') { returned += Number(e.amount || 0); if (e.settlement === 'refund') paid -= Number(e.amount || 0) }
      })
      const due = opening + bought - returned - paid
      if (due > 0) supplierDue += due
    })

    let riderDue = 0
    data.riders.forEach((r) => {
      let due = 0
      data.accounts.forEach((a) => {
        if (a.rider_id !== r.id || a.is_test) return
        const order = data.orders.find((o) => String(o.id) === String(a.order_id))
        if (order && order.status === 'delivered') due += Number(a.wage_amount || 0)
      })
      data.riderEntries.forEach((e) => {
        if (e.rider_id === r.id && !e.cancelled_at) due += (DUE_SIGN[e.kind] || 0) * Number(e.amount || 0)
      })
      if (due > 0) riderDue += due
    })
    const floatGiven = data.riderDays.reduce((s, d) => s + Number(d.float_given || 0), 0)
    const cashReturned = data.riderEntries.filter((e) => !e.cancelled_at && e.kind === 'cash_returned')
      .reduce((s, e) => s + Number(e.amount || 0), 0)
    const cashWithRiderCollected = data.payments
      .filter((p) => !p.cancelled_at && p.kind === 'payment' && p.method === 'cash' && p.handled_by === 'rider' && !testOrderIds.has(String(p.order_id)))
      .reduce((s, p) => s + Number(p.amount || 0), 0)
    const riderCashExpense = data.expenses
      .filter((e) => !e.cancelled_at && e.paid_by === 'rider' && e.method === 'cash')
      .reduce((s, e) => s + Number(e.amount || 0), 0)
    const riderFarePaid = data.accounts
      .filter((a) => !a.is_test && a.fare_paid_by === 'rider')
      .reduce((s, a) => s + Number(a.vehicle_fare || 0), 0)
    const riderCashRefund = data.payments
      .filter((p) => !p.cancelled_at && p.kind === 'refund' && p.method === 'cash' && p.handled_by === 'rider' && !testOrderIds.has(String(p.order_id)))
      .reduce((s, p) => s + Number(p.amount || 0), 0)
    const cashWithRider = floatGiven + cashWithRiderCollected - cashReturned - riderCashExpense - riderFarePaid - riderCashRefund

    const byProduct = new Map()
    delivered.forEach((o) => itemsOf(o).filter((i) => i.available !== false).forEach((i) => {
      const key = String(i.product_id ?? i.id ?? i.name)
      const cur = byProduct.get(key) || { id: i.product_id ?? i.id, name: i.name, unit: i.unit || '', qty: 0, revenue: 0 }
      cur.qty += Number(i.qty || 0)
      cur.revenue += Number(i.unit_price ?? i.price ?? 0) * Number(i.qty || 0)
      byProduct.set(key, cur)
    }))
    const topProducts = [...byProduct.values()].sort((a, b) => b.qty - a.qty).slice(0, 10)

    const rangeOrders = data.orders.filter((o) => o.status !== 'cancelled' && !isTest(o) && inRange(dhakaDate(o.created_at)))
    // Repeat = এই সময়ে অর্ডার করেছেন, আর সব মিলিয়ে ২ বা তার বেশি অর্ডার
    const phoneOf = (o) => {
      const d = String(o.phone_norm || o.phone || '').replace(/\D/g, '')
      return d.startsWith('880') && d.length === 13 ? '0' + d.slice(3) : d
    }
    const custMap = new Map()
    data.orders.filter((o) => o.status !== 'cancelled' && !isTest(o)).forEach((o) => {
      const phone = phoneOf(o)
      if (!phone) return
      const cur = custMap.get(phone) || { name: o.name, phone, orders: 0, inRange: 0, spent: 0, last: '' }
      const day = dhakaDate(o.created_at)
      cur.orders += 1
      cur.spent += Number(o.total_amount || 0)
      if (inRange(day)) cur.inRange += 1
      if (day > cur.last) { cur.last = day; cur.name = o.name }
      custMap.set(phone, cur)
    })
    const repeatCustomers = [...custMap.values()].filter((c) => c.orders >= 2 && c.inRange > 0)
      .sort((a, b) => b.orders - a.orders || b.spent - a.spent)

    const discoveryCounts = {}
    let problemCount = 0
    rangeOrders.forEach((o) => {
      const a = accountByOrder[String(o.id)]
      if (a?.discovery) discoveryCounts[a.discovery] = (discoveryCounts[a.discovery] || 0) + 1
      if (a?.problem_note) problemCount += 1
    })
    const deliveredAt = (o) => timesByOrder[String(o.id)]?.delivered_at || o.status_updated_at
    const timed = delivered.filter((o) => o.timer_target_at && deliveredAt(o))
    const onTime = timed.filter((o) => new Date(deliveredAt(o)) <= new Date(o.timer_target_at)).length
    const timeRows = delivered
      .map((o) => ({ order: o, times: timesByOrder[String(o.id)] || {} }))
      .filter((row) => row.times.confirmed_at || row.times.out_at || row.times.delivered_at)
      .sort((a, b) => new Date(b.times.delivered_at || b.order.created_at) - new Date(a.times.delivered_at || a.order.created_at))

    return {
      delivered, deliveredDate, wageOf, fareOf, sales, deliveryIncome, profitKnown, profitMissing,
      wage, fare, expenseTotal, netProfit, buyTotal, cashIn, cashOut, bkashToRider,
      customerDue, dueOrders, supplierDue, riderDue, cashWithRider,
      topProducts, repeatCustomers, discoveryCounts, problemCount,
      timedCount: timed.length, onTime, timeRows,
    }
  }, [data, range])

  const summaryRows = () => {
    if (!calc) return []
    const rows = [
      ['সময়', range.label + ' (' + range.from + ' থেকে ' + range.to + ')'],
      ['Delivered অর্ডার', calc.delivered.length],
      ['বিক্রি (মোট)', Math.round(calc.sales * 100) / 100],
      ['Delivery আয়', Math.round(calc.deliveryIncome * 100) / 100],
      ['পণ্যের লাভ (profit_amount)', Math.round(calc.profitKnown * 100) / 100],
      ['কেনা দাম জানা নেই এমন অর্ডার', calc.profitMissing],
      ['Rider মজুরি', Math.round(calc.wage * 100) / 100],
      ['রিকশা ভাড়া (সব)', Math.round(calc.fare * 100) / 100],
      ['অন্য খরচ', Math.round(calc.expenseTotal * 100) / 100],
      ['আসল লাভ' + (calc.profitMissing > 0 ? ' (অসম্পূর্ণ)' : ''), Math.round(calc.netProfit * 100) / 100],
      ['পাইকারি কেনা', Math.round(calc.buyTotal * 100) / 100],
    ]
    METHODS.forEach(([k, label]) => {
      rows.push([label + ' হাতে এলো', Math.round(calc.cashIn[k] * 100) / 100])
      rows.push([label + ' বের হলো', Math.round(calc.cashOut[k] * 100) / 100])
    })
    rows.push(['bKash rider-এর নম্বরে', Math.round(calc.bkashToRider * 100) / 100])
    rows.push(['customer বাকি (সব মিলিয়ে)', Math.round(calc.customerDue * 100) / 100])
    rows.push(['দোকানে বাকি (সব মিলিয়ে)', Math.round(calc.supplierDue * 100) / 100])
    rows.push(['Rider-এর পাওনা বাকি', Math.round(calc.riderDue * 100) / 100])
    rows.push(['Rider-এর কাছে নগদ (আনুমানিক)', Math.round(calc.cashWithRider * 100) / 100])
    rows.push(['Repeat customer (জন)', calc.repeatCustomers.length])
    return rows
  }

  const REPEAT_HEAD = ['নাম', 'ফোন', 'মোট অর্ডার', 'এই সময়ে', 'মোট কেনা', 'শেষ অর্ডার']
  const repeatRows = () => calc.repeatCustomers.map((c) => [c.name || '', c.phone, c.orders, c.inRange, Math.round(c.spent * 100) / 100, c.last])
  // কাস্টমারের লেখা নাম HTML হিসেবে যেন না চলে
  const esc = (v) => String(noFormula(v) ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
  const repeatTable = () => (calc.repeatCustomers.length === 0 ? '<p>Repeat customer নেই।</p>'
    : '<table border="1" style="border-collapse:collapse;width:100%;font-size:12px"><tr>' + REPEAT_HEAD.map((h) => `<th>${h}</th>`).join('') + '</tr>'
      + repeatRows().map((r) => '<tr>' + r.map((c) => `<td style="padding:4px">${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>')

  const csvCell = (v) => '"' + String(noFormula(v) ?? '').replace(/"/g, '""') + '"'
  const downloadCsv = () => {
    if (!calc) return
    const lines = summaryRows().map((r) => r.map(csvCell).join(','))
    lines.push('')
    lines.push(['অর্ডার', 'পৌঁছানোর তারিখ', 'নাম', 'ফোন', 'মোট', 'Delivery', 'লাভ', 'মজুরি', 'ভাড়া'].map(csvCell).join(','))
    calc.delivered.forEach((o) => {
      lines.push([orderCode(o), calc.deliveredDate(o), o.name || '', o.phone || '',
        o.total_amount ?? '', o.delivery_charge ?? '', o.profit_amount ?? '',
        calc.wageOf(o), calc.fareOf(o)].map(csvCell).join(','))
    })
    lines.push('')
    lines.push(csvCell('Repeat customer'))
    lines.push(REPEAT_HEAD.map(csvCell).join(','))
    repeatRows().forEach((r) => lines.push(r.map(csvCell).join(',')))
    downloadBlob(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
      'duare-hisab-' + range.from + '-to-' + range.to + '.csv')
  }
  const downloadExcel = () => {
    if (!calc) return
    const rows = summaryRows().map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('')
    const html = '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">' + rows + '</table><br><h3>Repeat customer</h3>' + repeatTable() + '</body></html>'
    downloadBlob(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' }),
      'duare-hisab-' + range.from + '-to-' + range.to + '.xls')
  }
  const printPdf = () => {
    if (!calc) return
    const rows = summaryRows().map((r) => '<tr><td style="padding:6px 10px;border-bottom:1px solid #ddd">' + r[0] + '</td><td style="padding:6px 10px;border-bottom:1px solid #ddd;text-align:right;font-weight:700">' + r[1] + '</td></tr>').join('')
    const w = window.open('', '_blank')
    if (!w) { setMsg({ type: 'err', text: 'PDF-র পেজ খোলা যায়নি। Browser-এ popup বন্ধ আছে কি না দেখো।' }); return }
    w.document.write('<html><head><meta charset="utf-8"><title>DUARE হিসাব</title></head><body style="font-family:sans-serif;color:#102A4A"><h2>DUARE হিসাব খাতা</h2><table style="border-collapse:collapse;width:100%">' + rows + '</table><h3>Repeat customer</h3>' + repeatTable() + '<p>PDF করতে Print থেকে Save as PDF বাছো।</p></body></html>')
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 400)
  }

  return (
    <div className="cfo cfs" data-da-own="1">
      <style>{CF_CSS}</style>
      <div style={styles.chipRow}>
        {[['today', 'আজ'], ['week', 'এই সপ্তাহ'], ['month', 'এই মাস'], ['custom', 'তারিখ বেছে']].map(([key, label]) => (
          <button type="button" key={key} className={`da-chip ${mode === key ? 'on' : ''}`} onClick={() => setMode(key)}>{label}</button>
        ))}
        <button type="button" style={styles.smallBtn} onClick={load}>↻ আবার আনুন</button>
      </div>
      {mode === 'custom' && (
        <div className="cf-grid2" style={{ marginBottom: 12 }}>
          <div className="field"><label>শুরুর তারিখ</label><input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} /></div>
          <div className="field"><label>শেষের তারিখ</label><input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} /></div>
        </div>
      )}
      <p style={styles.sub}>{range.label} · {dateText(range.from)} থেকে {dateText(range.to)} · সপ্তাহ শনিবার থেকে ধরা হয়।</p>
      {msg && <div className={`msg cfs-msg ${msg.type}`}>{msg.text}</div>}
      {loading && <p className="note">হিসাব আনা হচ্ছে…</p>}

      {!loading && calc && (
        <>
          <div className="cfo-summary" style={styles.summaryGrid}>
            <div style={styles.summaryCard}>
              <div style={styles.summaryLabel}>বিক্রি · {toBn(calc.delivered.length)}টা delivered</div>
              <div style={styles.summaryValue}>{money(calc.sales)}</div>
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>আসল লাভ{calc.profitMissing > 0 ? ' (অসম্পূর্ণ)' : ''}</div>
              <div style={styles.summaryValue}>{money(calc.netProfit)}</div>
              {calc.profitMissing > 0 && <div style={styles.sub}>{toBn(calc.profitMissing)}টা অর্ডারে কেনা দাম জানা নেই, অনুমান করা হয়নি</div>}
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>খরচ</div>
              <div style={styles.summaryValue}>{money(calc.expenseTotal)}</div>
            </div>
            <div style={styles.summaryCardLight}>
              <div style={styles.summaryLabel}>পাইকারি কেনা</div>
              <div style={styles.summaryValue}>{money(calc.buyTotal)}</div>
              <div style={styles.sub}>কেনা সরাসরি লাভ থেকে বাদ যায় না</div>
            </div>
          </div>

          <details className="cfd-card" style={styles.card}>
            <summary>লাভের হিসাব · {money(calc.netProfit)}</summary>
            <div style={styles.line}><span>পণ্যের লাভ</span><b>{money(calc.profitKnown)}</b></div>
            <div style={styles.line}><span>+ Delivery আয়</span><b>{money(calc.deliveryIncome)}</b></div>
            <div style={styles.line}><span>− Rider মজুরি</span><b>{money(calc.wage)}</b></div>
            <div style={styles.line}><span>− রিকশা ভাড়া (যেই দিক)</span><b>{money(calc.fare)}</b></div>
            <div style={styles.line}><span>− অন্য খরচ</span><b>{money(calc.expenseTotal)}</b></div>
            <div style={styles.line}><span><b>আসল লাভ{calc.profitMissing > 0 ? ' (অসম্পূর্ণ)' : ''}</b></span><b>{money(calc.netProfit)}</b></div>
            <p style={styles.sub}>রিকশা ভাড়া অর্ডারের হিসাবে লিখলে খরচে আবার লিখো না, তাহলে দুইবার কাটবে। ভাংতি আয়ও না, খরচও না।</p>
          </details>

          <details className="cfd-card" style={styles.card}>
            <summary>হাতে আসা ও বেরোনো টাকা</summary>
            {METHODS.map(([k, label]) => (
              <div key={k} style={styles.line}>
                <span>{label}</span>
                <span>এলো <b>{money(calc.cashIn[k])}</b> · বের হলো <b>{money(calc.cashOut[k])}</b></span>
              </div>
            ))}
            <div style={styles.line}><span>সব মিলিয়ে</span><span>এলো <b>{money(METHODS.reduce((s, [k]) => s + calc.cashIn[k], 0))}</b> · বের হলো <b>{money(METHODS.reduce((s, [k]) => s + calc.cashOut[k], 0))}</b></span></div>
            {calc.bkashToRider > 0 && <div style={styles.line}><span>bKash rider-এর নম্বরে এসেছে</span><b>{money(calc.bkashToRider)}</b></div>}
          </details>

          <details className="cfd-card" style={styles.card}>
            <summary>বাকি ও পাওনা · customer {money(calc.customerDue)}</summary>
            <div style={styles.line}><span>customer বাকি · {toBn(calc.dueOrders)}টা অর্ডার</span><b>{money(calc.customerDue)}</b></div>
            <div style={styles.line}><span>দোকানে বাকি</span><b>{money(calc.supplierDue)}</b></div>
            <div style={styles.line}><span>Rider-এর পাওনা বাকি</span><b>{money(calc.riderDue)}</b></div>
            <div style={styles.line}><span>Rider-এর কাছে নগদ (আনুমানিক)</span><b>{money(calc.cashWithRider)}</b></div>
          </details>

          <details className="cfd-card" style={styles.card}>
            <summary>বেশি বিক্রির পণ্য ({toBn(calc.topProducts.length)}টা)</summary>
            {calc.topProducts.length === 0 && <p style={styles.sub}>এই সময়ে delivered অর্ডার নেই।</p>}
            {calc.topProducts.map((p, i) => (
              <div key={i} style={styles.line}><span>{p.name}{bakeryNameOf(p) ? ' · 🏪 ' + bakeryNameOf(p) : ''}</span><span>{toBn(p.qty)} {p.unit} · <b>{money(p.revenue)}</b></span></div>
            ))}
          </details>

          <details className="cfd-card" style={styles.card}>
            <summary>আবার অর্ডার করা customer ({toBn(calc.repeatCustomers.length)}জন)</summary>
            {calc.repeatCustomers.length === 0 && <p style={styles.sub}>এই সময়ে কোনো repeat customer অর্ডার করেননি।</p>}
            {calc.repeatCustomers.map((c) => (
              <div key={c.phone} style={styles.line}><span>{c.name || 'customer'} · {toBn(c.phone)}</span><span>মোট {toBn(c.orders)}বার (এই সময়ে {toBn(c.inRange)}) · <b>{money(c.spent)}</b></span></div>
            ))}
            <div style={styles.line}><span>সময়ে পৌঁছানো</span><b>{calc.timedCount > 0 ? toBn(calc.onTime) + '/' + toBn(calc.timedCount) + 'টা' : 'তথ্য নেই'}</b></div>
            {Object.entries(calc.discoveryCounts).map(([k, n]) => (
              <div key={k} style={styles.line}><span>কীভাবে জানল: {DISCOVERY_BN[k] || k}</span><b>{toBn(n)}টা</b></div>
            ))}
            <div style={styles.line}><span>সমস্যা লেখা অর্ডার</span><b>{toBn(calc.problemCount)}টা</b></div>
            <p style={styles.sub}>কীভাবে জানল আর সমস্যা অর্ডারের হিসাব খুলে লিখতে পারবে।</p>
          </details>

          <details className="cfd-card" style={styles.card}>
            <summary>সময়ের হিসাব (confirm → পৌঁছানো)</summary>
            {calc.timeRows.length === 0 && <p style={styles.sub}>এই সময়ে সময়ের তথ্য নেই। ধাপ ৫-এর SQL চালানো হয়েছে কি না দেখো।</p>}
            {calc.timeRows.slice(0, 30).map(({ order, times }) => {
              const mins = minutesBetween(times.confirmed_at, times.delivered_at)
              return (
                <div key={order.id} style={styles.line}>
                  <span>{orderCode(order)} · {order.name || ''}</span>
                  <span style={{ textAlign: 'right' }}>
                    confirm {timeText(times.confirmed_at)} · বের {timeText(times.out_at)} · পৌঁছাল {timeText(times.delivered_at)}
                    {mins !== null ? <><br /><b>{toBn(mins)} মিনিট</b></> : null}
                  </span>
                </div>
              )
            })}
            {calc.timeRows.length > 30 && <p style={styles.sub}>আরো {toBn(calc.timeRows.length - 30)}টা অর্ডার আছে, তারিখ ছোট করে দেখো।</p>}
          </details>

          <details className="cfd-card" style={styles.card}>
            <summary>হিসাব নামাও (CSV · Excel · PDF)</summary>
            <div style={styles.btnRow}>
              <button type="button" style={styles.smallBtn} onClick={downloadCsv}>CSV download</button>
              <button type="button" style={styles.smallBtn} onClick={downloadExcel}>Excel download</button>
              <button type="button" style={styles.smallBtn} onClick={printPdf}>PDF / Print</button>
            </div>
            <p style={styles.sub}>CSV বাংলা Excel-এ ঠিক দেখাবে।</p>
          </details>
        </>
      )}
    </div>
  )
}
