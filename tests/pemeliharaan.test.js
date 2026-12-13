/* =====================================================================
 *  Uji DRY-RUN skrip PEMELIHARAAN Apps Script (offline, tanpa spreadsheet)
 *  Jalankan: node tests/pemeliharaan.test.js  (atau node tests/run-all.js)
 *
 *  apps-script/PEMELIHARAAN-DATA-2026-12-13.gs dijalankan di vm dengan
 *  SpreadsheetApp / Logger / PropertiesService tiruan. Tujuannya membuktikan
 *  sebelum pemilik menempel & menjalankan skrip ini di spreadsheet produksi:
 *    - hanya kolom yang dijanjikan yang ditulis
 *    - fungsi idempoten (dijalankan ulang → 0 perubahan)
 *    - fungsi read-only benar-benar tidak menulis
 *    - konversi tanggal 11/28/2026 → 2026-11-28 tidak menggeser hari
 *    - project STANDALONE (getActiveSpreadsheet() = null) tetap berjalan
 *      lewat fallback openById(PEM_SPREADSHEET_ID) seperti Code.gs
 *    - kolom bertipe / sedang diedit menolak setNumberFormat, tetapi nilai
 *      tanggal tetap tersimpan karena di-flush lebih dulu
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/headers.json'), 'utf8'));
const pemSrc = fs.readFileSync(path.join(ROOT, 'apps-script/PEMELIHARAAN-DATA-2026-12-13.gs'), 'utf8');

/* ---------- spreadsheet tiruan ---------- */
function makeEnv(standalone, typedColumn) {
  const log = { writes: [], formats: [], logs: [], openById: [], flushes: 0 };
  const row = (n, fill) => Array.from({ length: n }, (_, i) => (fill && fill[i]) || '');

  const trend = [fx['Trend Terpasang'].slice()];
  [['11/28/2026', '88', '69'], ['2026-11-29', '88', '69'], ['2026-11-30', '44', '25']].forEach((v, i) => {
    const r = row(15); r[0] = v[0]; r[1] = v[1]; r[2] = v[2]; r[13] = 'Rekonstruksi'; r[14] = 'WAKTU-' + i; trend.push(r);
  });

  const sumber = [fx['Sumber Air'].slice()];
  const mk = (kode, pg, lok, x, y, ukur, pompa) => {
    const r = row(28);
    r[0] = kode; r[1] = pg; r[5] = lok; r[9] = x; r[10] = y; r[15] = ukur; r[24] = pompa;
    return r;
  };
  sumber.push(mk('LW13018', 'PG2', '148C', '', '', ' Ukur ', 'nanas'));
  sumber.push(mk('LW13019', 'PG2', '143E', '-5.1', '105.2', ' Belum Ukur ', 'Lebung'));
  sumber.push(mk('LW06028', 'PG1', '094I9', '', '', 'Ukur', 'pisang'));
  sumber.push(mk('LW99999', 'PG3', 'x', '1', '2', '  Ukur  ', 'Ada Pompa'));

  const sheets = { 'Trend Terpasang': trend, 'Sumber Air': sumber, 'Detail Terpasang': [fx['Detail Terpasang'].slice()] };
  const range = (name, grid, r0, c0, nr, nc) => ({
    getValues() {
      const out = [];
      for (let r = 0; r < nr; r++) {
        const a = [];
        for (let c = 0; c < nc; c++) a.push(grid[r0 - 1 + r] && grid[r0 - 1 + r][c0 - 1 + c] !== undefined ? grid[r0 - 1 + r][c0 - 1 + c] : '');
        out.push(a);
      }
      return out;
    },
    setValues(vals) {
      for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
        if (!grid[r0 - 1 + r]) grid[r0 - 1 + r] = [];
        grid[r0 - 1 + r][c0 - 1 + c] = vals[r][c];
      }
      log.writes.push({ name, row: r0, col: c0, rows: nr, cols: nc });
    },
    setNumberFormat: f => log.formats.push({ name, col: c0, format: f })
  });
  const sheet = name => {
    const grid = sheets[name];
    if (!grid) return null;
    return {
      getName: () => name,
      getLastRow: () => grid.length,
      getLastColumn: () => Math.max(...grid.map(r => r.length)),
      getRange: (r0, c0, nr, nc) => range(name, grid, r0, c0, nr === undefined ? 1 : nr, nc === undefined ? 1 : nc)
    };
  };
  const bound = { getName: () => 'SALINAN UJI', getSheetByName: sheet };
  const fallback = { getName: () => 'DRAFT DASHBOARD (fallback)', getSheetByName: sheet };
  const sb = {
    console,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => standalone ? null : bound,
      openById: id => { log.openById.push(id); return fallback; },
      flush: () => {
        log.flushes++;
        // Sheets menolak format pada kolom bertipe saat perubahan diterapkan,
        // bukan saat setNumberFormat dipanggil → error muncul di flush ke-2.
        if (typedColumn && log.flushes === 2) {
          throw new Error("You can't set the number format of cells in a typed column");
        }
      }
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'PIN' ? 'RAHASIA' : null) }) },
    Logger: { log: m => log.logs.push(String(m)) }
  };
  vm.createContext(sb);
  vm.runInContext(pemSrc, sb, { filename: 'PEMELIHARAAN-DATA-2026-12-13.gs' });
  return { sb, log, sheets, trend, sumber, standalone: !!standalone, typedColumn: !!typedColumn };
}
const isDate = v => Object.prototype.toString.call(v) === '[object Date]';

