/* =====================================================================
 *  Uji KONTRAK SHEET (offline, tanpa jaringan)
 *  Jalankan: node tests/contract.test.js   (atau node tests/run-all.js)
 *
 *  Tujuan: mencegah bug seperti AUD-01/AUD-04 — nama sheet/kolom berubah,
 *  gviz diam-diam mengembalikan sheet pertama, atau kolom yang dipakai
 *  KPI/filter hilang — tanpa perlu membuka browser.
 *
 *  Sumber kebenaran: tests/fixtures/headers.json = snapshot header sheet
 *  produksi 12-12-2026. Bila header sheet SENGAJA diubah, perbarui snapshot
 *  DAN kode terkait, lalu jalankan ulang tes ini. Jangan me-longgarkan tes
 *  hanya agar hijau.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };
const eq = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/* ---------- muat config.js tanpa browser ---------- */
function loadConfig() {
  const sandbox = { window: {}, console };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8'), sandbox);
  return sandbox.window.APP_CONFIG;
}

/* ---------- tiru logika potong kolom data.js ---------- */
// 1) pilih blok tabel (dipisah header kosong) bila cfg.block ada
// 2) potong sampai header kosong pertama atau cfg.endHeader
function effectiveHeaders(rawHeaders, cfg) {
  let hdr = rawHeaders.map(h => String(h).trim());
  if (cfg.block) {
    const blocks = []; let start = null;
    hdr.forEach((h, i) => { if (h && start === null) start = i; if (!h && start !== null) { blocks.push([start, i]); start = null; } });
    if (start !== null) blocks.push([start, hdr.length]);
    const re = new RegExp(cfg.block, 'i');
    const b = blocks.find(([a, z]) => hdr.slice(a, z).some(h => re.test(h)) && !hdr.slice(a, z).some(h => /\b(COUNTA?|SUM|AVERAGE|MAX|MIN)\b\s+of\b/i.test(h)));
    if (!b) return null;
    hdr = hdr.slice(b[0], b[1]);
  }
  let last = hdr.length;
  for (let i = 0; i < hdr.length; i++) {
    if (hdr[i] === '') { last = i; break; }
    if (cfg.endHeader && eq(hdr[i], cfg.endHeader)) { last = i + 1; break; }
  }
  return hdr.slice(0, last);
}

/* Kolom yang benar-benar dipakai KPI / filter / grafik / logika app.js.
 * Daftar ini sengaja eksplisit: perubahan di sheet harus terdeteksi di sini. */
const CRITICAL = {
  detail: ['Tanggal', 'Lokasi', 'Wil', 'Jenis Engine', 'Kode Engine', 'Kode Irigator', 'Keterangan', 'Terpasang', 'Power', 'Sumber Air', 'Kode Air'],
  sumber: ['Kode Baru', 'PG', 'Wilayah', 'Lokasi', 'Kedekatan Lokasi', 'Jenis Sumber Air', 'Koordinat X', 'Koordinat Y', 'Volume Real Ukur (Overflow Terbuka)', 'Volume Potensi Maksimal (Overflow Terbuka)', 'Keterangan Ukur', 'Keterangan (Aktif Irigasi/Tidak)', 'Kondisi Sumur', 'Pompa', 'Status', 'Keterangan'],
  sumur: ['LOKASI', 'Tgl Maintenance terakhir', 'Jumlah Pipa Kolom (Batang)', 'Kedalaman pompa (m)', 'Kedalaman Sumur (m)', 'Statistic Water Level (m)', 'Model Pondasi', 'Jenis/Merk Pompa', 'Kondisi Akhir Sumur', 'Grease (kg)'],
  mesin: ['Kode Unit', 'Spec', 'Asal Mesin', 'Jenis', 'Power', 'Pompa', 'Status', 'Komoditi', 'Keterangan', 'KONDISI', 'TEMUAN (B/C)'],
  irrigator: ['KODE UNIT', 'WILAYAH', 'Unit', 'Nozzle', 'Status', 'KONDISI', 'TEMUAN (B/C)'],
  pipa: ['Placement', 'Grand Total'],
  pendukung: ['Wilayah', 'Aktivitas', 'Kode Unit'],
  aktwil: ['No', 'Wilayah', 'Aktivitas', 'Kode', 'Volume'],
  bergerak: ['NO', 'Divisi', 'Jenis Unit', 'Kode Unit', 'Nopol'],
  trend: ['Tanggal', 'Total', 'AW08-AW15', 'BANANA', 'GUAVA', 'Sumber', 'Waktu Catat'],
  log: ['Waktu', 'Kode Engine', 'Lokasi Lama', 'Keterangan'],
  logpompa: ['Waktu', 'Kode Sumur', 'Keterangan']
};

