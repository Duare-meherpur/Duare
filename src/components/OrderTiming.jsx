import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { toBnDigits } from '../lib/format.js'

// এত মিনিট পার হলে লাল দেখাবে। দরকার হলে শুধু এই দুটো সংখ্যা বদলান।
const CONFIRM_LIMIT = 5
const DELIVERY_LIMIT = 45

const RED = '#C62828'
const GREEN = '#1B7F3B'

const minutes = (from, to) => {
  if (!from || !to) return null
  const m = Math.round((new Date(to) - new Date(from)) / 60000)
  return m >= 0 ? m : null
}

const duration = (m) => {
  if (m === null) return 'তথ্য নেই'
  if (m < 60) return toBnDigits(m) + ' মিনিট'
  return toBnDigits(Math.floor(m / 60)) + ' ঘণ্টা ' + toBnDigits(m % 60) + ' মিনিট'
}

// হাতে যোগ করা ফোন/WhatsApp অর্ডার গড়ে ধরা হয় না
const isManual = (o) => String(o.admin_note || '').includes('হাতে যোগ')

// রিপোর্ট ও Excel/PDF-এর জন্য এক অর্ডারের সময় (মিনিটে); হিসাব না হলে null
export const timingOf = (o) => {
  const skip = isManual(o) || o.status === 'cancelled'
  const confirm = skip ? null : minutes(o.created_at, o.confirmed_at)
  const delivery = skip ? null : minutes(o.confirmed_at, o.delivered_at)
  return {
    confirm,
    delivery,
    confirmLate: confirm !== null && confirm > CONFIRM_LIMIT,
    deliveryLate: delivery !== null && delivery > DELIVERY_LIMIT,
  }
}

export const timingAverage = (orders) => {
  const list = orders.map(timingOf)
  return {
    confirm: average(list.map((x) => x.confirm)),
    delivery: average(list.map((x) => x.delivery)),
    confirmCount: list.filter((x) => x.confirm !== null).length,
    deliveryCount: list.filter((x) => x.delivery !== null).length,
    confirmLate: list.filter((x) => x.confirmLate).length,
    deliveryLate: list.filter((x) => x.deliveryLate).length,
  }
}

// রিপোর্ট পেজে তালিকার উপরে গড় সময়
export function OrderTimingAverage({ orders }) {
  const a = timingAverage(orders)
  const row = (label, value, count, late, limit) => (
    <div>
      {label}: <b style={{ color: value !== null && value > limit ? RED : undefined }}>{duration(value)}</b>
      {count > 0 && <span> · {toBnDigits(count)}টা অর্ডার, দেরি {toBnDigits(late)}টা</span>}
    </div>
  )
  return (
    <div style={{ background: '#fff', border: '1px solid #d7e1ec', borderRadius: 16, padding: 12, marginBottom: 10, fontSize: 14 }}>
      <strong>⏱ এই তালিকার গড় সময়</strong>
      {row('Confirm হতে', a.confirm, a.confirmCount, a.confirmLate, CONFIRM_LIMIT)}
      {row('Delivery হতে', a.delivery, a.deliveryCount, a.deliveryLate, DELIVERY_LIMIT)}
    </div>
  )
}

function Line({ label, value, limit }) {
  const color = value === null ? '#667' : value > limit ? RED : GREEN
  return <div>{label}: <b style={{ color }}>{duration(value)}</b></div>
}

// প্রতিটা অর্ডার কার্ডে
export function OrderTimingLine({ order }) {
  const [now, setNow] = useState(() => Date.now())
  const waitingConfirm = order.status === 'new'
  const waitingDelivery = ['confirmed', 'packing', 'out_for_delivery'].includes(order.status) && !!order.confirmed_at
  const live = waitingConfirm || waitingDelivery

  useEffect(() => {
    if (!live) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [live])

  // ফোনের ঘড়ি একটু পিছিয়ে থাকলেও ০ দেখাবে
  const since = (from) => Math.max(0, Math.floor((now - new Date(from)) / 60000))

  if (isManual(order) || order.status === 'cancelled') return null
  if (waitingConfirm) {
    return <div className="da-order-meta"><Line label="⏱ Confirm-এর অপেক্ষায়" value={since(order.created_at)} limit={CONFIRM_LIMIT} /></div>
  }
  if (!order.confirmed_at && !order.delivered_at) return null
  return (
    <div className="da-order-meta">
      {order.confirmed_at && <Line label="✅ Confirm হয়েছে" value={minutes(order.created_at, order.confirmed_at)} limit={CONFIRM_LIMIT} />}
      {waitingDelivery && <Line label="🛵 Confirm-এর পর পার হয়েছে" value={since(order.confirmed_at)} limit={DELIVERY_LIMIT} />}
      {order.status === 'delivered' && <Line label="📦 Confirm থেকে delivery" value={minutes(order.confirmed_at, order.delivered_at)} limit={DELIVERY_LIMIT} />}
    </div>
  )
}

// ঢাকার সময় অনুযায়ী আজ সহ শেষ days দিনের শুরু
const startOf = (days) => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
  return new Date(today + 'T00:00:00+06:00').getTime() - (days - 1) * 86400000
}

const average = (list) => {
  const ok = list.filter((v) => v !== null)
  return ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : null
}

const PERIODS = [['আজ', 1], ['৭ দিন', 7], ['৩০ দিন', 30]]

// অর্ডার পেজের উপরে গড় সময়
export function OrderTimingSummary({ refreshKey }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data, error: e } = await supabase.from('shop_orders')
        .select('created_at,confirmed_at,delivered_at,admin_note,status')
        .gte('created_at', new Date(startOf(30)).toISOString())
        .order('created_at', { ascending: false })
        .limit(1000)
      if (!alive) return
      if (e) setError(/confirmed_at|delivered_at/.test(e.message || '')
        ? 'সময়ের হিসাব চালু করতে supabase-order-timing.sql ফাইলটা Supabase SQL Editor-এ চালান।'
        : 'সময়ের হিসাব আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')
      else { setError(''); setRows(data || []) }
    })()
    return () => { alive = false }
  }, [refreshKey])

  if (error) return <p className="note">{error}</p>
  if (!rows) return null

  const usable = rows.filter((o) => !isManual(o) && o.status !== 'cancelled')

  return (
    <div className="admin-card" style={{ padding: 12, marginBottom: 10 }}>
      <strong>⏱ গড় সময়</strong>
      <table style={{ width: '100%', marginTop: 6, borderCollapse: 'collapse', textAlign: 'right', fontSize: 14 }}>
        <thead>
          <tr><th style={{ textAlign: 'left' }}></th><th>Confirm হতে</th><th>Delivery হতে</th></tr>
        </thead>
        <tbody>
          {PERIODS.map(([label, days]) => {
            const list = usable.filter((o) => new Date(o.created_at).getTime() >= startOf(days))
            const confirm = average(list.map((o) => minutes(o.created_at, o.confirmed_at)))
            const delivery = average(list.map((o) => minutes(o.confirmed_at, o.delivered_at)))
            return (
              <tr key={days}>
                <td style={{ textAlign: 'left', padding: '4px 0' }}>{label}</td>
                <td style={{ color: confirm !== null && confirm > CONFIRM_LIMIT ? RED : undefined }}>{duration(confirm)}</td>
                <td style={{ color: delivery !== null && delivery > DELIVERY_LIMIT ? RED : undefined }}>{duration(delivery)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
