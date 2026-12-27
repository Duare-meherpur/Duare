// কাস্টমারের ঐচ্ছিক Google লগইন।
// আলাদা storageKey — তাই অ্যাডমিন লগইন বা অর্ডারের অদৃশ্য লগইনের সাথে মেশে না।
// কাস্টমারের তথ্য থাকে শুধু Supabase-এ; এই কোডে বা GitHub-এ কিছু জমা হয় না।
import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY

// Google থেকে ভুল নিয়ে ফিরলে বার্তাটা আগে ধরে রাখা
const returnError = typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('error_description') || ''
  : ''

export const customerClient = createClient(url || 'https://placeholder.supabase.co', anon || 'placeholder', {
  auth: { storageKey: 'duare-customer-auth', flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

export const isInAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|; wv\)/i.test(navigator.userAgent)

export function useCustomerAccount() {
  const [user, setUser] = useState(null)
  const [enabled, setEnabled] = useState(false) // Supabase-এ Google চালু থাকলেই বাটন দেখাবে
  const [error, setError] = useState(returnError ? 'লগইন হয়নি: ' + returnError : '')

  useEffect(() => {
    let alive = true
    customerClient.auth.getSession().then(({ data }) => { if (alive) setUser(data?.session?.user || null) })
    const { data: sub } = customerClient.auth.onAuthStateChange((_e, session) => setUser(session?.user || null))
    if (url && anon) {
      fetch(`${url}/auth/v1/settings`, { headers: { apikey: anon } })
        .then((r) => r.json())
        .then((s) => { if (alive) setEnabled(Boolean(s?.external?.google)) })
        .catch(() => {})
    }
    if (returnError) window.history.replaceState(window.history.state, '', window.location.pathname)
    return () => { alive = false; sub?.subscription?.unsubscribe() }
  }, [])

  const login = async () => {
    setError('')
    const { error: e } = await customerClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    })
    if (e) setError('লগইন হয়নি: ' + e.message)
  }

  const logout = () => customerClient.auth.signOut({ scope: 'local' })

  // নাম, ফোন, ঠিকানা কাস্টমারের নিজের অ্যাকাউন্টে রাখা (পরের বার নিজে বসবে)
  const saveProfile = async ({ name, phone, address }) => {
    if (!user) return
    try {
      const { data } = await customerClient.auth.updateUser({ data: { duare: { name, phone, address } } })
      if (data?.user) setUser(data.user)
    } catch { /* না রাখা গেলেও অর্ডার ঠিক থাকবে */ }
  }

  return { user, enabled, error, login, logout, saveProfile }
}
