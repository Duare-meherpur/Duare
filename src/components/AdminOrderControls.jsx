import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { cleanPhone, isValidBdPhone, normalizePhone, toEnDigits } from '../lib/format.js'
import { trackHash } from './OrderTrack.jsx'

const STATUS = [
  ['new', 'নতুন'],
  ['confirmed', 'কনফার্মড'],
  ['packing', 'প্যাকিং'],
  ['out_for_delivery', 'ডেলিভারির পথে'],
  ['delivered', 'ডেলিভারড'],
  ['cancelled', 'বাতিল'],
]

function waNumber(phone) {
  const digits = toEnDigits(cleanPhone(phone || '')).replace(/\D/g, '')
  if (digits.startsWith('880')) return digits
  if (digits.startsWith('0')) return '88' + digits // 01XXXXXXXXX -> 8801XXXXXXXXX
  return digits
}

function messageFor(order, riderName, riderPhone) {
  const lines = {
    new: 'আপনার অর্ডারটি পেয়েছি।',
    confirmed: 'আপনার অর্ডারটি কনফার্ম হয়েছে।',
    packing: 'আপনার অর্ডারটি প্যাকিং হচ্ছে।',
    out_for_delivery: 'আপনার অর্ডারটি ডেলিভারির পথে আছে।',
    delivered: 'আপনার অর্ডারটি পৌঁছে গেছে। ধন্যবাদ!',
    cancelled: 'দুঃখিত, আপনার অর্ডারটি বাতিল হয়েছে।',
  }
  let text = `আসসালামু আলাইকুম, DUARE থেকে বলছি।\nঅর্ডার #${order.order_no}: ${lines[order.status] || ''}`
  if (order.status === 'out_for_delivery' && (riderName || riderPhone)) {
    text += `\nরাইডার: ${riderName || ''}${riderPhone ? ' · ' + riderPhone : ''}`
  }
  if (order.track_token) {
    text += `\nট্র্যাক করুন: ${window.location.origin}${window.location.pathname}${trackHash(order.order_no, order.track_token)}`
  }
  return text
}

export default function AdminOrderControls({ order, onUpdated, onMsg }) {
  const [riderName, setRiderName] = useState(order.rider_name || '')
  const [riderPhone, setRiderPhone] = useState(order.rider_phone || '')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setRiderName(order.rider_name || '')
    setRiderPhone(order.rider_phone || '')
  }, [order.id, order.rider_name, order.rider_phone])

  const riderPatch = () => {
    if (riderPhone.trim() && !isValidBdPhone(riderPhone)) {
      onMsg({ type: 'err', text: 'রাইডারের সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন ০১XXXXXXXXX)' })
      return null
    }
    return {
      rider_name: riderName.trim() || null,
      rider_phone: riderPhone.trim() ? normalizePhone(riderPhone) : null,
    }
  }

  const save = async (patch, okText) => {
    setBusy(true)
    let { data, error } = await supabase
      .from('shop_orders')
      .update({ ...patch, status_updated_at: new Date().toISOString() })
      .eq('id', order.id)
      .select('*')
      .single()

    // SQL চালানোর আগেও যেন পুরোনো স্ট্যাটাস বাটন না ভাঙে
    if (error && patch.status && /rider_|status_updated_at|column/i.test(error.message || '')) {
      const retry = await supabase
        .from('shop_orders')
        .update({ status: patch.status })
        .eq('id', order.id)
        .select('*')
        .single()
      data = retry.data
      error = retry.error
    }

    setBusy(false)
    if (error) {
      onMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message })
      return
    }
    onUpdated(data)
    onMsg({ type: 'ok', text: okText })
  }

  const changeStatus = (status) => {
    const rider = riderPatch()
    if (!rider) return
    save({ status, ...rider }, 'স্ট্যাটাস বদলে গেছে')
  }

  const saveRider = () => {
    const rider = riderPatch()
    if (!rider) return
    save(rider, 'রাইডারের তথ্য সেভ হয়েছে')
  }

  const notify = () => {
    if (!isValidBdPhone(order.phone)) {
      onMsg({ type: 'err', text: 'গ্রাহকের ফোন নম্বর ঠিক নেই, WhatsApp খোলা যায়নি' })
      return
    }
    const text = messageFor(order, riderName.trim(), riderPhone.trim())
    window.open(
      `https://wa.me/${waNumber(order.phone)}?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener'
    )
  }

  return (
    <div style={{ marginTop: 12 }}>
      <div className="row">
        <div className="field">
          <label>রাইডারের নাম</label>
          <input
            value={riderName}
            onChange={(e) => setRiderName(e.target.value)}
            placeholder="রাইডারের নাম"
          />
        </div>
        <div className="field">
          <label>রাইডারের ফোন</label>
          <input
            value={riderPhone}
            onChange={(e) => setRiderPhone(e.target.value)}
            placeholder="০১XXXXXXXXX"
            inputMode="tel"
          />
        </div>
      </div>

      <button
        type="button"
        className="btn btn-navy btn-block"
        disabled={busy}
        onClick={saveRider}
      >
        রাইডার সেভ করুন
      </button>

      <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
        {STATUS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn ${order.status === key ? 'btn-orange' : 'btn-ghost'}`}
            style={{ flex: '1 1 30%' }}
            disabled={busy || order.status === key}
            aria-pressed={order.status === key}
            onClick={() => changeStatus(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="btn btn-green btn-block"
        style={{ marginTop: 10 }}
        onClick={notify}
      >
        💬 গ্রাহককে WhatsApp-এ জানান
      </button>
    </div>
  )
}
