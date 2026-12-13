/**
 * =====================================================================
 *  PEMELIHARAAN DATA — Field Support Irigasi PG 2
 *  Siap tempel sebagai berkas BARU di project Apps Script (mis. "Pemeliharaan.gs").
 *  JANGAN mengganti Code.gs dengan berkas ini — Code.gs adalah Web App penulis.
 *
 *  ⚠️ ATURAN KEAMANAN
 *   1. Semua variabel/fungsi berawalan `pem_` supaya TIDAK bentrok dengan
 *      global Code.gs (SHEET_*, SPREADSHEET_ID, doGet, doPost, out_, log_, …).
 *      Apps Script menggabungkan semua berkas dalam SATU scope global.
 *   2. Tidak ada onOpen/onEdit/installable trigger dan tidak ada doGet/doPost.
 *      Semua fungsi dijalankan MANUAL, satu per satu, dari Apps Script Editor.
 *   3. Sebelum menjalankan: File → Version history → Name current version,
 *      atau jalankan lebih dulu pada SALINAN spreadsheet.
 *   4. Semua fungsi IDEMPOTEN: aman dijalankan ulang. Fungsi yang hanya
 *      membaca ditandai "(read-only)".
 *   5. Project bisa TERIKAT ke spreadsheet ATAU STANDALONE (dibuka lewat
 *      script.google.com, bukan dari menu Extensions spreadsheet).
 *      getActiveSpreadsheet() mengembalikan null pada project standalone →
 *      error "Cannot read properties of null (reading 'getSheetByName')".
 *      Semua fungsi kini lewat pem_ss_(): getActiveSpreadsheet() ||
 *      openById(PEM_SPREADSHEET_ID), meniru Code.gs. Fallback menunjuk ke
 *      spreadsheet PRODUKSI "Draft Dashboard". Untuk uji pada SALINAN:
 *      buka Extensions → Apps Script DARI SALINAN, atau ubah
 *      PEM_SPREADSHEET_ID di berkas yang Anda tempel ke ID salinan.
 *   6. `pem_rapikanTanggalTrend()` menyimpan nilai (flush) SEBELUM mencoba
 *      `setNumberFormat`. Kolom `Tanggal` pada tabel `tb_trend` bertipe DATE
 *      dan menolak format; kegagalan format kini tidak membatalkan nilai.
 *
 *  Cara pakai: Extensions → Apps Script → tambah berkas (+ → Script) →
 *  tempel seluruh isi ini → Simpan → pilih fungsi di dropdown → Run →
 *  izinkan → lihat hasil di Execution log (Logger.log).
 *  Jalankan pem_periksaKontrak() lebih dulu dan cek `sumberSpreadsheet`.
 *
 *  Temuan yang ditangani: docs/KUALITAS-DATA-2026-12-13.md
 * =====================================================================
 */

var PEM_TREND_SHEET = 'Trend Terpasang';
var PEM_SUMBER_SHEET = 'Sumber Air';
var PEM_DATE_FMT = 'yyyy-mm-dd';
var PEM_SPREADSHEET_ID = '1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4'; // fallback; identik dengan SPREADSHEET_ID di Code.gs

/**
 * Ambil spreadsheet dengan aman, baik project terikat maupun standalone.
 * Jangan pernah memanggil .getSheetByName() langsung pada hasil
 * getActiveSpreadsheet(): pada project standalone hasilnya null.
 */
function pem_ss_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return { ss: ss, sumber: 'terikat', nama: ss.getName() };
  if (!PEM_SPREADSHEET_ID) throw new Error('Project Apps Script tidak terikat ke spreadsheet dan PEM_SPREADSHEET_ID kosong');
  ss = SpreadsheetApp.openById(PEM_SPREADSHEET_ID);
  return { ss: ss, sumber: 'openById', nama: ss.getName() };
}

/** (read-only) Daftar baris Sumber Air yang belum punya koordinat. Tidak menulis apa pun. */
function pem_daftarKoordinatKosong() {
  var ss = pem_ss_().ss;
  var sh = ss.getSheetByName(PEM_SUMBER_SHEET);
  if (!sh) throw new Error('Sheet "' + PEM_SUMBER_SHEET + '" tidak ditemukan');
  var last = sh.getLastRow();
  if (last < 2) return [];
  var v = sh.getRange(2, 1, last - 1, 11).getValues(); // A..K
  var out = [];
  for (var i = 0; i < v.length; i++) {
    var x = String(v[i][9] || '').trim(), y = String(v[i][10] || '').trim();
    if (!x || !y) out.push({ baris: i + 2, kode: v[i][0], pg: v[i][1], lokasi: v[i][5], koordinatX: x, koordinatY: y });
  }
  Logger.log('[pem] Tanpa koordinat: ' + out.length + ' baris → ' + JSON.stringify(out));
  return out;
}