(async () => {
  console.log('\n== 1. Fungsi read-only tidak menulis apa pun ==');
  let e = makeEnv();
  let koord = e.sb.pem_daftarKoordinatKosong();
  ok(koord.length === 2, 'daftar koordinat kosong = 2 kode uji', JSON.stringify(koord));
  ok(koord.every(x => !x.koordinatX || !x.koordinatY), 'hanya baris tanpa X atau Y yang dilaporkan');
  let pompa = e.sb.pem_ringkasanPompa();
  ok(pompa.nanas === 1 && pompa.pisang === 1 && pompa.Lebung === 1, 'ringkasan Pompa tidak mengubah nilai');
  let kontrak = e.sb.pem_periksaKontrak();
  ok(kontrak.pinTerpasang === true && typeof kontrak.spreadsheet === 'string', 'kontrak melaporkan PIN terpasang tanpa mencetak nilainya');
  ok(kontrak.header['Trend Terpasang'].indexOf('OK') === 0, 'kolom kunci Trend terdeteksi');
  ok(e.log.writes.length === 0 && e.log.formats.length === 0, 'ketiga fungsi read-only → NOL penulisan');
  ok(e.log.logs.every(t => t.indexOf('RAHASIA') < 0), 'nilai PIN tidak pernah masuk log');

  console.log('\n== 2. rapikanTanggalTrend(): hanya kolom A, tidak geser hari ==');
  e = makeEnv();
  const before = e.trend.map(r => r.slice(1).join('|'));
  let r = e.sb.pem_rapikanTanggalTrend();
  ok(r.ok === true && r.diubah === 3, '3 baris teks tanggal dikonversi', JSON.stringify(r));
  ok(isDate(e.trend[1][0]), 'A2 kini bertipe Date');
  const d = e.trend[1][0];
  ok(d.getFullYear() === 2026 && d.getMonth() === 10 && d.getDate() === 28, '11/28/2026 → 28 November 2026 (tidak geser hari)',
    [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'));
  ok(e.trend.map(x => x.slice(1).join('|')).every((v, i) => v === before[i]), 'kolom B–O TIDAK berubah');
  ok(e.log.writes.every(w => w.col === 1 && w.cols === 1), 'setValues hanya pada kolom A');
  ok(e.log.formats.some(f => f.format === 'yyyy-mm-dd' && f.col === 1), 'format yyyy-mm-dd diterapkan pada kolom A');
  let r2 = e.sb.pem_rapikanTanggalTrend();
  ok(r2.diubah === 0, 'dijalankan ulang → 0 perubahan (idempoten)', JSON.stringify(r2));

  console.log('\n== 3. rapikanSpasiKeteranganUkur(): hanya kolom P ==');
  e = makeEnv();
  const pompaBefore = e.sumber.map(x => x[24]);
  r = e.sb.pem_rapikanSpasiKeteranganUkur();
  ok(r.ok === true && r.diubah === 3, '3 sel berspasi dipangkas', JSON.stringify(r));
  ok(e.sumber[1][15] === 'Ukur' && e.sumber[2][15] === 'Belum Ukur' && e.sumber[4][15] === 'Ukur', 'nilai menjadi bersih', JSON.stringify(e.sumber.map(x => x[15])));
  ok(e.sumber[3][15] === 'Ukur', 'sel yang sudah bersih tetap utuh');
  ok(e.sumber.map(x => x[24]).every((v, i) => v === pompaBefore[i]), 'kolom Pompa (nanas/pisang) TIDAK tersentuh');
  ok(e.log.writes.every(w => w.col === 16 && w.cols === 1), 'setValues hanya pada kolom P');
  r2 = e.sb.pem_rapikanSpasiKeteranganUkur();
  ok(r2.diubah === 0, 'dijalankan ulang → 0 perubahan (idempoten)', JSON.stringify(r2));

  console.log('\n== 4. Tidak ada efek samping saat ditempel ==');
  ok(typeof e.sb.doGet === 'undefined' && typeof e.sb.doPost === 'undefined', 'tidak mendefinisikan doGet/doPost');
  ok(typeof e.sb.onOpen === 'undefined' && typeof e.sb.onEdit === 'undefined', 'tidak ada trigger sederhana');
  ok(typeof e.sb.pem_panduan === 'function' && e.sb.pem_panduan().indexOf('pem_periksaKontrak') >= 0, 'panduan urutan eksekusi tersedia');

  console.log('\n== 5. Project standalone: getActiveSpreadsheet() = null ==');
  e = makeEnv(false);
  e.sb.pem_periksaKontrak();
  ok(e.log.openById.length === 0, 'project terikat TIDAK memakai fallback openById');

  e = makeEnv(true);
  ok(e.log.openById.length === 0, 'sebelum fungsi dipanggil, fallback belum dipakai');
  const kontrakStandalone = e.sb.pem_periksaKontrak();
  ok(kontrakStandalone.sumberSpreadsheet === 'openById', 'kontrak melaporkan sumberSpreadsheet = openById');
  ok(kontrakStandalone.spreadsheet === 'DRAFT DASHBOARD (fallback)', 'nama spreadsheet fallback terbaca');
  ok(e.log.openById.length > 0 && e.log.openById.every(id => id === '1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4'),
    'fallback memakai PEM_SPREADSHEET_ID produksi', JSON.stringify(e.log.openById));
  ok(e.log.writes.length === 0 && e.log.formats.length === 0, 'pem_periksaKontrak tetap read-only pada mode standalone');
  ok(e.log.logs.some(t => t.indexOf('PERHATIAN') >= 0), 'log memperingatkan fallback ke produksi');

  let err = null, rStandalone = null;
  try { rStandalone = e.sb.pem_rapikanTanggalTrend(); } catch (ex) { err = ex; }
  ok(!err, 'pem_rapikanTanggalTrend TIDAK lagi melempar TypeError', err && err.message);
  ok(rStandalone && rStandalone.ok && rStandalone.diubah === 3, 'konversi tanggal tetap jalan lewat fallback', JSON.stringify(rStandalone));
  ok(e.log.writes.every(w => w.col === 1 && w.cols === 1), 'mode standalone tetap hanya menulis kolom A');
  ok(e.log.logs.every(t => t.indexOf('RAHASIA') < 0), 'nilai PIN tetap tidak masuk log');

  console.log('\n== 6. Kolom Tanggal bertipe menolak setNumberFormat ==');
  e = makeEnv(false, true);
  let errTyped = null, rTyped = null;
  try { rTyped = e.sb.pem_rapikanTanggalTrend(); } catch (ex) { errTyped = ex; }
  ok(!errTyped, 'tidak melempar exception walau format ditolak', errTyped && errTyped.message);
  ok(rTyped && rTyped.ok && rTyped.diubah === 3, 'nilai tanggal tetap dikonversi', JSON.stringify(rTyped));
  ok(isDate(e.trend[1][0]), 'A2 tetap bertipe Date (nilai sudah di-flush sebelum format)');
  ok(/dilewati/.test(rTyped.formatStatus), 'hasil melaporkan formatStatus = dilewati', rTyped.formatStatus);
  ok(e.log.writes.length >= 1 && e.log.writes.every(w => w.col === 1 && w.cols === 1), 'setValues kolom A tetap terjadi');
  ok(e.log.flushes >= 2, 'nilai di-flush sebelum format dicoba');
  ok(e.log.logs.some(t => t.indexOf('PERHATIAN') >= 0 && t.indexOf('format angka') >= 0), 'log memperingatkan format dilewati');

  console.log('\n============ HASIL PEMELIHARAAN: ' + pass + ' lulus, ' + fail + ' gagal ============');
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
