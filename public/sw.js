/* DUARE SW v2 - app shell only, never cache Supabase / orders */
const CACHE = 'duare-v7';
const CORE = ['./', './index.html', './splash_logo.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const duareRequestUrl = new URL(e.request.url)
  if (duareRequestUrl.pathname.endsWith('/admin.html')) return

  if (duareRequestUrl.pathname.endsWith('.webmanifest')) { e.respondWith(fetch(e.request, { cache: 'no-store' })); return; }

  const url = new URL(e.request.url);
  // Supabase / API / RPC / POST - never cache
  if (e.request.method !== 'GET') return;
  if (url.hostname.includes('supabase.co') || url.pathname.includes('/rest/') || url.pathname.includes('/rpc/') || url.search.includes('place_order')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  // Manifest: network-first (never old theme color)
if (url.origin === self.location.origin && url.pathname.endsWith('.webmanifest')) {
  e.respondWith(fetch(e.request.url, { cache: 'no-store' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
  return;
}
// Static: stale-while-revalidate, images + JS/CSS only
  if (url.origin === self.location.origin && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.png') || url.pathname.endsWith('.jpg') || url.pathname.endsWith('.webp'))) {
    e.respondWith(caches.match(e.request).then((cached) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      }).catch(() => cached);
      return cached || net;
    }));
  }
});
