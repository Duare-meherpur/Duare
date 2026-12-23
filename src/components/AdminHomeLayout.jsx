import { useEffect, useMemo, useState } from 'react'
import { supabase, BUCKET } from '../lib/supabase.js'
import {
  HOME_CONFIG_KEY, SPECIAL_PAGES, normalizeHomeConfig,
  productsForPage, squareIcons, findVendorImage,
} from './HomeLayoutV2.jsx'

const DEFAULT_CARDS = [
  { id: 'grocery', name: 'মুদি বাজার', desc: 'নিত্যপ্রয়োজনীয় সবকিছু', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_grocery.png', bg: '#FFF0D6', link: 'মুদি বাজার', sort: 1 },
  { id: 'medicine', name: 'মেডিসিন', desc: 'ওষুধ ও ফার্মেসি', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_medicine.png', bg: '#E6F7EE', link: 'মেডিসিন', sort: 2 },
  { id: 'bakery', name: 'বেকারি ও মিষ্টি', desc: 'কেক, মিষ্টি ও নাস্তা', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_bakery.png', bg: '#FFE9F0', link: 'বেকারি ও মিষ্টি', sort: 3 },
  { id: 'restaurant', name: 'রেস্টুরেন্ট', desc: 'তৈরি খাবার', img: 'https://raw.githubusercontent.com/duare-meherpur/Duare/main/final_restaurant.png', bg: '#FFE7D6', link: 'রেস্টুরেন্ট', sort: 4 },
]

const inputStyle = {
  width: '100%', minHeight: 46, border: '1.5px solid #E8DCC2', borderRadius: 12,
  padding: '10px 12px', font: 'inherit', fontSize: 16, background: '#fff', color: '#102A4A',
}
const labelStyle = { display: 'block', fontWeight: 800, color: '#102A4A', margin: '12px 0 6px' }
const boxStyle = {
  border: '1.5px solid #F1E4CC', borderRadius: 18, background: '#fff',
  padding: 14, marginTop: 12,
}
const summaryStyle = {
  cursor: 'pointer', fontWeight: 900, color: '#102A4A', fontSize: 17, padding: '4px 0',
}

async function cropAndUpload(file, width, height, kind) {
  const bitmap = await createImageBitmap(file)
  const targetRatio = width / height
  const sourceRatio = bitmap.width / bitmap.height
  let sw = bitmap.width
  let sh = bitmap.height
  let sx = 0
  let sy = 0
  if (sourceRatio > targetRatio) {
    sw = Math.round(bitmap.height * targetRatio)
    sx = Math.round((bitmap.width - sw) / 2)
  } else {
    sh = Math.round(bitmap.width / targetRatio)
    sy = Math.round((bitmap.height - sh) / 2)
  }
  const outW = Math.min(width, sw)
  const outH = Math.round(outW / targetRatio)
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  canvas.getContext('2d').drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH)
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('ছবি তৈরি করা যায়নি'))), 'image/webp', 0.82)
  })
  const path = 'home-v27/' + kind + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.webp'
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/webp',
    upsert: true,
  })
  if (error) throw error
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

