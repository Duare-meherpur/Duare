import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { supabase } from './lib/supabase.js'
import AdminPanel from './components/AdminPanel.jsx'
import './index.css'
import './admin.css';
import './admin-clean.css';
import './admin-design.js';

const DEFAULT_SETTINGS = {
  whatsapp: '01340-848175', phone: '01998-179885', delivery: '১০-৩০ টাকা',
  heroTitle: 'নিত্যপ্রয়োজনীয় সবকিছু,\nএক ফোনেই', heroSubtitle: '',
  heroLine: '', logoText: 'DUARE', footerText: 'দুয়ারে পৌঁছে যাবে',
  theme: 'orange', showHero: true, showCategories: true, showPopular: true,
  showSearch: true, showDelivery: true, showFooter: true,
  detailPage: true, quickAdd: true, showPrice: true,
}

function AdminRoot() {
  const [settings, setSettings] = useState(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data } = await supabase.from('app_settings').select('value').eq('key', 'settings').maybeSingle()
      if (alive) setSettings({ ...DEFAULT_SETTINGS, ...(data?.value || {}) })
    })()
    return () => { alive = false }
  }, [])

  // ১৫ মিনিট কোনো tap / click / key / scroll না হলে এই browser থেকে logout
  useEffect(() => {
    const LIMIT = 15 * 60 * 1000
    let lastActivity = Date.now()
    const markActive = () => { lastActivity = Date.now() }
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll']
    events.forEach((e) => window.addEventListener(e, markActive, { passive: true }))
    const check = async () => {
      if (Date.now() - lastActivity < LIMIT) return
      const { data } = await supabase.auth.getSession()
      if (data.session) await supabase.auth.signOut({ scope: 'local' })
      lastActivity = Date.now()
    }
    const timer = setInterval(check, 30000)
    window.addEventListener('focus', check)
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) lastActivity = Date.now()
    })
    return () => {
      events.forEach((e) => window.removeEventListener(e, markActive))
      clearInterval(timer)
      window.removeEventListener('focus', check)
      sub.subscription.unsubscribe()
    }
  }, [])

  if (!settings) return <div className="admin"><p className="note">লোড হচ্ছে…</p></div>
  return <AdminPanel settings={settings} onClose={() => { window.location.href = './' }} />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AdminRoot />
  </StrictMode>,
)
