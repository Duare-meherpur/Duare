// কাস্টমার: কোন subscription আছে আর কতদিন মেয়াদ বাকি
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { customerClient } from '../lib/customerAuth.js'
import { isValidBdPhone, normalizePhone, toBnDigits } from '../lib/format.js'
import { FREQ, bnDate } from '../lib/subscription.js'

export function useSubscriptions(phone, userId) {
  const [list, setList] = useState([])
  const [state, setState] = useState('idle') // idle | loading | ok | error
  const valid = isValidBdPhone(phone || '')
  const key = valid ? normalizePhone(phone) : ''

  const load = useCallback(async () => {
    if (!key && !userId) { setList([]); setState('idle'); return }
    setState('loading')
    try {
      const client = userId ? customerClient : supabase
      const { data, error } = await client.rpc('my_subscriptions', { p_phone: key || null })
      if (error) throw error
      setList(data || []); setState('ok')
    } catch { setList([]); setState('error') }
  }, [key, userId])
  useEffect(() => { load() }, [load])

  return { list, state, reload: load }
}

const running = (s) => s.days_left > 0 && s.days_to_start === 0

export function SubscriptionButton({ subs, onOpen }) {
  const active = subs.list.find(running)
  return (
    <button type="button" className="btn btn-block" style={{ background: '#102A4A', color: '#fff', minHeight: 52 }} onClick={() => { onOpen(); subs.reload() }}>
      ⭐ {active ? `${active.plan} · আর ${toBnDigits(active.days_left)} দিন` : 'আমার subscription'}
    </button>
  )
}

export function SubscriptionSheet({ subs, phone, onPhone, onClose }) {
  const [input, setInput] = useState(phone || '')
  const [err, setErr] = useState('')
  const show = (e) => {
    e.preventDefault()
    if (!isValidBdPhone(input)) { setErr('সঠিক মোবাইল নম্বর দিন (০১XXXXXXXXX)'); return }
    setErr('')
    if (normalizePhone(input) === normalizePhone(phone || '')) subs.reload()
    else onPhone(input)
  }
  return (
    <div className="overlay" onClick={onClose}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head"><h2>⭐ আমার subscription</h2><button className="close-btn" onClick={onClose} aria-label="বন্ধ করুন">✕</button></div>

      {subs.list.map((s) => {
        const over = s.days_left <= 0
        const waiting = s.days_to_start > 0
        return (
          <div key={s.id} style={{ border: '1px solid #E8DDC8', borderRadius: 14, padding: 14, marginTop: 12, opacity: over ? 0.65 : 1 }}>
            <b style={{ fontSize: 17, color: '#102A4A' }}>{s.plan}</b>
            <div className="note">{FREQ[s.frequency] || s.frequency}</div>
            <div style={{ fontSize: 22, fontWeight: 700, margin: '6px 0', color: over ? '#9B1C1C' : '#C2560C' }}>
              {over ? 'মেয়াদ শেষ' : waiting ? `${toBnDigits(s.days_to_start)} দিন পর শুরু` : s.days_left === 1 ? 'আজ শেষ দিন' : `আর ${toBnDigits(s.days_left)} দিন বাকি`}
            </div>
            <div className="note">{bnDate(s.start_date)} থেকে {bnDate(s.end_date)}</div>
          </div>
        )
      })}
      {subs.state === 'loading' && <p className="note" style={{ marginTop: 12 }}>দেখা হচ্ছে…</p>}
      {subs.state === 'error' && <div className="msg err" style={{ marginTop: 12 }}>এখন দেখা যাচ্ছে না। <button type="button" className="btn btn-ghost" onClick={subs.reload}>আবার চেষ্টা</button></div>}
      {subs.state === 'ok' && subs.list.length === 0 && <p className="note" style={{ marginTop: 12 }}>এই নম্বর বা অ্যাকাউন্টে কোনো subscription নেই।</p>}

      <form onSubmit={show}>
        <div className="field"><label>আপনার মোবাইল নম্বর</label><input value={input} onChange={(e) => setInput(e.target.value)} inputMode="tel" placeholder="০১XXXXXXXXX" />{err && <div className="err">{err}</div>}</div>
        <button className="btn btn-orange btn-block" style={{ marginTop: 10 }}>দেখুন</button>
      </form>
    </div></div>
  )
}
