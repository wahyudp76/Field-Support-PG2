# Verifikasi deployment Apps Script & audit ulang read-only — 13 Desember 2026

**Sifat: READ-ONLY.** Pemeriksaan ini hanya memanggil `GET ?action=ping` dan alat **baca** konektor Google Sheets. Tidak ada POST ke Web App, tidak ada `?action=snapshot`, tidak ada eksekusi fungsi `.gs`, tidak ada perubahan `Script Properties`, dan tidak ada satu pun sel spreadsheet yang ditulis.

Bagian dari Tahap 4 `docs/RENCANA-IMPROVEMENT-2026-12-12.md`. Protokol uji tulis tetap `docs/UJI-TULIS-BALIK-2026-12-13.md`; panduan pemasangan ada di `docs/PANDUAN-APPS-SCRIPT-2026-12-13.md`.

---

## 1. Konteks

Pemilik membagikan URL Web App:

```
https://script.google.com/macros/s/AKfycbyPNczhzDTyNHYCtQN66kfLWzRFc6WNax_65_Fwc17aeLXk8CIByYuU9MIfC87ghgF_UQ/exec
```

URL tersebut **sudah ada** di `assets/js/config.js` sebagai `APP_CONFIG.writeApi.url` sejak sebelum pekerjaan ini. Jadi **tidak ada** perubahan `config.js`, `Code.gs`, `edit.js`, `index.html`, `sw.js`, CSS, PIN, maupun aset runtime lain. Karena hanya dokumentasi yang berubah, versi `?v=85` ↔ `fs-pg2-v85` **tidak dinaikkan** (tidak perlu invalidate cache).

---

## 2. `GET ?action=ping` — aman, tidak menulis

Waktu pemeriksaan: **13 Desember 2026 03:57 UTC** (`time` dari respons).

```json
{"ok":true,"app":"FS PG2 writer","version":17,"time":"2026-12-13T03:57:29.268Z","info":{"spreadsheet":"Draft Dashboard","sheetDetail":true,"pinSet":true}}
```

Interpretasi:

| Field | Arti |
|---|---|
| `ok:true`, `version:17` | Deployment aktif menjalankan `apps-script/Code.gs` **v17** sesuai repo |
| `info.pinSet:true` | Properti `PIN` terpasang di Script Properties; **nilainya tidak dibaca, tidak dicatat, tidak disimpan** |
| `info.spreadsheet:"Draft Dashboard"` | Project terikat ke spreadsheet **produksi**, bukan salinan uji |
| `info.sheetDetail:true` | Sheet `Detail Terpasang` ditemukan |

`doGet` pada `Code.gs` juga melayani `?action=snapshot`, yang **menulis** satu baris `Trend Terpasang`. Aksi itu **sengaja tidak dipanggil**. GET `/exec` di-follow Google ke host `script.googleusercontent.com` untuk mengembalikan JSON; tautan internal hasil redirect tidak disimpan di repo.

---

## 3. Audit ulang data produksi (konektor Sheets, read-only)

Semua angka diambil dengan `batch_get_values` / `query_table` (`FORMATTED_VALUE`, `FORMATTED_STRING`) pada spreadsheet `1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4`. Tidak ada `update_values`, `batch_update_values`, `append_values`, `clear_values`, `trim_whitespace`, `find_replace`, atau alat tulis/format lain yang dipakai.

| Pemeriksaan | Hasil 03:57 UTC | Bandingkan audit `docs/KUALITAS-DATA-2026-12-13.md` |
|---|---|---|
| `Trend Terpasang` baris data | 16 | Sama (28 Nov–13 Des 2026) |
| `Trend Terpasang!A2` | `11/28/2026` | Masih format `m/d/yyyy`; belum dinormalkan ke `2026-11-28` |
| `Sumber Air` PG2 `Keterangan Ukur` | `" Ukur "` **206**, `" Belum Ukur "` **9**, kosong **0** | Sama (215 sel masih berspasi) |
| `Detail Terpasang` | 22 baris | Sama |
| `Log Perpindahan` | 188 baris | Sama |
| `Log Pompa Sumur` | 0 baris data (header saja) | Sama |

