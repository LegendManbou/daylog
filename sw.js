// オフラインでも開けるようにする。オンライン時は常に最新を取りに行く（network-first）。
const CACHE = 'daylog-v4';
const TIMEOUT = 3000; // 電波が弱いときは3秒でキャッシュに切り替える
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const net = fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  });
  const cached = () => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined));
  e.respondWith(new Promise(resolve => {
    let done = false;
    const fallback = () => cached().then(r => { if (r && !done) { done = true; resolve(r); } });
    const t = setTimeout(fallback, TIMEOUT);
    net.then(res => { clearTimeout(t); if (!done) { done = true; resolve(res); } })
      .catch(() => { clearTimeout(t); cached().then(r => { if (!done) { done = true; resolve(r || Response.error()); } }); });
  }));
});
