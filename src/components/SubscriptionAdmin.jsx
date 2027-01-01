// অ্যাডমিন: ফোন নম্বর বা Google অ্যাকাউন্ট বেছে subscription দেওয়া।
// ডেটাবেসে supabase-subscriptions.sql চালানো থাকতে হবে।
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { isValidBdPhone, normalizePhone, toBnDigits } from '../lib/format.js'
import { FREQ, bnDate, daysBetween, endDate, todayDhaka } from '../lib/subscription.js'

const DURATIONS = [['day:7', '৭ দিন'], ['month:1', '১ মাস'], ['month:3', '৩ মাস'], ['custom', 'নিজে তারিখ দিন']]
const empty = () => ({ by: 'phone', phone: '', userId: '', label: '', plan: '', frequency: 'daily', start: todayDhaka(), duration: 'month:1', end: '' })

export default function SubscriptionAdmin() {
  const [list, setList] = useState([])
  const [google, setGoogle] = useState([])
  const [googleError, setGoogleError] = useState('')
  const [state, setState] = useState('loading') // loading | ok | setup | error
  const [form, setForm] = useState(empty)
  const [find, setFind] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('duare_subscriptions').select('*').order('end_date', { ascending: false })
    if (error) { setState(/PGRST205|42P01/.test(error.code || '') || /does not exist|schema cache/i.test(error.message || '') ? 'setup' : 'error'); return }
    setList(data || []); setState('ok')
  }, [])
  useEffect(() => {
    load()
    supabase.rpc('admin_google_customers').then(({ data, error }) => { if (error) setGoogleError(error.message); else setGoogle(data || []) })
  }, [load])

  const save = async (e) => {
    e.preventDefault(); setMsg(null)
    const fail = (text) => setMsg({ type: 'err', text })
    const person = google.find((g) => g.user_id === form.userId)
    if (form.by === 'phone' && !isValidBdPhone(form.phone)) return fail('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন')
    if (form.by === 'google' && !person) return fail('একটি Google অ্যাকাউন্ট বেছে নিন')
    if (!form.plan.trim()) return fail('Subscription-এর নাম লিখুন')
    if (!form.start) return fail('শুরুর তারিখ দিন')
    const [unit, n] = form.duration.split(':')
    const end = unit === 'custom' ? form.end : endDate(form.start, unit, Number(n))
    if (!end || end < form.start) return fail('শেষ তারিখ শুরুর তারিখের পরে দিন')

    const row = {
      plan: form.plan.trim(), frequency: form.frequency, start_date: form.start, end_date: end,
      phone_key: form.by === 'phone' ? normalizePhone(form.phone).slice(-10) : null,
      user_id: form.by === 'google' ? person.user_id : null,
      customer_label: form.by === 'google' ? [person.name, person.email].filter(Boolean).join(' · ') : form.label.trim(),
    }
    setBusy(true)
    const { error } = await supabase.from('duare_subscriptions').insert(row)
    setBusy(false)
    if (error) return fail('সেভ হয়নি: ' + error.message)
    setForm(empty()); setFind('')
    setMsg({ type: 'ok', text: form.by === 'phone' ? '⭐ চালু হয়েছে। নিচের তালিকা থেকে PIN কাস্টমারকে পাঠান।' : '⭐ Subscription চালু হয়েছে' })
    load()
  }

  const remove = async (s) => {
    if (!window.confirm(`"${s.plan}" subscription বাতিল করে মুছবেন?`)) return
    const { error } = await supabase.from('duare_subscriptions').delete().eq('id', s.id)
    if (error) setMsg({ type: 'err', text: 'মোছা যায়নি: ' + error.message })
    else load()
  }

  const newPin = async (s) => {
    if (!window.confirm(`0${s.phone_key} এর নতুন PIN তৈরি করবেন? পুরোনো PIN আর চলবে না।`)) return
    const { error } = await supabase.rpc('duare_reset_sub_pin', { p_phone_key: s.phone_key })
    if (error) setMsg({ type: 'err', text: 'PIN বদলানো যায়নি: ' + error.message })
    else load()
  }
  const pinLink = (s) => `https://wa.me/880${s.phone_key}?text=${encodeURIComponent(`DUARE: আপনার "${s.plan}" subscription চালু আছে।\nদেখতে সাইটে "আমার subscription" খুলে আপনার নম্বর ও এই গোপন PIN দিন: ${s.pin}\nPIN কাউকে বলবেন না।\nhttps://duare-meherpur.github.io/Duare/`)}`

  if (state === 'loading') return <p className="note">লোড হচ্ছে…</p>
  if (state === 'setup') return <div className="msg err">একবারের কাজ বাকি: Supabase → SQL Editor-এ <b>supabase-subscriptions.sql</b> ফাইলটা চালান। তারপর <button type="button" className="btn btn-ghost" onClick={load}>আবার দেখুন</button></div>
  if (state === 'error') return <div className="msg err">তালিকা আনা যায়নি। <button type="button" className="btn btn-ghost" onClick={load}>আবার চেষ্টা</button></div>

  const q = find.trim().toLowerCase()
  const matches = google.filter((g) => g.user_id === form.userId || !q || [g.name, g.email, g.saved_phone].join(' ').toLowerCase().includes(q))
  const today = todayDhaka()

  return (
    <>
      <form className="admin-card" onSubmit={save}>
        <h3>নতুন subscription দিন</h3>
        <div className="row" style={{ marginTop: 8 }}>
          {[['phone', '📱 ফোন নম্বর'], ['google', 'G Google অ্যাকাউন্ট']].map(([k, label]) => (
            <button type="button" key={k} className={`btn ${form.by === k ? 'btn-navy' : 'btn-ghost'}`} style={{ flex: 1 }} aria-pressed={form.by === k} onClick={() => set({ by: k })}>{label}</button>
          ))}
        </div>
        {form.by === 'phone' ? (
          <>
            <div className="field"><label>ফোন নম্বর</label><input value={form.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" placeholder="০১XXXXXXXXX" /></div>
            <div className="field"><label>কাস্টমারের নাম (ঐচ্ছিক)</label><input value={form.label} onChange={(e) => set({ label: e.target.value })} /></div>
          </>
        ) : (
          <>
            {googleError && <div className="msg err">Google কাস্টমারের তালিকা আনা যায়নি: {googleError}</div>}
            <div className="field"><label>খুঁজুন (নাম, ইমেইল বা ফোন)</label><input value={find} onChange={(e) => setFind(e.target.value)} /></div>
            <div className="field"><label>অ্যাকাউন্ট ({toBnDigits(matches.length)})</label>
              <select value={form.userId} onChange={(e) => set({ userId: e.target.value })}>
                <option value="">— বেছে নিন —</option>
                {matches.map((g) => <option key={g.user_id} value={g.user_id}>{[g.name, g.email].filter(Boolean).join(' · ')}</option>)}
              </select>
            </div>
          </>
        )}
        <div className="field"><label>Subscription-এর নাম</label><input value={form.plan} onChange={(e) => set({ plan: e.target.value })} placeholder="কী নিয়েছেন লিখুন" /></div>
        <div className="field"><label>কত ঘন ঘন</label><select value={form.frequency} onChange={(e) => set({ frequency: e.target.value })}>{Object.entries(FREQ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="field"><label>শুরুর তারিখ</label><input type="date" value={form.start} onChange={(e) => set({ start: e.target.value })} /></div>
        <div className="field"><label>মেয়াদ</label><select value={form.duration} onChange={(e) => set({ duration: e.target.value })}>{DURATIONS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {form.duration === 'custom' && <div className="field"><label>শেষ তারিখ</label><input type="date" value={form.end} min={form.start} onChange={(e) => set({ end: e.target.value })} /></div>}
        {msg && <div className={`msg ${msg.type}`} style={{ marginTop: 10 }}>{msg.text}</div>}
        <button className="btn btn-navy btn-block" style={{ marginTop: 12 }} disabled={busy}>{busy ? 'সেভ হচ্ছে…' : '⭐ চালু করুন'}</button>
      </form>

      <div className="admin-card">
        <h3>সব subscription ({toBnDigits(list.length)})</h3>
        {list.length === 0 && <p className="note">এখনো কাউকে দেওয়া হয়নি।</p>}
        {list.map((s) => {
          const over = s.end_date < today
          const left = daysBetween(today, s.end_date) + 1
          return (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #eee' }}>
              <span style={{ overflowWrap: 'anywhere' }}>
                <b>{s.plan}</b> · {FREQ[s.frequency]}<br />
                <small>{s.phone_key ? '0' + s.phone_key : 'Google'}{s.customer_label ? ' · ' + s.customer_label : ''}</small><br />
                <small className="note">{bnDate(s.start_date)} – {bnDate(s.end_date)} · {over ? 'মেয়াদ শেষ' : s.start_date > today ? 'এখনো শুরু হয়নি' : `আর ${toBnDigits(left)} দিন`}</small>
                {s.phone_key && s.pin && <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 6 }}>
                  <b style={{ letterSpacing: 2 }}>PIN: {s.pin}</b>
                  <a className="btn btn-green" href={pinLink(s)} target="_blank" rel="noreferrer">WhatsApp-এ পাঠান</a>
                  <button type="button" className="btn btn-ghost" onClick={() => newPin(s)}>নতুন PIN</button>
                </span>}
              </span>
              <button type="button" className="btn btn-ghost" onClick={() => remove(s)}>মুছুন</button>
            </div>
          )
        })}
      </div>
    </>
  )
}
