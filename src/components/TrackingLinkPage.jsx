import { useEffect, useRef, useState } from 'react'
import TrackingAnimation from './TrackingAnimation.jsx'
import { supabase } from '../lib/supabase.js'

const STEPS = [
  { key: 'new', label: 'অর্ডার পেয়েছি', desc: 'আমরা আপনার অর্ডারটি পেয়েছি' },
  { key: 'confirmed', label: 'কনফার্ম হয়েছে', desc: 'অর্ডারটি কনফার্ম করা হয়েছে' },
  { key: 'packing', label: 'প্যাকিং হচ্ছে', desc: 'পণ্য গুছিয়ে প্যাক করা হচ্ছে' },
  { key: 'out_for_delivery', label: 'ডেলিভারির পথে', desc: 'ডেলিভারি ম্যান রওনা দিয়েছেন' },
  { key: 'delivered', label: 'পৌঁছে গেছে', desc: 'অর্ডারটি পৌঁছে গেছে' },
]

function toBn(value) {
  return String(value).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return date.toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return date.toLocaleString()
  }
}

function pickTotal(order) {
  if (!order) return null
  const fields = ['total_amount', 'grand_total', 'cod_amount', 'total', 'amount']
  for (const field of fields) {
    const value = Number(order[field])
    if (Number.isFinite(value) && value > 0) return value
  }
  return null
}

function riderTel(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('880')) return '+' + digits
  if (digits.startsWith('0')) return '+88' + digits
  return '+' + digits
}

function Shell({ children }) {
  const base = import.meta.env.BASE_URL || '/'
  return (
    <main
      style={{
        minHeight: '100dvh',
        background: '#FFF8EF',
        color: '#102A4A',
        fontFamily: 'inherit',
        padding: '22px 16px 34px',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: 520, margin: '0 auto' }}>
        <header style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: 1 }}>DUARE</div>
          <div style={{ fontSize: 15, color: '#5B6B7F', marginTop: 2 }}>অর্ডার tracking</div>
        </header>
        {children}
        <a
          href={base}
          style={{
            display: 'block',
            textAlign: 'center',
            marginTop: 16,
            padding: '13px 16px',
            borderRadius: 14,
            background: '#102A4A',
            color: '#fff',
            fontWeight: 800,
            textDecoration: 'none',
          }}
        >
          DUARE হোমে যান
        </a>
      </div>
    </main>
  )
}

const cardStyle = {
  background: '#fff',
  border: '1px solid #F0E4D3',
  borderRadius: 20,
  padding: 20,
  boxShadow: '0 10px 30px rgba(16,42,74,0.07)',
}

