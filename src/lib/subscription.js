// subscription-এর সাধারণ হিসাব (কাস্টমার ও অ্যাডমিন দুই জায়গাতেই)
export const FREQ = { daily: 'প্রতিদিন', weekly: 'সাপ্তাহিক', monthly: 'মাসিক' }

export const todayDhaka = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })

const utc = (d) => new Date(d + 'T00:00:00Z')
const iso = (d) => d.toISOString().slice(0, 10)
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000)
export const bnDate = (d) => utc(d).toLocaleDateString('bn-BD', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })

// শুরুর দিনসহ গোনা: ৭ দিন = শুরু + ৬। মাস: পরের মাসের একই তারিখের আগের দিন।
export function endDate(start, unit, n) {
  const d = utc(start)
  if (unit === 'day') d.setUTCDate(d.getUTCDate() + n - 1)
  else {
    const day = d.getUTCDate()
    d.setUTCDate(1)
    d.setUTCMonth(d.getUTCMonth() + n)
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
    // ৩১ জানুয়ারি থেকে ১ মাস = ফেব্রুয়ারির শেষ দিন
    if (day > last) d.setUTCDate(last)
    else d.setUTCDate(day - 1)
  }
  return iso(d)
}
