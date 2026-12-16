# Rencana peningkatan bertahap — 12 Desember 2026

Disusun setelah mempelajari struktur repo, kode, dan isi spreadsheet produksi.
Tujuan: menjalankan improvement **satu per satu**, tiap tahap diverifikasi sebelum lanjut, sehingga perubahan tidak memicu bug baru.

> **Status pengiriman (12-12-2026):** Tahap 1–3b dikirim dari branch `arena/d09dfaaf-field-support-pg2` ke `main` melalui **PR #2**: https://github.com/wahyudp76/Field-Support-PG2/pull/2 . Status dan waktu merge dapat dilihat pada tautan PR tersebut. Tidak ada CI check pada branch (workflow Pages hanya jalan saat push ke `main`); pemeriksaan regresi dijalankan lokal lewat `node tests/run-all.js`.

## Prinsip & batas yang tidak dilanggar

1. **Spreadsheet produksi tidak diubah** tanpa persetujuan tertulis pemilik data. Khususnya nilai `nanas` / `pisang` pada kolom `Pompa` **sengaja dibiarkan** (keputusan pemilik 11-12-2026, commit `e6ccc78`).
2. `writeApi.url`, PIN, dan deployment Apps Script **tidak disentuh**. Tidak ada tulis ke sheet produksi dari pekerjaan ini.
3. Kanal baca tetap CSV publik `gviz`; `autoRefreshMs = 0` (tanpa auto-sync) tetap menjadi bawaan sampai ada keputusan lain.
4. Setiap perubahan aset wajib menaikkan **`?v=` di `index.html` DAN `VERSION` di `sw.js`** secara bersamaan (dicek `tests/static.test.js`).
5. Kontrak kolom sheet dijaga `tests/contract.test.js` + snapshot `tests/fixtures/headers.json`. Bila header sheet berubah, perbarui kode **dan** snapshot, lalu jalankan ulang tes — jangan melonggarkan tes agar hijau.
6. Urutan kerja: **dokumentasi & pengaman → tampilan → perilaku → data**. Kode runtime tidak disentuh sebelum tahap 1 selesai.

## Tahapan

