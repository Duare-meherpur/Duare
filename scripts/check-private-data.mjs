// GitHub-এ কোনো কাস্টমারের তথ্য ঢুকেছে কিনা দেখে। পাওয়া গেলে ডিপ্লয় বন্ধ হয়।
// চালাতে: node scripts/check-private-data.mjs
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// দোকানের নিজের নম্বর — এগুলো থাকতে পারে
const ALLOWED_PHONES = ['01340848175', '01998179885']
const ALLOWED_EMAILS = ['admin@example.com']
// ডাটা ফাইল (backup, রিপোর্ট) কখনোই repo-তে থাকবে না
const DATA_FILE = /\.(csv|tsv|xls|xlsx|pdf|zip|sqlite|db|dump)$|(^|\/)duare-(backup|report|hisab|repeat)[^/]*$|(^|\/)\.env(\.(?!example)[^/]*)?$/i
const BINARY = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|mp4)$/i

const PHONE = /(?<![0-9])(?:\+?880[- ]?|0)1[3-9][0-9]{2}[- ]?[0-9]{6}(?![0-9])/g
const EMAIL = /[A-Za-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|icloud|example)\.com/gi
const toEnglish = (s) => s.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d))

const problems = []
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
for (const file of files) {
  if (DATA_FILE.test(file)) { problems.push(`${file}: ডাটা ফাইল`); continue }
  if (BINARY.test(file)) continue
  toEnglish(readFileSync(file, 'utf8')).split('\n').forEach((line, i) => {
    // নম্বর বা email নিজে লগে ছাপা হয় না (লগ সবাই দেখতে পারে)
    const phone = (line.match(PHONE) || []).some((m) => !ALLOWED_PHONES.includes('0' + m.replace(/\D/g, '').slice(-10)))
    const email = (line.match(EMAIL) || []).some((m) => !ALLOWED_EMAILS.includes(m.toLowerCase()))
    if (phone) problems.push(`${file}:${i + 1}: অচেনা ফোন নম্বর`)
    if (email) problems.push(`${file}:${i + 1}: অচেনা email`)
  })
}

if (problems.length) {
  console.error('ব্যক্তিগত তথ্য থাকতে পারে, ডিপ্লয় বন্ধ:\n' + problems.join('\n'))
  process.exit(1)
}
console.log(`ঠিক আছে: ${files.length}টা ফাইলে কাস্টমারের তথ্য পাওয়া যায়নি।`)
