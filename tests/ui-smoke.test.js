/* =====================================================================
 *  SMOKE TEST UI / TOMBOL — jsdom, OFFLINE, TANPA JARINGAN & TANPA TULIS
 *  Menjalankan config.js → data.js → app.js → edit.js dengan CSV tiruan,
 *  lalu mengklik tombol header, 10 halaman, filter, sort, pager, modal, export,
 *  Sync, dan peta pada lebar desktop 1440 px serta mobile 375 px.
 *
 *  Dependensi opsional:  npm i --no-save jsdom@24
 *  Jalankan:             node tests/ui-smoke.test.js
 *  Bila jsdom tidak ada  → SKIP (exit 0), tidak menggagalkan tests/run-all.js.
 *
 *  PENTING: semua fetch dicegat. Tidak ada POST ke Web App, tidak ada
 *  ?action=snapshot nyata, tidak ada perubahan spreadsheet produksi.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (_) { console.log('SKIP ui-smoke: jsdom belum terpasang (npm i --no-save jsdom@24)'); process.exit(0); }
const H = require('./fixtures/headers.json');

const escCSV = v => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = (headers, rows) => [headers.map(escCSV).join(','), ...rows.map(r => r.map(escCSV).join(','))].join('\r\n');
const val = (h, o = {}) => {
  if (Object.prototype.hasOwnProperty.call(o, h)) return o[h];
  const s = String(h);
  if (/^tanggal$|^tgl|waktu catat/i.test(s)) return '2026-12-01';
  if (/volume/i.test(s)) return '1000';
  if (/^total$|^grand total$/i.test(s)) return '10';
  if (/koordinat/i.test(s)) return '105,1';
  if (/^kode/i.test(s)) return 'TEST001';
  if (/^wil|^divisi/i.test(s)) return 'PG2';
  if (/^pompa$/i.test(s)) return 'Lebung';
  if (/^status/i.test(s)) return 'Standby';
  if (/kondisi/i.test(s)) return 'A';
  if (/^no$/i.test(s)) return '1';
  return 'X';
};
const mkRow = (headers, o = {}) => headers.map(h => val(h, o));

function fixtures() {
  const f = {};
  const set = (sheet, headers, rows) => { f[sheet.toLowerCase()] = csv(headers, rows); };
  set('detail terpasang', H['Detail Terpasang'], [1, 2].map(i => mkRow(H['Detail Terpasang'], {
    'No': String(i), 'Tanggal': '2026-12-0' + i, 'Bengkel': i === 1 ? 'GUAVA' : 'BANANA',
    'Lokasi': '102D', 'Wil': i === 1 ? 'GUAVA' : 'BANANA', 'Jenis Engine': 'DEM',
    'Kode Engine': 'DEM000' + i, 'Kode Irigator': '', 'Terpasang': 'Terpasang', 'Power': '220',
    'Sumber Air': 'Reservoir', 'Kode Air': 'LW0800' + i
  })));
  const sa = H['Sumber Air'], saRows = [];
  for (let i = 1; i <= 30; i++) saRows.push(mkRow(sa, {
    'Kode Baru': 'LW' + String(i).padStart(5, '0'), 'PG': 'PG2', 'Wilayah': 'W08',
    'Lokasi': '102D', 'Kedekatan Lokasi': '102D', 'Jenis Sumber Air': i % 5 === 0 ? 'Deep Well' : 'Reservoir',
    'Koordinat X': '105,1', 'Koordinat Y': '-4,8', 'Luas Badan Air': '0,45',
    'Tanggal Pengukuran Volume': '19/06/2024', 'Volume Real Ukur (Overflow Terbuka)': '13.610,36',
    'Volume Potensi Maksimal (Overflow Terbuka)': '13.737,82', 'Keterangan Ukur': i === 1 ? ' Belum Ukur ' : ' Ukur ',
    'Komoditi': 'nanas', 'Pompa': i % 5 === 0 ? 'Ada Pompa' : 'Lebung', 'Status': 'Aktif', 'Keterangan': ''
  }));
  set('sumber air', sa, saRows);
  set('pompa sumur', H['Pompa Sumur'], [1, 2].map(i => mkRow(H['Pompa Sumur'], {
    'No': String(i), 'LOKASI': '102D', 'Tgl Maintenance terakhir': '2026-01-01',
    'Jumlah Pipa Kolom (Batang)': '17', 'Jenis/Merk Pompa': 'IDP', 'Grease (kg)': '1'
  })));
  const m = H['Mesin'];
  set('mesin', m, [1, 2].map(i => mkRow(m, {
    'No': String(i), 'Kode Unit': 'DEC000' + i, 'Spec': 'Cat. 3306', 'Asal Mesin': 'PG2',
    'Power': '220', 'Pompa': 'Sumur', 'Status': 'Standby', 'Komoditi': '', 'Keterangan': '',
    'TGL INSPEKSI TERAKHIR': '2026-01-01', 'JAM': '08:00', 'SKOR': '100', 'KONDISI': 'A',
    'A': 'A', 'B': '', 'C': '', 'PETUGAS': '', 'TEMUAN (B/C)': ''
  })));
  const ir = H['Irrigator'];
  set('irrigator', ir, [1, 2].map(i => mkRow(ir, {
    'NO': String(i), 'KODE UNIT': 'BTI000' + i, 'WILAYAH': 'PG2', 'Status': 'Standby',
    'KONDISI': 'A', 'A': 'A', 'B': '', 'C': '', 'PETUGAS': '', 'TEMUAN (B/C)': ''
  })));
  const p = H['Pipa'];
  set('pipa', p, [
    mkRow(p, { 'Placement': 'Central PG2', 'Galvanis Poor': '432', 'Total Galvanis': '432', 'HDPE Good': '5385', 'HDPE Poor': '147', 'Total HDPE': '5532', 'Ex Irrigator 100M': '637', 'Total Ex Irrigator': '637', 'Grand Total': '6601' }),
    mkRow(p, { 'Placement': 'OP2', 'Galvanis Average': '230', 'Galvanis Poor': '964', 'Total Galvanis': '1194', 'HDPE Good': '4486', 'Total HDPE': '4486', 'Ex Irrigator 100M': '1024', 'Total Ex Irrigator': '1024', 'Grand Total': '6704' }),
    mkRow(p, { 'Placement': 'FM4', 'Galvanis Poor': '3000', 'Galvanis Reject': '94', 'Total Galvanis': '3094', 'HDPE Good': '4940', 'HDPE Poor': '142', 'Total HDPE': '5082', 'Ex Irrigator 100M': '750', 'Total Ex Irrigator': '750', 'Grand Total': '8926' })
  ]);
  const u = H['Unit Pendukung'];
  const uRow = i => { const r = mkRow(u, { 'No': String(i), 'Wilayah': 'PG2', 'Aktivitas': 'Herbi', 'Kode': 'THJ-00' + i, 'Volume': '4800', 'NO': String(i), 'Divisi': 'PG2', 'Jenis Unit': 'Mercy', 'Kode Unit': 'TMB004' + i, 'Nopol': 'BE9718GG' }); r[5] = ''; r[9] = ''; return r; };
  set('unit pendukung', u, [uRow(1), uRow(2), uRow(3)]);
  const t = H['Trend Terpasang'], tRows = [];
  for (let d = 28; d <= 30; d++) tRows.push(mkRow(t, { 'Tanggal': '2026-11-' + d, 'Total': '88', 'BANANA': '11', 'GUAVA': '8', 'Sumber': 'Rekonstruksi', 'Waktu Catat': '2026-11-30 10:35:00' }));
  for (let d = 1; d <= 13; d++) tRows.push(mkRow(t, { 'Tanggal': '2026-12-' + String(d).padStart(2, '0'), 'Total': '22', 'BANANA': '11', 'GUAVA': '11', 'Sumber': 'Trigger harian', 'Waktu Catat': '2026-12-13 10:39:16' }));
  tRows.push(mkRow(t, { 'Tanggal': '2099-12-31', 'Total': '22', 'BANANA': '11', 'GUAVA': '11', 'Sumber': 'fixture future-date test', 'Waktu Catat': '2099-12-31 10:39:16' }));
  set('trend terpasang', t, tRows);
  const l = H['Log Perpindahan'];
  set('log perpindahan', l, [1, 2].map(i => mkRow(l, {
    'Waktu': '2026-12-01 08:00:00', 'Pengguna': 'test@example.com', 'Baris': String(i + 1),
    'Kode Engine': 'DEM000' + i, 'Kode Irigator': '', 'Lokasi Lama': '102B', 'Wil Lama': 'AW08',
    'Kode Air Lama': 'LW08001', 'Lokasi Baru': '102D', 'Wil Baru': 'GUAVA', 'Kode Air Baru': 'LW08032',
    'Sumber Air Baru': 'Reservoir', 'Keterangan': 'Pindah'
  })));
  set('log pompa sumur', H['Log Pompa Sumur'], []);
  const ml = H['Master lokasi'];
  set('master lokasi', ml, [1, 2].map(i => mkRow(ml, { 'Plantation code': 'P0' + i, 'Lokasi': '102D', 'Status': 'Aktif' })));
  return f;
}
const FIX = fixtures();

function leafletStub() {
  let p; const target = {};
  p = new Proxy(target, { get(t, k) {
    if (k === 'then' || k === Symbol.toPrimitive) return undefined;
    if (k === 'toString') return () => '[Leaflet stub]';
    if (k === 'valueOf') return () => 0;
    if (k === 'DomEvent') return { stopPropagation() {} };
    if (k === 'latLngBounds') return () => p;
    if (k === 'getZoom') return () => 12;
    if (k === 'hasLayer') return () => false;
    if (k === 'getCenter') return () => [-4.76, 105.13];
    if (k === 'getSize') return () => ({ x: 800, y: 600 });
    return () => p;
  } });
  return p;
}

async function run(width) {
  const errors = [], warns = [], checks = [];
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  window.AbortController = AbortController; window.AbortSignal = AbortSignal;
  window.ResizeObserver = class { observe() {} disconnect() {} };
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
  window.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 0);
  window.cancelAnimationFrame = id => clearTimeout(id);
  window.open = () => ({ focus() {} });
  window.URL.createObjectURL = () => 'blob:stub'; window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () {};
  window.Element.prototype.scrollIntoView = function () {};
  window.HTMLCanvasElement.prototype.getContext = () => ({ canvas: {} });
  Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
  Object.defineProperty(window.navigator, 'share', { value: async () => {}, configurable: true });
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
  class FakeChart {
    constructor(ctx, cfg) { this.ctx = ctx || {}; this.config = cfg || { type: 'bar', data: { datasets: [] }, options: {} }; this.data = this.config.data || { datasets: [] }; this.options = this.config.options || {}; this.destroy = () => {}; this.update = () => {}; this.getDatasetMeta = () => ({ data: [] }); this.isDatasetVisible = () => true; }
    static register() {}
  }
  FakeChart.defaults = { font: {}, plugins: { legend: { labels: {} } } };
  window.Chart = FakeChart; window.L = leafletStub();
  window.console.warn = (...a) => warns.push(a.map(String).join(' '));
  window.console.error = (...a) => errors.push('console.error: ' + a.map(String).join(' '));
  window.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
  window.addEventListener('unhandledrejection', e => errors.push('unhandledrejection: ' + (e.reason && e.reason.message || e.reason)));
  window.onerror = m => errors.push('onerror: ' + m);

  const fetchLog = [];
  window.fetch = async (url, opts = {}) => {
    const u = String(url); fetchLog.push({ u, method: opts.method || 'GET' });
    if (/action=snapshot|action=ping/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: false, changed: false, app: 'stub', version: 17 }), text: async () => '{}', clone() { return this; } };
    if (opts.method === 'POST') return { ok: true, status: 200, json: async () => ({ ok: false, error: 'stub POST' }), text: async () => '{}', clone() { return this; } };
    let sheet = ''; try { sheet = decodeURIComponent(new URL(u).searchParams.get('sheet') || ''); } catch (_) {}
    const body = FIX[sheet.toLowerCase().trim()] !== undefined ? FIX[sheet.toLowerCase().trim()] : csv(['A'], []);
    return { ok: true, status: 200, headers: { get: name => name.toLowerCase() === 'x-fs-cache' && sheet.toLowerCase() === 'sumber air' ? 'stale' : null }, text: async () => body, json: async () => ({}), clone() { return this; } };
  };
  for (const f of ['assets/js/config.js', 'assets/js/data.js', 'assets/js/app.js', 'assets/js/edit.js']) {
    try { window.eval(fs.readFileSync(path.join(ROOT, f), 'utf8')); }
    catch (e) { errors.push('eval ' + f + ': ' + e.message); }
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(1400);
  const ok = (cond, name) => checks.push({ name, pass: !!cond });
  const safe = async (name, fn) => { try { await fn(); } catch (e) { errors.push(name + ': ' + e.message); } };
  const $ = id => window.document.getElementById(id);
  const click = el => el && el.click();
  const dispatch = (el, type) => el && el.dispatchEvent(new window.Event(type, { bubbles: true }));

  ok(!!window.APP_CONFIG && !!window.DataLayer && !!window.__FS, 'global APP_CONFIG/DataLayer/__FS tersedia');
  ok(window.document.querySelectorAll('.view.active').length === 1, 'tepat satu view aktif');
  ok(!window.document.querySelector('.tabs'), 'strip tab lama sudah tidak ada');
  ok(window.document.querySelectorAll('.sidebar .nav-item').length === 10, 'sidebar punya 10 halaman');
  ok(window.document.querySelectorAll('.bottom-nav .bottom-item').length === 5, 'bottom nav punya 5 target');
  ok(window.document.querySelectorAll('.more-sheet .nav-item').length === 10, 'sheet Lainnya punya 10 halaman');
  await safe('more nav open/close', () => {
    click($('moreBtn'));
    ok(window.document.body.classList.contains('nav-more-open'), 'tombol Lainnya membuka sheet');
    ok($('moreBtn').getAttribute('aria-expanded') === 'true', 'aria-expanded sheet benar saat terbuka');
    click($('moreScrim'));
    ok(!window.document.body.classList.contains('nav-more-open'), 'scrim menutup sheet');
  });
  ok(!/Sinkron…/.test($('syncInfo').textContent), 'loadData awal selesai');
  ok(/cache/i.test($('syncInfo').textContent), 'fallback CSV cache ditandai belum terverifikasi');
  ok($('syncDot').classList.contains('stale'), 'indikator sinkron menunjukkan data stale');
  ok(!window.localStorage.getItem('fs_pg2_data_v1'), 'hasil stale tidak disimpan ulang sebagai cache baru');
  ok(fetchLog.length >= 10, '>=10 unduhan CSV tiruan terjadi');
  await safe('rptBtn', () => click($('rptBtn')));
  await safe('report period/mode', () => { const a = window.document.querySelector('#rpt-period button'), b = window.document.querySelector('#rpt-mode button'); if (a) click(a); if (b) click(b); });
  await safe('report copy/wa/share', () => { click($('rpt-copy')); click($('rpt-wa')); click($('rpt-share')); });
  await safe('closeReport', () => window.closeReport());
  await safe('gsBtn + cari + Enter', () => { click($('gsBtn')); const i = $('gs-q') || window.document.querySelector('#gsModal input'); if (i) { i.value = 'DEM'; dispatch(i, 'input'); i.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } });
  await safe('closeGlobalSearch', () => window.closeGlobalSearch());
  await safe('exportCSV overview', () => window.exportCSV());
  await safe('issues open/export/close', () => {
    window.openIssues && window.openIssues();
    ok([...window.document.querySelectorAll('#issuesBody tr')].some(tr => tr.cells[1]?.textContent === 'Trend Terpasang' && tr.textContent.includes('lebih besar dari tanggal perangkat')), 'tanggal Trend masa depan muncul sebagai peringatan');
    const sourceIssues = [...window.document.querySelectorAll('#issuesBody tr')].filter(tr => tr.cells[1]?.textContent === 'Sumber Air').map(tr => tr.textContent);
    ok(sourceIssues.some(text => text.includes('Volume Real bernilai positif')), 'status Belum Ukur dengan volume positif ditandai tanpa koreksi otomatis');
    window.exportIssues && window.exportIssues(); window.closeIssues && window.closeIssues();
  });
  await safe('toggleTheme', () => { window.toggleTheme(); window.toggleTheme(); });
  const tabs = [...new Set([...window.document.querySelectorAll('.nav-item')].map(t => t.dataset.tab))];
  for (const t of tabs) {
    await safe('switchTab ' + t, () => window.switchTab(t));
    ok(window.document.querySelectorAll('.view.active').length === 1, 'satu view aktif setelah halaman ' + t);
    ok(window.document.querySelectorAll('.nav-item.active[data-tab="' + t + '"]').length >= 1, 'nav aktif untuk ' + t);
    await safe('exportCSV ' + t, () => window.exportCSV());
    await safe('reset ' + t, () => click($(t + '-reset')));
    await safe('size ' + t, () => { const s = $(t + '-size'); if (s) { s.value = '50'; dispatch(s, 'change'); } });
    await safe('compact ' + t, () => { const c = $(t + '-compact'); if (c) { c.checked = false; dispatch(c, 'change'); c.checked = true; dispatch(c, 'change'); } });
    await safe('freeze ' + t, () => { const c = $(t + '-freeze'); if (c && !c.disabled) { c.checked = false; dispatch(c, 'change'); c.checked = true; dispatch(c, 'change'); } });
    await safe('search ' + t, () => { const i = $(t + '-search'); if (i) { i.value = 'TEST'; dispatch(i, 'input'); } });
    await safe('sort ' + t, () => click(window.document.querySelector('#' + t + '-thead th')));
    await safe('ms ' + t, () => click(window.document.querySelector('#view-' + t + ' .ms-btn')));
    await safe('ms checkbox ' + t, () => { const c = window.document.querySelector('#view-' + t + ' .ms-item input'); if (c) { c.checked = true; dispatch(c, 'change'); } });
    await safe('pager ' + t, () => click(window.document.querySelector('#' + t + '-pg button[data-p]')));
    await wait(50);
  }
  ok(!!window.FSEdit && ['install', 'open', 'swap', 'pump', 'syncSumur', 'repairAll', 'setup'].every(k => typeof window.FSEdit[k] === 'function'), 'FSEdit: 7 handler tulis-balik terdaftar');
  await safe('showDetail detail', () => window.__FS.showDetail('detail', 0));
  ok(!!window.document.querySelector('[onclick*="FSEdit.open"]') || !!window.document.querySelector('[onclick*="FSEdit.swap"]'), 'modal detail memuat tombol aksi (tidak diklik)');
  await safe('closeModal after detail', () => window.closeModal && window.closeModal());
  await safe('showHistory', () => window.showHistory && window.showHistory('DEM0001'));
  await safe('closeModal after history', () => window.closeModal && window.closeModal());
  await safe('showOnMap', () => window.showOnMap && window.showOnMap('LW00001'));
  await safe('Escape', () => window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  await safe('refreshBtn / Sync', () => click($('refreshBtn')));
  await wait(900);
  ok(!/Sinkron…/.test($('syncInfo').textContent), 'Sync manual selesai');
  ok(fetchLog.some(x => /action=snapshot&src=sync/.test(x.u)), 'snapshotTrend memakai src=sync (stub)');
  ok(!fetchLog.some(x => x.method === 'POST'), 'tidak ada POST tulis-balik saat audit');
  return { width, checks, errors, warns, fetchLog: fetchLog.length };
}

(async () => {
  let failed = 0;
  for (const w of [1440, 375]) {
    const r = await run(w);
    const bad = r.checks.filter(c => !c.pass).length + r.errors.length;
    failed += bad;
    console.log(`\n== UI ${r.width}px: ${r.checks.length} cek, ${r.checks.length - r.checks.filter(c => !c.pass).length} lulus, ${r.checks.filter(c => !c.pass).length} gagal, ${r.errors.length} error, ${r.warns.length} warning, ${r.fetchLog} fetch ==`);
    r.checks.filter(c => !c.pass).forEach(c => console.log('  ✖ ' + c.name));
    r.errors.forEach(e => console.log('  ! ' + e));
    r.warns.slice(0, 5).forEach(e => console.log('  ~ ' + e));
  }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