(async () => {
  const CFG = loadConfig();
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/headers.json'), 'utf8'));
  const sheets = Object.keys(fx).filter(k => k !== '_meta').reduce((m, k) => { m[k.toLowerCase()] = { name: k, headers: fx[k] }; return m; }, {});

  console.log('\n== 1. Identitas spreadsheet & kebijakan yang harus dijaga ==');
  ok(CFG.spreadsheetId === fx._meta.spreadsheet_id, 'ID spreadsheet config == snapshot', CFG.spreadsheetId);
  ok(CFG.autoRefreshMs === 0, 'autoRefreshMs tetap 0 (tanpa auto-sync; ubah tes ini bila kebijakan berubah)', String(CFG.autoRefreshMs));
  ok(CFG.trendDefaultScope === 'Total', 'cakupan bawaan Trend = Total (AUD-01)', CFG.trendDefaultScope);
  ok(['BANANA', 'GUAVA'].every(c => (CFG.dripCommodities || []).includes(c)), 'dripCommodities memuat BANANA & GUAVA');
  ok(JSON.stringify(CFG.domains.sumber.Pompa) === JSON.stringify(['Ada Pompa', 'Kosong', 'Rusak', 'Lebung']), 'domain kolom Pompa = 4 nilai sah');
  ok(/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(CFG.writeApi.url || ''), 'writeApi.url berbentuk Web App /exec');
  ok(!/pin\s*[:=]\s*['"][^'"]+['"]/i.test(fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8')), 'tidak ada PIN tertanam di config.js');
  const u = CFG.csvUrl('Sumber Air');
  ok(u.includes('/gviz/tq?tqx=out:csv&sheet=Sumber%20Air') && u.includes(CFG.spreadsheetId), 'csvUrl() membentuk endpoint gviz yang benar', u);

  console.log('\n== 2. Kontrak tiap sheet di config.js ==');
  Object.entries(CFG.sheets).forEach(([key, cfg]) => {
    const s = sheets[String(cfg.name).toLowerCase()];
    ok(!!s, `[${key}] sheet "${cfg.name}" ada di spreadsheet`);
    if (!s) return;
    const H = effectiveHeaders(s.headers, cfg);
    ok(Array.isArray(H) && H.length > 0, `[${key}] blok/pemotongan kolom menghasilkan header`);
    if (!H) return;
    const low = H.map(h => h.toLowerCase());
    const miss = (cfg.mustCols || []).filter(c => !low.includes(String(c).toLowerCase()));
    ok(miss.length === 0, `[${key}] mustCols lengkap`, miss.join(', '));
    if (cfg.keyHeader) ok(low.includes(String(cfg.keyHeader).toLowerCase()), `[${key}] keyHeader "${cfg.keyHeader}" ditemukan`);
    if (cfg.endHeader) ok(low.includes(String(cfg.endHeader).toLowerCase()), `[${key}] endHeader "${cfg.endHeader}" ditemukan (batas kolom)`);
    if (cfg.block) { const re = new RegExp(cfg.block, 'i'); ok(H.some(h => re.test(h)), `[${key}] penanda blok /${cfg.block}/ cocok`); }
    const critical = CRITICAL[key] || [];
    const missC = critical.filter(c => !low.includes(String(c).toLowerCase()));
    ok(missC.length === 0, `[${key}] ${critical.length} kolom KPI/filter tersedia`, missC.join(', '));
  });

  console.log('\n== 3. Sheet pendukung yang dipakai edit.js ==');
  const master = sheets['master lokasi'];
  ok(!!master, 'sheet "Master lokasi" tersedia (autocomplete Wil)');
  if (master) ok(['Plantation code', 'Lokasi'].every(c => master.headers.some(h => eq(h, c))), 'Master lokasi punya "Plantation code" & "Lokasi"');
  const editSrc = fs.readFileSync(path.join(ROOT, 'assets/js/edit.js'), 'utf8');
  ok(/MASTER_SHEET\s*=\s*'Master Lokasi'/.test(editSrc), 'edit.js memakai nama sheet Master Lokasi (gviz tidak peka huruf besar/kecil)');

  console.log('\n== 4. Komponen A/B/C & matriks Pipa masih terdeteksi otomatis ==');
  const pipaH = sheets['pipa'].headers;
  ok(pipaH.filter(h => /^Total\s+.+/i.test(h)).length >= 3, 'Pipa: >= 3 header "Total <Jenis>" (jenis terdeteksi)');
  ok(pipaH.filter(h => /(Good|Average|Poor|Reject)$/i.test(h)).length >= 8, 'Pipa: kolom kondisi Good/Average/Poor/Reject ada');
  // Catatan: deteksi kolom komponen di data.js berdasar ISI sel (A/B/C), bukan nama header.
  // Snapshot ini hanya berisi header, jadi yang diuji di sini adalah prasyaratnya:
  // banyak kolom inspeksi sebelum blok metadata + kolom ringkasan A/B/C tersedia.
  const META = ['Mesin', 'Prodo', 'Jenis', 'Power', 'Pompa', 'Status', 'KONDISI', 'SKOR', 'Unit', 'Nozzle', 'Komoditi', 'Keterangan', 'TGL INSPEKSI TERAKHIR', 'JAM', 'A', 'B', 'C', 'PETUGAS', 'TEMUAN (B/C)'];
  [['mesin', 'Mesin'], ['irrigator', 'Irrigator']].forEach(([key, n]) => {
    const H = sheets[n.toLowerCase()].headers;
    const firstMeta = H.findIndex(h => META.some(m => eq(h, m)));
    ok(firstMeta >= 20, `${n}: >= 20 kolom inspeksi sebelum blok metadata`, 'firstMeta=' + firstMeta);
    ok(['A', 'B', 'C'].every(c => H.some(h => h.trim() === c)), `${n}: kolom ringkasan A/B/C ada`);
    ok((CFG.nonComponentCols[key] || []).length >= 3, `${n}: nonComponentCols terisi`);
  });

  console.log('\n================ HASIL KONTRAK: ' + pass + ' lulus, ' + fail + ' gagal ================');
  if (fail) process.exit(1);
})();