**Kesimpulan:** data produksi masih persis seperti audit awal. Fungsi pemeliharaan `pem_rapikanTanggalTrend()` dan `pem_rapikanSpasiKeteranganUkur()` **belum tampak dijalankan**. Ini bukan kegagalan — sesuai arahan pemilik, pemasangan dan eksekusi Apps Script menjadi keputusan pemilik, bukan sesi ini.

`list_spreadsheets` dan `search_spreadsheets` (nama `FS PG2`) sama-sama mengembalikan **0 hasil**, sehingga **salinan uji belum terlihat** dari konektor. Spreadsheet produksi tetap diakses langsung lewat ID yang sudah dipakai audit sebelumnya.

Nilai yang sengaja dibiarkan pemilik juga tidak disentuh: `Pompa=nanas/pisang`, 132 `Mesin.Komoditi` kosong, 7 koordinat kosong, dan 22 `Kode Irigator` kosong pada BANANA/GUAVA.

---

## 4. Batas yang dijaga

- ❌ Tidak ada POST ke Web App: tidak ada `verify`, `move`, `withdraw`, `install`, `swap`, `pump`, `syncPompaSumur`, atau `repairCells`.
- ❌ Tidak ada `?action=snapshot`.
- ❌ Tidak ada perubahan `Script Properties`, deployment, atau eksekusi fungsi Apps Script dari sesi ini.
- ❌ Tidak ada alat tulis/format konektor Sheets yang dipanggil.
- ✅ Repo tidak menyimpan PIN, URL deployment uji, atau kredensial apa pun. URL Web App produksi memang sudah tercantum di `config.js`; itu bukan kredensial.
- ✅ `Code.gs`, `writeApi.url`, `SPREADSHEET_ID`, dan `autoRefreshMs:0` tetap tidak berubah.

---

## 5. Status Tahap 4 setelah verifikasi ini

| Item | Status |
|---|---|
| Kontrak tulis-balik offline | ✅ `tests/writeback.test.js`, 73 pemeriksaan |
| Fungsi pemeliharaan dry-run | ✅ `tests/pemeliharaan.test.js`, 41 pemeriksaan (simulasi standalone & kolom bertipe) |
| Audit kualitas read-only | ✅ + audit ulang di dokumen ini |
| Kode Apps Script handoff | ✅ `Code.gs` + `PEMELIHARAAN-DATA-2026-12-13.gs` + panduan |
| Deployment produksi v17 + PIN | ✅ terverifikasi lewat `ping` |
| Pemeliharaan data di produksi | ⏳ belum tampak dijalankan (keputusan pemilik) |
| Uji tombol tulis nyata | ❌ masih menunggu **salinan + deployment terpisah + PIN uji** |

Tahap 4 tetap **🔄 sebagian selesai**, bukan selesai. URL produksi yang sudah aktif **tidak boleh** dipakai untuk matriks uji tulis; protokol di `docs/UJI-TULIS-BALIK-2026-12-13.md` tetap berlaku.

---

## 6. Regresi repo

Regresi pada saat itu setelah perbaikan `pem_ss_()` + two-phase flush: `node tests/run-all.js` → **7 suite / 374 pemeriksaan / 0 gagal**; `git diff --check` bersih. Aset runtime dashboard (`index.html`, `sw.js`, `assets/`) tetap tidak berubah, jadi versi `?v=85` / `fs-pg2-v85` tidak dinaikkan. Yang berubah hanyalah berkas handoff Apps Script, tes, dan dokumentasi.

---

## 7. Insiden percobaan pemeliharaan (13-12-2026)

Pemilik mencoba menjalankan `pem_rapikanTanggalTrend()` dari editor Apps Script di perangkat mobile. Muncul `TypeError: Cannot read properties of null (reading 'getSheetByName')` di `Pemeliharaan.gs:71`. Penyebab: project **standalone** sehingga `SpreadsheetApp.getActiveSpreadsheet()` mengembalikan `null`; versi lama skrip langsung memanggil `.getSheetByName()` pada `null`.

Audit read-only ulang setelah insiden: `Trend Terpasang!A2` masih `11/28/2026`, `Keterangan Ukur` PG2 masih `" Ukur "` 206 / `" Belum Ukur "` 9, `Waktu Catat` 13 Des masih `2026-12-13 10:39:16` → **tidak ada sel yang berubah**, karena error terjadi sebelum akses sheet.

