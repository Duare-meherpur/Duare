import { useState } from 'react'

// Google দিয়ে লগইন করা কাস্টমার: অ্যাকাউন্ট, তার অর্ডার, আর যে নম্বরে অর্ডার দিয়েছে সেগুলো একসাথে
export default function GoogleCustomers({ accounts, error, phoneRows, search, S, h }) {
  const [open, setOpen] = useState(null)
  const { bn, money, dateLabel, timeLabel, labelOf, STATUS, displayItems, normalizePhone } = h

  if (error) return <div style={S.card}>Google কাস্টমারের তালিকা আনা যায়নি: {error}<div style={S.small}>Supabase SQL Editor-এ <b>supabase-google-customers.sql</b> একবার চালানো আছে কিনা দেখুন।</div></div>
  if (!accounts) return <p style={S.small}>আনা হচ্ছে…</p>

  const allOrders = phoneRows.flatMap((c) => c.list)
  const q = search.trim().toLowerCase()
  const digits = search.replace(/[^0-9]/g, '')
  const rows = accounts.map((a) => {
    const refs = new Set(a.order_refs || [])
    const mine = allOrders.filter((o) => refs.has(String(o.public_uuid)) || refs.has(String(o.order_no)))
      .sort((x, y) => new Date(y.created_at) - new Date(x.created_at))
    const phones = [...new Set([...mine.map((o) => o.phone_norm || normalizePhone(o.phone)), a.saved_phone ? normalizePhone(a.saved_phone) : ''].filter(Boolean))]
    return { ...a, mine, phones }
  }).filter((a) => !q || (a.name || '').toLowerCase().includes(q) || (a.email || '').toLowerCase().includes(q) || (digits && a.phones.some((p) => p.includes(digits))))

  if (!rows.length) return <p style={S.small}>এখনো কেউ Google দিয়ে লগইন করেননি।</p>

  return <div data-keep-email>{rows.map((a) => (
    <div key={a.user_id} className="rp-card" style={{ ...S.card, marginBottom: 10 }}>
      <div onClick={() => setOpen(open === a.user_id ? null : a.user_id)} style={{ cursor: 'pointer' }}>
        <b>{a.name || 'নাম নেই'}</b>
        <div style={S.small}>{a.email}</div>
        <div style={{ marginTop: 6 }}>নম্বর: <b>{a.phones.length ? a.phones.map((p) => bn(p)).join(', ') : 'এখনো অর্ডার দেননি'}</b></div>
        <div>লগইন করে অর্ডার <b>{bn(a.mine.length)}</b>টা · <b>{money(a.mine.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total_amount || 0), 0))}</b></div>
        <div style={S.small}>যোগ দিয়েছেন {dateLabel(a.created_at)} · শেষ লগইন {a.last_sign_in_at ? dateLabel(a.last_sign_in_at) : '—'}</div>
      </div>
      {open === a.user_id && (
        <div style={{ borderTop: '1px solid #eee', marginTop: 10, paddingTop: 8 }}>
          {a.phones.map((p) => {
            const row = phoneRows.find((c) => c.phone === p)
            if (!row) return null
            return (
              <div key={p} style={{ marginBottom: 12 }}>
                <b>{bn(p)}</b> · {row.name} · সব মিলিয়ে অর্ডার {bn(row.total)} · {money(row.spent)}
                <div style={S.small}>{row.address}</div>
                {row.list.map((o) => (
                  <div key={o.public_uuid || o.id} style={{ marginTop: 6 }}>
                    <b>{labelOf(o)}</b> · {dateLabel(o.created_at)} {timeLabel(o.created_at)} · {STATUS[o.status] || o.status} · {money(o.total_amount)}
                    {a.mine.includes(o) ? <> <span style={S.badge('#E3F0FF')}>Google লগইনে</span></> : <> <span style={S.badge('#eee')}>লগইন ছাড়া/অন্য</span></>}
                    <div style={S.small}>{displayItems(o).map((i) => `${i.name} ×${bn(i.qty)}`).join(', ')}</div>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  ))}</div>
}
