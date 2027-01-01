// অ্যাডমিন: ফোন নম্বর ব্লক ও ফেক অর্ডারের রেকর্ড।
// ডেটাবেসে supabase-block-numbers.sql চালানো থাকতে হবে।
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { cleanPhone, isValidBdPhone, normalizePhone, toBnDigits } from '../lib/format.js'

const keyOf = (phone) => cleanPhone(phone).replace(/\D/g, '').slice(-10)
const showPhone = (key) => '0' + key
const date = (d) => new Date(d).toLocaleDateString('bn-BD')

export function useBlockList(enabled, onMsg) {
  const [blocked, setBlocked] = useState([])
  const [fakes, setFakes] = useState([])
  const [state, setState] = useState('loading') // loading | ok | setup | error

  const load = useCallback(async () => {
    const [b, f] = await Promise.all([
      supabase.from('duare_blocked_phones').select('*').order('created_at', { ascending: false }),
      supabase.from('duare_fake_orders').select('*').order('created_at', { ascending: false }),
    ])
    const error = b.error || f.error
    if (error) { setState(/PGRST205|42P01/.test(error.code || '') || /does not exist|schema cache/i.test(error.message || '') ? 'setup' : 'error'); return }
    setBlocked(b.data || []); setFakes(f.data || []); setState('ok')
  }, [])
  useEffect(() => { if (enabled) load() }, [enabled, load])

  const run = async (query, okText) => {
    const { error } = await query
    if (error) { onMsg({ type: 'err', text: 'সেভ হয়নি: ' + error.message }); return false }
    await load()
    onMsg({ type: 'ok', text: okText })
    return true
  }

  return {
    state, blocked, fakes, reload: load,
    isBlocked: (phone) => blocked.some((b) => b.phone_key === keyOf(phone)),
    isMarked: (order) => fakes.some((f) => f.order_ref === String(order.id)),
    fakeCount: (phone) => fakes.filter((f) => f.phone_key === keyOf(phone)).length,
    block: (phone, note = '') => {
      if (!isValidBdPhone(phone)) { onMsg({ type: 'err', text: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (০১XXXXXXXXX)' }); return Promise.resolve(false) }
      return run(supabase.from('duare_blocked_phones').upsert({ phone_key: keyOf(normalizePhone(phone)), note: note.trim() }), '⛔ নম্বর ব্লক হয়েছে')
    },
    unblock: (key) => run(supabase.from('duare_blocked_phones').delete().eq('phone_key', key), 'ব্লক তুলে নেওয়া হয়েছে'),
    markFake: (o) => run(supabase.from('duare_fake_orders').upsert({ order_ref: String(o.id), order_no: String(o.order_no || ''), phone_key: keyOf(o.phone), name: o.name, address: o.address }), 'ফেক অর্ডার হিসেবে রাখা হয়েছে'),
    unmarkFake: (ref) => run(supabase.from('duare_fake_orders').delete().eq('order_ref', ref), 'ফেক রেকর্ড মুছে ফেলা হয়েছে'),
  }
}

const badge = { display: 'inline-block', borderRadius: 999, padding: '2px 10px', fontSize: 13, fontWeight: 700, background: '#FDE8E8', color: '#9B1C1C', marginRight: 6 }

// অর্ডার কার্ডের সতর্কতা ও দুটো বোতাম
export function OrderBlockControls({ order, store, onCancelOrder }) {
  const [busy, setBusy] = useState(false)
  if (store.state !== 'ok' || !order.phone) return null
  const blocked = store.isBlocked(order.phone)
  const marked = store.isMarked(order)
  const count = store.fakeCount(order.phone)
  const key = keyOf(order.phone)
  const act = async (fn) => { setBusy(true); try { await fn() } finally { setBusy(false) } }

  const toggleFake = () => act(async () => {
    if (marked) { if (window.confirm('এই অর্ডারের ফেক চিহ্ন তুলে দেবেন?')) await store.unmarkFake(String(order.id)); return }
    const open = !['delivered', 'cancelled'].includes(order.status)
    if (!window.confirm(`অর্ডার #${order.order_no} ফেক হিসেবে রাখবেন?${open ? '\nঅর্ডারটি "বাতিল"ও হয়ে যাবে।' : ''}`)) return
    if (await store.markFake(order) && open) await onCancelOrder(order)
  })
  const toggleBlock = () => act(async () => {
    if (blocked) { if (window.confirm(`${order.phone} এর ব্লক তুলবেন?`)) await store.unblock(key) }
    else if (window.confirm(`${order.phone} ব্লক করবেন?\nএই নম্বর দিয়ে আর অর্ডার করা যাবে না।`)) await store.block(order.phone, `অর্ডার #${order.order_no}`)
  })

  return (
    <div style={{ margin: '8px 0' }}>
      {blocked && <span style={badge}>⛔ ব্লক করা নম্বর</span>}
      {count > 0 && <span style={badge}>⚠️ এই নম্বরে {toBnDigits(count)}টি ফেক অর্ডার</span>}
      <div className="row" style={{ marginTop: 6 }}>
        <button type="button" className="btn btn-ghost" style={{ flex: 1 }} disabled={busy} onClick={toggleFake}>{marked ? '↩ ফেক চিহ্ন তুলুন' : '🚩 ফেক অর্ডার'}</button>
        <button type="button" className="btn btn-ghost" style={{ flex: 1, color: blocked ? undefined : '#9B1C1C' }} disabled={busy} onClick={toggleBlock}>{blocked ? '✅ ব্লক তুলুন' : '⛔ নম্বর ব্লক'}</button>
      </div>
    </div>
  )
}

export default function BlockPanel({ store }) {
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  if (store.state === 'loading') return <p className="note">লোড হচ্ছে…</p>
  if (store.state === 'setup') return <div className="msg err">একবারের কাজ বাকি: Supabase → SQL Editor-এ <b>supabase-block-numbers.sql</b> ফাইলটা চালান। তারপর <button type="button" className="btn btn-ghost" onClick={store.reload}>আবার দেখুন</button></div>
  if (store.state === 'error') return <div className="msg err">তালিকা আনা যায়নি। <button type="button" className="btn btn-ghost" onClick={store.reload}>আবার চেষ্টা</button></div>

  const add = async (e) => {
    e.preventDefault(); setBusy(true)
    try { if (await store.block(phone, note)) { setPhone(''); setNote('') } } finally { setBusy(false) }
  }
  const byPhone = new Map()
  store.fakes.forEach((f) => byPhone.set(f.phone_key, [...(byPhone.get(f.phone_key) || []), f]))

  return (
    <>
      <form className="admin-card" onSubmit={add}>
        <h3>নম্বর ব্লক করুন</h3>
        <div className="field"><label>ফোন নম্বর</label><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="০১XXXXXXXXX" /></div>
        <div className="field"><label>কারণ (ঐচ্ছিক)</label><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: ফেক অর্ডার দিয়েছে" /></div>
        <button className="btn btn-navy btn-block" style={{ marginTop: 10 }} disabled={busy}>⛔ ব্লক করুন</button>
      </form>

      <div className="admin-card">
        <h3>ব্লক করা নম্বর ({toBnDigits(store.blocked.length)})</h3>
        {store.blocked.length === 0 && <p className="note">কোনো নম্বর ব্লক করা নেই।</p>}
        {store.blocked.map((b) => (
          <div key={b.phone_key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #eee' }}>
            <span><b>{showPhone(b.phone_key)}</b><br /><small className="note">{date(b.created_at)}{b.note ? ' · ' + b.note : ''}</small></span>
            <button type="button" className="btn btn-ghost" onClick={() => { if (window.confirm(`${showPhone(b.phone_key)} এর ব্লক তুলবেন?`)) store.unblock(b.phone_key) }}>ব্লক তুলুন</button>
          </div>
        ))}
      </div>

      <div className="admin-card">
        <h3>ফেক অর্ডারের রেকর্ড ({toBnDigits(store.fakes.length)})</h3>
        {store.fakes.length === 0 && <p className="note">অর্ডার কার্ডের "🚩 ফেক অর্ডার" চাপলে এখানে জমা হবে।</p>}
        {[...byPhone].map(([key, list]) => (
          <div key={key} style={{ padding: '10px 0', borderBottom: '1px solid #eee' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
              <b>{showPhone(key)} · {toBnDigits(list.length)} বার</b>
              {store.isBlocked(key.padStart(11, '0')) ? <span style={badge}>⛔ ব্লক করা</span> : <button type="button" className="btn btn-ghost" onClick={() => { if (window.confirm(`${showPhone(key)} ব্লক করবেন?`)) store.block(showPhone(key), 'ফেক অর্ডার') }}>⛔ ব্লক</button>}
            </div>
            {list.map((f) => (
              <div key={f.order_ref} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 6 }}>
                <small className="note">#{f.order_no} · {date(f.created_at)} · {f.name} · {f.address}</small>
                <button type="button" aria-label="রেকর্ড মুছুন" style={{ border: 0, background: 'transparent' }} onClick={() => { if (window.confirm('এই ফেক রেকর্ড মুছবেন?')) store.unmarkFake(f.order_ref) }}>🗑️</button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
