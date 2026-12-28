import { isInAppBrowser } from '../lib/customerAuth.js'

function GoogleButton({ account }) {
  if (isInAppBrowser()) {
    return <p className="note" style={{ marginTop: 10 }}>Facebook/Messenger-এর ভেতর থেকে Google লগইন হয় না। সাইটটি Chrome-এ খুলুন।</p>
  }
  return (
    <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={account.login}>
      <b style={{ color: '#4285F4', marginRight: 8 }}>G</b>Google দিয়ে লগইন করুন
    </button>
  )
}

// কার্টের ভেতরে ছোট অংশ
export function CartLoginHint({ account }) {
  if (account.user) return <p className="note" style={{ marginTop: 12 }}>✅ লগইন আছেন: {account.user.email}</p>
  if (!account.enabled) return null
  return (
    <div style={{ marginTop: 12 }}>
      <p className="note">লগইন ঐচ্ছিক। লগইন করলে পরের বার নাম, ফোন ও ঠিকানা নিজে বসে যাবে।</p>
      <GoogleButton account={account} />
      {account.error && <div className="msg err" style={{ marginTop: 8 }}>{account.error}</div>}
    </div>
  )
}

export function AccountSheet({ account, onClose, onLogout }) {
  const user = account.user
  return (
    <div className="overlay" onClick={onClose}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div className="sheet-head"><h2>আমার অ্যাকাউন্ট</h2><button className="close-btn" onClick={onClose} aria-label="বন্ধ করুন">✕</button></div>
      {user ? (
        <>
          <p style={{ marginTop: 12, lineHeight: 1.7 }}><b>{user.user_metadata?.full_name || user.user_metadata?.duare?.name || ''}</b><br />{user.email}</p>
          <p className="note" style={{ marginTop: 8 }}>অর্ডার দিলে নাম, ফোন ও ঠিকানা এই অ্যাকাউন্টে মনে থাকবে।</p>
          <button type="button" className="btn btn-navy btn-block" style={{ marginTop: 12 }} onClick={onLogout}>লগআউট</button>
        </>
      ) : (
        <>
          <p style={{ marginTop: 12, lineHeight: 1.7 }}>লগইন <b>ঐচ্ছিক</b>। লগইন ছাড়াও আগের মতো অর্ডার করতে পারবেন।</p>
          <p className="note" style={{ marginTop: 8 }}>লগইন করলে আপনার নাম, ইমেইল, ফোন ও ঠিকানা আমাদের সুরক্ষিত ডাটাবেসে থাকবে, যাতে পরের বার আবার লিখতে না হয়। দোকানের অ্যাডমিন এই তথ্য ও আপনার অর্ডার দেখতে পারবেন।</p>
          <GoogleButton account={account} />
        </>
      )}
      {account.error && <div className="msg err" style={{ marginTop: 10 }}>{account.error}</div>}
    </div></div>
  )
}
