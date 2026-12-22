import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'

const MAX_BANNERS = 4

const btn = {
  padding: '7px 10px',
  borderRadius: 999,
  border: '1px solid #E8DCC8',
  background: '#FFFFFF',
  color: '#102A4A',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
}

function storagePath(url) {
  const marker = '/banner-images/'
  const at = (url || '').indexOf(marker)
  if (at === -1) return null
  return decodeURIComponent(url.slice(at + marker.length).split('?')[0])
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const scale = Math.min(
          1,
          1200 / img.naturalWidth,
          600 / img.naturalHeight
        )
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#FFF8EF'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url)
            if (blob) resolve(blob)
            else reject(new Error('ছবি তৈরি হয়নি, আবার চেষ্টা করুন'))
          },
          'image/jpeg',
          0.88
        )
      } catch (error) {
        URL.revokeObjectURL(url)
        reject(error)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('এই ছবিটা পড়া যাচ্ছে না, JPG বা PNG ছবি দিন'))
    }
    img.src = url
  })
}

async function uploadImage(file) {
  const blob = await compressImage(file)
  const path =
    Date.now() + '-' + Math.random().toString(36).slice(2, 9) + '.jpg'
  const result = await supabase.storage
    .from('banner-images')
    .upload(path, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
    })
  if (result.error) throw result.error
  const publicResult = supabase.storage
    .from('banner-images')
    .getPublicUrl(path)
  return publicResult.data.publicUrl
}

async function removeStoredImage(url) {
  const path = storagePath(url)
  if (!path) return
  await supabase.storage.from('banner-images').remove([path])
}

