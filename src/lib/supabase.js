import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anon) {
  console.warn('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY পাওয়া যায়নি — .env দেখুন।')
}

export const supabase = createClient(url || 'https://placeholder.supabase.co', anon || 'placeholder', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, // Google থেকে ফেরা শুধু customerAuth.js সামলায়
})

export const BUCKET = 'product-images'

// পাবলিক URL থেকে Storage-এর ভেতরের path বের করা (পুরনো ছবি মুছতে)
export function pathFromPublicUrl(publicUrl) {
  if (!publicUrl) return null
  const marker = `/storage/v1/object/public/${BUCKET}/`
  const i = publicUrl.indexOf(marker)
  if (i === -1) return null
  return decodeURIComponent(publicUrl.slice(i + marker.length))
}
