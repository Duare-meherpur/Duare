// কাস্টমারের অদৃশ্য লগইন (anonymous sign-in)।
// ডিজাইনে কিছু বদলায় না, কাস্টমারকে কিছু টাইপ করতে হয় না।
// এই লগইন দিয়েই সার্ভার বোঝে কোন অর্ডার কার।

export async function ensureCustomerSession(supabase) {
  const { data } = await supabase.auth.getSession()
  if (data?.session?.user) return data.session
  const { data: anon, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return anon.session
}

// App.jsx-এ supabase.rpc('place_order', {...})-এর বদলে এটা বসে
export async function placeOrderRpc(supabase, args) {
  await ensureCustomerSession(supabase)
  return supabase.rpc('place_order', args)
}

// OrderTrack.jsx-এ আগের get_order_tracking-এর বদলে এটা বসে।
// শুধু লিংক থাকলেই হবে না, যে ফোন/ব্রাউজার থেকে অর্ডার হয়েছে
// সেখান থেকেই ট্র্যাকিং দেখা যাবে (সার্ভার মালিক যাচাই করে)।
export async function getMyOrderRpc(supabase, args) {
  await ensureCustomerSession(supabase)
  const uuid = args?.p_order_uuid || args?.p_token || args?.token || args
  return supabase.rpc('get_my_order', { p_order_uuid: String(uuid || '') })
}
