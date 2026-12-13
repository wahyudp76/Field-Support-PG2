/* =====================================================================
 *  Uji AUTO-SYNC OPS-IN (Tahap 3b, offline, tanpa browser)
 *  Jalankan: node tests/autosync.test.js   (atau node tests/run-all.js)
 *
 *  Dua lapis:
 *   1) fungsi MURNI di config.js: autoSyncFromQuery() & autoSyncGate()
 *   2) perilaku scheduleAuto() yang DIEKSTRAK dari sumber app.js, dijalankan
 *      di vm dengan stub timer/DOM — membuktikan tidak ada timer & tidak ada
 *      sinkron saat auto nonaktif atau tab tersembunyi.
 *
 *  Tujuan utama: bawaan (tanpa ?auto=) TIDAK BOLEH berubah.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };

const cfgSrc = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
const cfgSb = { window: {}, console };
cfgSb.window.window = cfgSb.window;
vm.createContext(cfgSb);
vm.runInContext(cfgSrc, cfgSb);
const CFG = cfgSb.window.APP_CONFIG;

/* Ambil satu deklarasi function utuh dari sumber (penghitung kurung, abaikan string & komentar //) */
function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return null;
  let depth = 0, quote = null, esc = false;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '/' && src[i + 1] === '/') { const nl = src.indexOf('\n', i); if (nl < 0) break; i = nl; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (!depth) return src.slice(start, i + 1); }
  }
  return null;
}

function harness({ autoMs, hidden = false, formOpen = false }) {
  const log = { scheduled: [], loads: [], cleared: [], info: '' };
  const sb = {
    APP_CONFIG: { autoRefreshMs: autoMs, autoSyncGate: CFG.autoSyncGate },
    document: { hidden },
    editOpen: () => formOpen,
    $: () => ({ set textContent(v) { log.info = v; } }),
    loadData: (...a) => log.loads.push(a),
    clearTimeout: id => log.cleared.push(id),
    setTimeout: (fn, ms) => { log.scheduled.push({ fn, ms }); return log.scheduled.length; },
    timer: null, console
  };
  vm.createContext(sb);
  const src = extractFn(appSrc, 'scheduleAuto');
  if (!src) throw new Error('function scheduleAuto() tidak ditemukan di app.js — perbarui tes ini');
  const fn = vm.runInContext('(' + src + ')', sb);
  sb.scheduleAuto = fn; // untuk panggilan rekursif di dalam fungsi
  return { sb, fn, log };
}