Perbaikan (hanya kode handoff di repo, bukan deployment): `apps-script/PEMELIHARAAN-DATA-2026-12-13.gs` kini memakai `pem_ss_()` → `getActiveSpreadsheet() || openById(PEM_SPREADSHEET_ID)`, meniru `Code.gs`. `pem_periksaKontrak()` melaporkan `sumberSpreadsheet: "terikat" | "openById"` dan memberi peringatan bila fallback ke produksi dipakai. Pemilik perlu **salin ulang** berkas ke `Pemeliharaan.gs`, lalu jalankan `pem_periksaKontrak()` sebelum fungsi penulis. Langkah lengkap: `docs/PANDUAN-APPS-SCRIPT-2026-12-13.md` §F.

---

## 8. Insiden kedua: format angka ditolak (13-12-2026)

Setelah §F ditempel, pemilik menjalankan ulang `pem_rapikanTanggalTrend()` dan mendapat `Exception: Anda tidak dapat menetapkan format nomor sel di kolom yang sedang diedit` di `Pemeliharaan.gs:120`.

Pemeriksaan read-only lewat konektor Sheets: `Trend Terpasang` adalah tabel **`tb_trend`** (`table_id 1126993491`) dengan kolom `Tanggal` bertipe **`DATE`**, `Total` `DOUBLE`, `Sumber` `TEXT`, `Waktu Catat` `DATE_TIME`. Google Sheets menolak `setNumberFormat()` pada kolom bertipe tersebut. Karena `setValues()` + `setNumberFormat()` + `flush()` masih satu batch, penolakan membatalkan seluruh tulis: `A2` tetap `11/28/2026`, `" Ukur "` tetap 206 / `" Belum Ukur "` 9. **Tidak ada sel produksi yang berubah.**

Perbaikan: nilai tanggal kini di-`flush()` sebelum format dicoba; `setNumberFormat` dibungkus `try/catch` dan hasilnya dilaporkan sebagai `formatStatus`. Simulasi `flush()` yang melempar error kini ada di `tests/pemeliharaan.test.js` §6 — nilai tetap tersimpan. Rincian & langkah salin ulang: `docs/PANDUAN-APPS-SCRIPT-2026-12-13.md` §G.

---

## 9. Tahap 5 lanjutan (13-12-2026): prasyarat 3c & CI/CD Node 24

Setelah pemilik menyatakan handoff Apps Script **sudah clear**, pekerjaan repo dilanjutkan:

| Item | Status |
|---|---|
| Diagnostik 3c | ✅ `?diag=1` → `DataLayer.diagReport()` mencatat byte per sheet fisik ke konsol |
| Kanal baca | ✅ **tetap** `tqx=out:csv` (belum pindah JSON) |
| Versi aset | ✅ `?v=85` / `fs-pg2-v85` → **`?v=86` / `fs-pg2-v86`** |
| Workflow Pages Node 24 | ✅ `checkout@v7` / `configure-pages@v6` / `upload-pages-artifact@v5` / `deploy-pages@v5`, `include-hidden-files: true` |

`?diag=1` bersifat ops-in, tidak disimpan, tidak mengubah parser/KPI/cache/izin. `tests/diag.test.js` (23 pemeriksaan) membuktikan tanpa parameter tidak ada pengukuran dan URL tetap CSV. Ini hanya **prasyarat** *"ukur bandwidth nyata per sheet"*; kanal JSON ringkas dan penguatan akses baca masih menunggu keputusan pemilik + salinan spreadsheet + uji A/B. Tahap 4 (uji tulis nyata) juga tetap menunggu salinan + deployment terpisah + PIN uji.

**Riwayat izin CI/CD:** percobaan awal memperbarui `.github/workflows/pages.yml` ditolak lewat `git push` (*"refusing to allow a GitHub App to create or update workflow … without `workflows` permission"*) maupun GitHub Contents API (HTTP 403). Pemeriksaan `gh api /user/installations` menunjukkan GitHub App **`arena-ai-coding-agent`** (installation `158015065`) belum memiliki permission `workflows`. Setelah pemilik menambahkan **`Workflows: write`**, menyetujui perubahan permission instalasi, dan reconnect koneksi GitHub di Arena, token baru memiliki `workflows: write`; patch `docs/PATCH-PAGES-NODE24-2026-12-13.diff` lalu diterapkan. Arsip patch tetap disimpan, dan `tests/static.test.js` kini memeriksa langsung isi workflow. Perubahan ini ditujukan untuk menghapus annotasi Node 20 pada run Pages berikutnya.