/** (read-only) Cek kontrak sheet & PIN sebelum deploy/uji Code.gs. Tidak menulis apa pun. */
function pem_periksaKontrak() {
  var ref = pem_ss_(), ss = ref.ss;
  var perlu = ['Detail Terpasang', 'Sumber Air', 'Mesin', 'Irrigator', 'Pipa',
               'Unit Pendukung', 'Pompa Sumur', 'Trend Terpasang',
               'Log Perpindahan', 'Log Pompa Sumur', 'Master lokasi'];
  var hasil = { spreadsheet: ref.nama, sumberSpreadsheet: ref.sumber, hilang: [], header: {}, pinTerpasang: false };
  if (ref.sumber === 'openById') {
    Logger.log('[pem] PERHATIAN: project standalone → fallback openById ke produksi. Untuk uji salinan, buka script dari salinan atau ubah PEM_SPREADSHEET_ID.');
  }
  perlu.forEach(function (n) { if (!ss.getSheetByName(n)) hasil.hilang.push(n); });
  [['Detail Terpasang', 'Kode Air'], ['Sumber Air', 'Kode Baru'], ['Trend Terpasang', 'Tanggal']].forEach(function (p) {
    var sh = ss.getSheetByName(p[0]);
    if (!sh) { hasil.header[p[0]] = 'sheet tidak ada'; return; }
    var h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (x) { return String(x).trim(); });
    hasil.header[p[0]] = h.indexOf(p[1]) >= 0 ? 'OK (' + p[1] + ')' : 'KOLOM ' + p[1] + ' TIDAK ADA';
  });
  // Jangan pernah mencetak NILAI PIN, cukup ada/tidak.
  hasil.pinTerpasang = !!PropertiesService.getScriptProperties().getProperty('PIN');
  Logger.log('[pem] Kontrak: ' + JSON.stringify(hasil));
  return hasil;
}

/** Samakan seluruh kolom Tanggal di Trend Terpasang ke tipe tanggal + format yyyy-mm-dd.
 *  Menangani satu baris warisan "11/28/2026" (A2) sekaligus mencegah format campur di masa depan.
 *  Hanya kolom A yang disentuh; kolom Total/Wilayah/Sumber/Waktu Catat tidak diubah. */
function pem_rapikanTanggalTrend() {
  var sh = pem_ss_().ss.getSheetByName(PEM_TREND_SHEET);
  if (!sh) throw new Error('Sheet "' + PEM_TREND_SHEET + '" tidak ditemukan');
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, diubah: 0, catatan: 'belum ada baris data' };
  var rng = sh.getRange(2, 1, last - 1, 1);
  var vals = rng.getValues(), ubah = 0;
  for (var i = 0; i < vals.length; i++) {
    var v = vals[i][0];
    if (v instanceof Date) continue;                 // sudah bertipe tanggal
    var s = String(v == null ? '' : v).trim();
    if (!s) continue;
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s) || /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (!m) continue;                               // format tak dikenal → jangan dipaksa
    var y, mo, d;
    if (s.indexOf('/') >= 0) { mo = +m[1]; d = +m[2]; y = +m[3]; }
    else { y = +m[1]; mo = +m[2]; d = +m[3]; }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    vals[i][0] = new Date(y, mo - 1, d);           // konstruktor lokal → tidak bergeser hari
    ubah++;
  }
  // (1) Simpan NILAI lebih dulu, terpisah dari format.
  //     Google Sheets menolak setNumberFormat pada kolom bertipe (typed column)
  //     / kolom yang sedang diedit; bila digabung satu batch, seluruh tulis bisa
  //     dibatalkan. Flush di sini mengunci nilai tanggal sebelum format dicoba.
  if (ubah) rng.setValues(vals);
  SpreadsheetApp.flush();

  // (2) Format tampilan opsional. tb_trend.Tanggal bertipe DATE, jadi tampilan
  //     sudah diatur tabel; bila format ditolak, nilai di atas TETAP tersimpan.
  var formatStatus = ubah ? 'diterapkan' : 'tidak perlu (tidak ada perubahan)';
  if (ubah) {
    try {
      rng.setNumberFormat(PEM_DATE_FMT);
      SpreadsheetApp.flush();
    } catch (e) {
      formatStatus = 'dilewati (kolom bertipe / sedang diedit): ' + String(e && e.message || e);
      Logger.log('[pem] PERHATIAN: format angka tidak diterapkan → ' + formatStatus + '. Nilai tanggal tetap tersimpan.');
    }
  }
  var r = { ok: true, diubah: ubah, baris: last - 1, format: PEM_DATE_FMT, formatStatus: formatStatus };
  Logger.log('[pem] Tanggal trend: ' + JSON.stringify(r));
  return r;
}

