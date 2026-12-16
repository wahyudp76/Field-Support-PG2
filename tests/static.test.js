/* =====================================================================
 *  Uji STATIS / integritas build (offline, tanpa jaringan)
 *  Jalankan: node tests/static.test.js   (atau node tests/run-all.js)
 *
 *  Menjaga hal-hal yang pernah menimbulkan bug diam-diam:
 *   - versi aset ?v=NN di index.html tidak sama dengan VERSION sw.js (AUD-11)
 *   - tab ada di navigasi tetapi tidak punya <section class="view"> (AUD-13)
 *   - shortcut manifest menunjuk tab yang sudah dihapus
 *   - aset/service worker menunjuk file yang tidak ada
 *   - file JS tidak lolos `node --check`
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));

console.log('\n== 1. Sintaks seluruh JavaScript ==');
['assets/js/config.js', 'assets/js/data.js', 'assets/js/edit.js', 'assets/js/app.js', 'sw.js',
 'tests/data.test.js', 'tests/contract.test.js', 'tests/fetch-priority.test.js', 'tests/autosync.test.js', 'tests/writeback.test.js', 'tests/pemeliharaan.test.js', 'tests/diag.test.js', 'tests/static.test.js', 'tests/run-all.js', 'tests/audit-regression.test.js', 'tests/nav-redesign.test.js',
 'tests/ui-smoke.test.js', 'tests/theme-assets.test.js', 'tests/performance.test.js'].forEach(f => {
  let err = null;
  try { cp.execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'pipe' }); } catch (e) { err = String(e.stderr || e.message); }
  ok(!err, f + ' lolos node --check', err);
});

const html = read('index.html');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));

console.log('\n== 2. Versi aset & service worker (AUD-11) ==');
const htmlVers = [...new Set([...html.matchAll(/\?v=(\d+)/g)].map(m => m[1]))];
const swVer = (sw.match(/VERSION\s*=\s*'fs-pg2-v(\d+)'/) || [])[1];
ok(htmlVers.length === 1, 'index.html memakai satu nomor versi aset', htmlVers.join(', '));
ok(!!swVer, 'sw.js memuat VERSION fs-pg2-vNN');
ok(swVer && htmlVers[0] === swVer, '?v= di index.html == VERSION di sw.js', `html=${htmlVers[0]} sw=${swVer}`);
ok(/ignoreSearch:\s*true/.test(sw), 'sw.js memakai ignoreSearch untuk aset statis');

console.log('\n== 3. Aset yang dirujuk benar-benar ada ==');
const localRefs = [...html.matchAll(/(?:src|href)="(assets\/[^"?#]+)(?:\?[^"]*)?"/g)].map(m => m[1]);
const uniqRefs = [...new Set(localRefs)];
ok(uniqRefs.length >= 5, 'referensi aset lokal terdeteksi', String(uniqRefs.length));
uniqRefs.forEach(f => ok(exists(f), 'ada: ' + f));
const scripts = [...html.matchAll(/<script[^>]+src="(assets\/js\/[^"?#]+)(?:\?[^"]*)?"/g)].map(m => m[1]);
ok(scripts.length === 4 && scripts.includes('assets/js/config.js') && scripts.includes('assets/js/data.js') &&
   scripts.includes('assets/js/edit.js') && scripts.includes('assets/js/app.js'), '4 modul JS dimuat berurutan (config → data → edit → app)');
const shell = (sw.match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || '';
const shellLocal = [...shell.matchAll(/'(\.\/[^']+)'/g)].map(m => m[1].replace(/^\.\//, ''));
shellLocal.forEach(f => ok(exists(f) || f === '' || f === 'manifest.webmanifest', 'shell: ' + f));
manifest.icons.forEach(i => ok(exists(i.src.split('?')[0]), 'ikon manifest: ' + i.src.split('?')[0]));
ok(manifest.icons.every(i => /\?v=90$/.test(i.src)), 'seluruh URL ikon PWA memakai versi cache-busting v90');

console.log('\n== 4. Navigasi, view & shortcut manifest ==');
const sidebar = (html.match(/<nav class="sidebar"[\s\S]*?<\/nav>/) || [])[0] || '';
const tabs = [...sidebar.matchAll(/class="[^"]*nav-item[^"]*"\s+data-tab="([^"]+)"/g)].map(m => m[1]);
const views = [...html.matchAll(/id="view-([a-z]+)"/g)].map(m => m[1]);
ok(tabs.length === 10, 'jumlah item navigasi sidebar = 10', String(tabs.length));
ok(new Set(tabs).size === 10, 'ID item navigasi sidebar unik');
ok(!/class="tabs"/.test(html), 'strip tab lama sudah dihapus');
ok(views.includes('overview'), 'Overview punya view statis di index.html');
tabs.forEach(t => ok(t === 'overview' || views.includes(t), `halaman "${t}" punya #view-${t}`));
const badShortcuts = manifest.shortcuts.filter(s => {
  const m = (s.url || '').match(/#([a-z]+)$/);
  return !m || !tabs.includes(m[1]);
});
ok(badShortcuts.length === 0, 'semua shortcut manifest menunjuk halaman yang ada', badShortcuts.map(s => s.url).join(', '));
ok(manifest.start_url === '/Field-Support-PG2/' && manifest.scope === '/Field-Support-PG2/', 'start_url/scope manifest sesuai GitHub Pages');

console.log('\n== 5. Kebersihan UI (regresi audit) ==');
ok(!/id="themeBtn"/.test(html), 'tombol tema mati tidak ada lagi (AUD-10)');
ok(/<noscript>/.test(html), 'pesan <noscript> tersedia (AUD-16)');
ok(/id="toast"[^>]*role="status"/.test(html), 'toast punya role=status (AUD-09)');
ok(/data-theme="light"/.test(html), 'tema bawaan light-aurora');
ok(/id="issuesBtn"/.test(html) && /id="rptBtn"/.test(html) && /id="gsBtn"/.test(html) && /id="refreshBtn"/.test(html),
  'tombol header utama lengkap (peringatan / ringkasan / cari / sync)');
ok(/autoRefreshMs:\s*0/.test(read('assets/js/config.js')), 'tanpa auto-refresh (kebijakan saat ini)');
ok(/version:\s*17/.test(read('apps-script/Code.gs')), 'Code.gs melaporkan versi 17');
ok(/fetchPriority:\s*\{/.test(read('assets/js/config.js')), 'config.fetchPriority tersedia (Tahap 3a)');
ok(/opts\.priority\s*=\s*priority/.test(read('assets/js/data.js')), 'data.js meneruskan hint priority ke fetch');
ok(/autoSyncFromQuery:/.test(read('assets/js/config.js')) && /autoSyncGate:/.test(read('assets/js/config.js')), 'helper auto-sync ops-in tersedia (Tahap 3b)');
ok(/autoRefreshMs:\s*0/.test(read('assets/js/config.js')), 'bawaan auto-sync TETAP nonaktif');
const appJs = read('assets/js/app.js');
ok(!/defaultFilters:\s*\{\s*Wil:\s*\['AW08'/.test(appJs), 'Detail TIDAK lagi memfilter AW08–AW15 sebagai bawaan (semua wilayah tampil)');
ok(/defaultFilters:\s*\{\s*PG:\s*\['PG2'\]/.test(appJs), 'Sumber Air tetap berfilter bawaan PG2');
ok(exists('apps-script/PEMELIHARAAN-DATA-2026-12-13.gs') && exists('docs/PANDUAN-APPS-SCRIPT-2026-12-13.md'),
  'berkas pemeliharaan Apps Script & panduan pemasangan tersedia');
const pemGs = read('apps-script/PEMELIHARAAN-DATA-2026-12-13.gs');
ok(/function pem_ss_/.test(pemGs) && /openById\(PEM_SPREADSHEET_ID\)/.test(pemGs),
  'skrip pemeliharaan aman untuk project Apps Script standalone');
ok(/Cannot read properties of null/.test(read('docs/PANDUAN-APPS-SCRIPT-2026-12-13.md')),
  'panduan memuat troubleshooting error getActiveSpreadsheet null');
ok(/kolom bertipe|typed column|menetapkan format nomor/.test(read('docs/PANDUAN-APPS-SCRIPT-2026-12-13.md')),
  'panduan memuat troubleshooting kolom bertipe / format ditolak');

console.log('\n== 6. CI/CD & prasyarat 3c ==');
const wf = read('.github/workflows/pages.yml');
const wfPatch = 'docs/PATCH-PAGES-NODE24-2026-12-13.diff';
ok(/actions\/checkout@v7/.test(wf) && /actions\/configure-pages@v6/.test(wf) &&
   /actions\/upload-pages-artifact@v5/.test(wf) && /actions\/deploy-pages@v5/.test(wf),
  'workflow Pages memakai aksi native Node 24 (bebas warning Node 20)');
ok(/include-hidden-files:\s*true/.test(wf) && exists(wfPatch),
  '.nojekyll ter-upload & arsip patch upgrade disimpan');
ok(exists('.nojekyll'), 'berkas .nojekyll ada di repo');
ok(/diagFromQuery/.test(read('assets/js/config.js')) && /diagFromQuery\(location\.search\)/.test(read('assets/js/app.js')),
  'diagnostik payload ?diag=1 terpasang di config & app');
ok(/diag\.rows\.push/.test(read('assets/js/data.js')) && /function diagReport/.test(read('assets/js/data.js')),
  'data.js mengukur byte tanpa mengubah parser CSV');
ok(!/tqx=out:json/.test(read('assets/js/config.js')) && !/tqx=out:json/.test(read('assets/js/data.js')),
  'kanal baca DEFAULT tetap gviz CSV (belum pindah JSON)');

console.log('\n================ HASIL STATIS: ' + pass + ' lulus, ' + fail + ' gagal ================');
if (fail) process.exit(1);