Regresi: `node tests/run-all.js` → **8 suite / 404 pemeriksaan / 0 gagal**; `git diff --check` bersih. Tidak ada perubahan data produksi, `Code.gs`, `writeApi.url`, PIN, atau `Script Properties`.


---

## 10. Audit menyeluruh 13-12-2026 (Tahap 6, v87)

Setelah izin `workflows` aktif dan patch Node 24 diterapkan (PR #9), pemilik meminta audit kebenaran data, kualitas sinkronisasi, stabilitas, performa, tampilan, dan tombol.

**Rekonsiliasi read-only** (konektor `google_sheets`, tanpa satu pun tool tulis) vs render publik `?v=86`: 22 unit, 1.150 sumber air, 22.231 pipa, 154 mesin, 123 irrigator, 84 unit pendukung, 26 tangki / 86.800 L, 21 unit bergerak aktif + 4 FADA, 56 sumur aktif dari 64 catatan, 16 baris trend, volume 20.101.403,343 m³, 945 lebung / 205 deep well / PG2 296, serta 4.779 pipa Poor/Reject — **semuanya cocok**. `Trend!A2` masih `11/28/2026`, `Waktu Catat` 13 Des masih `10:39:16`, `" Ukur "` masih ada → tidak ada sel produksi yang berubah akibat audit.

**Perbaikan:** `src=` snapshot Trend mengikuti asal cache (`buka`) atau sinkron (`sync`) lewat helper murni; ukuran halaman dari `localStorage` disanitasi agar `<select>` dan state tidak beda. Versi **`?v=87` / `fs-pg2-v87`**.

**Audit UI:** `tests/ui-smoke.test.js` menjalankan seluruh JS dengan CSV tiruan pada 1440 px & 375 px. 19 cek per viewport: header, 10 tab, filter, sort, pager, multi-select, modal, export, peta, Escape, Sync → **0 error, 0 warning, 11 fetch (10 CSV + 1 snapshot stub), 0 POST**. Tombol tulis-balik hanya dicek keberadaan handler, sengaja tidak diklik. jsdom tidak menghitung layout piksel; audit visual CSS dilakukan statis (breakpoint 720/380/1100/900/600, target sentuh 44 px, tab bisa digeser, `prefers-reduced-motion`).

Regresi: `npm test` → **9 suite / 438 pemeriksaan / 0 gagal**; `git diff --check` bersih. Tidak ada perubahan `Code.gs`, `writeApi.url`, PIN, `Script Properties`, deployment Apps Script, maupun sel spreadsheet. Rincian lengkap: `docs/AUDIT-MENYELURUH-2026-12-13.md`.

---

## 11. Redesain navigasi & tampilan 13-12-2026 (Tahap 7, v88)

Pemilik memilih sidebar desktop + bottom nav HP, tema **light aurora glass**, dan **SVG garis inline**. Strip 10 tab lama dihapus dari HTML/CSS/JS, lalu diganti satu sistem navigasi: sidebar 10 halaman pada desktop, bottom bar 4 halaman utama + **Lainnya** pada layar <=900 px, dan bottom sheet yang tetap memuat semua 10 halaman.

Perubahan ini hanya pada lapisan presentasi: 10 ID view, `switchTab()`, hash URL, shortcut PWA, lazy rendering, filter, chart, handler tulis-balik, cache offline, parser `gviz` CSV, dan `autoRefreshMs:0` dipertahankan. Header, tombol, KPI, pencarian global, riwayat, dan kontrol peta kini memakai sprite SVG inline; tidak ada font ikon/CDN baru maupun emoji pada navigasi/tombol. Versi aset dinaikkan ke **`?v=88` / `fs-pg2-v88`**.

Regresi: `npm test` → **10 suite / 483 pemeriksaan / 0 gagal**; `npm run test:ui` → **36 cek × desktop 1440 px & mobile 375 px / 0 error / 0 warning / 11 fetch / 0 POST**; `git diff --check` bersih. Tidak ada perubahan `Code.gs`, `writeApi.url`, PIN, `Script Properties`, deployment Apps Script, maupun sel spreadsheet produksi. Rincian: `docs/REDESAIN-UI-2026-12-13.md`.
