import { supabase, BUCKET, pathFromPublicUrl } from './supabase'

// Storage-এ ফাইলের নাম শুধু ASCII, কোনো স্পেস/স্ল্যাশ/বাংলা নয় —
// নইলে আপলোড / পাবলিক URL ভাঙে। বাংলা নাম থেকে নিরাপদ slug বানানো হয়।
export function safeFileSlug(raw, fallback = 'product') {
  const s = String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return s || fallback
}

// ব্রাউজারে canvas দিয়ে: সর্বোচ্চ maxPx (পণ্যে 400px, ক্যাটাগরি আইকনে 256px), WebP ~75%
// canvas-এ কোনো ব্যাকগ্রাউন্ড রঙ ভরা হয় না, তাই স্বচ্ছ (transparent) ছবির
// স্বচ্ছ অংশ WebP-তেও স্বচ্ছই থাকে।
export async function fileToWebP(file, maxPx = 400) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, w, h)
  const blob = await new Promise((res, rej) => canvas.toBlob((b) => b ? res(b) : rej(new Error('ছবি ছোট করা যায়নি')), 'image/webp', 0.75))
  return blob
}

export async function uploadProductImage(file, productId) {
  const blob = await fileToWebP(file)
  const slug = safeFileSlug(productId, 'product')
  const path = `products/${slug}-${Date.now()}.webp`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp', upsert: false })
  if (error) throw new Error('ছবি আপলোড হয়নি: ' + error.message)
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

// ক্যাটাগরি আইকন: সর্বোচ্চ 256px, একই bucket, categories/ পথে
export async function uploadCategoryIcon(file, categoryId) {
  const blob = await fileToWebP(file, 256)
  const slug = safeFileSlug(categoryId, 'category')
  const path = `categories/${slug}-${Date.now()}.webp`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp', upsert: false })
  if (error) throw new Error('আইকন আপলোড হয়নি: ' + error.message)
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

export async function deleteProductImage(publicUrl) {
  const path = pathFromPublicUrl(publicUrl)
  if (!path) return
  await supabase.storage.from(BUCKET).remove([path])
}

// ক্যাটাগরি আইকন মোছাও একই কাজ: public URL থেকে পথ বের করে Storage থেকে মোছা
export const deleteCategoryIcon = deleteProductImage
