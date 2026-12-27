/* =====================================================================
 *  REGRESI AUDIT MENYELURUH 13-12-2026 (offline, tanpa jaringan)
 *  Menjaga temuan audit agar tidak hilang diam-diam:
 *   - src= snapshot Trend mengikuti asal data (cache vs sync)
 *   - ukuran halaman dari localStorage disanitasi
 *   - helper murni baru di config.js
 *   - breakpoint mobile / target sentuh / reduced-motion
 *   - versi aset & service worker selalu sepasang
 *  Jalankan: node tests/audit-regression.test.js (atau tests/run-all.js)
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));

const cfgSb = { window: {}, console };
cfgSb.window.window = cfgSb.window;
vm.createContext(cfgSb);
vm.runInContext(read('assets/js/config.js'), cfgSb);
const CFG = cfgSb.window.APP_CONFIG;
const app = read('assets/js/app.js');
const css = read('assets/css/style.css');
const html = read('index.html');
const sw = read('sw.js');

console.log('\n== 1. Helper murni baru (config.js) ==');
ok(typeof CFG.trendSnapshotSrc === 'function', 'trendSnapshotSrc() tersedia');
ok(CFG.trendSnapshotSrc(true) === 'buka', 'cache → src=buka');
ok(CFG.trendSnapshotSrc(false) === 'sync', 'sinkron langsung → src=sync');
ok(CFG.trendSnapshotSrc(undefined) === 'sync', 'tanpa penanda → src=sync');
ok(typeof CFG.pageSizeFromStorage === 'function', 'pageSizeFromStorage() tersedia');
const allowed = [25, 50, 100, 250];
ok(CFG.pageSizeFromStorage('25', allowed) === 25, 'halaman 25 diterima');
ok(CFG.pageSizeFromStorage('250', allowed) === 250, 'halaman 250 diterima');
ok(CFG.pageSizeFromStorage('999', allowed) === 25, 'nilai rusak 999 → 25');
ok(CFG.pageSizeFromStorage('0', allowed) === 25, 'nilai 0 → 25');
ok(CFG.pageSizeFromStorage(null, allowed) === 25, 'null → 25');
ok(CFG.pageSizeFromStorage('Infinity', allowed) === Infinity, "'Infinity' → Semua");
ok(CFG.pageSizeFromStorage('50', null) === 25, 'tanpa daftar allowed → 25 (fail-safe)');

console.log('\n== 2. Perbaikan snapshot Trend & state halaman di app.js ==');
ok(/const fromCache = window\.__fromCache;/.test(app), 'loadData menyimpan penanda cache sebelum reset');
ok(/snapshotTrend\(!!manual, fromCache\)/.test(app), 'fromCache diteruskan ke snapshotTrend');
ok(/function trendSnapshotUrl\(fromCache\)/.test(app), 'trendSnapshotUrl menerima parameter');
ok(/APP_CONFIG\.trendSnapshotSrc/.test(app), 'trendSnapshotUrl memakai helper murni');
ok(!/encodeURIComponent\(window\.__fromCache \? 'buka' : 'sync'\)/.test(app), 'bug src= selalu sync sudah dihapus');
ok(/lebih besar dari tanggal perangkat/.test(app) && /Verifikasi jam\/zona waktu Apps Script/.test(app), 'tanggal Trend masa depan ditandai tanpa mutasi data');
ok(/Volume Real bernilai positif/.test(app) && /ubah status hanya setelah dikonfirmasi/.test(app), 'Belum Ukur + volume positif menjadi peringatan, tidak auto-correct');
ok(/const NUM_PAGE_SIZES = PAGE_SIZES\.filter/.test(app), 'daftar ukuran halaman numerik tersedia');
ok(/const pageSizeFromStorage = \(\) => APP_CONFIG\.pageSizeFromStorage/.test(app), 'pembacaan localStorage disanitasi');
ok(/size: pageSizeFromStorage\(\)/.test(app), 'state awal memakai ukuran tersanitasi');
ok(/state\[k\]\.size = 25;/.test(app), 'fallback select invalid menyelaraskan state ke 25');
ok(/state\[k\]\.size = v === 'Semua' \? Infinity : APP_CONFIG\.pageSizeFromStorage/.test(app), 'perubahan select disanitasi');

console.log('\n== 3. Audit tampilan & stabilitas statis ==');
ok(/@media\(max-width:720px\)/.test(css), 'breakpoint mobile 720px ada');
ok(/@media\(max-width:380px\)/.test(css), 'breakpoint layar sangat kecil 380px ada');
ok(/@media\(pointer:coarse\)/.test(css), 'aturan pointer sentuh ada');
ok(/min-height:44px/.test(css), 'target sentuh utama >= 44px');
ok(/prefers-reduced-motion:reduce/.test(css), 'preferensi kurangi gerakan dihormati');
ok(!/\.tabs\{/.test(css) && !/\.tab\{/.test(css), 'strip tab lama tidak dipakai lagi (v89)');
ok(/\.sidebar\{[^}]*position:fixed/.test(css), 'sidebar desktop menggantikan strip tab');
ok(/@media\(max-width:900px\)[\s\S]*?\.bottom-nav\{display:grid\}/.test(css), 'bottom nav mobile aktif <= 900px');
ok(/scrollbar-width:thin/.test(css), 'indikator gulir sidebar desktop terlihat');
const htmlVers = [...html.matchAll(/\?v=(\d+)/g)].map(m => m[1]);
const swVer = (sw.match(/VERSION\s*=\s*'fs-pg2-v(\d+)'/) || [])[1];
ok(new Set(htmlVers).size === 1, 'semua referensi aset memakai satu versi ?v=', htmlVers.join(','));
ok(htmlVers[0] === swVer, '?v= index.html == VERSION sw.js', `html=${htmlVers[0]} sw=${swVer}`);
ok(Number(swVer) >= 88, 'versi aset sudah dinaikkan ke >= 88', swVer);
ok(exists('tests/ui-smoke.test.js'), 'smoke test UI jsdom tersedia sebagai arsip audit');
ok(exists('docs/AUDIT-MENYELURUH-2026-12-13.md'), 'laporan audit menyeluruh tersedia');

console.log('\n================ HASIL AUDIT-REGRESI: ' + pass + ' lulus, ' + fail + ' gagal ================');
if (fail) process.exit(1);
