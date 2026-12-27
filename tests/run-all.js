/* =====================================================================
 *  Jalankan seluruh pemeriksaan regresi offline.
 *      node tests/run-all.js
 *  Keluar dengan kode 1 bila ada tes gagal → aman dipakai sebelum push.
 * ===================================================================== */
'use strict';
const cp = require('child_process');
const path = require('path');
const fs = require('fs');

const suites = [
  ['Lapisan data (parser, normalisasi, validasi sheet)', 'data.test.js'],
  ['Cache & fallback service worker', 'service-worker.test.js'],
  ['Kontrak sheet (header & kolom KPI)', 'contract.test.js'],
  ['Prioritas unduh sheet (fetch tiruan)', 'fetch-priority.test.js'],
  ['Auto-sync ops-in (aturan & timer)', 'autosync.test.js'],
  ['Kontrak tulis-balik (dry-run, tanpa jaringan)', 'writeback.test.js'],
  ['Pemeliharaan Apps Script (dry-run spreadsheet tiruan)', 'pemeliharaan.test.js'],
  ['Diagnostik payload ops-in (prasyarat 3c)', 'diag.test.js'],
  ['Integritas build (versi, navigasi, aset, sintaks)', 'static.test.js'],
  ['Regresi audit menyeluruh (helper, snapshot, CSS)', 'audit-regression.test.js'],
  ['PWA cache & palet grafik v91 (ikon, manifest, chart)', 'theme-assets.test.js'],
  ['Regresi performa UI v90 (scroll, charts, canvas)', 'performance.test.js'],
  ['Redesain navigasi v89 (sidebar, bottom nav, ikon inline)', 'nav-redesign.test.js']
];
// Smoke UI butuh jsdom (npm i). Opsional: 13 suite offline bila dependensi belum ada.
if (fs.existsSync(path.join(__dirname, '..', 'node_modules', 'jsdom'))) {
  suites.push(['Smoke UI & tombol desktop/mobile (jsdom)', 'ui-smoke.test.js']);
}

let failed = 0;
for (const [label, file] of suites) {
  console.log('\n──────── ' + label + ' ────────');
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' });
  if (r.status !== 0) { failed++; console.log('  ✖ ' + file + ' GAGAL (exit ' + r.status + ')'); }
}
console.log('\n════════ RINGKASAN: ' + (suites.length - failed) + '/' + suites.length + ' suite lulus ════════');
process.exit(failed ? 1 : 0);
