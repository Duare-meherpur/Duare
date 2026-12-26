import { useState } from 'react'
import { supabase } from '../lib/supabase.js'

const STATUS_TEXT = {
  new: 'অর্ডারটি পেয়েছি',
  confirmed: 'কনফার্ম হয়েছে',
  packing: 'প্যাকিং হচ্ছে',
  out_for_delivery: 'ডেলিভারির পথে আছে',
  delivered: 'পৌঁছে গেছে',
  cancelled: 'বাতিল হয়েছে',
}

function pickPhone(source) {
  if (!source) return ''
  const fields = [
    'customer_phone',
    'phone',
    'mobile',
    'customer_mobile',
    'contact_phone',
    'phone_number',
    'customer_phone_number',
  ]
  for (const field of fields) {
    if (source[field]) return source[field]
  }
  if (source.customer?.phone) return source.customer.phone
  if (source.customer_info?.phone) return source.customer_info.phone
  return ''
}

function normalizeBdPhone(value) {
  let digits = String(value || '').replace(/\D/g, '')
  if (digits.startsWith('00880')) digits = digits.slice(2)
  let phone = ''
  if (digits.startsWith('880') && digits.length === 13) phone = digits
  else if (digits.startsWith('01') && digits.length === 11) phone = '88' + digits
  else if (digits.startsWith('1') && digits.length === 10) phone = '880' + digits
  return /^8801[3-9]\d{8}$/.test(phone) ? phone : ''
}

export default function TrackingShareButtons({ order }) {
  const [sending, setSending] = useState('')
  const [error, setError] = useState('')

  async function sendTracking(type) {
    if (sending) return
    setSending(type)
    setError('')
    try {
      let row = order || {}
      let token = row.track_token
      let phone = pickPhone(row)

      if ((!token || !phone || !row.order_no) && row.id) {
        const { data, error: fetchError } = await supabase
          .from('shop_orders')
          .select('id,order_no,track_token,phone,status')
          .eq('id', row.id)
          .single()
        if (fetchError) throw fetchError
        row = { ...row, ...data }
        token = row.track_token
        phone = pickPhone(row)
      }

      if (!token || !row.order_no) {
        throw new Error('tracking link তৈরি হয়নি। অর্ডারটা আবার খুলে চেষ্টা করো।')
      }

      const phone880 = normalizeBdPhone(phone)
      if (!phone880) {
        throw new Error('customer এর ঠিকমতো মোবাইল নম্বর পাওয়া যাচ্ছে না।')
      }

      const base = import.meta.env.BASE_URL || '/'
      const link = `${window.location.origin}${base.endsWith('/') ? base : base + '/'}#/track/${encodeURIComponent(row.order_no)}/${encodeURIComponent(token)}`
      const statusText = STATUS_TEXT[row.status] || 'status আপডেট হচ্ছে'
      const orderId = row.order_no ? String(row.order_no) : ''
      const message = [
        'আসসালামু আলাইকুম, DUARE থেকে বলছি।',
        orderId ? `অর্ডার নং: #${orderId}` : '',
        `আপনার অর্ডারটি এখন: ${statusText}।`,
        `লাইভ status দেখুন: ${link}`,
      ]
        .filter(Boolean)
        .join('\n')

      if (type === 'whatsapp') {
        window.location.href = `https://wa.me/${phone880}?text=${encodeURIComponent(message)}`
      } else {
        window.location.href = `sms:+${phone880}?&body=${encodeURIComponent(message)}`
      }
      setTimeout(() => setSending(''), 1500)
    } catch (e) {
      setError(e?.message || 'link পাঠানো যাচ্ছে না। আবার চেষ্টা করো।')
      setSending('')
    }
  }

  const buttonBase = {
    border: 'none',
    borderRadius: 12,
    padding: '12px 10px',
    color: '#fff',
    fontFamily: 'inherit',
    fontSize: 14,
    fontWeight: 800,
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
  }

  return (
    <div
      style={{
        marginTop: 12,
        paddingTop: 12,
        borderTop: '1px solid #EEF2F7',
        fontFamily: 'inherit',
      }}
    >
      <div style={{ fontSize: 13, fontWeight: 800, color: '#5B6B7F', marginBottom: 8 }}>
        Customer কে tracking পাঠান
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button
          type="button"
          disabled={Boolean(sending)}
          onClick={() => sendTracking('whatsapp')}
          style={{ ...buttonBase, background: '#128C4B', opacity: sending && sending !== 'whatsapp' ? 0.55 : 1 }}
        >
          {sending === 'whatsapp' ? 'অপেক্ষা করুন...' : 'WhatsApp এ পাঠান'}
        </button>
        <button
          type="button"
          disabled={Boolean(sending)}
          onClick={() => sendTracking('sms')}
          style={{ ...buttonBase, background: '#102A4A', opacity: sending && sending !== 'sms' ? 0.55 : 1 }}
        >
          {sending === 'sms' ? 'অপেক্ষা করুন...' : 'SMS করুন'}
        </button>
      </div>
      {error ? (
        <div style={{ color: '#B42318', fontSize: 13, lineHeight: 1.5, marginTop: 8 }}>{error}</div>
      ) : null}
    </div>
  )
}

