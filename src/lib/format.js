// ---------- সংখ্যা: বাংলা <-> ইংরেজি ----------
const BN = ['০','১','২','৩','৪','৫','৬','৭','৮','৯']
const BN_MAP = { '০':'0','১':'1','২':'2','৩':'3','৪':'4','৫':'5','৬':'6','৭':'7','৮':'8','৯':'9' }

export function toEnDigits(s) {
  return String(s ?? '').replace(/[০-৯]/g, (c) => BN_MAP[c])
}
export function toBnDigits(s) {
  return toEnDigits(s).replace(/[0-9]/g, (c) => BN[Number(c)])
}
export function toBnPrice(n) {
  if (n == null || n === '') return ''
  return '৳ ' + toBnDigits(String(n))
}

// ---------- ফোন ----------
export function cleanPhone(raw) {
  // স্পেস, -, () মুছে ফেলা। + রাখা হয় (RPC-তে +৮৮০... গ্রহণযোগ্য)।
  let s = toEnDigits(String(raw ?? '')).replace(/[\s\-()]/g, '')
  return s
}
export function normalizePhone(raw) {
  let s = cleanPhone(raw)
  if (s.startsWith('+880')) return s
  if (s.startsWith('880') && s.length === 13) return '+' + s
  if (s.startsWith('0') && s.length === 11) return '+880' + s.slice(1)
  return s
}
export function isValidBdPhone(raw) {
  const s = normalizePhone(raw)
  // +8801XXXXXXXXX — 01-এর পর 3-9
  return /^\+8801[3-9]\d{8}$/.test(s)
}
export function waPhone(settings) {
  // settings.whatsapp যেমন 01340-848175 -> wa.me-এর জন্য 8801340848175
  const s = cleanPhone(settings?.whatsapp || '')
  if (s.startsWith('+880')) return s.slice(1)
  if (s.startsWith('880')) return s
  if (s.startsWith('0')) return '880' + s.slice(1)
  return s
}

// ---------- সার্চ: বাংলা/ইংরেজি, সাধারণ ভুল সহ্য ----------
// ছোট transliteration ম্যাপ — পুরো transliteration ইঞ্জিন নয়, সাধারণ খোঁজের জন্য যথেষ্ট।
const TRANSLIT = {
  chal: 'চাল', chawl: 'চাল', dal: 'ডাল', daal: 'ডাল', tel: 'তেল', oil: 'তেল',
  chini: 'চিনি', lobon: 'লবণ', lobon2: 'লবন', ata: 'আটা', moyda: 'ময়দা',
  dim: 'ডিম', dudh: 'দুধ', saban: 'সাবান', shampoo: 'শ্যাম্পু',
  mosla: 'মসলা', masala: 'মসলা', holud: 'হলুদ', morich: 'মরিচ',
  peyaj: 'পেঁয়াজ', alu: 'আলু', gas: 'গ্যাস', mombati: 'মোমবাতি',
  khata: 'খাতা', kolom: 'কলম', cha: 'চা', coffee: 'কফি', biscuit: 'বিস্কুট',
}
export function normalizeSearch(s) {
  let x = toEnDigits(String(s ?? '').toLowerCase())
  x = x.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  x = x.replace(/[।.,\-_/()]/g, ' ')
  x = x.replace(/\s+/g, ' ').trim()
  return x
}
function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 99
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1))
  return dp[a.length][b.length]
}
export function matchesSearch(product, rawQuery) {
  const q = normalizeSearch(rawQuery)
  if (!q) return true
  const expanded = TRANSLIT[q] ? q + ' ' + TRANSLIT[q] : q
  const hay = normalizeSearch([product.name, product.brand, product.category, product.description].filter(Boolean).join(' '))
  if (hay.includes(q)) return true
  if (TRANSLIT[q] && hay.includes(normalizeSearch(TRANSLIT[q]))) return true
  // ছোট ভুল সহ্য: প্রতিটি শব্দের সাথে দূরত্ব ১ পর্যন্ত
  const qWords = expanded.split(' ')
  const hWords = hay.split(' ')
  return qWords.every((qw) => qw.length < 3 ? hWords.some((hw) => hw.includes(qw)) : hWords.some((hw) => hw.includes(qw) || levenshtein(hw, qw) <= 1))
}
