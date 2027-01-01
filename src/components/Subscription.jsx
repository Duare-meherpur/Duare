// কাস্টমার: কোন subscription আছে আর কতদিন মেয়াদ বাকি
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { customerClient } from '../lib/customerAuth.js'
import { isValidBdPhone, normalizePhone, toBnDigits } from '../lib/format.js'
import { FREQ, bnDate } from '../lib/subscription.js'

// সঠিক নম্বর+PIN এই ফোনে মনে রাখা হয়, যাতে বারবার লিখতে না হয়
const STORE = 'duare_sub'
const readSaved = () => { try { return JSON.parse(localStorage.getItem(STORE)) } catch { return null } }
const writeSaved = (v) => { try { v ? localStorage.setItem(STORE, JSON.stringify(v)) : localStorage.removeItem(STORE) } catch { /* private mode */ } }

export function useSubscriptions(userId) {
  const [list, setList] = useState([])
  const [state, setState] = useState('idle') // idle | loading | ok | error
  const [pinError, setPinError] = useState('')
  const [creds, setCreds] = useState(readSaved)

  const load = useCallback(async () => {
    if (!creds && !userId) { setList([]); setState('idle'); return }
    setState('loading')
    try {
      const client = userId ? customerClient : supabase
      const { data, error } = await client.rpc('my_subscriptions', { p_phone: creds?.phone || null, p_pin: creds?.pin || null })
      if (error) throw error
      setList(data?.items || []); setState('ok')
      if (data?.status === 'ok') { if (creds) writeSaved(creds) }
      else {
        // ভুল PIN আবার পাঠানো হবে না, নাহলে নম্বরটা আটকে যাবে
        writeSaved(null); setCreds(null)
        setPinError(data?.status === 'locked'
          ? `অনেকবার ভুল হয়েছে। ${toBnDigits(data.minutes)} মিনিট পরে চেষ্টা করুন।`
          : 'নম্বর বা PIN মিলছে না।')
      }
    } catch { setList([]); setState('error') }
  }, [creds, userId])
  useEffect(() => { load() }, [load])

  return {
    list, state, pinError, reload: load, phone: creds?.phone || '',
    check: (phone, pin) => { setPinError(''); setCreds({ phone, pin }) },
    forget: () => { writeSaved(null); setCreds(null); setPinError(''); setList([]) },
  }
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

export function SubscriptionSheet({ subs, phone, onClose }) {
  const [input, setInput] = useState(subs.phone || phone || '')
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const show = (e) => {
    e.preventDefault()
    if (!isValidBdPhone(input)) { setErr('সঠিক মোবাইল নম্বর দিন (০১XXXXXXXXX)'); return }
    const digits = pin.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '')
    if (digits.length !== 4) { setErr('৪ সংখ্যার গোপন PIN দিন'); return }
    setErr('')
    subs.check(normalizePhone(input), digits)
    setPin('')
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
      {subs.state === 'ok' && subs.list.length === 0 && !subs.pinError && <p className="note" style={{ marginTop: 12 }}>কোনো চলতি subscription নেই।</p>}

      <form onSubmit={show}>
        <div className="field"><label>আপনার মোবাইল নম্বর</label><input value={input} onChange={(e) => setInput(e.target.value)} inputMode="tel" placeholder="০১XXXXXXXXX" /></div>
        <div className="field"><label>গোপন PIN (৪ সংখ্যা)</label><input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" autoComplete="off" maxLength={4} />{err && <div className="err">{err}</div>}</div>
        {subs.pinError && <div className="msg err" role="alert" style={{ marginTop: 10 }}>{subs.pinError}</div>}
        <p className="note" style={{ marginTop: 6 }}>PIN জানা না থাকলে বা ভুলে গেলে আমাদের কাছ থেকে জেনে নিন।</p>
        <button className="btn btn-orange btn-block" style={{ marginTop: 10 }}>দেখুন</button>
      </form>
    </div></div>
  )
}
