// অর্ডার কনফার্ম করার আগের যাচাই পাতা। শুধু দেখায়; অর্ডার পাঠায় App.jsx-এর placeOrder।
import { toBnDigits, toBnPrice } from '../lib/format.js'

const hasPrice = (i) => i.price != null && i.price !== ''
const line = { display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }
const box = { background: '#fff', border: '1px solid #E8DDC8', borderRadius: 12, padding: 12, marginTop: 12 }
const navy = '#102A4A'

export default function OrderReview({ items, customer, delivery, qtyLabel, placing, warning, onEdit, onClose, onConfirm }) {
  const total = Math.round(items.reduce((s, i) => s + (hasPrice(i) ? Number(i.price) * i.qty : 0), 0))
  const priced = items.filter(hasPrice).length

  return (
    <>
      <div className="sheet-head"><h2>অর্ডার যাচাই করুন</h2><button className="close-btn" onClick={onClose} aria-label="বন্ধ করুন">✕</button></div>
      <p className="note" style={{ marginTop: 8 }}>অর্ডার এখনো পাঠানো হয়নি। সব ঠিক থাকলে নিচের বোতামে চাপ দিন।</p>

      <div style={box}>
        <b style={{ color: navy }}>পণ্য ({toBnDigits(items.length)}টি)</b>
        {items.map((i) => (
          <div key={i.id} style={{ ...line, padding: '8px 0', borderBottom: '1px dashed #E8DDC8' }}>
            <span>{i.name}<br /><small className="note">{qtyLabel(i)}</small></span>
            <b style={{ whiteSpace: 'nowrap' }}>{hasPrice(i) ? toBnPrice(Math.round(Number(i.price) * i.qty)) : <small className="note">দাম জানানো হবে</small>}</b>
          </div>
        ))}
        {priced > 0 && (
          <div style={{ ...line, paddingTop: 10, fontSize: 17, color: navy }}>
            <b>পণ্যের মোট দাম</b><b>{toBnPrice(total)}</b>
          </div>
        )}
        {priced < items.length && <p className="note" style={{ marginTop: 6 }}>{priced > 0 ? 'কিছু পণ্যের দাম এই হিসাবে নেই। ' : ''}মোট খরচ আপনাকে জানিয়ে দেওয়া হবে।</p>}
        {delivery && <p className="note" style={{ marginTop: 6 }}>ডেলিভারি চার্জ: <b>{delivery}</b>{priced > 0 ? ' (আলাদা)' : ''}</p>}
        <p className="note" style={{ marginTop: 4 }}>পেমেন্ট: Cash on Delivery (পণ্য হাতে পেয়ে টাকা দিন)</p>
      </div>

      <div style={{ ...box, lineHeight: 1.8 }}>
        <div style={line}><b style={{ color: navy }}>যেখানে পৌঁছাবে</b><button type="button" onClick={onEdit} style={{ border: 0, background: 'transparent', color: '#C2560C', fontWeight: 700, fontSize: 15, padding: '4px 0 4px 12px' }}>✏️ বদলান</button></div>
        <div>নাম: <b>{customer.name}</b></div>
        <div>ফোন: <b>{customer.phone}</b></div>
        <div style={{ overflowWrap: 'anywhere' }}>ঠিকানা: <b>{customer.address}</b></div>
        {customer.note?.trim() && <div style={{ overflowWrap: 'anywhere' }}>মন্তব্য: <b>{customer.note}</b></div>}
      </div>

      {warning}
      <button type="button" className="btn btn-orange btn-block" style={{ marginTop: 14, minHeight: 52, fontSize: 17 }} disabled={placing} onClick={onConfirm}>{placing ? 'অর্ডার পাঠানো হচ্ছে…' : '✓ অর্ডার কনফার্ম করুন'}</button>
      <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} disabled={placing} onClick={onEdit}>← ফিরে যান</button>
    </>
  )
}
