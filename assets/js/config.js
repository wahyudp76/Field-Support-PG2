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

  // Kolom terakhir tiap sheet → tabel pivot / catatan di kanan diabaikan.
  // Pembacaan juga berhenti otomatis di header kosong pertama.
  sheets: {
    detail:    { name: 'Detail Terpasang', endHeader: 'Kode Air' },
    sumber:    { name: 'Sumber Air',       endHeader: 'Keterangan' }, // kolom Keterangan menyimpan riwayat pindah pompa
    sumur:     { name: 'Pompa Sumur',      endHeader: 'Grease (kg)', keyHeader: 'LOKASI' }, // catatan pompa sumur bor (maintenance & komponen) per lokasi
    mesin:     { name: 'Mesin',            endHeader: null, keyHeader: 'Kode Unit' }, // berhenti di header kosong pertama
    irrigator: { name: 'Irrigator',        endHeader: null, keyHeader: 'KODE UNIT' }, // berhenti di header kosong pertama (kolom inspeksi SKOR/KONDISI ikut terbaca)
    pipa:      { name: 'Pipa',             endHeader: 'Grand Total' }, // matriks ringkasan: Placement × jenis × kondisi (satuan: batang)
    // Sheet "Unit Pendukung" berisi 2 tabel berdampingan → dibaca sebagai 2 key (block = regex header penanda blok)
    pendukung: { name: 'Unit Pendukung',   endHeader: null, block: '^kode\\s*unit$' },  // tb_pendukung: Wilayah, Aktivitas(jenis unit), Kode Unit
    aktwil:    { name: 'Unit Pendukung',   endHeader: null, block: '^volume' },          // tb_aktwilayah: No, Wilayah, Aktivitas, Kode, Volume
    bergerak:  { name: 'Unit Pendukung',   endHeader: null, block: '^nopol$' },          // tb_unitbergerak: NO, Divisi, Jenis Unit, Kode Unit, Nopol (unit bergerak/kendaraan per divisi)
    // tb_trend: riwayat jumlah unit terpasang per tanggal (diisi otomatis Apps Script: trigger harian + saat Sync/Pasang/Tarik) → grafik trend Overview & Detail
    trend:     { name: 'Trend Terpasang',  endHeader: 'Waktu Catat', keyHeader: 'Tanggal' },
    // Riwayat unit (timeline): log otomatis Apps Script setiap Pasang/Pindah/Tarik/Tukar (sheet dibuat otomatis) + log pindah pompa sumur
    log:       { name: 'Log Perpindahan',  endHeader: 'Keterangan', keyHeader: 'Kode Engine', optional: true },
    logpompa:  { name: 'Log Pompa Sumur',  endHeader: 'Keterangan', keyHeader: 'Kode Sumur', optional: true }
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
