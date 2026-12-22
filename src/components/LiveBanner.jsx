import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase.js'

const CACHE_KEY = 'duare_live_banners_v1'

function readCache() {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')
    if (!Array.isArray(value)) return []
    return value.filter((b) => b && b.image_url).slice(0, 4)
  } catch (e) {
    return []
  }
}

export default function LiveBanner() {
  const [banners, setBanners] = useState(readCache)
  const [index, setIndex] = useState(0)
  const [attached, setAttached] = useState(false)
  const slotRef = useRef(null)
  const pauseUntilRef = useRef(0)
  const touchXRef = useRef(null)

  if (!slotRef.current && typeof document !== 'undefined') {
    slotRef.current = document.createElement('div')
    slotRef.current.className = 'duare-live-banner-slot'
  }

  const hasBanners = banners.length > 0

  useEffect(() => {
    let alive = true
    async function load() {
      const result = await supabase
        .from('banners')
        .select('id,image_url,title,sort')
        .eq('active', true)
        .order('sort', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(4)
      if (!alive || result.error) return
      const list = result.data || []
      setBanners(list)
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(list))
      } catch (e) {}
    }
    load()
    const channel = supabase
      .channel('duare-live-banners')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'banners' },
        () => load()
      )
      .subscribe()
    function onFocus() {
      load()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      alive = false
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    if (index >= banners.length) setIndex(0)
  }, [banners.length, index])

  useEffect(() => {
    if (banners.length < 2) return undefined
    const timer = setInterval(() => {
      if (Date.now() < pauseUntilRef.current) return
      setIndex((value) => (value + 1) % banners.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [banners.length])

  useEffect(() => {
    const slot = slotRef.current
    if (!hasBanners) {
      if (slot && slot.parentElement) slot.remove()
      setAttached(false)
      return undefined
    }
    let timer = null

    function findAfter() {
      const input = document.querySelector('input[placeholder*="খুঁজুন"]')
      if (!input) return null
      if (input.value && input.value.trim()) return null
      const text = document.body ? document.body.textContent || '' : ''
      if (text.indexOf('মুদি বাজার') === -1) return null
      if (text.indexOf('মেডিসিন') === -1) return null

      let box = input
      while (box.parentElement && box.parentElement !== document.body) {
        const parent = box.parentElement
        const rect = parent.getBoundingClientRect()
        if (rect.height > 112) break
        if (rect.width < window.innerWidth * 0.55) break
        box = parent
        if (box.tagName === 'HEADER') break
      }

      let node = box.parentElement
      let sticky = null
      while (node && node !== document.body) {
        const position = window.getComputedStyle(node).position
        if (position === 'sticky' || position === 'fixed') {
          sticky = node
          break
        }
        node = node.parentElement
      }
      if (
        sticky &&
        sticky.getBoundingClientRect().height >
          box.getBoundingClientRect().height + 24
      ) {
        return sticky
      }
      return box
    }

    function sync() {
      const after = findAfter()
      if (!after || !after.parentElement) {
        if (slot.parentElement) slot.remove()
        setAttached(false)
        return
      }
      const pad =
        parseFloat(window.getComputedStyle(after.parentElement).paddingLeft) || 0
      slot.style.margin = pad >= 12 ? '12px 0 14px' : '12px 16px 14px'
      if (
        slot.parentElement !== after.parentElement ||
        slot.previousElementSibling !== after
      ) {
        after.after(slot)
      }
      setAttached(true)
    }

    sync()
    const observer = new MutationObserver(() => {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        sync()
      }, 160)
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const interval = setInterval(sync, 1000)
    window.addEventListener('resize', sync)
    return () => {
      observer.disconnect()
      clearInterval(interval)
      window.removeEventListener('resize', sync)
      if (timer) clearTimeout(timer)
      slot.remove()
    }
  }, [hasBanners])

  if (!attached || banners.length === 0) return null

  function go(next) {
    pauseUntilRef.current = Date.now() + 3500
    setIndex((next + banners.length) % banners.length)
  }

  const slider = (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '2 / 1',
        borderRadius: 20,
        overflow: 'hidden',
        background: '#FFF1DE',
        boxShadow: '0 8px 22px rgba(16,42,74,0.10)',
        touchAction: 'pan-y',
      }}
      onMouseEnter={() => {
        pauseUntilRef.current = Date.now() + 60000
      }}
      onMouseLeave={() => {
        pauseUntilRef.current = Date.now() + 1200
      }}
      onTouchStart={(event) => {
        touchXRef.current = event.touches[0].clientX
        pauseUntilRef.current = Date.now() + 60000
      }}
      onTouchEnd={(event) => {
        if (touchXRef.current === null) return
        const dx = event.changedTouches[0].clientX - touchXRef.current
        touchXRef.current = null
        pauseUntilRef.current = Date.now() + 3500
        if (dx < -42) go(index + 1)
        if (dx > 42) go(index - 1)
      }}
    >
      <div
        style={{
          display: 'flex',
          height: '100%',
          transform: 'translateX(-' + index * 100 + '%)',
          transition: 'transform 550ms cubic-bezier(.22,.8,.28,1)',
        }}
      >
        {banners.map((banner, i) => (
          <div
            key={banner.id || banner.image_url}
            style={{ flex: '0 0 100%', height: '100%' }}
          >
            <img
              src={banner.image_url}
              alt={banner.title || 'DUARE ব্যানার'}
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
              draggable="false"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
              }}
              onError={() =>
                setBanners((prev) =>
                  prev.filter((item) => item.image_url !== banner.image_url)
                )
              }
            />
          </div>
        ))}
      </div>
      {banners.length > 1 && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 8,
            display: 'flex',
            justifyContent: 'center',
            gap: 5,
          }}
        >
          {banners.map((banner, i) => (
            <button
              key={'dot-' + (banner.id || i)}
              type="button"
              aria-label={'ব্যানার ' + (i + 1)}
              onClick={() => go(i)}
              style={{
                width: i === index ? 18 : 7,
                height: 7,
                borderRadius: 999,
                border: 'none',
                padding: 0,
                background:
                  i === index ? '#FFFFFF' : 'rgba(255,255,255,0.65)',
                boxShadow: '0 1px 5px rgba(0,0,0,0.25)',
                transition: 'width 250ms ease',
              }}
            />
          ))}
        </div>
      )}
    </div>
  )

  return createPortal(slider, slotRef.current)
}