| Tahap | Isi | Risiko | Cara verifikasi | Status |
|---|---|---|---|---|
| **1** | Sinkronisasi `README.md` (10 tab, 10 sheet, peran Apps Script, tema tunggal, status PR #1) + pembaruan status `docs/AUDIT-2026-12-11.md`; tambah `tests/static.test.js`, `tests/contract.test.js`, `tests/fixtures/headers.json`, `tests/run-all.js` | **Nol** — tidak ada perubahan file runtime | `node tests/run-all.js`, `git diff --stat` | ✅ **Selesai 12-12-2026** |
| **2** | UI/UX & aksesibilitas kecil: indikator gulir strip tab di mobile, target sentuh tombol utama ≥ 44 px, fokus keyboard `:focus-visible`, dukungan `prefers-reduced-motion` | Rendah — perubahan tampilan, tanpa logika | `node tests/run-all.js` + pratinjau langsung (desktop & mobile) | ✅ **Selesai 12-12-2026** |
| **3a** | Prioritas unduh sheet terbesar: `Sumber Air` dimulai lebih dulu & `fetch priority:high` (hint saja) | Rendah — hanya urutan inisiasi + opsi fetch | Tes fungsi `fetchAll()` dengan `fetch` tiruan + `node tests/run-all.js` | ✅ **Selesai 12-12-2026** |
| **3b** | Auto-sync ringan **ops-in**: hanya aktif dengan `?auto=<menit>` (5–60), jeda saat tab tersembunyi/form terbuka, lanjut sisa jeda saat tab aktif lagi | Sedang — menyentuh `config.js` + `app.js`, tapi **bawaan tidak berubah** | Tes fungsi murni + ekstraksi `scheduleAuto()` di vm + `node tests/run-all.js` | ✅ **Selesai 12-12-2026** |
| **3c** | Evaluasi kanal JSON ringkas & penguatan akses baca publik | Tinggi — mengubah cara baca & izin spreadsheet | Perlu keputusan pemilik + uji pada salinan | 🔄 **Persiapan 13-12-2026**: diagnostik payload `?diag=1` ✅; **kanal JSON & izin baca masih menunggu keputusan pemilik + salinan** |
| **4** | Kualitas isian spreadsheet & uji tombol tulis-balik | **Tinggi** — menyentuh data | Hanya pada **salinan** spreadsheet + deployment Apps Script terpisah + PIN uji | 🔄 **Sebagian 13-12-2026**: audit read-only + audit ulang, protokol, tes dry-run, dan `ping` deployment produksi v17/PIN ✅; **eksekusi tulis tetap menunggu salinan & keputusan pemilik** |

## Yang sudah disiapkan pada Tahap 1

- `tests/run-all.js` — satu perintah untuk seluruh suite (saat ini 9 suite / **438 pemeriksaan, 0 gagal**; +1 suite UI opsional bila `jsdom` terpasang).
- `tests/static.test.js` — sintaks JS, keselarasan versi aset/service worker, kelengkapan aset & ikon, keselarasan tab ↔ view ↔ shortcut manifest, regresi AUD-09/10/11/16.
- `tests/contract.test.js` + `tests/fixtures/headers.json` — sidik jari header 12 sheet: `mustCols`, `keyHeader`, `endHeader`, penanda blok `Unit Pendukung`, dan kolom yang dipakai KPI/filter/grafik. Ini pencegah kelas bug AUD-01 (salah cakupan kolom) dan AUD-04 (sheet salah terbaca diam-diam).
- Tripwire kebijakan: tes **akan gagal** bila `autoRefreshMs`, `trendDefaultScope`, `dripCommodities`, domain `Pompa`, atau versi aset berubah tanpa pembaruan tes → perubahan perilaku tidak bisa lolos diam-diam.

## Catatan Tahap 2

- Perubahan CSS **hanya berupa blok baru di akhir `assets/css/style.css`** (override aturan lama); tidak ada aturan lama yang diubah/dihapus → rollback tinggal menghapus blok bertanda `TAHAP 2`.
- `index.html` (`?v=82`) dan `sw.js` (`VERSION = 'fs-pg2-v82'`) dinaikkan **berbarengan** agar cache lama tidak menyajikan CSS usang; keselarasan ini dicek `tests/static.test.js`.
- Tidak ada perubahan `app.js` / `data.js` / `edit.js` / `config.js`, tidak ada perubahan data spreadsheet, dan tidak ada listener `animationend`/`transitionend` yang bisa terpengaruh oleh `prefers-reduced-motion`.
- Dampak yang disengaja: scrollbar tipis 4 px di strip tab mobile, tombol utama 42 → 44 px pada perangkat sentuh, outline fokus saat navigasi keyboard, animasi dimatikan bila sistem meminta pengurangan gerakan.

## Catatan Tahap 3a — prioritas unduh (aman dulu)

**Yang diubah**
- `config.js`: tambah `fetchPriority: { 'Sumber Air': 'high' }` (nama sheet fisik sebagai kunci).
- `data.js`: `fetchText()` menyisipkan `opts.priority` **hanya** untuk sheet yang terdaftar; `fetchAll()` memulai sheet berprioritas lebih dulu.
- `index.html` (`?v=83`) + `sw.js` (`fs-pg2-v83`) dinaikkan berbarengan.
- `tests/fetch-priority.test.js`: menjalankan `config.js` + `data.js` sungguhan di `vm` dengan `fetch` tiruan dan CSV dari snapshot header.

**Yang sengaja TIDAK diubah**
- URL/kanal baca (tetap `gviz` CSV publik), jumlah sheet, isi/urutan data, `autoRefreshMs = 0`, `trendDefaultScope`, domain nilai, tulis-balik, dan data spreadsheet.
- Opsi `cache:'no-store'` + `signal` timeout 20 dtk + retry 3× tetap utuh; sheet tanpa prioritas **tidak** mendapat properti tambahan.
- Urutan relatif 12 key dipertahankan dalam tiap kelompok (pakai `filter + concat`, bukan `sort`) agar memo 5 detik untuk 3 key `Unit Pendukung` tetap mencegah unduh ganda. Hasil `fetchAll()` tetap dipetakan berdasarkan **key**, bukan indeks.

**Cara kerja & batasannya:** `priority` adalah *hint* jaringan. Browser yang mendukung (Chrome/Edge 101+, Firefox 132+, Safari 17.2+) dapat mendahulukan berkas terbesar; browser lama mengabaikannya tanpa error, sehingga perilaku lama tetap berlaku. Ini **tidak** menjamin waktu muat lebih cepat di semua jaringan — pengukuran nyata perlu dilakukan di lapangan sebelum memutuskan Tahap 3b.

**Cara mematikan / mengubah:** hapus atau ubah `fetchPriority` di `config.js`; tidak ada kode lain yang perlu disentuh.

## Catatan Tahap 3b — auto-sync ringan, OPS-IN

**Cara pakai (tidak ada perubahan bagi pengguna biasa):** bawaan tetap `autoRefreshMs = 0`, yaitu sinkron hanya saat halaman dibuka/reload atau tombol **⟳ Sync** ditekan. Untuk perangkat yang memang membutuhkan, tambahkan parameter pada URL, misalnya:

```
https://wahyudp76.github.io/Field-Support-PG2/?auto=10#sumber
```

- Nilai **5–60 menit**; di luar itu dibulatkan ke batas terdekat. `?auto=0` = mati eksplisit.
- **Tidak disimpan** di `localStorage`/cookie: hanya berlaku untuk tab yang membuka URL tersebut, tidak mengubah perangkat atau pengguna lain.
- Fragment `#sumber` tetap boleh dipakai; `history.replaceState(..., '#' + tab)` mempertahankan query string.
- Menonaktifkan: hapus `?auto=…` dari URL lalu muat ulang.

**Aturan pengaman saat aktif**
- Timer **dimatikan** saat `document.hidden` (tab/iframe tersembunyi) → hemat kuota Google Sheets & baterai.
- Timer **ditunda 30 detik** bila form tulis-balik terbuka → data tidak berubah saat pengguna sedang mengetik.
- Saat tab kembali terlihat, dihitung **sisa jeda** dari `lastSyncAt`; sinkron langsung (1,5 dtk) hanya bila data sudah melewati interval.
- `snapshotTrend()` sudah dibatasi maksimal 1× per jam per perangkat untuk panggilan non-manual, jadi auto-sync tidak menambah beban tulis ke Apps Script secara berarti.

**Yang diubah:** `config.js` (`autoSyncFromQuery`, `autoSyncGate` — fungsi murni), `app.js` (baca `location.search` sekali saat muat, `scheduleAuto`, `visibilitychange`, judul tombol Sync), `index.html`/`sw.js` (`?v=84` ↔ `fs-pg2-v84`), `tests/autosync.test.js` (39 pemeriksaan: helper murni + perilaku `scheduleAuto()` yang diekstrak dari sumber dan dijalankan di vm dengan timer/DOM tiruan).

**Yang tidak diubah:** kanal baca `gviz` CSV, URL spreadsheet, jumlah sheet, logika KPI/filter/tabel, tulis-balik/PIN, `Code.gs`, data spreadsheet, dan kebijakan bawaan.

## Evaluasi yang sengaja ditunda (3c)

Dua rekomendasi audit **tidak** diimplementasikan sekarang karena menyentuh keputusan pemilik, bukan sekadar kode:

1. **Kanal JSON ringkas.** `gviz/tq?tqx=out:csv` saat ini mengirim seluruh kolom sheet (termasuk kolom panjang yang tidak dipakai dashboard). Mengganti ke `tqx=out:json` + `tq` (SELECT kolom tertentu) berpotensi mengecilkan payload, tetapi mengubah format respons, penanganan tanggal/angka Indonesia, dan deteksi blok `Unit Pendukung`. Risiko salah KPI terlalu besar tanpa salinan spreadsheet + uji A/B. Perlu diukur dulu: bandwidth nyata per sheet dari lapangan.
2. **Penguatan akses baca.** Spreadsheet harus tetap *Anyone with the link → Viewer* agar `gviz` CSV bekerja tanpa autentikasi; konsekuensinya sheet log (yang memuat email pengguna) ikut terbaca publik. Membatasi akses berarti pindah ke autentikasi/backend proxy — perubahan arsitektur + biaya, dan dapat memutus PWA offline. **Butuh keputusan tertulis pemilik** sebelum disentuh.

Keduanya dicatat di sini agar tidak hilang, tanpa mengubah perilaku aplikasi hari ini. **Update 13-12-2026:** prasyarat pengukuran sudah tersedia lewat `?diag=1` (lihat bagian Tahap 5 di bawah), tetapi kanal baca maupun izin tetap tidak diubah.

## Catatan Tahap 4 (13-12-2026) — persiapan, BUKAN eksekusi tulis

**Yang sudah selesai**
- `docs/KUALITAS-DATA-2026-12-13.md` — audit kualitas isian **read-only** pada spreadsheet produksi: 7 koordinat kosong (4 PG2 + 2 PG3 + 1 PG1), 1 baris tanggal trend berformat `m/d/yyyy`, 132 `Mesin.Komoditi` kosong yang ternyata 130 `Standby` + 2 `Rusak`, spasi pada `Keterangan Ukur`, serta konfirmasi nilai yang sengaja dibiarkan.
- `docs/UJI-TULIS-BALIK-2026-12-13.md` — protokol lengkap uji 7 aksi tulis + `verify`/`ping`/`snapshot` pada **salinan**, termasuk cara mengisolasi baca & tulis lewat `localStorage` tanpa mengubah repo, matriks skenario, dan langkah kembali ke produksi.
- `tests/writeback.test.js` — 73 pemeriksaan **dry-run**: `Code.gs` dijalankan di `vm` dengan layanan Apps Script tiruan; handler penulis diganti spy. Terbukti PIN salah/belum diatur/tanpa field `pin` → **nol penulisan**, aksi benar → tepat satu handler, serta keselarasan nama sheet, header log, daftar aksi, `LockService`, dan bentuk POST.

**Yang sengaja TIDAK dilakukan**
- Tidak ada sel produksi yang ditulis, tidak ada salinan spreadsheet yang dibuat, tidak ada deployment Apps Script uji, tidak ada PIN uji, dan tidak ada tombol tulis yang ditekan. Sandbox ini tidak punya browser maupun akses deploy Apps Script.
- Tidak ada perubahan `config.js`, `data.js`, `app.js`, `edit.js`, `Code.gs`, `index.html`, `sw.js`, atau CSS. Karena tidak ada aset yang berubah, versi `?v=84` / `fs-pg2-v84` **tidak dinaikkan** (tidak perlu invalidate cache).

**Yang masih harus diputuskan pemilik:** membuat salinan + deployment uji, lalu menjalankan matriks skenario. Sampai itu terjadi, Tahap 4 **belum selesai** dan tidak boleh ditandai demikian.

## Lanjutan 13-12-2026 — handoff Apps Script & filter bawaan Detail

Sesuai arahan pemilik: **"yang berkaitan dengan appscript share saja kode nya saya ubah ke appscript dan sisanya lanjutkan commit"**.

**Diserahkan (pemilik yang memasang ke Apps Script)**
- `apps-script/Code.gs` — Web App penulis v17, sudah ada di repo; tinggal ditempel/deploy ulang.
- `apps-script/PEMELIHARAAN-DATA-2026-12-13.gs` — **baru**, berisi fungsi manual & idempoten: `pem_periksaKontrak()`, `pem_daftarKoordinatKosong()`, `pem_ringkasanPompa()` (read-only), `pem_rapikanTanggalTrend()` dan `pem_rapikanSpasiKeteranganUkur()` (menulis hanya kolom A Trend / kolom P Sumber Air), serta `pem_panduan()`.
- `docs/PANDUAN-APPS-SCRIPT-2026-12-13.md` — cara pasang, deploy Web App, Script Properties `PIN`, `?action=ping`, urutan eksekusi, dan tabel gejala gagal.
- Aman secara scope: semua global berawalan `pem_`, tidak ada `doGet`/`doPost`/trigger, tidak ada auto-run. Dicek `tests/writeback.test.js` §7.
- Skrip pemeliharaan juga diuji fungsional oleh `tests/pemeliharaan.test.js` (41 pemeriksaan, spreadsheet tiruan + simulasi standalone & kolom bertipe): terbukti hanya kolom A Trend / kolom P Sumber Air yang ditulis, konversi `11/28/2026 → 2026-11-28` tidak menggeser hari, `Pompa=nanas/pisang` tidak tersentuh, fungsi read-only nol penulisan, dan semua fungsi idempoten.
- **Tidak ada** deployment, perubahan Script Properties, atau eksekusi fungsi Apps Script dari sesi ini.

**Dilanjutkan & di-commit di repo ("sisanya")**
- Rekomendasi audit yang masih terbuka: **`CONFIG.detail.defaultFilters` AW08–AW15 dihapus**. Seluruh 22 unit aktif berada di BANANA/GUAVA, jadi bawaan lama selalu 0 kecocokan dan memunculkan chip "bawaan tidak ditemukan". Kini semua wilayah tampil sejak tab dibuka; filter `Wil` tetap bisa dipakai, `Sumber Air` tetap berbawaan `PG2`. Mudah dibatalkan dengan mengembalikan satu baris di `app.js`.
- Tes regresi baru: `tests/static.test.js` menjaga agar filter bawaan Detail tidak kembali, dan `tests/writeback.test.js` §7 menjaga kontrak berkas pemeliharaan Apps Script.
- Karena `app.js` berubah, versi dinaikkan berbarengan: `?v=85` ↔ `fs-pg2-v85`.

**Tetap tidak berubah:** data spreadsheet produksi, `Code.gs`, `edit.js`, `config.js`, `data.js`, CSS, `writeApi.url`, PIN, dan kebijakan `autoRefreshMs = 0`.

## Verifikasi deployment produksi (13-12-2026, lanjutan Tahap 4)

Pemilik membagikan URL Web App yang **sudah ada** di `writeApi.url`. Pemeriksaan **read-only** (`GET ?action=ping` + konektor Google Sheets) mencatat: `version:17`, `pinSet:true`, `sheetDetail:true`, terikat ke `Draft Dashboard` (**produksi**), dan data produksi masih sama seperti audit awal (`A2` Trend `11/28/2026`, `" Ukur "` 206 / `" Belum Ukur "` 9, 22 Detail, 188 log). Rincian: **`docs/VERIFIKASI-DEPLOY-2026-12-13.md`**.

Tidak ada POST, `snapshot`, penulisan sheet, perubahan `Script Properties`, eksekusi `.gs`, maupun perubahan aset runtime — karena itu versi `?v=85` / `fs-pg2-v85` **tidak dinaikkan**. Tahap 4 tetap 🔄 sebagian: uji tulis nyata masih menunggu salinan + deployment terpisah + PIN uji.

**Perbaikan handoff 13-12-2026:** pemilik melaporkan `TypeError: Cannot read properties of null (reading 'getSheetByName')` saat menjalankan `pem_rapikanTanggalTrend()` dari project Apps Script **standalone**. Skrip `PEMELIHARAAN-DATA-2026-12-13.gs` diperbarui dengan `pem_ss_()` → `getActiveSpreadsheet() || openById(PEM_SPREADSHEET_ID)`; `pem_periksaKontrak()` kini melaporkan `sumberSpreadsheet`. Audit read-only memastikan tidak ada sel produksi yang berubah. Rincian: `docs/VERIFIKASI-DEPLOY-2026-12-13.md` §7 + `docs/PANDUAN-APPS-SCRIPT-2026-12-13.md` §F. Pemilik perlu **salin ulang** berkas ke `Pemeliharaan.gs`.

**Perbaikan kedua (13-12-2026):** setelah itu muncul `Exception: Anda tidak dapat menetapkan format nomor sel di kolom yang sedang diedit`. `Trend Terpasang` ternyata tabel `tb_trend` dengan kolom `Tanggal` bertipe `DATE` yang menolak `setNumberFormat()`. Skrip kini menyimpan nilai dengan `flush()` lebih dulu, lalu mencoba format dalam `try/catch`; kegagalan format tidak lagi membatalkan penulisan. Rincian: `docs/VERIFIKASI-DEPLOY-2026-12-13.md` §8 + `docs/PANDUAN-APPS-SCRIPT-2026-12-13.md` §G.

## Lanjutan 13-12-2026 — Tahap 5: prasyarat 3c & CI/CD Node 24 (v86)

Setelah handoff Apps Script dinyatakan **clear** oleh pemilik, pekerjaan repo dilanjutkan tanpa menyentuh data produksi:

**1. Prasyarat 3c: diagnostik payload ops-in — DITERAPKAN.** Membuka dashboard dengan `?diag=1` mencatat ukuran byte per unduhan sheet **fisik** ke konsol lewat `DataLayer.diagReport()`. Tidak disimpan di `localStorage`, tidak mengubah URL baca (`tqx=out:csv`), parser, KPI, cache, maupun izin spreadsheet. Ini menjawab catatan lama *"Perlu diukur dulu: bandwidth nyata per sheet dari lapangan"* sebelum berani memutuskan `tqx=out:json` + `tq`. `tests/diag.test.js` (23 pemeriksaan) membuktikan tanpa parameter tetap **nol pengukuran**.

**2. Workflow Pages bebas warning Node 20 — DITERAPKAN.** `.github/workflows/pages.yml` kini memakai `actions/checkout@v7`, `configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5` (native Node 24, [changelog GitHub](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/)). Awalnya perubahan hanya bisa diserahkan sebagai patch karena GitHub App **`arena-ai-coding-agent`** belum punya izin `workflows` (`git push` ditolak, Contents API HTTP 403). Setelah pemilik memberi **`Workflows: write`**, menyetujui perubahan permission instalasi, dan reconnect koneksi GitHub di Arena, patch **`docs/PATCH-PAGES-NODE24-2026-12-13.diff`** diterapkan. `include-hidden-files: true` ditambahkan karena `upload-pages-artifact@v5` melewatkan dotfiles secara bawaan; tanpa itu `.nojekyll` tidak terdeploy. `tests/static.test.js` kini memeriksa langsung file workflow, bukan lagi cuma patch.

**Yang BELUM diubah (masih butuh pemilik):**
- kanal JSON ringkas itu sendiri dan pembatasan akses baca / autentikasi (bisa memutus PWA offline);
- uji tulis nyata Tahap 4: salinan spreadsheet + deployment Apps Script terpisah + PIN uji.

Tidak ada keputusan izin spreadsheet, tidak ada perubahan `Code.gs`, `writeApi.url`, PIN, `Script Properties`, maupun sel produksi. Karena `config.js`, `data.js`, `app.js` berubah, versi dinaikkan berbarengan: **`?v=86` ↔ `fs-pg2-v86`** (saat Tahap 5). Regresi saat itu: **8 suite / 404 pemeriksaan / 0 gagal**; rincian di `docs/VERIFIKASI-DEPLOY-2026-12-13.md` §9.

## Lanjutan 13-12-2026 — Tahap 6: audit menyeluruh & regresi UI (v87)

Permintaan pemilik: uji kebenaran data spreadsheet ↔ web, kualitas sync, stabilitas, bug, data error/performa, audit tampilan mobile/desktop, dan pengujian tombol.

**Diterapkan (repo only, tanpa menyentuh produksi):**
- Rekonsiliasi read-only 13 KPI/agregat: **seluruhnya cocok** dengan render web `?v=86` (rincian di `docs/AUDIT-MENYELURUH-2026-12-13.md`).
- **Bug 1:** `trendSnapshotUrl()` membaca `window.__fromCache` yang sudah di-reset `loadData()` → `src=` selalu `sync`. Sekarang penanda disimpan sebelum reset dan diteruskan lewat helper murni `APP_CONFIG.trendSnapshotSrc()`.
- **Bug 2:** `localStorage.fs_pagesize` rusak (mis. `999`) membuat `<select>` jatuh ke 25 sementara `state[k].size` tetap 999. Sekarang `APP_CONFIG.pageSizeFromStorage()` menyaring nilai ke `[25,50,100,250,'Semua']` dan fallback menyelaraskan state.
- `tests/audit-regression.test.js` (34 cek) + `tests/ui-smoke.test.js` (19 cek × desktop 1440 px & mobile 375 px, jsdom, semua fetch dicegat, **0 POST**).
- `package.json` dev-only untuk `npm test` / `npm run test:ui`; `node_modules` & `package-lock.json` tetap diabaikan Git.
- Versi aset dinaikkan karena `config.js` & `app.js` berubah: **`?v=87` ↔ `fs-pg2-v87`**.

**Temuan yang sengaja TIDAK diubah tanpa keputusan pemilik:** `snapshotTrend()` masih GET `?action=snapshot` (menulis Trend) saat muat/Sync; opsi tabel `Semua` bisa merender 1.150 × 28 sel di mobile; kanal JSON/izin baca (3c); uji tulis nyata Tahap 4 (salinan + deployment terpisah + PIN uji); perluasan rentang tabel `tb_trend` yang masih `A1:O2` padahal ada 16 baris; 132 `Mesin.Komoditi` kosong, 7 koordinat kosong, spasi pada `Keterangan Ukur`, `Pompa=nanas/pisang`, dan email di log publik.

Regresi: `npm test` → **9 suite / 438 pemeriksaan / 0 gagal**; `npm run test:ui` → **38 cek / 0 error / 0 warning**. Rincian: `docs/AUDIT-MENYELURUH-2026-12-13.md` + `docs/VERIFIKASI-DEPLOY-2026-12-13.md` §10.

## Lanjutan 13-12-2026 — Tahap 7: redesain navigasi & visual (v88)

Permintaan pemilik: tampilan yang ada terlalu jadul; ganti tab yang terlalu banyak dengan navigation bar, serta buat tampilan lebih modern, elegan, dan futuristik termasuk ikonnya. Pilihan yang disetujui: **sidebar desktop + bottom nav HP**, **light aurora glass**, **SVG garis inline**, lalu commit/PR/merge.

**Diterapkan (repo only, tanpa menyentuh produksi):**
- Strip 10 tab lama diganti sidebar kaca desktop; mobile memakai bottom bar 5 target (4 halaman utama + **Lainnya**) dan bottom sheet berisi semua 10 halaman.
- `switchTab()` kini menyelaraskan `.nav-item` di tiga permukaan navigasi, lengkap dengan `aria-current`, `aria-expanded`, `aria-hidden`, Escape, scrim, hashchange, dan resize.
- Sprite SVG inline menggantikan emoji/CDN pada navigasi, header, tombol, kartu KPI, pencarian global, riwayat, dan kontrol peta. Alias emoji lama tetap didukung saat render sehingga konfigurasi KPI tidak berubah.
- Sistem visual baru: latar aurora, panel glass, tipografi lebih rapi, aksen biru–cyan–ungu, radius lebih besar, serta penghormatan `prefers-reduced-motion`.
- 10 view ID, handler lama, shortcut PWA, lazy rendering, cache offline, parser CSV, KPI, dan `autoRefreshMs:0` tetap dipertahankan. Tidak ada perubahan `Code.gs`, PIN, `writeApi.url`, atau data spreadsheet.
- Suite baru `tests/nav-redesign.test.js` (38 cek) ditambahkan; selector `.tab` di tes statis/audit/smoke diperbarui; versi aset **`?v=88` ↔ `fs-pg2-v88`**.

Regresi: `npm test` → **10 suite / 483 pemeriksaan / 0 gagal**; `npm run test:ui` → **36 cek × 2 viewport / 0 error / 0 warning / 0 POST**; `git diff --check` bersih. Rincian: `docs/REDESAIN-UI-2026-12-13.md`.

## Lanjutan 16-12-2026 — Tahap 8: ikon PWA & palet grafik (v89)

Masukan pemilik: ikon PWA masih abu-abu walau UI sudah menjadi light aurora, dan sebagian grafik masih memakai tone palet lama.

**Diterapkan:**
- Ikon PWA/favicons/Apple touch dibuat ulang dengan gradasi biru–cyan–violet dan emblem resmi putih tetap utuh; ikon maskable menggunakan background penuh tanpa frame agar aman saat dipotong launcher.
- `manifest.webmanifest` memakai `theme_color` dan `background_color` light, URL manifest + semua ikon diberi `?v=89`; cache service worker v89 memuat semua ukuran ikon.
- Palet grafik di `assets/js/app.js` disatukan dalam token `CHART_COLOR` / `PALETTE`; warna seri, status, garis trend, bar Sumur Bor/Pipa, Pendukung, Riwayat, dan marker peta mengikuti tone baru. Alias warna lama dipertahankan hanya untuk kompatibilitas konfigurasi.
- Tes offline baru `tests/theme-assets.test.js` memeriksa manifest, signature/dimensi PNG, cache service worker, dan pencegahan palet lama. Tidak ada perubahan semantik data.

**Batas aman:** repo/presentasi saja. Tidak ada Apps Script, endpoint tulis, spreadsheet produksi, PIN, atau data yang disentuh.

## Cara verifikasi tiap tahap

```bash
node tests/run-all.js            # wajib hijau sebelum lanjut
git diff --stat                  # pastikan hanya file yang dimaksud yang berubah
python3 -m http.server 8080 --bind 0.0.0.0   # pratinjau tampilan (tahap 2+)
```

## Catatan kondisi data saat rencana dibuat

| Fakta | Nilai |
|---|---|
| Unit terpasang | 22 (11 BANANA + 11 GUAVA; 0 di AW08–AW15) |
| Trend terpasang | 88 (28–29 Nov) → 22 (sejak 2 Des, stabil s.d. 12 Des) |
| Sumber air | 1.150 (PG2 296) |
| Mesin / Irrigator / catatan Pompa Sumur | 154 / 123 / 64 (56 pompa aktif) |
| Pipa | 22.231 batang · 4.779 Poor/Reject (24,1% dari yang dinilai) |
| PR #1 (audit) | ✅ MERGED ke `main` 10 Des 2026 23:05 UTC |

## Lanjutan 16-12-2026 — Tahap 9: performa scroll & grafik (v90)

Masukan pemilik: setelah redesain visual, scroll terasa kurang mulus dan web terasa lebih berat.

**Diterapkan:** penghilangan backdrop blur dan animasi dekoratif tanpa henti, permukaan semi-opak yang lebih ringan, chart ditunda sampai mendekati viewport, motion/pixel ratio canvas disesuaikan dengan kemampuan perangkat, serta perbaikan konstruksi grafik garis agar tidak dirender dua kali. Cache aset/PWA dinaikkan ke **`?v=90` / `fs-pg2-v90`**.

**Validasi:** `tests/performance.test.js` (14 pemeriksaan); `npm test` **13 suite / 647 pemeriksaan / 0 gagal**; UI smoke **36 cek × 2 viewport / 0 error / 0 warning**. Rincian perubahan: `docs/PERFORMA-UI-2026-12-16.md`. Uji jsdom bukan pengukuran FPS perangkat.

**Batas aman:** lapisan UI dan dokumentasi saja. Tidak ada Apps Script, endpoint tulis, spreadsheet produksi, PIN, atau data yang disentuh.