export default function BannerAdmin() {
  const [loggedIn, setLoggedIn] = useState(false)
  const [open, setOpen] = useState(false)
  const [banners, setBanners] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [errorText, setErrorText] = useState('')
  const addInputRef = useRef(null)
  const replaceInputRef = useRef(null)
  const replaceIdRef = useRef(null)

  async function load() {
    setLoading(true)
    const result = await supabase
      .from('banners')
      .select('id,image_url,title,sort,active,created_at')
      .order('sort', { ascending: true })
      .order('created_at', { ascending: true })
    setLoading(false)
    if (result.error) {
      setErrorText(
        'ব্যানার আনা যাচ্ছে না: ' +
          result.error.message +
          ' (SQL চালানো হয়েছে তো?)'
      )
      return
    }
    setBanners(result.data || [])
  }

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then((result) => {
      if (!alive) return
      const hasSession = !!(result.data && result.data.session)
      setLoggedIn(hasSession)
      if (hasSession) load()
    })
    const listener = supabase.auth.onAuthStateChange((event, session) => {
      setLoggedIn(!!session)
      if (session) load()
    })
    return () => {
      alive = false
      listener.data.subscription.unsubscribe()
    }
  }, [])

  if (!loggedIn) return null

  function fail(error) {
    setErrorText(error && error.message ? error.message : String(error))
  }

  async function addFiles(fileList) {
    const remaining = MAX_BANNERS - banners.length
    const files = Array.from(fileList || []).slice(0, remaining)
    if (files.length === 0) return
    setBusy(true)
    setMessage('')
    setErrorText('')
    try {
      let nextSort = banners.length + 1
      for (const file of files) {
        const imageUrl = await uploadImage(file)
        const result = await supabase.from('banners').insert({
          image_url: imageUrl,
          title: title.trim() || null,
          sort: nextSort,
          active: true,
        })
        if (result.error) {
          await removeStoredImage(imageUrl)
          throw result.error
        }
        nextSort += 1
      }
      setTitle('')
      setMessage('ব্যানার যোগ হয়েছে। হোম পেজে গিয়ে দেখুন।')
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  async function replaceFile(file) {
    const banner = banners.find((item) => item.id === replaceIdRef.current)
    if (!banner || !file) return
    setBusy(true)
    setMessage('')
    setErrorText('')
    try {
      const imageUrl = await uploadImage(file)
      const result = await supabase
        .from('banners')
        .update({ image_url: imageUrl })
        .eq('id', banner.id)
      if (result.error) {
        await removeStoredImage(imageUrl)
        throw result.error
      }
      await removeStoredImage(banner.image_url)
      setMessage('ছবি বদলে গেছে।')
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
      replaceIdRef.current = null
    }
  }

  async function toggleBanner(banner) {
    setBusy(true)
    setMessage('')
    setErrorText('')
    try {
      const result = await supabase
        .from('banners')
        .update({ active: !banner.active })
        .eq('id', banner.id)
      if (result.error) throw result.error
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  async function moveBanner(index, direction) {
    const nextIndex = index + direction
    if (nextIndex < 0 || nextIndex >= banners.length) return
    const next = banners.slice()
    const temp = next[index]
    next[index] = next[nextIndex]
    next[nextIndex] = temp
    setBusy(true)
    setMessage('')
    setErrorText('')
    try {
      for (let i = 0; i < next.length; i += 1) {
        const result = await supabase
          .from('banners')
          .update({ sort: i + 1 })
          .eq('id', next[i].id)
        if (result.error) throw result.error
      }
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  async function deleteBanner(banner) {
    if (!window.confirm('এই ব্যানারটা মুছে ফেলবেন?')) return
    setBusy(true)
    setMessage('')
    setErrorText('')
    try {
      const result = await supabase
        .from('banners')
        .delete()
        .eq('id', banner.id)
      if (result.error) throw result.error
      await removeStoredImage(banner.image_url)
      const remaining = banners.filter((item) => item.id !== banner.id)
      for (let i = 0; i < remaining.length; i += 1) {
        await supabase
          .from('banners')
          .update({ sort: i + 1 })
          .eq('id', remaining[i].id)
      }
      setMessage('ব্যানার মুছে গেছে।')
      await load()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  async function saveTitle(banner, value) {
    const clean = value.trim()
    if (clean === (banner.title || '')) return
    const result = await supabase
      .from('banners')
      .update({ title: clean || null })
      .eq('id', banner.id)
    if (result.error) fail(result.error)
    else load()
  }

  const full = banners.length >= MAX_BANNERS

  return (
    <details
      className="duare-banner-admin"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      style={{
        margin: 12,
        background: '#FFFFFF',
        border: '1px solid #F0DFC8',
        borderRadius: 18,
        overflow: 'hidden',
        boxShadow: '0 6px 18px rgba(16,42,74,0.06)',
        color: '#102A4A',
      }}
    >
      <style>
        {'.duare-banner-admin summary::-webkit-details-marker{display:none}'}
      </style>
      <summary
        style={{
          listStyle: 'none',
          padding: '14px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          cursor: 'pointer',
        }}
      >
        <span>
          <span style={{ display: 'block', fontWeight: 800, fontSize: 17 }}>
            🖼️ লাইভ ব্যানার
          </span>
          <span style={{ display: 'block', fontSize: 13, color: '#7A6A55', marginTop: 2 }}>
            {banners.length}/৪টা · হোমে সার্চ বারের নিচে দেখাবে
          </span>
        </span>
        <span style={{ fontSize: 18 }}>{open ? '▲' : '▼'}</span>
      </summary>

      <div
        style={{
          padding: '12px 14px 14px',
          borderTop: '1px solid #F7E8D2',
        }}
      >
        <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: '#5B4A35' }}>
          নোটিশ, অফার বা বিশেষ পণ্যের ছবি দিন। ছবির মাপ <b>1200 × 600</b> হলে
          সবচেয়ে ভালো দেখাবে। গুরুত্বপূর্ণ লেখা ছবির মাঝখানে রাখুন, একদম ধারে
          রাখলে কাটতে পারে। প্রতিটা ছবি ৪ সেকেন্ড করে থাকবে।
        </p>

        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="নাম, শুধু আপনার বোঝার জন্য। যেমন: ঈদের অফার"
          style={{
            width: '100%',
            boxSizing: 'border-box',
            padding: '11px 12px',
            borderRadius: 12,
            border: '1px solid #E8DCC8',
            fontSize: 15,
            marginBottom: 10,
            background: '#FFFCF6',
            color: '#102A4A',
          }}
        />

        <button
          type="button"
          disabled={busy || full}
          onClick={() => addInputRef.current && addInputRef.current.click()}
          style={{
            width: '100%',
            padding: 13,
            borderRadius: 14,
            border: 'none',
            background: busy || full ? '#D8CDBB' : '#F97316',
            color: '#FFFFFF',
            fontSize: 16,
            fontWeight: 800,
            cursor: busy || full ? 'default' : 'pointer',
          }}
        >
          {full
            ? 'সর্বোচ্চ ৪টা হয়ে গেছে, আগে একটা মুছুন'
            : busy
              ? 'কাজ হচ্ছে, একটু অপেক্ষা করুন...'
              : '＋ ছবি যোগ করুন'}
        </button>
        <input
          ref={addInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(event) => {
            addFiles(event.target.files)
            event.target.value = ''
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(event) => {
            replaceFile(event.target.files && event.target.files[0])
            event.target.value = ''
          }}
        />

        {message && (
          <p style={{ margin: '12px 0 0', padding: '10px 12px', borderRadius: 12, background: '#DCFCE7', color: '#166534', fontSize: 14 }}>
            ✅ {message}
          </p>
        )}
        {errorText && (
          <p style={{ margin: '12px 0 0', padding: '10px 12px', borderRadius: 12, background: '#FEE2E2', color: '#991B1B', fontSize: 14, lineHeight: 1.5 }}>
            ❌ {errorText}
          </p>
        )}
        {loading && (
          <p style={{ margin: '12px 0 0', fontSize: 14, color: '#7A6A55' }}>
            ব্যানার আনা হচ্ছে...
          </p>
        )}
        {!loading && banners.length === 0 && (
          <p style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.55, color: '#7A6A55' }}>
            এখনো ব্যানার নেই। ছবি যোগ করলেই হোমে দেখাবে। ব্যানার না থাকলে হোম
            আগের মতোই থাকবে, ফাঁকা জায়গা দেখাবে না।
          </p>
        )}

        {banners.map((banner, index) => (
          <div
            key={banner.id}
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
              padding: 10,
              marginTop: 10,
              border: '1px solid #F3E5CF',
              borderRadius: 16,
              background: '#FFFCF6',
            }}
          >
            <img
              src={banner.image_url}
              alt={banner.title || 'ব্যানার'}
              style={{
                width: 104,
                minWidth: 104,
                aspectRatio: '2 / 1',
                objectFit: 'cover',
                borderRadius: 12,
                background: '#FFF1DE',
                opacity: banner.active ? 1 : 0.45,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <input
                key={banner.id + '-' + (banner.title || '')}
                defaultValue={banner.title || ''}
                placeholder={'ব্যানার ' + (index + 1)}
                onBlur={(event) => saveTitle(banner, event.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid #E8DCC8',
                  fontSize: 14,
                  background: '#FFFFFF',
                  color: '#102A4A',
                }}
              />
              <p
                style={{
                  margin: '6px 0',
                  fontSize: 12,
                  fontWeight: 700,
                  color: banner.active ? '#15803D' : '#9A3412',
                }}
              >
                {banner.active ? '● চালু আছে, হোমে দেখাচ্ছে' : '○ বন্ধ আছে, হোমে দেখাচ্ছে না'}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleBanner(banner)}
                  style={{
                    ...btn,
                    background: banner.active ? '#FEF3C7' : '#DCFCE7',
                  }}
                >
                  {banner.active ? 'বন্ধ করুন' : 'চালু করুন'}
                </button>
                <button
                  type="button"
                  disabled={busy || index === 0}
                  onClick={() => moveBanner(index, -1)}
                  style={{ ...btn, opacity: index === 0 ? 0.4 : 1 }}
                >
                  ↑ আগে
                </button>
                <button
                  type="button"
                  disabled={busy || index === banners.length - 1}
                  onClick={() => moveBanner(index, 1)}
                  style={{
                    ...btn,
                    opacity: index === banners.length - 1 ? 0.4 : 1,
                  }}
                >
                  ↓ পরে
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    replaceIdRef.current = banner.id
                    if (replaceInputRef.current) replaceInputRef.current.click()
                  }}
                  style={btn}
                >
                  ছবি বদলান
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteBanner(banner)}
                  style={{ ...btn, color: '#C2410C' }}
                >
                  মুছুন
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </details>
  )
}
