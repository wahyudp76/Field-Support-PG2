/* Service Worker — Field Support Irigasi PG 2
 * - File aplikasi (HTML/CSS/JS): network-first → selalu versi terbaru, fallback cache saat offline
 * - Ikon & library CDN: cache-first (jarang berubah)
 * - Data Google Sheets: network-first, simpan salinan terakhir untuk mode offline */
const VERSION = 'fs-pg2-v91';
const SHELL = ['./', './index.html', './manifest.webmanifest', './assets/css/style.css', './assets/js/config.js', './assets/js/data.js', './assets/js/app.js', './assets/js/edit.js',
  './assets/icons/favicon.svg', './assets/icons/favicon.ico', './assets/icons/favicon-16.png', './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png', './assets/icons/icon-72.png', './assets/icons/icon-96.png', './assets/icons/icon-128.png',
  './assets/icons/icon-144.png', './assets/icons/icon-152.png', './assets/icons/icon-192.png', './assets/icons/icon-384.png', './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-192.png', './assets/icons/icon-maskable-512.png', './assets/icons/logo-white-192.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js', 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== VERSION + '-data').map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // 1) Data spreadsheet → network-first (kunci cache dinormalisasi per sheet, abaikan parameter anti-cache)
  if (url.hostname === 'docs.google.com') {
    const key = url.origin + url.pathname + '?sheet=' + (url.searchParams.get('sheet') || '');
    const staleResponse = r => {
      const headers = new Headers(r.headers);
      headers.set('X-FS-Cache', 'stale');
      headers.delete('content-length');
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers });
    };
    const cachedFallback = () => caches.match(key).then(r => r ? staleResponse(r) : null);
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) caches.open(VERSION + '-data').then(c => c.put(key, r.clone()));
      if (r.status === 429 || r.status >= 500) return cachedFallback().then(cached => cached || r);
      return r;
    }).catch(() => cachedFallback().then(r => r || new Response('', { status: 503, statusText: 'Offline' }))));
    return;
  }
  // 2) Ikon & CDN → cache-first
  const isStatic = url.pathname.includes('/assets/icons/') || url.hostname === 'cdn.jsdelivr.net' || url.hostname.includes('fonts.g');
  if (isStatic) {
    // ignoreSearch: aset di-cache tanpa membedakan parameter versi → update versi tidak menggandakan entri cache
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(c => c || fetch(e.request).then(r => { if (r.ok) caches.open(VERSION).then(x => x.put(e.request, r.clone())); return r; })));
    return;
  }
  // 3) Aplikasi (same-origin) → network-first, fallback cache (abaikan ?v= saat offline)
  if (url.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(e.request, r.clone())); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined))));
  }
});
