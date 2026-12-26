import TrackingShareButtons from './TrackingShareButtons.jsx'
import { useEffect, useState, memo, useRef } from 'react'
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

function AdminOrderControlsOriginal({ order, section, onUpdated, onMsg }) {
  const [riderName, setRiderName] = useState(order.rider_name || '')
  const [riderPhone, setRiderPhone] = useState(order.rider_phone || '')
  const [busy, setBusy] = useState(false)
  const saveSeqRef = useRef(0)
  const saveRunningRef = useRef(false)
  const pendingSaveRef = useRef(null)
  const confirmedRef = useRef({
    status: order.status,
    rider_name: order.rider_name || '',
    rider_phone: order.rider_phone || '',
  })
  useEffect(() => {
    if (!saveRunningRef.current && !pendingSaveRef.current) {
      confirmedRef.current = {
        status: order.status,
        rider_name: order.rider_name || '',
        rider_phone: order.rider_phone || '',
      }
    }
  }, [order.status, order.rider_name, order.rider_phone])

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

    /* DUARE optimistic status save: UI first, server in background. */
  const save = (patch, okText) => {
    const job = { seq: saveSeqRef.current + 1, patch, okText }
    saveSeqRef.current = job.seq
    pendingSaveRef.current = job
    onUpdated({ id: order.id, ...patch })
    setBusy(true)
    if (saveRunningRef.current) return
    saveRunningRef.current = true
    ;(async () => {
      while (pendingSaveRef.current) {
        const current = pendingSaveRef.current
        pendingSaveRef.current = null
        let data = null
        let error = null
        try {
          const result = await supabase
            .from('shop_orders')
            .update({ ...current.patch, status_updated_at: new Date().toISOString() })
            .eq('id', order.id)
            .select('id,status,status_updated_at,rider_name,rider_phone,track_token')
            .single()
          data = result.data
          error = result.error
          if (error && current.patch.status && /rider_|status_updated_at|track_token|column/i.test(error.message || '')) {
            const retry = await supabase
              .from('shop_orders')
              .update({ status: current.patch.status })
              .eq('id', order.id)
              .select('id,status')
              .single()
            data = retry.data
            error = retry.error
          }
        } catch (e) {
          error = e
        }
        const isLatest = current.seq === saveSeqRef.current && !pendingSaveRef.current
        if (!error) {
          confirmedRef.current = {
            status: (data && data.status) || current.patch.status || confirmedRef.current.status,
            rider_name: data && data.rider_name != null ? data.rider_name : (current.patch.rider_name != null ? current.patch.rider_name : confirmedRef.current.rider_name),
            rider_phone: data && data.rider_phone != null ? data.rider_phone : (current.patch.rider_phone != null ? current.patch.rider_phone : confirmedRef.current.rider_phone),
          }
          if (isLatest) {
            if (data) onUpdated(data)
            onMsg({ type: 'ok', text: current.okText })
          }
        } else if (isLatest) {
          const back = confirmedRef.current
          onUpdated({ id: order.id, ...back })
          setRiderName(back.rider_name || '')
          setRiderPhone(back.rider_phone || '')
          onMsg({
            type: 'err',
            text: current.patch.status
              ? 'স্ট্যাটাস সেভ হয়নি, ইন্টারনেট দেখে আবার চেষ্টা করুন'
              : 'রাইডারের তথ্য সেভ হয়নি, ইন্টারনেট দেখে আবার চেষ্টা করুন',
          })
        }
      }
      saveRunningRef.current = false
      setBusy(false)
    })()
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
    <div className={section === 'status' || section === 'rider' ? 'oc-pane' : 'oc-hide'}>
      <div className={section === 'rider' ? '' : 'oc-hide'}>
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
        onClick={saveRider}
      >
        রাইডার সেভ করুন
      </button>
      </div>

      <div className={section === 'status' ? '' : 'oc-hide'}>
      <div className="row oc-status-grid">
        {STATUS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn ${order.status === key ? 'btn-navy' : 'btn-ghost'}`}
            disabled={order.status === key}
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
      {busy && <p className="note" style={{ marginTop: 8 }}>সেভ হচ্ছে…</p>}
    </div>
  )
}

/* DUARE_TRACKING_SHARE */
export default function AdminOrderControls(props) {
  const order = props?.order || props?.item || props?.data || props
  return (
    <>
      <AdminOrderControlsOriginal {...props} />
      <div className={props.section === 'track' ? 'oc-pane' : 'oc-hide'}>
        <TrackingShareButtons order={order} />
      </div>
    </>
  )
}