function UploadButton({ sizeText, busy, onFile, children }) {
  return (
    <label className="btn btn-ghost" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 10 }}>
      <span>{busy ? 'আপলোড হচ্ছে…' : children}</span>
      <small style={{ fontWeight: 800, color: '#7A6F5E' }}>ছবির size: {sizeText}</small>
      <input
        type="file"
        accept="image/*"
        disabled={busy}
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files && e.target.files[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

export default function AdminHomeLayout() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [config, setConfig] = useState(() => normalizeHomeConfig(null))
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [settings, setSettings] = useState({})
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState('')
  const [pageTitle, setPageTitle] = useState('মুদি বাজার')
  const [productEdits, setProductEdits] = useState({})

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setSession(data.session || null)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (alive) setSession(nextSession || null)
    })
    return () => {
      alive = false
      if (listener && listener.subscription) listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session) return undefined
    let alive = true
    const load = async () => {
      const [cfgRes, prodRes, catRes, setRes] = await Promise.all([
        supabase.from('app_settings').select('value').eq('key', HOME_CONFIG_KEY).maybeSingle(),
        supabase.from('products').select('*'),
        supabase.from('categories').select('*'),
        supabase.from('app_settings').select('value').eq('key', 'settings').maybeSingle(),
      ])
      if (!alive) return
      if (cfgRes.data) setConfig(normalizeHomeConfig(cfgRes.data.value))
      if (prodRes.data) setProducts(prodRes.data)
      if (catRes.data) setCategories(catRes.data)
      if (setRes.data && setRes.data.value) setSettings(setRes.data.value)
      setReady(true)
    }
    load()
    return () => { alive = false }
  }, [session])

  const cards = useMemo(() => {
    const saved = config.cards || []
    return DEFAULT_CARDS.map((base, i) => {
      const card = saved.find((c) => String(c.id) === base.id) || saved[i] || {}
      return {
        ...base,
        ...card,
        img: card.img || findVendorImage(settings, base.id) || base.img,
        sort: Number(card.sort) > 0 ? Number(card.sort) : i + 1,
      }
    }).sort((a, b) => a.sort - b.sort)
  }, [config.cards, settings])

  const icons = useMemo(() => squareIcons(config, categories), [config, categories])
  const pageOptions = useMemo(
    () => [...SPECIAL_PAGES, ...(categories || []).map((c) => c.label).filter(Boolean)],
    [categories],
  )
  const linkOptions = pageOptions
  const pageConfig = config.categoryPages[pageTitle] || { banner: '', subcategories: [] }
  const pageProducts = useMemo(
    () => productsForPage(pageTitle, products),
    [pageTitle, products],
  )

  if (!session) return null

  const saveConfig = async (next, okText) => {
    const clean = normalizeHomeConfig(next)
    setConfig(clean)
    setBusy('save')
    setMsg(null)
    try {
      let { error } = await supabase
        .from('app_settings')
        .upsert({ key: HOME_CONFIG_KEY, value: clean }, { onConflict: 'key' })
      if (error) {
        const updateRes = await supabase
          .from('app_settings')
          .update({ value: clean })
          .eq('key', HOME_CONFIG_KEY)
          .select('key')
        if (updateRes.error) throw updateRes.error
        if (!updateRes.data || updateRes.data.length === 0) {
          const insertRes = await supabase
            .from('app_settings')
            .insert({ key: HOME_CONFIG_KEY, value: clean })
          if (insertRes.error) throw insertRes.error
        }
        error = null
      }
      setMsg({ type: 'ok', text: okText || 'সেভ হয়েছে। অ্যাপে নিজে নিজে দেখা যাবে, আপডেট লাগবে না।' })
      return true
    } catch (e) {
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + (e.message || e) })
      return false
    } finally {
      setBusy('')
    }
  }

  const uploadFor = async (key, file, width, height, apply) => {
    setBusy(key)
    setMsg(null)
    try {
      const url = await cropAndUpload(file, width, height, key)
      apply(url)
      setMsg({ type: 'ok', text: 'ছবি আপলোড হয়েছে। এখন নিচের সেভ বাটন চাপুন।' })
    } catch (e) {
      setMsg({ type: 'err', text: 'ছবি আপলোড হয়নি: ' + (e.message || e) })
    } finally {
      setBusy('')
    }
  }

  const setCards = (nextCards) => setConfig((prev) => ({ ...prev, cards: nextCards }))
  const patchCard = (id, patch) => setCards(cards.map((c) => (c.id === id ? { ...c, ...patch } : c)))

  const setRunning = (running) => setConfig((prev) => ({ ...prev, running }))
  const patchRunning = (id, patch) => setRunning(
    (config.running || []).map((x) => (String(x.id) === String(id) ? { ...x, ...patch } : x)),
  )

  const setIcons = (squareIconsNext) => setConfig((prev) => ({ ...prev, squareIcons: squareIconsNext }))
  const patchIcon = (id, patch) => setIcons(icons.map((x) => (String(x.id) === String(id) ? { ...x, ...patch } : x)))

  const patchPage = (patch) => setConfig((prev) => ({
    ...prev,
    categoryPages: {
      ...prev.categoryPages,
      [pageTitle]: { ...(prev.categoryPages[pageTitle] || {}), ...patch },
    },
  }))

  const saveProductRow = async (p) => {
    const edit = productEdits[p.id] || {}
    const priceText = edit.price != null ? String(edit.price).trim() : (p.price == null ? '' : String(p.price))
    const sub = edit.sub != null ? edit.sub : (config.productSub[p.id] || p.subcategory || '')
    setBusy('product-' + p.id)
    setMsg(null)
    try {
      const price = priceText === '' ? null : Number(priceText.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)))
      if (priceText !== '' && !(price >= 0)) throw new Error('দামটা ঠিকমতো লিখুন, যেমন ১২০')
      const { error } = await supabase.from('products').update({ price }).eq('id', p.id)
      if (error) throw error
      try {
        await supabase.from('products').update({ subcategory: sub || null }).eq('id', p.id)
      } catch { /* SQL না চালালেও নিচের সেটিংসে সাব-ক্যাটাগরি থাকবে */ }
      const nextConfig = {
        ...config,
        productSub: { ...config.productSub, [p.id]: sub },
      }
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, price, subcategory: sub } : x)))
      await saveConfig(nextConfig, 'পণ্যের দাম ও সাব-ক্যাটাগরি সেভ হয়েছে।')
    } catch (e) {
      setMsg({ type: 'err', text: 'সেভ হয়নি: ' + (e.message || e) })
    } finally {
      setBusy('')
    }
  }

  return (
    <div style={boxStyle}>
      <h2 style={{ margin: '0 0 4px', color: '#102A4A' }}>🏠 হোম পেজ সাজানো</h2>
      <p className="note" style={{ marginTop: 0 }}>
        এখানে বদলালে অ্যাপে নিজে নিজে দেখা যাবে। অ্যাপ আপডেট লাগবে না।
      </p>
      {msg && <div className={'msg ' + msg.type}>{msg.text}</div>}
      {!ready && <p className="note">তথ্য আনা হচ্ছে…</p>}

      <details style={{ marginTop: 10 }}>
        <summary style={summaryStyle}>১) হোমের ২×২ বড় কার্ড (৪টা)</summary>
        {cards.map((card) => (
          <div key={card.id} style={boxStyle}>
            {card.img && (
              <img src={card.img} alt="" style={{ width: '100%', aspectRatio: '600/460', objectFit: 'cover', borderRadius: 14 }} />
            )}
            <label style={labelStyle}>নাম</label>
            <input style={inputStyle} value={card.name || ''} onChange={(e) => patchCard(card.id, { name: e.target.value })} />
            <label style={labelStyle}>নিচের ছোট লেখা</label>
            <input style={inputStyle} value={card.desc || ''} onChange={(e) => patchCard(card.id, { desc: e.target.value })} />
            <label style={labelStyle}>চাপ দিলে কোন পেজ খুলবে</label>
            <select style={inputStyle} value={card.link || ''} onChange={(e) => patchCard(card.id, { link: e.target.value })}>
              {linkOptions.map((label) => <option key={label} value={label}>{label}</option>)}
            </select>
            <label style={labelStyle}>ক্রম (১, ২, ৩, ৪)</label>
            <input
              style={inputStyle} inputMode="numeric" value={card.sort || ''}
              onChange={(e) => patchCard(card.id, { sort: Number(e.target.value) || 99 })}
            />
            <UploadButton
              sizeText="600 × 460 pixel"
              busy={busy === 'card-' + card.id}
              onFile={(file) => uploadFor('card-' + card.id, file, 600, 460, (url) => patchCard(card.id, { img: url }))}
            >
              ছবি বদলান
            </UploadButton>
          </div>
        ))}
        <button
          type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }}
          disabled={busy === 'save'}
          onClick={() => saveConfig({ ...config, cards }, '২×২ কার্ড সেভ হয়েছে।')}
        >
          ২×২ কার্ড সেভ করুন
        </button>
      </details>

      <details style={{ marginTop: 10 }}>
        <summary style={summaryStyle}>২) চলমান বার (পাশাপাশি ২টা ছবি)</summary>
        <p className="note">ছবি না দিলে জনপ্রিয় পণ্যের ছবি চলবে। ছবিতে চাপ দিলে ঐ পণ্যের পেজ খুলবে।</p>
        <label style={labelStyle}>কত সেকেন্ড পর পর সরবে</label>
        <input
          style={inputStyle} inputMode="numeric" value={config.runningSpeed || 3}
          onChange={(e) => setConfig((prev) => ({ ...prev, runningSpeed: Number(e.target.value) || 3 }))}
        />
        {(config.running || []).map((item) => (
          <div key={item.id} style={boxStyle}>
            {item.img && (
              <img src={item.img} alt="" style={{ width: '100%', aspectRatio: '600/300', objectFit: 'cover', borderRadius: 14 }} />
            )}
            <label style={labelStyle}>চাপ দিলে কোন পণ্য খুলবে</label>
            <select
              style={inputStyle} value={item.product_id || ''}
              onChange={(e) => patchRunning(item.id, { product_id: e.target.value })}
            >
              <option value="">পণ্য বেছে নিন</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <label style={labelStyle}>ক্রম</label>
            <input
              style={inputStyle} inputMode="numeric" value={item.sort || ''}
              onChange={(e) => patchRunning(item.id, { sort: Number(e.target.value) || 99 })}
            />
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 14, fontWeight: 800, color: '#102A4A' }}>
              <input
                type="checkbox" checked={item.active !== false}
                onChange={(e) => patchRunning(item.id, { active: e.target.checked })}
                style={{ width: 22, height: 22 }}
              />
              অ্যাপে দেখান
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <UploadButton
                sizeText="600 × 300 pixel"
                busy={busy === 'run-' + item.id}
                onFile={(file) => uploadFor('run-' + item.id, file, 600, 300, (url) => patchRunning(item.id, { img: url }))}
              >
                ছবি বদলান
              </UploadButton>
              <button
                type="button" className="btn btn-ghost" style={{ marginTop: 10 }}
                onClick={() => setRunning((config.running || []).filter((x) => String(x.id) !== String(item.id)))}
              >
                মুছে ফেলুন
              </button>
            </div>
          </div>
        ))}
        <UploadButton
          sizeText="600 × 300 pixel"
          busy={busy === 'run-new'}
          onFile={(file) => uploadFor('run-new', file, 600, 300, (url) => {
            setRunning([
              ...(config.running || []),
              { id: 'run-' + Date.now(), img: url, product_id: '', sort: (config.running || []).length + 1, active: true },
            ])
          })}
        >
          ➕ নতুন ছবি যোগ করুন
        </UploadButton>
        <button
          type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }}
          disabled={busy === 'save'}
          onClick={() => saveConfig(config, 'চলমান বার সেভ হয়েছে।')}
        >
          চলমান বার সেভ করুন
        </button>
      </details>

      <details style={{ marginTop: 10 }}>
        <summary style={summaryStyle}>৩) চারকোনা আইকন (এক সারিতে ৪টা)</summary>
        {icons.map((icon) => (
          <div key={icon.id} style={boxStyle}>
            {icon.img && (
              <img src={icon.img} alt="" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 18 }} />
            )}
            <label style={labelStyle}>নাম</label>
            <input style={inputStyle} value={icon.name || ''} onChange={(e) => patchIcon(icon.id, { name: e.target.value })} />
            <label style={labelStyle}>চাপ দিলে কোন পেজ খুলবে</label>
            <select style={inputStyle} value={icon.link || ''} onChange={(e) => patchIcon(icon.id, { link: e.target.value })}>
              {linkOptions.map((label) => <option key={label} value={label}>{label}</option>)}
            </select>
            <label style={labelStyle}>ক্রম (১, ২, ৩, ৪)</label>
            <input
              style={inputStyle} inputMode="numeric" value={icon.sort || ''}
              onChange={(e) => patchIcon(icon.id, { sort: Number(e.target.value) || 99 })}
            />
            <UploadButton
              sizeText="256 × 256 pixel"
              busy={busy === 'icon-' + icon.id}
              onFile={(file) => uploadFor('icon-' + icon.id, file, 256, 256, (url) => patchIcon(icon.id, { img: url }))}
            >
              আইকন ছবি বদলান
            </UploadButton>
          </div>
        ))}
        <button
          type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }}
          disabled={busy === 'save'}
          onClick={() => saveConfig({ ...config, squareIcons: icons }, 'চারকোনা আইকন সেভ হয়েছে।')}
        >
          আইকন সেভ করুন
        </button>
      </details>

      <details style={{ marginTop: 10 }}>
        <summary style={summaryStyle}>৪) ক্যাটাগরি পেজ: ব্যানার, সাব-ক্যাটাগরি, দাম</summary>
        <label style={labelStyle}>কোন পেজ</label>
        <select style={inputStyle} value={pageTitle} onChange={(e) => setPageTitle(e.target.value)}>
          {pageOptions.map((label) => <option key={label} value={label}>{label}</option>)}
        </select>
        {pageConfig.banner && (
          <img
            src={pageConfig.banner} alt=""
            style={{ width: '100%', aspectRatio: '1200/400', objectFit: 'cover', borderRadius: 14, marginTop: 12 }}
          />
        )}
        <UploadButton
          sizeText="1200 × 400 pixel"
          busy={busy === 'banner'}
          onFile={(file) => uploadFor('banner', file, 1200, 400, (url) => patchPage({ banner: url }))}
        >
          ব্যানার ছবি বদলান
        </UploadButton>
        <label style={labelStyle}>সাব-ক্যাটাগরি (প্রতি লাইনে একটা)</label>
        <textarea
          style={{ ...inputStyle, minHeight: 96 }}
          value={(pageConfig.subcategories || []).join('\n')}
          placeholder={'যেমন:\nচাল\nডাল\nতেল'}
          onChange={(e) => patchPage({
            subcategories: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean),
          })}
        />
        <button
          type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }}
          disabled={busy === 'save'}
          onClick={async () => {
            const ok = await saveConfig(config, 'ব্যানার ও সাব-ক্যাটাগরি সেভ হয়েছে।')
            if (ok && pageConfig.banner) {
              try {
                await supabase.from('categories').update({ banner_url: pageConfig.banner }).eq('label', pageTitle)
              } catch { /* SQL না চালালেও সেটিংস থেকে ব্যানার দেখাবে */ }
            }
          }}
        >
          ব্যানার ও সাব-ক্যাটাগরি সেভ করুন
        </button>

        <h3 style={{ color: '#102A4A', margin: '20px 0 4px' }}>এই পেজের পণ্য ও দাম</h3>
        <p className="note">নতুন পণ্য যোগ করা আগের মতোই উপরের পণ্য অংশ থেকে হবে। এখানে দাম আর সাব-ক্যাটাগরি বদলানো যাবে।</p>
        {pageProducts.length === 0 && <p className="note">এই পেজে এখনো পণ্য নেই।</p>}
        {pageProducts.map((p) => {
          const edit = productEdits[p.id] || {}
          const subValue = edit.sub != null ? edit.sub : (config.productSub[p.id] || p.subcategory || '')
          const priceValue = edit.price != null ? edit.price : (p.price == null ? '' : String(p.price))
          return (
            <div key={p.id} style={boxStyle}>
              <strong style={{ color: '#102A4A' }}>{p.name}</strong>
              <div className="note">{p.category}{p.unit ? ' · ' + p.unit : ''}</div>
              <label style={labelStyle}>দাম (টাকা)</label>
              <input
                style={inputStyle} inputMode="decimal" value={priceValue}
                placeholder="যেমন ১২০"
                onChange={(e) => setProductEdits((prev) => ({
                  ...prev, [p.id]: { ...(prev[p.id] || {}), price: e.target.value },
                }))}
              />
              <label style={labelStyle}>সাব-ক্যাটাগরি</label>
              <select
                style={inputStyle} value={subValue}
                onChange={(e) => setProductEdits((prev) => ({
                  ...prev, [p.id]: { ...(prev[p.id] || {}), sub: e.target.value },
                }))}
              >
                <option value="">সাব-ক্যাটাগরি নেই</option>
                {(pageConfig.subcategories || []).map((sub) => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
                {subValue && !(pageConfig.subcategories || []).includes(subValue) && (
                  <option value={subValue}>{subValue}</option>
                )}
              </select>
              <button
                type="button" className="btn btn-navy btn-block" style={{ marginTop: 12 }}
                disabled={busy === 'product-' + p.id || busy === 'save'}
                onClick={() => saveProductRow(p)}
              >
                {busy === 'product-' + p.id ? 'সেভ হচ্ছে…' : 'এই পণ্য সেভ করুন'}
              </button>
            </div>
          )
        })}
      </details>

      <details style={{ marginTop: 10 }}>
        <summary style={summaryStyle}>৫) অর্ডার ট্র্যাকিংয়ের লেখা</summary>
        <p className="note">
          অর্ডারের অবস্থা আগের মতোই নিচের অর্ডার অংশ থেকে বদলাবেন।
          বদলালে গ্রাহকের পেজে ১০ সেকেন্ডের মধ্যে নিজে নিজে বদলে যাবে, refresh লাগবে না।
        </p>
        <label style={labelStyle}>ডেলিভারির পথে থাকলে যে লেখা দেখাবে</label>
        <textarea
          style={{ ...inputStyle, minHeight: 76 }}
          value={config.trackingMessage || ''}
          onChange={(e) => setConfig((prev) => ({ ...prev, trackingMessage: e.target.value }))}
        />
        <button
          type="button" className="btn btn-orange btn-block" style={{ marginTop: 12 }}
          disabled={busy === 'save'}
          onClick={() => saveConfig(config, 'ট্র্যাকিংয়ের লেখা সেভ হয়েছে।')}
        >
          ট্র্যাকিংয়ের লেখা সেভ করুন
        </button>
      </details>
    </div>
  )
}