(async () => {
  console.log('\n== 1. Bawaan tetap MATI (tanpa ?auto=) ==');
  ok(CFG.autoRefreshMs === 0, 'config.autoRefreshMs = 0', String(CFG.autoRefreshMs));
  ok(typeof CFG.autoSyncFromQuery === 'function', 'autoSyncFromQuery tersedia');
  ok(typeof CFG.autoSyncGate === 'function', 'autoSyncGate tersedia');
  const q = CFG.autoSyncFromQuery;
  ok(q('') === 0, 'URL tanpa parameter → 0');
  ok(q(null) === 0 && q(undefined) === 0, 'search null/undefined → 0');
  ok(q('?foo=1') === 0, 'parameter lain → 0');
  ok(q('?autox=5') === 0, 'nama mirip (?autox=5) tidak aktif');
  ok(q('?auto=abc') === 0, 'nilai bukan angka → 0');
  ok(q('?auto=0') === 0, '?auto=0 = mati eksplisit');

  console.log('\n== 2. Opt-in dibatasi 5–60 menit ==');
  ok(q('?auto=5') === 300000, '?auto=5 → 300000 ms');
  ok(q('?auto=10') === 600000, '?auto=10 → 600000 ms');
  ok(q('?auto=10&x=1') === 600000, 'parameter lain sesudahnya tidak mengganggu');
  ok(q('?x=1&auto=30') === 1800000, 'parameter di tengah query dikenali');
  ok(q('?auto=1') === 300000, 'di bawah 5 menit dinaikkan ke 5 (hemat kuota)');
  ok(q('?auto=999') === 3600000, 'di atas 60 menit dibatasi 60');

  console.log('\n== 3. Aturan jeda (murni, tanpa DOM) ==');
  const g = CFG.autoSyncGate;
  ok(g(false, false) === '', 'tab terlihat & form tertutup → boleh sinkron');
  ok(g(true, false) === 'hidden', 'tab tersembunyi → ditunda');
  ok(g(false, true) === 'form', 'form tulis-balik terbuka → ditunda');
  ok(g(true, true) === 'hidden', 'keduanya → alasan hidden didahulukan');

  console.log('\n== 4. scheduleAuto(): tidak ada timer saat bawaan / tab tersembunyi ==');
  let h = harness({ autoMs: 0 });
  h.fn(300000);
  ok(h.log.scheduled.length === 0, 'autoRefreshMs = 0 → TIDAK ada timer');
  ok(h.log.loads.length === 0, 'autoRefreshMs = 0 → TIDAK ada loadData');
  ok(h.sb.timer === null, 'timer dibersihkan menjadi null');

  h = harness({ autoMs: 300000, hidden: true });
  h.fn(300000);
  ok(h.log.scheduled.length === 0, 'ops-in AKTIF tapi tab tersembunyi → TIDAK ada timer');
  ok(h.log.loads.length === 0, 'tab tersembunyi → TIDAK ada loadData');

  console.log('\n== 5. scheduleAuto(): jalur normal & penundaan ==');
  h = harness({ autoMs: 300000, hidden: false, formOpen: false });
  h.fn(300000);
  ok(h.log.scheduled.length === 1 && h.log.scheduled[0].ms === 300000, 'ops-in terlihat → 1 timer sesuai jeda');
  h.log.scheduled[0].fn();
  ok(h.log.loads.length === 1 && h.log.loads[0][0] === false, 'timer jalan → loadData(false) (bukan manual)');

  h = harness({ autoMs: 300000, hidden: false, formOpen: true });
  h.fn(300000);
  h.log.scheduled[0].fn();
  ok(h.log.loads.length === 0, 'form terbuka → TIDAK menyinkron (data tidak berubah saat pengguna mengetik)');
  ok(/ditunda/.test(h.log.info), 'pesan penundaan ditampilkan');
  ok(h.log.scheduled.length === 2 && h.log.scheduled[1].ms === 30000, 'dijadwalkan ulang 30 dtk');

  h = harness({ autoMs: 300000, hidden: false, formOpen: false });
  h.fn(300000);
  h.sb.document.hidden = true; // tab disembunyikan SETELAH timer dipasang
  h.log.scheduled[0].fn();
  ok(h.log.loads.length === 0, 'tab sembunyi saat timer berbunyi → TIDAK ada sinkron');
  ok(h.sb.timer === null, 'timer dilepas, bukan dibiarkan berjalan di latar');

  h = harness({ autoMs: 300000 });
  h.fn(300000); h.fn(300000);
  ok(h.log.cleared.length === 2 && h.log.scheduled.length === 2, 'panggilan berurutan membersihkan timer lama (tidak dobel)');

  console.log('\n== 6. Kabel pengaman di app.js (struktural) ==');
  ok(/autoSyncFromQuery\(location\.search\)/.test(appSrc), 'opt-in dibaca dari location.search saat muat');
  ok(/if \(OPTIN_AUTO_MS\) APP_CONFIG\.autoRefreshMs = OPTIN_AUTO_MS/.test(appSrc), 'opt-in hanya menimpa config bila ada');
  ok(/document\.hidden/.test(appSrc), 'app.js memeriksa document.hidden');
  ok(/addEventListener\('visibilitychange'/.test(appSrc), 'listener visibilitychange terpasang');
  ok(/if \(document\.hidden\) \{ clearTimeout\(timer\); timer = null; return; \}/.test(appSrc), 'tab sembunyi → timer dimatikan');
  ok(/const sisa = APP_CONFIG\.autoRefreshMs - \(Date\.now\(\) - lastSyncAt\)/.test(appSrc), 'tab aktif lagi → lanjutkan sisa jeda (bukan langsung sinkron)');
  ok(!/localStorage\.setItem\([^)]*auto/i.test(appSrc), 'opt-in TIDAK disimpan permanen di localStorage');

  console.log('\n============ HASIL AUTO-SYNC: ' + pass + ' lulus, ' + fail + ' gagal ============');
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
