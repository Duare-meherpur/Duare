import { useState } from 'react'
import { supabase, BUCKET } from '../lib/supabase.js'
import { fileToWebP } from '../lib/image.js'

// DUARE-HOME-CARD-ADMIN-V26
// হোম পেজের ৪টা বড় card-এর ছবি admin থেকে বদলানোর option।
// ছবি storage-এ vendor-cards/<id>.webp নামে থাকে।
// ছবি না থাকলে App.jsx আগের fixed ছবিটাই দেখায়।
const CARDS = [
  { id: 'grocery', name: 'মুদি বাজার', fallback: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_grocery.png' },
  { id: 'medicine', name: 'মেডিসিন', fallback: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_medicine.png' },
  { id: 'bakery', name: 'বেকারি ও মিষ্টি', fallback: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_bakery.png' },
  { id: 'restaurant', name: 'রেস্টুরেন্ট', fallback: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_restaurant.png' },
]

export default function VendorCardAdmin() {
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)
  const [version, setVersion] = useState(() => Date.now())

  const cardPath = (id) => 'vendor-cards/' + id + '.webp'
  const cardUrl = (id) =>
    supabase.storage.from(BUCKET).getPublicUrl(cardPath(id)).data.publicUrl + '?t=' + version

  const changeImage = async (card, file) => {
    if (!file) return
    setBusy(card.id)
    setMsg(null)
    try {
      const blob = await fileToWebP(file, 800)
      await supabase.storage.from(BUCKET).remove([cardPath(card.id)])
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(cardPath(card.id), blob, { contentType: 'image/webp', cacheControl: '0' })
      if (error) throw error
      setVersion(Date.now())
      setMsg({ type: 'ok', text: card.name + ' কার্ডের ছবি সেভ হয়েছে। হোম পেজে গিয়ে দেখো।' })
    } catch (e) {
      setMsg({ type: 'err', text: 'ছবি সেভ হয়নি: ' + (e && e.message ? e.message : e) })
    }
    setBusy('')
  }

  const removeImage = async (card) => {
    setBusy(card.id)
    setMsg(null)
    try {
      const { error } = await supabase.storage.from(BUCKET).remove([cardPath(card.id)])
      if (error) throw error
      setVersion(Date.now())
      setMsg({ type: 'ok', text: card.name + ' কার্ডে আগের ছবি ফিরে গেছে।' })
    } catch (e) {
      setMsg({ type: 'err', text: 'ছবি মোছা যায়নি: ' + (e && e.message ? e.message : e) })
    }
    setBusy('')
  }

  return (
    <details style={{ background: '#fff', border: '2px solid #d7e3f5', borderRadius: 18, padding: '14px 16px', margin: '12px 0' }}>
      <summary style={{ fontSize: 18, fontWeight: 800, cursor: 'pointer' }}>🏠 হোম কার্ডের ছবি</summary>
      <p style={{ fontSize: 15, lineHeight: 1.55 }}>
        এখান থেকে হোম পেজের ৪টা বড় card-এর ছবি বদলানো যাবে। ছবি পুরো card জুড়ে দেখাবে।
      </p>
      <p style={{ fontSize: 15, lineHeight: 1.6, background: '#FFF3DF', borderRadius: 12, padding: '10px 12px', fontWeight: 700 }}>
        📐 ছবির size: 1200 × 900 pixel (চওড়া 1200, লম্বা 900)
        <br />
        এর চেয়ে বড় ছবি দিলেও সমস্যা নেই, upload-এর সময় নিজে নিজে ছোট হয়ে যাবে।
        ছোট ছবি দিলে ঝাপসা দেখাতে পারে।
        <br />
        মূল জিনিসটা বাম পাশে রাখো, ডান পাশটা খালি রাখো arrow-র জন্য।
      </p>
      {msg && (
        <p style={{ fontWeight: 800, color: msg.type === 'ok' ? '#137333' : '#b3261e' }}>{msg.text}</p>
      )}
      {CARDS.map((card) => (
        <div key={card.id} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '12px 0', borderTop: '1px solid #eef2f8' }}>
          <img
            key={version}
            src={cardUrl(card.id)}
            alt={card.name}
            onError={(e) => {
              if (e.currentTarget.dataset.fb !== '1') {
                e.currentTarget.dataset.fb = '1'
                e.currentTarget.src = card.fallback
              }
            }}
            style={{ width: 104, height: 76, objectFit: 'cover', borderRadius: 14, background: '#FFF8EF', flexShrink: 0 }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 17, marginBottom: 8 }}>{card.name}</div>
            <label style={{ display: 'inline-block', background: '#102A4A', color: '#fff', fontWeight: 800, padding: '10px 16px', borderRadius: 12, cursor: 'pointer', marginRight: 8 }}>
              {busy === card.id ? '⏳ হচ্ছে...' : 'ছবি বদলান'}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files && e.target.files[0]
                  e.target.value = ''
                  changeImage(card, f)
                }}
              />
            </label>
            <button
              type="button"
              disabled={busy === card.id}
              onClick={() => removeImage(card)}
              style={{ background: '#eef2f8', color: '#102A4A', fontWeight: 800, border: 0, padding: '10px 14px', borderRadius: 12, cursor: 'pointer' }}
            >
              আগের ছবি
            </button>
          </div>
        </div>
      ))}
    </details>
  )
}