/** Pangkas spasi awal/akhir & NBSP pada kolom P "Keterangan Ukur" sheet Sumber Air.
 *  Dashboard sudah menormalkan nilai ini (data.js cleanCell), tapi filter/COUNTIF
 *  di spreadsheet masih bisa terganggu oleh " Ukur " / " Belum Ukur ".
 *  HANYA kolom P yang ditulis; kolom lain tidak disentuh. */
function pem_rapikanSpasiKeteranganUkur() {
  var sh = pem_ss_().ss.getSheetByName(PEM_SUMBER_SHEET);
  if (!sh) throw new Error('Sheet "' + PEM_SUMBER_SHEET + '" tidak ditemukan');
  var hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (x) { return String(x).trim(); });
  var c = hdr.indexOf('Keterangan Ukur');
  if (c < 0) throw new Error('Kolom "Keterangan Ukur" tidak ditemukan');
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, diubah: 0 };
  var rng = sh.getRange(2, c + 1, last - 1, 1);
  var vals = rng.getValues(), ubah = 0;
  for (var i = 0; i < vals.length; i++) {
    var asli = String(vals[i][0] == null ? '' : vals[i][0]);
    var bersih = asli.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    if (bersih !== asli) { vals[i][0] = bersih; ubah++; }
  }
  if (ubah) rng.setValues(vals);
  SpreadsheetApp.flush();
  var r = { ok: true, kolom: 'Keterangan Ukur', diubah: ubah, baris: last - 1 };
  Logger.log('[pem] Spasi Keterangan Ukur: ' + JSON.stringify(r));
  return r;
}

/** (read-only) Ringkasan nilai kolom Pompa — untuk memastikan keputusan pemilik
 *  (nanas/pisang sengaja dibiarkan) tidak berubah tanpa sengaja. */
function pem_ringkasanPompa() {
  var sh = pem_ss_().ss.getSheetByName(PEM_SUMBER_SHEET);
  if (!sh) throw new Error('Sheet "' + PEM_SUMBER_SHEET + '" tidak ditemukan');
  var hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (x) { return String(x).trim(); });
  var c = hdr.indexOf('Pompa');
  if (c < 0) throw new Error('Kolom "Pompa" tidak ditemukan');
  var last = sh.getLastRow(), m = {};
  if (last >= 2) sh.getRange(2, c + 1, last - 1, 1).getValues().forEach(function (r) {
    var k = String(r[0] || '').trim() || '(kosong)'; m[k] = (m[k] || 0) + 1;
  });
  Logger.log('[pem] Ringkasan Pompa: ' + JSON.stringify(m));
  return m;
}

/** (read-only) Urutan yang dianjurkan. Tidak menjalankan apa pun secara otomatis. */
function pem_panduan() {
  var t = [
    '1. pem_periksaKontrak()                  → pastikan sheet & PIN ada; cek sumberSpreadsheet',
    '2. pem_daftarKoordinatKosong()           → catat kode yang perlu diisi J/K',
    '3. pem_ringkasanPompa()                  → catat kondisi awal',
    '4. pem_rapikanTanggalTrend()             → samakan format tanggal (1 sel A2)',
    '5. pem_rapikanSpasiKeteranganUkur()      → pangkas spasi (opsional)',
    '6. pem_ringkasanPompa() / pem_daftarKoordinatKosong() → verifikasi ulang',
    'Catatan: jalankan pada SALINAN lebih dulu. Jangan mengubah Code.gs di berkas ini.',
    'Bila error "Cannot read properties of null": salin ulang berkas TERBARU yang memakai pem_ss_().'
  ].join('\n');
  Logger.log('[pem] Panduan:\n' + t);
  return t;
}
