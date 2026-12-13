/* =====================================================================
 *  Uji PRIORITAS UNDUH (Tahap 3, offline, tanpa jaringan)
 *  Jalankan: node tests/fetch-priority.test.js  (atau node tests/run-all.js)
 *
 *  Menjalankan config.js + data.js sungguhan di vm dengan `fetch` tiruan,
 *  lalu memeriksa:
 *   - sheet terbesar (Sumber Air) dimulai lebih dulu & ber-`priority:'high'`
 *   - sheet lain TIDAK berubah opsinya (cache/signal tetap)
 *   - memo 5 detik tetap mencegah unduh ganda sheet fisik yang sama
 *   - semua 12 key tetap kembali, tanpa error, dengan isi yang sama
 *
 *  CSV tiruan dibuat dari snapshot header di tests/fixtures/headers.json,
 *  jadi tes ini ikut menjaga kontrak sheet.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/headers.json'), 'utf8'));
const cell = v => { const s = String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function csvFor(sheetName) {
  const h = fixture[sheetName];
  if (!h) throw new Error('Header untuk sheet "' + sheetName + '" tidak ada di fixtures/headers.json');
  return h.map(cell).join(',') + '\n' + h.map(() => '').join(',') + '\n';
}
function sheetOf(url) {
  const m = String(url).match(/[?&]sheet=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : '(tanpa nama sheet)';
}

/* ---------- siapkan lingkungan browser tiruan ---------- */
const calls = [];
const sandbox = {
  window: {}, console,
  fetch: async (url, opts) => {
    const sheet = sheetOf(url);
    calls.push({ url: String(url), opts: Object.assign({}, opts), sheet });
    return { ok: true, status: 200, text: async () => csvFor(sheet) };
  },
  AbortController, setTimeout, clearTimeout
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8'), sandbox);
const CFG = sandbox.window.APP_CONFIG;
sandbox.APP_CONFIG = CFG; // data.js memakai APP_CONFIG sebagai variabel global
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/data.js'), 'utf8'), sandbox);
const DataLayer = sandbox.window.DataLayer;

(async () => {
  console.log('\n== 1. Konfigurasi prioritas aman & dikenal ==');
  const pri = CFG.fetchPriority || {};
  ok(Object.keys(pri).length > 0, 'config.fetchPriority terisi');
  const physical = new Set(Object.values(CFG.sheets).map(s => s.name));
  ok(Object.keys(pri).every(n => physical.has(n)), 'setiap nama sheet berprioritas ada di config.sheets', Object.keys(pri).join(', '));
  ok(Object.values(pri).every(v => ['high', 'low', 'auto'].includes(v)), 'nilai priority valid (high/low/auto)');
  ok(pri['Sumber Air'] === 'high', 'Sumber Air (sheet terbesar) berprioritas high', String(pri['Sumber Air']));
  ok(CFG.autoRefreshMs === 0, 'autoRefreshMs tetap 0 (tidak ada auto-sync baru)');

  console.log('\n== 2. fetchAll() berjalan tanpa perubahan hasil ==');
  let out = null, err = null;
  try { out = await DataLayer.fetchAll(); } catch (e) { err = e; }
  ok(!err, 'fetchAll() tidak melempar error', err && err.message);
  if (!out) { console.log('\n== TIDAK DAPAT LANJUT ==\n'); process.exit(1); }
  const keys = Object.keys(CFG.sheets);
  ok(Object.keys(out.sheets).length === keys.length, `${keys.length} key kembali`, String(Object.keys(out.sheets).length));
  ok(keys.every(k => Object.prototype.hasOwnProperty.call(out.sheets, k)), 'semua key lama tetap ada (urutan objek boleh berubah)');
  const broken = Object.entries(out.sheets).filter(([, s]) => s.error);
  ok(broken.length === 0, 'tidak ada sheet yang error', broken.map(([k, s]) => k + ': ' + s.error).join(' | '));
  ok(keys.every(k => Array.isArray(out.sheets[k].rows) && Array.isArray(out.sheets[k].headers)), 'tiap sheet punya headers & rows (tipe tidak berubah)');
  ok(keys.every(k => out.sheets[k].headers.length > 0), 'tidak ada header yang hilang akibat prioritas');
  ok(Object.prototype.toString.call(out.generatedAt) === '[object Date]', 'generatedAt tetap berupa Date (lintas realm vm)');

  console.log('\n== 3. Prioritas diterapkan tanpa mengubah opsi fetch lain ==');
  ok(calls.length > 0, 'fetch dipanggil', String(calls.length));
  ok(calls[0].sheet === 'Sumber Air', 'unduhan PERTAMA = Sumber Air', calls[0].sheet);
  const hi = calls.filter(c => pri[c.sheet]);
  ok(hi.length > 0, 'ada panggilan untuk sheet berprioritas');
  ok(hi.every(c => c.opts.priority === pri[c.sheet]), "opsi fetch memuat priority sesuai konfigurasi", hi.map(c => c.sheet + '=' + c.opts.priority).join(', '));
  ok(calls.filter(c => !pri[c.sheet]).every(c => !('priority' in c.opts)), 'sheet lain TIDAK ditambahi opsi priority (perilaku lama utuh)');
  ok(calls.every(c => c.opts.cache === 'no-store'), 'semua panggilan tetap cache:no-store');
  ok(calls.every(c => c.opts.signal && typeof c.opts.signal === 'object'), 'semua panggilan tetap punya signal timeout');
  ok(calls.every(c => c.url.includes('/gviz/tq?tqx=out:csv&sheet=')), 'URL/kanal baca tidak berubah (masih gviz CSV)');

  console.log('\n== 4. Dedup unduhan sheet fisik tidak rusak ==');
  const uniq = new Set(calls.map(c => c.sheet));
  ok(uniq.size === 10, '10 sheet fisik diunduh (3 key Unit Pendukung tetap 1 unduhan)', String(uniq.size));
  const dupes = Object.entries(calls.reduce((m, c) => { m[c.sheet] = (m[c.sheet] || 0) + 1; return m; }, {})).filter(([, n]) => n > 1);
  ok(dupes.length === 0, 'tidak ada sheet fisik yang diunduh dua kali', dupes.map(([s, n]) => s + '×' + n).join(', '));

  console.log('\n== 5. Urutan hasil dipetakan ulang berdasarkan key (bukan indeks) ==');
  ok(out.sheets['Sumber Air'] === undefined, 'hasil tidak pernah diindeks berdasarkan nama sheet');
  ok(out.sheets.sumber && out.sheets.sumber.name === 'Sumber Air', 'out.sheets.sumber benar-benar berisi sheet Sumber Air');
  ok(out.sheets.detail && out.sheets.detail.name === 'Detail Terpasang', 'out.sheets.detail tetap benar');
  ok(out.sheets.aktwil && out.sheets.pendukung && out.sheets.bergerak, '3 key blok Unit Pendukung tetap terisi');

  console.log('\n============ HASIL PRIORITAS: ' + pass + ' lulus, ' + fail + ' gagal ============');
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
