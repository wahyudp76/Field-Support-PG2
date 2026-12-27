/* =====================================================================
 *  Uji service worker (offline, tanpa jaringan)
 *  Menjaga agar fallback CSV dari cache ditandai stale dan respons HTTP
 *  429/5xx dapat memakai salinan terakhir tanpa menyamarkan data baru.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };
const URL_CSV = 'https://docs.google.com/spreadsheets/d/test/gviz/tq?tqx=out%3Acsv&sheet=Sumber%20Air&t=123';

function setup({ fetchFn, cached }) {
  const listeners = {};
  const cacheCalls = [];
  const cache = { put: async (key, response) => cacheCalls.push({ key, response }) };
  const context = {
    self: { addEventListener: (name, fn) => { listeners[name] = fn; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: {
      open: async () => cache,
      match: async key => { cacheCalls.push({ match: key }); return cached ? cached.clone() : undefined; },
      keys: async () => [], delete: async () => true
    },
    fetch: fetchFn,
    URL,
    Headers,
    Response,
    location: { origin: 'https://app.test' }
  };
  vm.createContext(context);
  vm.runInContext(SRC, context, { filename: 'sw.js' });
  return {
    cacheCalls,
    request: async url => {
      let result;
      listeners.fetch({
        request: { method: 'GET', url, mode: 'cors' },
        respondWith: promise => { result = Promise.resolve(promise); }
      });
      return result;
    }
  };
}

(async () => {
  console.log('\n== 1. Offline fallback diberi label stale ==');
  {
    const worker = setup({
      fetchFn: async () => { throw new TypeError('offline'); },
      cached: new Response('Kode\nLW08001\n', { status: 200, headers: { 'Content-Type': 'text/csv' } })
    });
    const response = await worker.request(URL_CSV);
    ok(response.status === 200, 'fallback mengembalikan salinan CSV tersimpan');
    ok(response.headers.get('X-FS-Cache') === 'stale', 'fallback menandai X-FS-Cache: stale');
    ok(await response.text() === 'Kode\nLW08001\n', 'body CSV tetap utuh setelah diberi header');
  }

  console.log('\n== 2. 429/5xx memakai cache, selainnya tidak disamarkan ==');
  {
    const worker = setup({
      fetchFn: async () => new Response('upstream error', { status: 503 }),
      cached: new Response('cached csv', { status: 200 })
    });
    const response = await worker.request(URL_CSV);
    ok(response.status === 200 && response.headers.get('X-FS-Cache') === 'stale', 'HTTP 503 menggunakan fallback stale');
    ok(await response.text() === 'cached csv', 'body fallback untuk HTTP 503 tetap dapat dibaca');
  }
  {
    const worker = setup({
      fetchFn: async () => new Response('rate limited', { status: 429 }),
      cached: new Response('cached csv', { status: 200 })
    });
    const response = await worker.request(URL_CSV);
    ok(response.status === 200 && response.headers.get('X-FS-Cache') === 'stale', 'HTTP 429 menggunakan fallback stale');
  }
  {
    const worker = setup({ fetchFn: async () => new Response('upstream error', { status: 503 }), cached: null });
    const response = await worker.request(URL_CSV);
    ok(response.status === 503 && !response.headers.get('X-FS-Cache'), 'HTTP 503 tanpa cache diteruskan ke retry data layer');
  }
  {
    const worker = setup({ fetchFn: async () => new Response('not found', { status: 404 }), cached: new Response('cached csv') });
    const response = await worker.request(URL_CSV);
    ok(response.status === 404 && !response.headers.get('X-FS-Cache'), 'HTTP 404 tetap diteruskan, bukan disamarkan sebagai cache');
  }
  {
    const worker = setup({ fetchFn: async () => new Response('fresh csv', { status: 200 }), cached: null });
    const response = await worker.request(URL_CSV);
    ok(response.status === 200 && !response.headers.get('X-FS-Cache'), 'respons jaringan baru tidak diberi label stale');
    ok(await response.text() === 'fresh csv', 'body jaringan baru tidak berubah');
  }

  console.log(`\n================ HASIL SERVICE WORKER: ${pass} lulus, ${fail} gagal ================`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
