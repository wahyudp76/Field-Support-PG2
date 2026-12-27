# 💧 Field Support Irigasi PG 2 — Dashboard Monitoring

Dashboard web interaktif (PWA) untuk memonitor operasional irigasi PG 2. Data **dibaca** langsung dari Google Spreadsheet lewat endpoint CSV publik dan dihosting gratis di **GitHub Pages** tanpa server. Untuk **menulis balik** (Pasang / Pindah / Tarik / Tukar Unit, Pindah Pompa, Repair format, dan catatan trend harian) dipakai Web App **Google Apps Script** yang dilindungi PIN — lihat `apps-script/Code.gs` dan bagian ✏️ di bawah.

🔗 **Live:** https://wahyudp76.github.io/Field-Support-PG2/
📊 **Sumber data:** [Google Spreadsheet](https://docs.google.com/spreadsheets/d/1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4)

## Tab & Fitur

| Tab | Isi |
|---|---|
| 📊 Overview | 7 kartu KPI (lapangan + peralatan/armada), grafik wilayah / engine / sumber air / status irrigator, ranking wilayah, trend, timeline pemasangan, kondisi peralatan, resume pipa & unit pendukung |
| 🚜 Detail Terpasang | Satu baris = satu titik irigasi (engine [+ irrigator] + sumber air), tren pemasangan, serta tombol Pasang / Pindah / Tarik / Tukar Unit. **Semua wilayah tampil tanpa filter bawaan**; filter `Wil` tetap tersedia |
| 🌊 Sumber Air | Inventaris lebung/reservoir & deep well seluruh PG (default PG2), volume real & potensi (m³), status pengukuran & pompa |
| 🛢️ Sumur Bor | Catatan maintenance & komponen pompa sumur bor per lokasi (sheet `Pompa Sumur`), komponen bekas/repair, umur maintenance |
| ⚙️ Mesin | Inventaris engine + kondisi komponen (A/B/C), komponen paling sering bermasalah, status & hasil inspeksi |
| 💦 Irrigator | Inventaris irrigator + kondisi komponen, status terpasang / standby / rusak |
| 🔩 Pipa | Matriks agregat Placement × jenis × kondisi (satuan batang), cek silang `Grand Total` |
| 🚜 Unit Pendukung | 3 tabel: unit pendukung per wilayah, tangki air & kapasitas (liter), unit bergerak/kendaraan (termasuk status dilelang/FADA) |
| 🗺️ Peta | Titik sumber air PG2 berkoordinat (Leaflet + fallback SVG), tautan ke unit terpasang & peringatan data |
| 🕘 Riwayat | Timeline pemasangan / pindah / tarik / tukar unit & pindah pompa dari sheet log |

Setiap tab bertabel: filter checklist per kolom kunci, pencarian, sort klik header, pagination, klik baris → detail lengkap, freeze kolom, mode kolom ringkas, export CSV (hasil filter), badge & chip berwarna. Di header tersedia pencarian global (`/` atau Ctrl+K), **📋 Ringkasan harian** siap kirim WhatsApp, **⚠️ peringatan data**, **⬇ Export CSV**, dan **⟳ Sync**. Tampilan memakai **light aurora glass** dengan aksen biru, cyan, teal, dan violet. **Tanpa auto-refresh** (`autoRefreshMs = 0`): data diperbarui saat halaman dibuka/reload atau saat tombol Sync ditekan.

## PWA (Installable)

Dashboard dapat dipasang sebagai aplikasi di Android / iOS / desktop:
- **Android/Chrome:** tombol **📲 Install** di header, atau menu ⋮ → *Install app*.
- **iOS/Safari:** Share → *Add to Home Screen*.
- Bekerja offline dengan data terakhir yang berhasil dimuat.

## Struktur File

```
Field-Support-PG2/
├── index.html                 # Halaman utama (layout & tab)
├── assets/
│   ├── css/style.css          # Tema & tampilan
│   ├── js/config.js           # ⚙️ Konfigurasi: ID spreadsheet, nama sheet, batas kolom
│   ├── js/data.js             # Ambil & parsing CSV dari Google Sheets, normalisasi data
│   ├── js/app.js              # Logika dashboard: KPI, filter, grafik, tabel, peta, riwayat, laporan
│   ├── js/edit.js             # Form tulis-balik ke spreadsheet (Pindah/Pasang/Tarik/Tukar/Pompa/Repair)
│   ├── img/og-cover.png        # gambar preview saat link dibagikan
│   └── icons/                  # ikon PWA 72–512 px (any + maskable), apple-touch, favicon
├── apps-script/Code.gs         # Web App Apps Script: tulis-balik + snapshot trend (PIN + LockService)
├── docs/                       # Audit, catatan perubahan data, rencana peningkatan
├── tests/                      # Tes regresi offline: data, kontrak sheet, integritas build
├── manifest.webmanifest        # Web App Manifest (installable PWA)
├── sw.js                       # Service worker: app shell offline + cache data terakhir
├── .github/workflows/pages.yml # Auto-deploy ke GitHub Pages saat push ke main
├── .nojekyll
└── README.md
```

## Cara Kerja Sinkronisasi Data

Dashboard memanggil endpoint CSV publik Google Sheets:
```
https://docs.google.com/spreadsheets/d/<ID>/gviz/tq?tqx=out:csv&sheet=<Nama Sheet>
```
Syarat: spreadsheet dibagikan **"Anyone with the link → Viewer"**. Perubahan di spreadsheet tampil setelah halaman dimuat ulang atau tombol **⟳ Sync** ditekan — tidak ada sinkron otomatis.

Sheet yang dibaca (**10 sheet fisik → 12 kunci** di `config.js`): `Detail Terpasang`, `Sumber Air`, `Pompa Sumur`, `Mesin`, `Irrigator`, `Pipa`, `Unit Pendukung` (3 blok tabel), `Trend Terpasang`, `Log Perpindahan`, `Log Pompa Sumur`. `edit.js` juga membaca `Master lokasi` untuk autocomplete kode lokasi → Wil. Sheet `Summary` dan `Dermaga SPE` tidak dibaca dashboard.

Pembacaan kolom berhenti pada header kosong pertama atau kolom terakhir yang ditentukan di `config.js` (`endHeader`), sehingga tabel pivot/catatan di sebelah kanan data **tidak ikut terbaca**. Kontrak header ini dijaga oleh `tests/contract.test.js` beserta snapshot `tests/fixtures/headers.json`: bila nama/urutan kolom berubah, jalankan `node tests/run-all.js` sebelum merilis.

## Aktifkan GitHub Pages (sekali saja)

1. Buka **Settings → Pages** di repo ini.
2. **Source:** pilih **GitHub Actions**.
3. Tunggu workflow *Deploy GitHub Pages* selesai (tab **Actions**), lalu buka https://wahyudp76.github.io/Field-Support-PG2/

## Tab Pipa (inventaris pipa)

Sheet **Pipa** berbentuk matriks ringkasan (bukan daftar per unit): baris = *Placement* (Central PG2 / OP2 / FM4), kolom = jenis pipa × kondisi. Satuan: **batang**.

- Struktur dibaca **otomatis dari header**: `Total <Jenis>` menentukan daftar jenis; `<Jenis> Good/Average/Poor/Reject` dibaca sebagai kondisi; sub-kolom lain (mis. `Ex Irrigator 100M`, `>50M`) dibaca sebagai kategori ukuran. Menambah jenis/penempatan baru di sheet otomatis ikut tampil.
- Dashboard **menjumlahkan komponen sendiri**; kolom `Total …` dan `Grand Total` di sheet hanya dipakai untuk cek silang — bila berbeda, sel ditandai oranye dan muncul peringatan di panel info.
- Isi tab: KPI (total, per jenis, Good/Average/Poor+Reject, penempatan), filter chip penempatan & jenis, chart (stacked per penempatan & jenis, komposisi jenis, kondisi, kondisi per penempatan), matriks seperti di sheet + baris total, analisa per jenis dan per penempatan.
- Overview: KPI *Total Pipa* dan kartu *Resume Inventaris Pipa* (chart + tabel ringkas + persentase Poor/Reject).

## Tab Unit Pendukung (tb_pendukung + tb_aktwilayah)

Sheet **Unit Pendukung** berisi dua tabel berdampingan dalam satu sheet; dashboard membacanya sebagai dua blok (dipisah kolom header kosong, dipilih berdasarkan header penanda di `config.js`: `block: '^kode\s*unit$'` dan `block: '^volume'`). Pivot bantuan di kanan (COUNTA/AVERAGE) otomatis diabaikan.

- **tb_pendukung** (Wilayah, Aktivitas = jenis unit, Kode Unit): KPI, filter chip Wilayah & Jenis, chart stacked per wilayah, komposisi jenis, matriks jenis × wilayah, daftar unit dengan pencarian.
- **tb_aktwilayah** (Wilayah, Aktivitas, Kode, Volume liter): tangki per wilayah & aktivitas, rata-rata volume (grouped bar), matriks aktivitas × wilayah (jumlah · rata-rata), daftar tangki.
- Pemeriksaan kualitas: kode duplikat (peringatan), kode placeholder `…0000` (info), awalan kode yang lazim dipakai jenis lain (info), volume jauh di bawah median aktivitas (info).
- Overview: KPI *Unit Pendukung* dan kartu *Resume Unit Pendukung*.

## Pemeriksaan kualitas data (validasi otomatis saat sync)

Setiap sinkronisasi, semua kolom angka & tanggal diperiksa. Bila ada nilai yang menyimpang, tombol **⚠️ N peringatan data** muncul di header, toast pemberitahuan tampil, dan sel terkait disorot kuning/merah di tabel (arahkan kursor untuk melihat alasannya).

| Deteksi | Contoh | Level |
|---|---|---|
| Pemisah desimal memakai titik di kolom berformat koma | `130317.78` → saran `130.317,78` | Peringatan |
| Pemisah ribuan memakai koma | `1,234.56` → saran `1.234,56` | Peringatan |
| Format campur / tidak valid | `1.234.56` | Error |
| Teks di kolom angka | `abc` | Error |
| Nilai ekstrem (> 50× median kolom) — indikasi salah pemisah | `104.183.210,00` → saran `104.183,21` | Peringatan |
| Tanggal tidak valid untuk format kolom | `31/13/2024` | Peringatan |

Panel peringatan menampilkan **sheet, nomor baris, kode, kolom, nilai terinput, masalah, dan saran perbaikan**; klik baris untuk melompat ke datanya; bisa diekspor CSV. Nilai **teks** dan **ekstrem** tidak diikutkan dalam total/KPI sampai diperbaiki di spreadsheet; nilai salah pemisah tetap dihitung sesuai maksud penulisnya.

### Pemeriksaan relasi titik irigasi (Detail Terpasang ↔ Mesin ↔ Irrigator ↔ Sumber Air)

Dijalankan setiap sinkronisasi; hasilnya masuk panel ⚠️ dan sel terkait disorot di tabel.

| Level | Kondisi |
|---|---|
| **Error** | Satu Kode Engine dipakai di >1 titik irigasi · satu Kode Irigator dipakai di >1 titik |
| Peringatan | Titik tanpa engine / tanpa irrigator (kecuali komoditi drip: BANANA & GUAVA — lihat `dripCommodities` di config.js) / tanpa sumber air (Sumber Air & Kode Air kosong) · Kode Air kosong padahal jenis terisi (atau sebaliknya) · Kode Engine/Irigator/Air tidak ada di sheet master · engine/irrigator terpasang di titik tetapi status di sheet master bukan "Terpasang" · mesin/irrigator berstatus Terpasang tetapi tidak tercatat di titik manapun |
| Info | Lokasi yang sama tercatat lebih dari sekali (bisa sah bila memang 2 unit) |

Kode Air yang dipakai lebih dari satu titik **tidak** diperingatkan (satu lebung wajar melayani beberapa titik).

## Ketahanan terhadap perubahan sheet

- **Kolom komponen A/B/C dideteksi otomatis** (kolom yang seluruh isinya A/B/C) → menambah/menghapus kolom komponen di sheet Mesin/Irrigator tidak perlu ubah kode.
- **Format tanggal & angka dideteksi per kolom** (`dd/mm/yyyy` vs `mm/dd/yyyy`, `1.234,56` vs `1234.56`).
- **Sinonim header** (`assets/js/config.js → synonyms`): mis. `Siram`↔`Terpasang`, `HP`↔`Power`, `Divisi`↔`Asal Mesin`. Jika header diganti nama, dashboard tetap bekerja; kolom yang benar-benar tidak ditemukan dicatat di console (`[Dashboard] Kolom tidak ditemukan`).
- **Gagal sinkron** (offline / Google tidak dapat diakses): data terakhir tetap ditampilkan, indikator merah "Offline — data terakhir".
- **Buka instan**: data sinkron terakhir disimpan di browser (localStorage, maks 7 hari) dan ditampilkan seketika saat dashboard dibuka, lalu disinkronkan ulang di latar belakang.
- Chart yang mengabaikan baris kosong menampilkan badge *n belum diisi* agar total batang vs KPI tetap transparan.
- Header kolom yang dipakai filter/chart tetapi tidak ditemukan di sheet dilaporkan sebagai peringatan di panel info (bukan hanya console).
- Unit tanpa penilaian komponen sama sekali tidak dihitung sebagai Kondisi A (ditandai *Belum ada penilaian* di panel info).

## Kustomisasi

- Ganti ID spreadsheet / nama sheet → `assets/js/config.js`
- Ubah kolom filter, KPI, atau grafik → objek `CONFIG` di `assets/js/app.js`
- Ubah prioritas unduh sheet besar → `fetchPriority` di `assets/js/config.js` (petunjuk untuk browser; aman dikosongkan)
- Ubah warna / tema → variabel CSS di `assets/css/style.css` dan token analitik `CHART_COLOR` di `assets/js/app.js` (`?v=` di `index.html`, manifest PWA, dan `VERSION` di `sw.js` wajib dinaikkan berbarengan)
- Periksa regresi sebelum push → `node tests/run-all.js`

## Menjalankan Lokal

Cukup buka `index.html` di browser, atau jalankan server statis:
```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

Pemeriksaan regresi offline (tanpa jaringan, ~1 detik):
```bash
node tests/run-all.js
# atau satu suite: node tests/data.test.js | contract.test.js | static.test.js
```

### Sinkron otomatis (opsional — nonaktif secara bawaan)

Dashboard **tidak** menyinkron otomatis: data dimuat saat halaman dibuka/reload atau tombol **⟳ Sync** ditekan. Bila sebuah perangkat memang membutuhkan, tambahkan `?auto=<menit>` (**5–60**) pada URL, misalnya `https://wahyudp76.github.io/Field-Support-PG2/?auto=10#sumber`. Saat aktif, sinkron berjalan setiap N menit **hanya ketika tab terlihat**, ditunda bila form tulis-balik terbuka, dan saat tab dibuka kembali melanjutkan sisa jeda (bukan langsung mengunduh ulang). Pengaturan ini **tidak disimpan**, jadi tidak berlaku untuk pengguna/perangkat lain; hapus parameter untuk kembali ke sinkron manual. Detail: `docs/RENCANA-IMPROVEMENT-2026-12-12.md`.



## ✏️ Pindah Unit — tulis-balik ke spreadsheet

Tombol **Pindah Unit** (klik baris di tab *Detail Terpasang* → tombol di atas rincian) mengubah baris unit tersebut langsung di sheet **Detail Terpasang**:
kolom `Lokasi`, `Wil`, `Tanggal` diperbarui; `Kode Air` & `Sumber Air` **mempertahankan rumus** sheet bila kolom itu berumus (rumus dipulihkan dari baris lain bila sebelumnya tertimpa) — hanya jika rumus tidak menghasilkan kode (lokasi belum punya sumber air) nilai pilihan pengguna (kode terdekat) ditulis sebagai teks dan riwayat (`Pindah dari <lokasi lama> (<kode air lama>) <tanggal>`) ditambahkan di `Keterangan`. Setiap perubahan juga dicatat di sheet `Log Perpindahan` (dibuat otomatis).

**Rekomendasi sumber air** untuk lokasi baru diambil dari sheet *Sumber Air*:
1. Sumber air yang kolom `Lokasi`/`Kedekatan Lokasi`-nya memuat blok tujuan (mis. `303M`) → *sesuai lokasi*.
2. Bila tidak ada: sumber air dengan nomor blok sama (`303*`), lalu yang terdekat berdasarkan `Koordinat X/Y` (acuan centroid blok tujuan, atau blok bernomor terdekat di wilayah yang sama) → *terdekat*, lengkap dengan jarak, volume, dan status.

**Pemasangan backend (sekali, oleh pemilik spreadsheet)** — lihat komentar di `apps-script/Code.gs`:
1. Extensions → Apps Script → tempel `Code.gs` → simpan.
2. Project Settings → Script Properties → `PIN` = PIN yang diminta dashboard.
3. Deploy → New deployment → Web app (Execute as *Me*, Who has access *Anyone*) → salin URL `…/exec`.
4. Tempel URL ke `writeApi.url` di `assets/js/config.js` (berlaku semua pengguna) atau lewat tombol **⚙ Atur URL Web App** (per perangkat).

**Tarik ke Bengkel** (tombol merah di form yang sama): menghapus baris unit dari *Detail Terpasang* (dengan konfirmasi), opsional mengubah kolom `Status` unit di sheet *Mesin* / *Irrigator* (Standby / Rusak / Perbaikan / tidak diubah), dan mencatatnya di `Log Perpindahan` dengan penanda `TARIK KE BENGKEL`. Kolom `No` yang berumus berantai (mis. `=A9+1`) otomatis diperbaiki setelah baris dihapus: pola rumus (R1C1) disimpan sebelum hapus dan sel yang menjadi `#REF!` diisi ulang dengan pola yang sama (baris data pertama diberi angka 1).

**Pasang Unit** (tombol ➕ di atas tabel Detail Terpasang): menambah baris unit baru. Pengguna mengisi Tanggal, Bengkel, Lokasi (autocomplete dari sheet **Master Lokasi**; kolom **Wil terisi otomatis** dari `Plantation code` master, juga berlaku di form Pindah Unit), Kode Engine, Kode Irigator (daftar pilihan hanya unit berstatus **Standby** di sheet Mesin/Irrigator yang belum tercatat terpasang; kode lain tetap bisa diketik manual tetapi diberi peringatan / konfirmasi), Keterangan, serta memilih rekomendasi sumber air. Apps Script menyisipkan baris **tepat di bawah baris terakhir wilayah (Wil) yang sama** (atau di akhir sheet bila wilayah belum ada), menyalin format baris acuan, lalu untuk kolom lain (`No`, `Jenis Engine`, `Terpasang`, `Power`, `Sumber Air`, `Kode Air`, …) **meniru rumus kolom tersebut (R1C1 relatif)**; hanya bila kolom tidak berumus atau rumusnya menghasilkan kosong/error, nilai usulan dari dashboard ditulis sebagai teks. Rantai rumus kolom `No` disambung ulang (baris baru dan baris setelahnya). Opsional: kolom `Status` di sheet Mesin/Irrigator diubah menjadi `Terpasang`. Semua tercatat di `Log Perpindahan` dengan penanda `PASANG BARU`.

**Pindah Pompa Sumur** (tab Sumber Air — tombol 🔄 di atas tabel, atau di detail sumur bor): mencatat ketersediaan pompa sumur bor dengan menulis langsung ke kolom `Pompa` sheet *Sumber Air* (nilai `Ada Pompa` / `Kosong` / `Rusak`). Dua mode: *pindah pompa antar sumur* (sumur asal → Kosong/Rusak, sumur tujuan → Ada Pompa, dalam satu transaksi) dan *ubah kondisi pompa satu sumur*. Server memverifikasi nilai Pompa saat ini (menolak bila data sudah berubah), hanya menyentuh kolom `Pompa` (Status/Update dibiarkan — bila berumus akan mengikuti), dan mencatat setiap perubahan di sheet `Log Pompa Sumur`. KPI *Sumur Ada Pompa* (dengan jumlah kosong/rusak) dan filter `Pompa` ditambahkan di tab Sumber Air.

**Tab Sumur Bor** (sheet `Pompa Sumur`): catatan maintenance & komponen pompa sumur bor per lokasi. Dashboard menormalkan kolom `LOKASI`, menautkannya ke sheet Sumber Air (kolom turunan `Kode Sumur`, `Wilayah`, `Pompa (Sumber Air)`, `Status (Sumber Air)`), menghitung `Komponen Bekas/Repair` dan `Hari Sejak Maintenance`, lalu menampilkan KPI, *Resume Analisa* (siap pakai, komponen bekas terbanyak, maintenance > 180 hari, lokasi yang tidak dikenali / tidak sinkron dengan kolom Pompa di Sumber Air, sumur "Ada Pompa" tanpa catatan), chart dan tabel detail. Form **Pindah Pompa Sumur** menampilkan deskripsi pompa dari tab ini untuk sumur asal, mengisi Keterangan otomatis dari deskripsi tersebut, menyediakan tombol lompat ke detail Sumur Bor, dan (opsional, default aktif) memindahkan catatan di sheet `Pompa Sumur` ke lokasi sumur tujuan (kolom `LOKASI` diubah, riwayat ditambahkan di `Keterangan`). Tombol **🔄 Sinkron dari Sumber Air** di tab ini menampilkan sumur bor PG2 yang kolom `Pompa`-nya "Ada Pompa" tetapi belum punya catatan di sheet `Pompa Sumur`, lalu (dengan PIN) menambahkan baris baru di sheet tersebut (LOKASI, Kondisi Akhir Sumur, Keterangan SIAP PAKAI; No/rumus meniru baris terakhir) — detail maintenance dilengkapi manual. Tidak pernah menghapus baris.

Keamanan: PIN diverifikasi di Apps Script (tidak ada di kode web); baris dicocokkan ulang berdasarkan Lokasi + Kode Engine + Kode Irigator sebelum ditulis; `LockService` mencegah tulis bersamaan.

## Repair all format
Di modal **⚠️ peringatan data** ada tombol **🛠 Repair all format**: memperbaiki otomatis sel yang salah format — tanggal tak baku (ditulis ulang sebagai tanggal asli), angka dengan pemisah ribuan/desimal keliru (ditulis ulang sebagai angka), dan sel rumus error `#REF!/#N/A/...` (rumus disalin ulang dari baris terdekat yang sehat). Memerlukan PIN; nilai lama dicatat di sheet **Log Perbaikan Format**. Temuan duplikat/relasi/nilai ekstrem tetap manual.

Parser tanggal juga mengenali tampilan `29-Mei-2026`, `29 Mei 2026`, `2026/05/29`, `29.05.2026`, `29-05-26`, serial Excel.
Pindah Pompa Sumur (v12) juga menulis riwayat ke kolom **Keterangan** sheet Sumber Air: sumur asal "Pompa dipindah ke <kode> (lokasi) dd/mm/yyyy", sumur tujuan "Pompa dipindah dari …"; keterangan lama dipertahankan di belakang (maks 400 karakter).

<!-- deploy 1794248128 -->

## Tukar Unit (engine / irigator)
Di panel detail unit terpasang → **🔁 Tukar Unit**. Dua mode: *Tukar dengan lokasi lain yang terpasang* (kode unit kedua baris saling bertukar) dan *Ganti dengan unit standby* (unit lama kembali ke bengkel; status di sheet Mesin/Irrigator diperbarui). Hanya kolom Kode Engine/Kode Irigator yang berubah; riwayat ditulis ke Keterangan, Tanggal diisi tanggal tukar, dan tercatat di "Log Perpindahan". Membutuhkan Code.gs **v14** (aksi `swap`; v14 juga memperbaiki error `SHEET_LOG_REPAIR is not defined` pada Perbaikan format).

## Status audit & peningkatan bertahap

- Hasil audit 11-12-2026 (PR **#1**) sudah **di-merge ke `main` pada 10 Des 2026 23:05 UTC** dan terbit di GitHub Pages. Rincian: `docs/AUDIT-2026-12-11.md`.
- Perubahan data yang sudah disetujui pemilik tercatat di `docs/PERUBAHAN-DATA-2026-12-11.md`. Nilai `nanas` / `pisang` pada kolom `Pompa` **sengaja dibiarkan** (keputusan pemilik 11-12-2026) dan diabaikan dari agregasi.
- `Code.gs` yang aktif saat ini adalah **v17** (header di atas menyebut versi lama sebagai catatan historis kebutuhan tiap fitur).
- Peningkatan selanjutnya dijalankan bertahap dengan batas aman dan daftar verifikasi: **`docs/RENCANA-IMPROVEMENT-2026-12-12.md`**.
- Audit kualitas isian spreadsheet (read-only, 13-12-2026): **`docs/KUALITAS-DATA-2026-12-13.md`**; protokol uji tombol tulis-balik pada **salinan**: **`docs/UJI-TULIS-BALIK-2026-12-13.md`**. Keduanya tidak mengubah data produksi.
- Kode Apps Script siap tempel: **`apps-script/Code.gs`** (Web App penulis v17) dan **`apps-script/PEMELIHARAAN-DATA-2026-12-13.gs`** (pemeliharaan data, manual & idempoten; versi terbaru aman untuk project standalone **dan** kolom bertipe `DATE`). Cara pasang, deploy, dan verifikasi: **`docs/PANDUAN-APPS-SCRIPT-2026-12-13.md`** — **salin ulang** bila berkas lama sudah ditempel. Pemasangan dilakukan pemilik; repo tidak menyimpan PIN.
- Verifikasi deployment produksi + audit ulang **read-only** (13-12-2026, `?action=ping` → v17 / `pinSet:true` / `Draft Dashboard`): **`docs/VERIFIKASI-DEPLOY-2026-12-13.md`**. Tidak ada perubahan kode, config, maupun data produksi.
- **Tahap 5 (13-12-2026):** `?diag=1` menyediakan pengukuran payload per sheet sebagai **prasyarat** evaluasi 3c (kanal baca tetap CSV publik). Upgrade workflow Pages ke aksi native Node 24 **sudah diterapkan** setelah izin `workflows` diberikan pada GitHub App `arena-ai-coding-agent`; arsip patch tetap di `docs/PATCH-PAGES-NODE24-2026-12-13.diff`. Keputusan JSON/izin baca serta uji tulis Tahap 4 masih menunggu pemilik. Versi saat Tahap 5: **`?v=86` / `fs-pg2-v86`**. Rincian: `docs/RENCANA-IMPROVEMENT-2026-12-12.md` + `docs/VERIFIKASI-DEPLOY-2026-12-13.md` §9.
- **Tahap 6 (13-12-2026):** audit menyeluruh kebenaran data spreadsheet ↔ web, kualitas sinkronisasi, stabilitas, performa, tampilan mobile/desktop, dan smoke test tombol. Dua bug senyap diperbaiki (`src=` snapshot Trend selalu `sync`; ukuran halaman `localStorage` rusak tidak menyelaraskan state), helper murni + suite regresi baru ditambahkan. Versi **`?v=87` / `fs-pg2-v87`**. `npm test` → **9 suite / 438 pemeriksaan / 0 gagal**; `npm run test:ui` → **19 cek × 2 viewport / 0 error** (butuh `npm i`). Laporan: `docs/AUDIT-MENYELURUH-2026-12-13.md`.
- **Tahap 7 (13-12-2026):** redesain tampilan sesuai pilihan pemilik — sidebar desktop + bottom nav HP, tema **light aurora glass**, dan sprite **SVG garis inline** untuk navigasi/tombol/KPI. Strip 10 tab lama dihapus, tetapi 10 view, hash, shortcut PWA, filter, chart, handler tulis-balik, dan sinkron manual tetap dipertahankan. Versi **`?v=88` / `fs-pg2-v88`**. `npm test` → **10 suite / 483 pemeriksaan / 0 gagal**; `npm run test:ui` → **36 cek × 2 viewport / 0 error / 0 warning / 0 POST** (butuh `npm i`). Rincian: `docs/REDESAIN-UI-2026-12-13.md`.
- **Tahap 8 (16-12-2026):** ikon PWA direfresh dengan latar aurora biru–cyan–violet, emblem resmi tetap dipertahankan, warna `theme_color`/`background_color` diselaraskan, dan seluruh ukuran ikon + favicon dicache oleh service worker. Palet grafik Overview, Sumur Bor, Pipa, Pendukung, Riwayat, dan Peta diganti ke tone tema baru; alias warna konfigurasi lama tetap aman. Versi **`?v=89` / `fs-pg2-v89`**. Tes aset/tema baru: `tests/theme-assets.test.js`; rincian: `docs/TEMA-PWA-GRAFIK-2026-12-16.md`.
- **Tahap 9 (16-12-2026):** optimasi scroll dan grafik: backdrop blur, blob aurora bergerak, dan animasi dekoratif terus-menerus dihentikan; chart dibuat dekat viewport, animasi menyesuaikan perangkat, kepadatan pixel canvas dibatasi 1,5×, serta grafik garis tidak lagi dibuat dua kali. Cache aplikasi/PWA **`?v=90` / `fs-pg2-v90`**. `npm test` → **13 suite / 647 pemeriksaan / 0 gagal**; `npm run test:ui` → **36 cek × 2 viewport / 0 error / 0 warning**. Rincian: `docs/PERFORMA-UI-2026-12-16.md`.
- **Tahap 10 (12-12-2026):** timeout baca kini mencakup body respons; cache CSV Service Worker diberi status stale (termasuk fallback 429/5xx); dashboard memberi peringatan untuk tanggal Trend masa depan dan `Belum Ukur` dengan volume real positif tanpa auto-correct. Cache aplikasi/PWA **`?v=91` / `fs-pg2-v91`**. `npm test` → **14 suite lulus**; `npm run test:ui` → **41 cek × 2 viewport / 0 error / 0 warning**. Data audit bersifat read-only; rincian & tindak lanjut: `docs/AUDIT-REVALIDASI-2026-12-12.md`.
- Peningkatan Tahap 1–3b (dokumentasi + tes, aksesibilitas, prioritas unduh, auto-sync ops-in) dikirim ke `main` melalui **PR #2**: https://github.com/wahyudp76/Field-Support-PG2/pull/2 (status & riwayat merge lihat di tautan tersebut).
