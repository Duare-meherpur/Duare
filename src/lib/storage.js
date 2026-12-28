const CART_KEY = 'duare_cart' // পুরনো key-ই রাখা — পুরনো কার্ট হারাবে না
const CUSTOMER_KEY = 'duare_customer'
const ORDERS_KEY = 'duare_past_orders'

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}
export const loadCart = () => {
  const v = read(CART_KEY, [])
  return Array.isArray(v) ? v : []
}
export const saveCart = (cart) => write(CART_KEY, cart)
export const loadCustomer = () => read(CUSTOMER_KEY, { name: '', phone: '', address: '', note: '' })
export const saveCustomer = (c) => write(CUSTOMER_KEY, c)
export const clearCustomer = () => { try { localStorage.removeItem(CUSTOMER_KEY) } catch {} }
export const loadPastOrders = () => read(ORDERS_KEY, [])
// অর্ডারের তালিকা ও ট্র্যাকিং থাকবে, শুধু ব্যক্তিগত তথ্য মোছা হবে
export const forgetPastCustomers = () => write(ORDERS_KEY, loadPastOrders().map(({ customer, ...rest }) => rest))
export const addPastOrder = (order) => {
  const list = loadPastOrders()
  list.unshift(order)
  write(ORDERS_KEY, list.slice(0, 20))
}