export default function TrackingLinkPage({ token }) {
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const timerRef = useRef(null)
  const orderRef = useRef(null)

  async function load(first = false) {
    if (first) setLoading(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('get_order_tracking', {
        p_token: token,
      })
      if (rpcError) throw rpcError
      if (!data) throw new Error('not-found')
      orderRef.current = data
      setOrder(data)
      setError('')
      if (['delivered', 'cancelled'].includes(data.status) && timerRef.current) {
        clearInterval(timerRef.current)
      }
    } catch {
      if (first || !orderRef.current) {
        setError('এই tracking link দিয়ে অর্ডারটি খুঁজে পাওয়া যাচ্ছে না। link টা ঠিক আছে কিনা দেখুন।')
      }
    } finally {
      if (first) setLoading(false)
    }
  }

  useEffect(() => {
    load(true)
    timerRef.current = setInterval(() => load(false), 10000)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (loading) {
    return (
      <Shell>
        <section style={{ ...cardStyle, textAlign: 'center', padding: '34px 20px' }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>status দেখা হচ্ছে...</div>
          <div style={{ color: '#5B6B7F', marginTop: 6 }}>একটু অপেক্ষা করুন</div>
        </section>
      </Shell>
    )
  }

  if (error || !order) {
    return (
      <Shell>
        <section style={{ ...cardStyle, textAlign: 'center' }}>
          <div style={{ fontSize: 19, fontWeight: 900 }}>অর্ডার পাওয়া যায়নি</div>
          <p style={{ color: '#5B6B7F', lineHeight: 1.6 }}>{error}</p>
          <button
            type="button"
            onClick={() => load(true)}
            style={{
              border: '1px solid #102A4A',
              background: '#fff',
              color: '#102A4A',
              borderRadius: 12,
              padding: '11px 18px',
              fontWeight: 800,
              fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            আবার চেষ্টা করুন
          </button>
        </section>
      </Shell>
    )
  }

  const cancelled = order.status === 'cancelled'
  const currentIndex = STEPS.findIndex((step) => step.key === order.status)
  const total = pickTotal(order)
  const orderId = order.order_no ? String(order.order_no) : (order.id && String(order.id).length <= 10 ? String(order.id) : '')
  const updatedAt = formatTime(order.status_updated_at || order.created_at)
  const showRider =
    order.status === 'out_for_delivery' && (order.rider_name || order.rider_phone)

  return (
    <Shell>
      <section style={cardStyle}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div>
            <div style={{ fontSize: 20, fontWeight: 900 }}>
              {cancelled
                ? 'অর্ডারটি বাতিল হয়েছে'
                : currentIndex >= 0
                  ? STEPS[currentIndex].label
                  : 'status আপডেট হচ্ছে'}
            </div>
            {orderId ? (
              <div style={{ color: '#5B6B7F', marginTop: 4 }}>অর্ডার নং: #{toBn(orderId)}</div>
            ) : null}
            {updatedAt ? (
              <div style={{ color: '#5B6B7F', marginTop: 2, fontSize: 14 }}>
                সর্বশেষ আপডেট: {updatedAt}
              </div>
            ) : null}
          </div>
          {!cancelled && order.status !== 'delivered' ? (
            <div
              style={{
                flexShrink: 0,
                background: '#EAF7EF',
                color: '#128C4B',
                borderRadius: 999,
                padding: '6px 10px',
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              ● লাইভ
            </div>
          ) : null}
        </div>

        {cancelled ? (
          <div
            style={{
              background: '#FFF1F1',
              color: '#9B2226',
              borderRadius: 14,
              padding: 14,
              lineHeight: 1.6,
              fontWeight: 700,
            }}
          >
            এই অর্ডারটি বাতিল করা হয়েছে। দরকার হলে DUARE এ কল বা WhatsApp করুন।
          </div>
        ) : (
          <div>
            <TrackingAnimation status={order.status} />
          {STEPS.map((step, index) => {
              const done = currentIndex > index || order.status === 'delivered'
              const current = currentIndex === index && order.status !== 'delivered'
              const active = done || current || (order.status === 'delivered' && index === STEPS.length - 1)
              return (
                <div key={step.key} style={{ display: 'flex', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      width: 30,
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        boxSizing: 'border-box',
                        fontSize: 14,
                        fontWeight: 900,
                        color: active ? '#fff' : '#8A97A8',
                        background: done || order.status === 'delivered' ? '#102A4A' : current ? '#F97316' : '#EEF2F7',
                        border: current ? '4px solid #FFE3CC' : 'none',
                      }}
                    >
                      {done || order.status === 'delivered' ? '✓' : toBn(index + 1)}
                    </div>
                    {index < STEPS.length - 1 ? (
                      <div
                        style={{
                          width: 3,
                          minHeight: 34,
                          flex: 1,
                          borderRadius: 999,
                          background: currentIndex > index ? '#102A4A' : '#E5E7EB',
                          margin: '4px 0',
                        }}
                      />
                    ) : null}
                  </div>
                  <div style={{ paddingBottom: index < STEPS.length - 1 ? 18 : 2, paddingTop: 3 }}>
                    <div
                      style={{
                        fontWeight: active ? 900 : 700,
                        color: active ? '#102A4A' : '#8A97A8',
                        fontSize: 16,
                      }}
                    >
                      {step.label}
                    </div>
                    <div style={{ color: '#5B6B7F', fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>
                      {step.desc}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showRider ? (
          <div
            style={{
              marginTop: 18,
              background: '#FFF8EF',
              border: '1px solid #F0E4D3',
              borderRadius: 14,
              padding: 14,
            }}
          >
            <div style={{ fontWeight: 900 }}>ডেলিভারি ম্যান</div>
            {order.rider_name ? <div style={{ marginTop: 4 }}>{order.rider_name}</div> : null}
            {order.rider_phone ? (
              <a
                href={`tel:${riderTel(order.rider_phone)}`}
                style={{
                  display: 'inline-block',
                  marginTop: 10,
                  background: '#102A4A',
                  color: '#fff',
                  textDecoration: 'none',
                  fontWeight: 800,
                  borderRadius: 10,
                  padding: '9px 14px',
                }}
              >
                কল করুন: {toBn(order.rider_phone)}
              </a>
            ) : null}
          </div>
        ) : null}

        {total ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid #EEF2F7',
              fontWeight: 900,
            }}
          >
            <span>ডেলিভারিতে পরিশোধ</span>
            <span>৳{toBn(total.toLocaleString('en-US'))}</span>
          </div>
        ) : null}

        {!cancelled && order.status !== 'delivered' ? (
          <div style={{ color: '#5B6B7F', fontSize: 13, textAlign: 'center', marginTop: 16 }}>
            status বদলালে এই page এ নিজে নিজেই আপডেট হবে
          </div>
        ) : null}
      </section>
    </Shell>
  )
}

