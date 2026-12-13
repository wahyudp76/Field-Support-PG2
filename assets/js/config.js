/* =====================================================================
 *  KONFIGURASI DASHBOARD  —  Field Support Irigasi PG 2
 *  Ubah di sini jika ID spreadsheet / nama sheet / kolom filter berubah.
 * ===================================================================== */
window.APP_CONFIG = {
  spreadsheetId: '1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4',

  // Sumber data: Google Visualization CSV endpoint (spreadsheet harus "Anyone with the link → Viewer")
  csvUrl: function (sheetName) {
    return 'https://docs.google.com/spreadsheets/d/' + this.spreadsheetId +
      '/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent(sheetName) + '&t=' + Date.now();
  },

  // Auto refresh (ms). 0 = nonaktif
  autoRefreshMs: 0, // 0 = TANPA sinkron otomatis: data hanya dimuat saat halaman dibuka/reload dan saat tombol Sync ditekan
  pageSize: 25,

  // Petunjuk prioritas unduh (HANYA hint, bukan perubahan alur data).
  // "Sumber Air" ±1.150 baris × 28 kolom = CSV terbesar dan paling menentukan waktu
  // muat awal. Karena itu di data.js: (1) dimulai lebih dulu, (2) dikirim dengan
  // opsi fetch `priority:'high'`. Browser yang belum mendukung opsi `priority`
  // mengabaikannya tanpa error → perilaku lama tetap berlaku.
  // Kunci = nama sheet FISIK persis seperti `sheets[].name`. Nilai: 'high'|'low'|'auto'.
  fetchPriority: { 'Sumber Air': 'high' },

  /* ---------- Tahap 3b: auto-sync ringan, OPS-IN (dua fungsi MURNI, tanpa DOM) ----------
   * Dipisah dari app.js supaya aturannya bisa diuji tanpa browser.
   * 1) Auto-sync hidup HANYA bila pengguna sengaja membuka URL dengan
   *    ?auto=<menit> (dibatasi 5–60 menit). Tanpa parameter → 0 = sinkron
   *    manual seperti semula. Tidak disimpan di localStorage: tidak mengubah
   *    kebiasaan tab / perangkat / pengguna lain. ?auto=0 = mati eksplisit.
   * 2) Alasan sinkron otomatis ditunda; string kosong = boleh berjalan.
   */
  autoSyncFromQuery: function (search) {
    const m = String(search || '').match(/(?:^|[?&])auto=(\d{1,3})(?:&|$)/);
    if (!m) return 0;
    const n = Number(m[1]);
    if (!n) return 0;
    return Math.min(60, Math.max(5, n)) * 60000;
  },
  autoSyncGate: function (hidden, formOpen) {
    if (hidden) return 'hidden';
    if (formOpen) return 'form';
    return '';
  },

  /* ---------- Tahap 3c (prasyarat): pengukuran payload, OPS-IN ----------
   * HANYA aktif bila URL sengaja dibuka dengan ?diag=1. Tidak disimpan,
   * tidak mengubah kanal baca CSV, tidak mengubah data/KPI. Tujuannya
   * mengumpulkan "bandwidth nyata per sheet" sebelum memutuskan pindah ke
   * kanal JSON ringkas (masih butuh salinan + uji A/B + keputusan pemilik). */
  diagFromQuery: function (search) {
    return /(?:^|[?&])diag=1(?:&|$)/.test(String(search || ''));
  },

  /* ---------- Audit 13-12-2026: dua helper murni untuk mencegah state/URL senyap ----------
   * 1) src= pada snapshot Trend harus mencerminkan asal data, bukan flag yang sudah
   *    terhapus di loadData(). 2) Ukuran halaman dari localStorage hanya boleh
   *    memakai nilai yang benar-benar ada di dropdown; nilai rusak kembali ke 25. */
  trendSnapshotSrc: function (fromCache) {
    return fromCache ? 'buka' : 'sync';
  },
  pageSizeFromStorage: function (raw, allowed) {
    if (String(raw) === 'Infinity') return Infinity;
    const n = Number(raw);
    return Array.isArray(allowed) && allowed.indexOf(n) >= 0 ? n : 25;
  },

  // Cakupan bawaan grafik "Trend Jumlah Unit Terpasang" (kolom pada sheet Trend Terpasang).
  // 'Total' = seluruh unit terpasang (BANANA/GUAVA ikut). Sebelumnya 'AW08-AW15' membuat kartu
  // menampilkan 0 saat semua unit berada di BANANA/GUAVA.
  trendDefaultScope: 'Total',

  // Validasi identitas sheet: gviz mengembalikan sheet PERTAMA bila nama sheet tidak ditemukan.
  // Kolom-kolom ini wajib ada agar dashboard tidak menampilkan data sheet lain secara diam-diam.
  // (dipakai juga oleh mustCols pada setiap entri `sheets` di bawah)

  // Kolom terakhir tiap sheet → tabel pivot / catatan di kanan diabaikan.
  // Pembacaan juga berhenti otomatis di header kosong pertama.
  sheets: {
    detail:    { name: 'Detail Terpasang', endHeader: 'Kode Air', mustCols: ['Tanggal', 'Lokasi', 'Kode Engine', 'Kode Air'] },
    sumber:    { name: 'Sumber Air',       endHeader: 'Keterangan', mustCols: ['Kode Baru', 'Wilayah', 'Jenis Sumber Air', 'Pompa'] }, // kolom Keterangan menyimpan riwayat pindah pompa
    sumur:     { name: 'Pompa Sumur',      endHeader: 'Grease (kg)', keyHeader: 'LOKASI', mustCols: ['LOKASI', 'Jenis/Merk Pompa'] }, // catatan pompa sumur bor (maintenance & komponen) per lokasi
    mesin:     { name: 'Mesin',            endHeader: null, keyHeader: 'Kode Unit', mustCols: ['Kode Unit', 'Spec', 'KONDISI'] }, // berhenti di header kosong pertama
    irrigator: { name: 'Irrigator',        endHeader: null, keyHeader: 'KODE UNIT', mustCols: ['KODE UNIT', 'WILAYAH', 'Status'] }, // berhenti di header kosong pertama (kolom inspeksi SKOR/KONDISI ikut terbaca)
    pipa:      { name: 'Pipa',             endHeader: 'Grand Total', mustCols: ['Placement', 'Grand Total'] }, // matriks ringkasan: Placement × jenis × kondisi (satuan: batang)
    // Sheet "Unit Pendukung" berisi 2 tabel berdampingan → dibaca sebagai 2 key (block = regex header penanda blok)
    pendukung: { name: 'Unit Pendukung',   endHeader: null, block: '^kode\\s*unit$', mustCols: ['Wilayah', 'Aktivitas', 'Kode Unit'] },  // tb_pendukung: Wilayah, Aktivitas(jenis unit), Kode Unit
    aktwil:    { name: 'Unit Pendukung',   endHeader: null, block: '^volume', mustCols: ['Wilayah', 'Aktivitas', 'Kode', 'Volume'] },          // tb_aktwilayah: No, Wilayah, Aktivitas, Kode, Volume
    bergerak:  { name: 'Unit Pendukung',   endHeader: null, block: '^nopol$', mustCols: ['Divisi', 'Jenis Unit', 'Kode Unit', 'Nopol'] },          // tb_unitbergerak: NO, Divisi, Jenis Unit, Kode Unit, Nopol (unit bergerak/kendaraan per divisi)
    // tb_trend: riwayat jumlah unit terpasang per tanggal (diisi otomatis Apps Script: trigger harian + saat Sync/Pasang/Tarik) → grafik trend Overview & Detail
    trend:     { name: 'Trend Terpasang',  endHeader: 'Waktu Catat', keyHeader: 'Tanggal', mustCols: ['Tanggal', 'Total'] },
    // Riwayat unit (timeline): log otomatis Apps Script setiap Pasang/Pindah/Tarik/Tukar (sheet dibuat otomatis) + log pindah pompa sumur
    log:       { name: 'Log Perpindahan',  endHeader: 'Keterangan', keyHeader: 'Kode Engine', mustCols: ['Waktu', 'Kode Engine', 'Lokasi Lama'], optional: true },
    logpompa:  { name: 'Log Pompa Sumur',  endHeader: 'Keterangan', keyHeader: 'Kode Sumur', mustCols: ['Kode Sumur'], optional: true }
  },

  // Domain nilai yang sah per kolom (sheet → kolom → daftar nilai). Nilai di luar daftar
  // dianggap salah isi: dikosongkan dari tampilan/agregasi dan dilaporkan di Peringatan Data.
  domains: {
    sumber: { 'Pompa': ['Ada Pompa', 'Kosong', 'Rusak', 'Lebung'] }
  },

  // Tulis-balik ke spreadsheet (tombol "Pindah Unit"): URL Web App Apps Script dari apps-script/Code.gs.
  // Kosong = tiap perangkat mengisi URL sendiri lewat tombol ⚙ di form. Isi di sini agar berlaku untuk semua pengguna.
  writeApi: { url: 'https://script.google.com/macros/s/AKfycbyPNczhzDTyNHYCtQN66kfLWzRFc6WNax_65_Fwc17aeLXk8CIByYuU9MIfC87ghgF_UQ/exec' },

  // Komoditi yang memakai irigasi tetes (drip) → tidak memakai irrigator, sehingga Kode Irigator kosong adalah WAJAR.
  // Dicocokkan (tanpa membedakan huruf besar/kecil) dengan kolom Wil / Komoditi pada Detail Terpasang.
  dripCommodities: ['BANANA', 'GUAVA'],

  // Kolom non-komponen (dipakai untuk menghitung kondisi A/B/C keseluruhan unit)
  // Kolom komponen dideteksi OTOMATIS (kolom yang seluruh isinya A/B/C). Daftar ini hanya pengecualian tambahan
  // untuk kolom ringkasan yang kebetulan juga berisi A/B/C agar tidak ikut dihitung sebagai komponen.
  nonComponentCols: {
    mesin:     ['Mesin', 'Prodo', 'KONDISI', 'TEMUAN (B/C)', 'PETUGAS'],
    irrigator: ['KONDISI', 'TEMUAN (B/C)', 'PETUGAS']
  },

  // Sinonim nama kolom: dipakai bila header di spreadsheet diganti namanya
  synonyms: {
    'Siram': ['Terpasang'], 'Terpasang': ['Siram'],
    'HP': ['Power'], 'Power': ['HP'],
    'Divisi': ['Asal Mesin'], 'Asal Mesin': ['Divisi'],
    'Komoditi': ['Wil', 'Wilayah', 'WILAYAH'], 'Wil': ['Wilayah', 'WILAYAH', 'Komoditi'], 'Wilayah': ['Wil', 'WILAYAH'], 'WILAYAH': ['Wilayah', 'Wil']
  }
};
