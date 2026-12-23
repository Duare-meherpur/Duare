import { useEffect, useState } from 'react'
import TrackingAnimation from './TrackingAnimation.jsx'
import { supabase } from '../lib/supabase.js'
import { cleanPhone } from '../lib/format.js'

export const TRACK_STEPS = [
  ['new', 'অর্ডার পাওয়া গেছে'],
  ['confirmed', 'কনফার্ম হয়েছে'],
  ['packing', 'প্যাকিং হচ্ছে'],
  ['out_for_delivery', 'ডেলিভারির পথে'],
  ['delivered', 'পৌঁছে গেছে'],
]

export function trackHash(orderNo, token) {
  return `#/track/${encodeURIComponent(orderNo)}/${encodeURIComponent(token)}`
}

export function parseTrackHash(hash = window.location.hash) {
  const m = String(hash || '').match(/^#\/track\/([^/]+)\/([^/]+)$/)
  if (!m) return null
  try {
    return { orderNo: decodeURIComponent(m[1]), token: decodeURIComponent(m[2]) }
  } catch {
    return null
  }
}

export default function OrderTrack({ orderNo, token, phone, onHome }) {
  const [data, setData] = useState(null)
  const [kind, setKind] = useState('loading') // loading | ok | notfound | error
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let alive = true
    let timer = null

    const load = async () => {
      if (document.hidden) return
      const { data: rows, error } = await supabase.rpc('get_order_status', {
        p_order_no: orderNo,
        p_token: token,
      })
      if (!alive) return
      if (error) {
        setKind('error')
        timer = window.setTimeout(load, 10000)
        return
      }
      const row = Array.isArray(rows) ? rows[0] : rows
      if (!row || !row.status) {
        setKind('notfound')
        return
      }
      setData(row)
      setKind('ok')
      if (row.status !== 'delivered' && row.status !== 'cancelled') {
        timer = window.setTimeout(load, 10000)
      }
    }

    const onVisible = () => {
      if (!document.hidden) {
        if (timer) window.clearTimeout(timer)
        load()
      }
    }

    document.addEventListener('visibilitychange', onVisible)
    load()
    return () => {
      alive = false
      if (timer) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [orderNo, token, retry])

  const stepIndex = data ? TRACK_STEPS.findIndex(([k]) => k === data.status) : -1

  return (
    <div className="app">
      <div className="section">
        <h2>অর্ডার ট্র্যাক করুন</h2>
        <p className="note" style={{ marginTop: 6 }}>অর্ডার #{orderNo}</p>

        {kind === 'loading' && (
          <div className="msg" style={{ marginTop: 14 }}>তথ্য আনা হচ্ছে…</div>
        )}

        {kind === 'notfound' && (
          <div className="msg err" role="alert" style={{ marginTop: 14 }}>
            অর্ডার খুঁজে পাওয়া যায়নি। লিংকটি ঠিক আছে কি না দেখুন।
          </div>
        )}

        {kind === 'error' && (
          <>
            <div className="msg err" role="alert" style={{ marginTop: 14 }}>
              তথ্য আনা যায়নি। নেট দেখে আবার চেষ্টা করুন।
            </div>
            <button
              type="button"
              className="btn btn-orange btn-block"
              style={{ marginTop: 12 }}
              onClick={() => { setKind('loading'); setRetry((n) => n + 1) }}
            >
              আবার চেষ্টা করুন
            </button>
          </>
        )}

        {kind === 'ok' && data?.status === 'cancelled' && (
          <div className="msg err" role="alert" style={{ marginTop: 14 }}>
            ❌ এই অর্ডারটি বাতিল হয়েছে।
          </div>
        )}

        {kind === 'ok' && data && data.status !== 'cancelled' && (
          <>
            <TrackingAnimation status={data.status} />
          <ol style={{ listStyle: 'none', padding: 0, margin: '18px 0 0' }}>
              {TRACK_STEPS.map(([key, label], i) => {
                const done = i < stepIndex || data.status === 'delivered'
                const current = i === stepIndex && data.status !== 'delivered'
                return (
                  <li
                    key={key}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 0',
                      borderBottom: i < TRACK_STEPS.length - 1 ? '1px solid #F1E4CC' : 'none',
                      color: '#102A4A',
                      opacity: done || current || data.status === 'delivered' ? 1 : 0.45,
                    }}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 34, height: 34, borderRadius: '50%', flex: '0 0 34px',
                        display: 'grid', placeItems: 'center', fontWeight: 900,
                        color: '#fff',
                        background: current ? '#FF7A1A' : done || data.status === 'delivered' ? '#102A4A' : '#D8D2C4',
                      }}
                    >
                      {done || data.status === 'delivered' ? '✓' : i + 1}
                    </span>
                    <span>
                      <b>{label}</b>
                      {current && <small style={{ display: 'block' }}>এখন এখানে</small>}
                    </span>
                  </li>
                )
              })}
            </ol>

            {(data.rider_name || data.rider_phone) && (
              <div style={{ marginTop: 16, padding: 14, border: '1px solid #F1E4CC', borderRadius: 16, background: '#FFF8EF' }}>
                <h3>🚴 রাইডার</h3>
                {data.rider_name && <p style={{ marginTop: 6 }}>{data.rider_name}</p>}
                {data.rider_phone && (
                  <a
                    className="btn btn-navy btn-block"
                    style={{ marginTop: 10 }}
                    href={`tel:${cleanPhone(data.rider_phone)}`}
                  >
                    📞 রাইডারকে কল করুন
                  </a>
                )}
              </div>
            )}

            {data.status_updated_at && (
              <p className="note" style={{ marginTop: 14 }}>
                শেষ হালনাগাদ: {new Date(data.status_updated_at).toLocaleString('bn-BD')}
              </p>
            )}
          </>
        )}

        <button
          type="button"
          className="btn btn-orange btn-block"
          style={{ marginTop: 18 }}
          onClick={onHome}
        >
          🏠 হোমে ফিরুন
        </button>

        {phone && (
          <a
            className="btn btn-ghost btn-block"
            style={{ marginTop: 8 }}
            href={`tel:${cleanPhone(phone)}`}
          >
            📞 দোকানে কল করুন
          </a>
        )}
      </div>
    </div>
  )
}
