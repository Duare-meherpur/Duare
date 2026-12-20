/* DUARE SW v6 - app shell only, never cache Supabase / orders */

const CACHE = 'duare-v10';

const CORE = ['./', './index.html', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  // DUARE: index ছাড়া অন্য .html পেজ (আলাদা অ্যাপের পেজ) cache/fallback থেকে নয়, সরাসরি নেটওয়ার্ক থেকে
  try{
    var __duareUrl=new URL(e.request.url);
    var __duareHtmlPage=__duareUrl.pathname.endsWith('.html')&&!__duareUrl.pathname.endsWith('/index.html');
    var __duareRefPath='';try{__duareRefPath=new URL(e.request.referrer).pathname}catch(e){}
    var __duareFromHtmlPage=__duareRefPath.endsWith('.html')&&!__duareRefPath.endsWith('/index.html');
    if(e.request.method==='GET'&&((e.request.mode==='navigate'&&__duareHtmlPage)||(__duareFromHtmlPage&&['script','style','worker'].indexOf(e.request.destination)>=0))){
      e.respondWith(fetch(e.request).catch(function(){return new Response('Offline. Internet chalu kore abar khulun.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}));
      return;
    }
  }catch(e){}

  const url = new URL(e.request.url);

  if (e.request.method !== 'GET') return;
  if (url.pathname.endsWith()) return;
  if (url.hostname.includes('supabase.co') || url.pathname.includes('/rest/') || url.pathname.includes('/rpc/') || url.search.includes('place_order')) return;

  if (url.origin === self.location.origin && (url.pathname.endsWith('.webmanifest') || /icon-(192|512|maskable-512)\.png$/.test(url.pathname))) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }

  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }

  if (url.origin === self.location.origin && /\.(js|css|png|jpg|jpeg|webp|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then((cached) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      }).catch(() => cached);
      return cached || net;
    }));
  }
});
