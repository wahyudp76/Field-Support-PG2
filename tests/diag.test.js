/* =====================================================================
 *  Uji prasyarat Tahap 3c: diagnostik payload OPS-IN (?diag=1)
 *  Jalankan: node tests/diag.test.js  (atau node tests/run-all.js)
 *
 *  Yang dibuktikan:
 *    - ?diag=1 hanya aktif bila sengaja ditulis di URL (tidak tersimpan)
 *    - tanpa ?diag=1 TIDAK ada pengukuran sama sekali
 *    - kanal baca tetap CSV; yang dicatat hanya nama sheet + ukuran byte
 *    - laporan bisa di-reset dan diurutkan tanpa mengubah DataLayer.fetchAll
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };

const cfgSrc = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8');
const dataSrc = fs.readFileSync(path.join(ROOT, 'assets/js/data.js'), 'utf8');

/* ---------- 1. Helper murni di config.js ---------- */
const cfgSb = { window: {} };
vm.createContext(cfgSb);
vm.runInContext(cfgSrc, cfgSb, { filename: 'config.js' });
const CFG = cfgSb.window.APP_CONFIG;
const dq = CFG.diagFromQuery;

console.log('\n== 1. Aturan ?diag=1 (murni, tanpa DOM) ==');
ok(typeof dq === 'function', 'APP_CONFIG.diagFromQuery tersedia');
ok(dq('?diag=1') === true, '?diag=1 → aktif');
ok(dq('?auto=10&diag=1') === true, 'bisa dipadukan dengan ?auto=');
ok(dq('') === false, 'tanpa parameter → nonaktif (bawaan)');
ok(dq('?diag=0') === false, '?diag=0 → nonaktif');
ok(dq('?diag=11') === false, 'nilai lain tidak dianggap aktif');
ok(dq('?diagnostic=1') === false, 'nama parameter mirip tidak aktif');
ok(CFG.autoRefreshMs === 0, 'autoRefreshMs masih 0 (sinkron manual)');
ok(CFG.fetchPriority && CFG.fetchPriority['Sumber Air'] === 'high', 'hint prioritas unduh tidak berubah');

/* ---------- 2. data.js di vm dengan fetch tiruan ---------- */
function makeEnv(search) {
  const calls = [];
  const sb = {
    console: { info: () => {}, table: () => {}, log: () => {}, warn: () => {} },
    location: { search: search },
    Blob: Blob,
    AbortController: AbortController,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    fetch: async url => {
      calls.push(String(url));
      return { ok: true, status: 200, text: async () => 'Kode,Nilai\nA,1\nB,2\n' };
    },
    APP_CONFIG: {
      spreadsheetId: 'SALINAN-UJI',
      csvUrl: function (n) { return 'https://docs.example.test/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent(n) + '&t=' + Date.now(); },
      sheets: { detail: { name: 'Detail Terpasang', endHeader: null, mustCols: [] } },
      fetchPriority: {},
      nonComponentCols: {},
      synonyms: {},
      domains: {},
      dripCommodities: [],
      diagFromQuery: dq
    }
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(dataSrc, sb, { filename: 'data.js' });
  return { sb, calls };
}

(async () => {
  console.log('\n== 2. Pengukuran hanya saat ?diag=1 ==');
  const on = makeEnv('?diag=1');
  ok(on.sb.DataLayer.diagOn() === true, 'diagOn() true pada ?diag=1');
  ok(on.sb.DataLayer.diagReport().enabled === true, 'laporan menandai mode aktif');
  ok(on.sb.DataLayer.diagReport().rows.length === 0, 'belum ada unduhan → 0 baris');
  await on.sb.DataLayer.fetchSheet('detail');
  const rep = on.sb.DataLayer.diagReport();
  ok(rep.sheets === 1, 'satu unduhan sheet fisik tercatat', JSON.stringify(rep));
  ok(rep.rows[0] && rep.rows[0].label === 'Detail Terpasang', 'nama sheet tercatat');
  ok(rep.total > 0 && rep.rows[0].bytes > 0, 'ukuran byte > 0');
  ok(rep.rows[0].chars >= rep.rows[0].bytes, 'chars ≥ bytes (UTF-8)');
  ok(on.calls.length === 1 && on.calls[0].indexOf('tqx=out:csv') >= 0, 'URL baca TETAP gviz CSV');
  on.sb.DataLayer.diagReset();
  ok(on.sb.DataLayer.diagReport().rows.length === 0, 'diagReset() mengosongkan laporan');

  console.log('\n== 3. Bawaan tetap tidak berubah ==');
  const off = makeEnv('');
  ok(off.sb.DataLayer.diagOn() === false, 'diagOn() false tanpa parameter');
  await off.sb.DataLayer.fetchSheet('detail');
  ok(off.sb.DataLayer.diagReport().rows.length === 0, 'tanpa ?diag=1 → NOL pengukuran');
  ok(off.sb.DataLayer.diagReport().enabled === false, 'laporan tetap menandai nonaktif');
  ok(off.calls.length === 1, 'fetch tetap berjalan normal (tidak ada skip/error)');
  ok(typeof off.sb.DataLayer.fetchAll === 'function', 'fetchAll() tetap tersedia');

  console.log('\n============ HASIL DIAGNOSTIK: ' + pass + ' lulus, ' + fail + ' gagal ============');
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
