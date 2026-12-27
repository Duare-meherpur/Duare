// বেকারি সেকশনের সাধারণ জিনিস: কাস্টমার পেজ ও অ্যাডমিন দুই জায়গায় লাগে
import { useCallback, useEffect, useState } from 'react'
import { supabase, BUCKET } from './supabase.js'
import { fileToWebP } from './image.js'

export const BAKERY_TITLE = 'বেকারি ও মিষ্টি'
export const BAKERY_CATEGORIES = ['বেকারি ও মিষ্টি', 'বেকারি ও নাস্তা', 'মিষ্টি ও দই']
export const BAKERY_TYPES = ['কেক', 'মিষ্টি', 'পাউরুটি', 'বিস্কুট', 'দই', 'নাস্তা']
export const MIXED_KEY = 'bakery_mixed'

export const isBakeryProduct = (p) => Boolean(p && (p.shop_id || BAKERY_CATEGORIES.includes(p.category)))

export function normalizeMixed(raw) {
  const sections = Array.isArray(raw?.sections) ? raw.sections : []
  return {
    sections: sections.map((s, i) => ({
      id: String(s?.id || 'sec-' + i),
      title: String(s?.title || ''),
      productIds: Array.isArray(s?.productIds) ? s.productIds.map(String) : [],
    })),
  }
}

// একেক দোকান থেকে পালা করে একটা করে, যাতে এক দোকান পুরো পাতা দখল না করে
export function interleaveByShop(list) {
  const groups = new Map()
  for (const p of list) {
    const key = p.shop_id || ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(p)
  }
  const queues = [...groups.values()]
  const out = []
  for (let i = 0; out.length < list.length; i++) {
    for (const q of queues) if (q[i]) out.push(q[i])
  }
  return out
}

export const bakeryOrder = (a, b) =>
  (Number(a.bakery_sort) || 0) - (Number(b.bakery_sort) || 0) || (Number(a.sort) || 0) - (Number(b.sort) || 0)

// ready = টেবিল আছে (supabase-bakery.sql চালানো হয়েছে)। না থাকলে আগের বেকারি পাতাই দেখায়।
export function useBakeryData() {
  const [data, setData] = useState({ ready: false, shops: [], highlights: [], mixed: normalizeMixed(null) })
  const load = useCallback(async () => {
    try {
      const [shops, highlights, mixed] = await Promise.all([
        supabase.from('bakery_shops').select('*').order('sort', { ascending: true }),
        supabase.from('bakery_highlights').select('*').eq('active', true).order('sort', { ascending: true }),
        supabase.from('app_settings').select('value').eq('key', MIXED_KEY).maybeSingle(),
      ])
      if (shops.error) return
      setData((prev) => ({
        ready: true,
        shops: shops.data || [],
        highlights: highlights.error ? prev.highlights : (highlights.data || []),
        mixed: mixed.error ? prev.mixed : normalizeMixed(mixed.data?.value),
      }))
    } catch { /* আগের তথ্যই থাকবে */ }
  }, [])
  useEffect(() => {
    load()
    const onVisible = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])
  return { ...data, reload: load }
}

// অ্যাডমিনের রিপোর্ট/হিসাবে কোন পণ্য কোন বেকারির, তার নাম। বেকারির না হলে ফাঁকা।
export function useBakeryNames() {
  const [names, setNames] = useState({})
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const [shops, products] = await Promise.all([
          supabase.from('bakery_shops').select('id,name'),
          supabase.from('products').select('*'),
        ])
        if (!alive || shops.error || products.error) return
        const shopName = new Map((shops.data || []).map((s) => [s.id, s.name]))
        const map = {}
        ;(products.data || []).forEach((p) => { if (shopName.has(p.shop_id)) map[String(p.id)] = shopName.get(p.shop_id) })
        setNames(map)
      } catch { /* নাম ছাড়াই হিসাব চলবে */ }
    })()
    return () => { alive = false }
  }, [])
  return useCallback((item) => names[String(item?.product_id ?? item?.id)] || '', [names])
}

export async function uploadBakeryImage(file, prefix, maxPx) {
  const blob = await fileToWebP(file, maxPx)
  const path = `bakery/${prefix}-${Date.now()}.webp`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp', upsert: false })
  if (error) throw new Error('ছবি আপলোড হয়নি: ' + error.message)
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}
