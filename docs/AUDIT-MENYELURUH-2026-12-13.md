# Audit menyeluruh dashboard Field Support Irigasi PG 2

**Tanggal:** 13 Desember 2026  
**Branch:** `arena/b7841df8-field-support-pg2`  
**Ruang lingkup:** kebenaran data spreadsheet ↔ web, kualitas sinkronisasi, stabilitas, potensi bug, data error/performa, tampilan mobile & desktop, dan fungsi tombol.  
**Sifat:** **read-only terhadap produksi**. Semua pemeriksaan spreadsheet memakai konektor `google_sheets` untuk membaca; tidak ada `update_values`, `batch_update_values`, `find_replace`, `trim_whitespace`, format, proteksi, penghapusan, POST ke Web App, `?action=snapshot` nyata, deploy Apps Script, atau perubahan PIN / Script Properties.

---

## 1. Ringkasan eksekutif

| Area | Hasil |
|---|---|
| Kebenaran data | ✅ **13 KPI/agregat cocok** antara spreadsheet live dan render web `?v=86` |
| Kualitas sinkronisasi | ✅ Parser CSV, deteksi tanggal/angka, domain, `mustCols`, cache 7 hari, retry 3× / timeout 20 d, memo 5 d bekerja; 2 bug senyap ditemukan & diperbaiki |
| Stabilitas | ✅ Tidak ada error JS saat smoke test desktop & mobile; fallback offline, lazy build per tab, dan penjagaan sheet gagal tetap utuh |
| Performa | ✅ Prioritas unduh `Sumber Air`, `?diag=1`, lazy view; ⚠️ opsi tabel `Semua` masih bisa merender 1.150 × 28 sel |
| Audit bug | 🐞 2 bug diperbaiki; beberapa risiko didokumentasikan tanpa mengubah perilaku produksi |
| Tampilan | ✅ Aturan CSS responsif lengkap (720 / 380 / 1100 / 900 / 600 px, target sentuh 44 px, reduced-motion) |
| Tombol | ✅ 19 cek × 2 viewport, **0 error / 0 warning / 0 POST**; tombol tulis-balik sengaja tidak diklik |
| Batas | ⛔ Uji tulis nyata Tahap 4 masih menunggu salinan spreadsheet + deployment terpisah + PIN uji |

---

## 2. Uji kebenaran data: spreadsheet live vs web

Sumber: spreadsheet `Draft Dashboard` (`1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4`) lewat `get_spreadsheet`, `list_tables`, `batch_get_values`, `query_table`.  
Pembanding: halaman publik `https://wahyudp76.github.io/Field-Support-PG2/?v=86` yang sudah dirender sebelumnya. Halaman **tidak di-fetch ulang** pada audit ini agar JS dashboard tidak memicu `snapshotTrend()` ke produksi.

| KPI / agregat | Spreadsheet (read-only) | Web | Status |
|---|---:|---:|:---:|
| Unit Terpasang (`tb_pasang`) | 22 | 22 | ✅ |
| Sumber Air (`tb_air`) | 1.150 | 1.150 | ✅ |
| Pipa `Grand Total` | 6.601 + 6.704 + 8.926 = **22.231** | 22.231 | ✅ |
| Mesin (`tb_mesin`) | 154 | 154 | ✅ |
| Irrigator (`tb_irrigator`) | 123 | 123 | ✅ |
| Unit Pendukung (`tb_pendukung`) | 84 | 84 | ✅ |
| Tangki (`tb_aktwilayah`) | 26 baris | 26 tangki | ✅ |
| Kapasitas tangki | `sum(E)` = **86.800** | 86.800 L | ✅ |
| Unit bergerak | 25 total; 21 bukan FADA | 21 aktif + 4 dilelang | ✅ |
| Sumur Bor | 64 catatan; 56 `Status Catatan = Aktif` | 56 | ✅ |
| Trend Terpasang | 16 baris, 28 Nov–13 Des | 16 catatan, rentang sama | ✅ |
| Volume real ukur | `sum(N)` = **20.101.403,343** | 20.101.403 m³ | ✅ |
| Lebung / reservoir | 928 `Reservoir` + 17 `Electric Reservoir` = 945 | 945 | ✅ |
| Deep well | 203 `Deep Well` + 2 `Electric Deep Well` = 205 | 205 | ✅ |
| PG2 | 296 | `PG2 296 titik` | ✅ |
| Pipa Poor/Reject | 432 + 964 + 3.000 + 94 + 147 + 142 = **4.779** | 4.779 (24,1% dari 19.820 dinilai) | ✅ |
| Komoditi unit | 11 BANANA + 11 GUAVA | 11 / 11 | ✅ |

**Kesimpulan:** tidak ditemukan selisih angka antara sumber spreadsheet dan dashboard. Perbedaan `56 sumur` vs `64 catatan`, serta `21 unit bergerak aktif` vs `25 baris`, memang berasal dari aturan aplikasi (`Status Catatan = Aktif` dan `isFada(Nopol)`), bukan kehilangan data.

### Bukti tidak ada perubahan produksi

Pemeriksaan ulang sesi ini:

- `Trend Terpasang!A2` masih `11/28/2026` (format tampil; nilai serial terbaca `2026-11-28` oleh gviz).
- `Trend Terpasang!A17:Q17` masih `2026-12-13` / `22` / `Dashboard (sync)` / `2026-12-13 10:39:16`.
- `Sumber Air!P1:P4` masih `" Ukur "` (dengan spasi).
- `Log Pompa Sumur` masih hanya header.

Artinya pemeliharaan `.gs` belum terbukti mengubah sel, dan audit ini juga tidak mengubahnya.

---

## 3. Kualitas data & temuan yang perlu keputusan pemilik

| Temuan | Bukti live | Dampak | Status |
|---|---|---|---|
| Spasi pada `Keterangan Ukur` | `" Ukur "` 206, `"Ukur"` 674, `" Belum Ukur "` 9, `"Belum Ukur"` 56 | Kategori ganda bila tidak dinormalisasi | ✅ `cleanCell()` sudah menyatukan di web; ⚠️ sumber belum dirapikan |
| `Pompa = nanas / pisang` | 119 + 5 = 124 | Nilai di luar domain `['Ada Pompa','Kosong','Rusak','Lebung']` dikosongkan + dilaporkan | ⚠️ sengaja tidak diubah (keputusan pemilik `e6ccc78`) |
| `Mesin.Komoditi` kosong | 22 terisi / 154 → **132 kosong** | 130 Standby + 2 Rusak tanpa komoditi | ⚠️ menunggu keputusan pemilik |
| Koordinat kosong | `count(J)=count(K)=1143` dari 1.150 → **7 baris** | Titik tidak terpetakan | ⚠️ menunggu pemilik |
| `Kode Irigator` kosong | 22 dari 22 | Wajar: semua unit BANANA/GUAVA memakai irigasi tetes | ✅ sesuai `dripCommodities` |
| Format tanggal Trend | `A2` tampil `11/28/2026`, `A3:A17` ISO | Parser `toISODate()` menangani keduanya | ✅ grafik benar; ⚠️ standarisasi sumber belum |
| Rentang tabel `tb_trend` masih `A1:O2` | `list_tables` vs 16 baris data | Metadata tabel tertinggal; jadi sumber error `setNumberFormat()` dulu | ⚠️ perlu diperluas pemilik di Sheets |
| Log memuat email | `Log Perpindahan!B` berisi alamat email | CSV publik `Anyone with link → Viewer` ikut mengekspos log | 🔒 bagian evaluasi 3c |

Tidak satu pun temuan di atas diperbaiki langsung di spreadsheet produksi. Perbaikan yang dilakukan bersifat **repo / kode dashboard** atau **rekomendasi**.

---

## 4. Audit kode, sinkronisasi & stabilitas

### 4.1 Bug yang ditemukan dan diperbaiki

**Bug A — `src=` snapshot Trend selalu `sync`.**  
`loadData()` menyetel `window.__fromCache = false` sebelum memanggil `snapshotTrend()`, sementara `trendSnapshotUrl()` masih membaca `window.__fromCache ? 'buka' : 'sync'`. Akibatnya parameter `src=buka` tidak pernah terkirim meski data berasal dari cache.

Perbaikan:

- `loadData()` menyimpan `const fromCache = window.__fromCache;` sebelum reset.
- `snapshotTrend(force, fromCache)` → `trendSnapshotUrl(fromCache)`.
- Helper murni baru: `APP_CONFIG.trendSnapshotSrc(fromCache)` mengembalikan `'buka' | 'sync'`.

**Bug B — ukuran halaman `localStorage` rusak membuat UI dan state beda.**  
Jika `fs_pagesize` berisi nilai yang tidak ada di dropdown (mis. `999`), `<select>` jatuh ke `25`, tetapi `state[k].size` tetap `999`, sehingga tabel merender 999 baris per halaman.

Perbaikan:

- `APP_CONFIG.pageSizeFromStorage(raw, allowed)` hanya menerima `25/50/100/250/Infinity`, selain itu kembali ke `25`.
- Dipakai di `newState(k)`, handler `change` select, dan fallback `selectedIndex < 0` kini juga menyetel `state[k].size = 25`.

Kedua perubahan dijaga `tests/audit-regression.test.js` (34 pemeriksaan).

### 4.2 Risiko yang sengaja belum diubah

| Risiko | Penjelasan | Rekomendasi |
|---|---|---|
| `snapshotTrend()` menulis Trend lewat GET `?action=snapshot` | Dipanggil saat muat (maks 1×/jam/perangkat) dan selalu saat Sync manual; tanpa PIN. Ini adalah **write on read** dari sudut pandang dashboard. | Pemilik perlu memutuskan: pindahkan ke trigger harian server-side saja, atau buat eksplisit/opt-in. Belum diubah agar perilaku produksi tidak berubah mendadak. |
| Race snapshot ↔ `fetchAll()` | Snapshot berjalan berbarengan dengan pembacaan Trend; sudah dimitigasi `snap.then(...)` yang mengambil ulang Trend bila `changed`. | Monitor; tidak ada bug terbuka. |
| Opsi tabel `Semua` | `Sumber Air` 1.150 baris × 28 kolom ≈ 32 ribu sel bila dipilih di mobile. | Gunakan filter/pencarian; pertimbangkan cap baris bila pemilik setuju. |
| Kanal CSV publik | 10 unduhan fisik, `Sumber Air` terbesar; `?diag=1` sudah menyiapkan pengukuran byte. | 3c: JSON ringkas + `tq` + pembatasan akses masih butuh salinan + uji A/B. |
| `Code.gs:837` masih `setNumberFormat('yyyy-mm-dd')` | Dapat memicu error kolom bertipe bila Web App menulis Trend. | Di luar scope (`Code.gs` sengaja tidak diubah); pantau bila error muncul lagi. |

### 4.3 Mekanisme yang sudah sehat

- `gviz tqx=out:csv`, parser RFC-4180, `cleanCell()` untuk spasi/NBSP, deteksi format tanggal & angka per kolom, domain nilai, `mustCols` + sidik jari kolom.
- `fetchText()`: timeout 20 d, 3 retry untuk HTTP 429/5xx, `cache:'no-store'`, prioritas `high` untuk `Sumber Air`.
- `fetchSheet()` memo 5 detik → 3 kunci `Unit Pendukung` tetap 1 unduhan.
- `Promise.allSettled()` + `onData()` mempertahankan data lama bila satu sheet gagal; penanda `stale`, toast, dan dot merah.
- Cache `localStorage` 7 hari untuk offline; view dibangun malas per tab; chart lama di-`destroy()` sebelum dibuat ulang.
- Auto-sync bawaan tetap **nonaktif** (`autoRefreshMs:0`), hanya hidup lewat `?auto=<menit>`.
- `?diag=1` ops-in mengukur byte per sheet tanpa mengubah URL baca, parser, KPI, cache, atau izin.

---

## 5. Audit tampilan mobile & desktop

Pemeriksaan statis `assets/css/style.css`:

- Breakpoint: `max-width:720px`, `380px`, `1100px`, `900px`, `860px`, `600px`, serta `min-width:1000px/1500px`.
- Header, `.hdr-actions`, `.filters`, `.charts`, `.kpis`, `.pager`, `.modal .body`, `.edit-form`, `.ov-pipa-grid`, `.pend-hero`, `.map-hero`, `.rpt-body` sudah memakai `flex-wrap` / `grid-template-columns:1fr` / `repeat(2,minmax(0,1fr))` di mobile.
- Strip tab mobile: `flex-wrap:nowrap`, `overflow-x:auto`, `scroll-snap`, scrollbar tipis 4 px agar pengguna tahu bisa menggeser.
- Target sentuh `@media(pointer:coarse)`: `.btn`, `.ms-btn`, `.pager button`, `.tab` minimal **44 px**.
- Fokus keyboard `:focus-visible`, `@media(prefers-reduced-motion:reduce)`, `canvas{max-width:100%}`, `.tbl-wrap{overflow:auto}`, `.mx-wrap{overflow:auto}`.
- Tidak ditemukan `width:100vw` atau `min-width` besar yang memaksa overflow horizontal pada container utama.

**Catatan metode:** jsdom tidak menghitung layout piksel / tidak menghasilkan screenshot. Audit visual di sini adalah audit aturan CSS + eksekusi interaksi, bukan perbandingan screenshot perangkat nyata.

---

## 6. Pengujian fungsi tombol

`tests/ui-smoke.test.js` menjalankan `config.js → data.js → app.js → edit.js` dengan CSV tiruan dari `tests/fixtures/headers.json`. Semua `fetch` dicegat; `action=snapshot` dan POST dibalas stub lokal.

| Viewport | Cek | Error | Warning | Fetch | POST |
|---:|---:|---:|---:|---:|---:|
| Desktop 1440 px | 19 / 19 lulus | 0 | 0 | 11 | 0 |
| Mobile 375 px | 19 / 19 lulus | 0 | 0 | 11 | 0 |

Yang diuji:

- Header: **Ringkasan** (periode, mode, salin, WhatsApp, share, tutup), **Cari global** (input, Enter, Escape/tutup), **Export CSV**, **Peringatan data** (buka/ekspor/tutup), **Tema**, **⟳ Sync**.
- **10 tab**: Overview, Detail, Sumber Air, Sumur Bor, Mesin, Irrigator, Pipa, Unit Pendukung, Peta, Riwayat — setiap tab tepat satu `.view.active`.
- Per tab: Reset filter, ganti ukuran halaman, compact, freeze, pencarian, sort header, multi-select + checkbox, pager, Export CSV.
- Modal: detail unit, timeline riwayat, peta (`showOnMap`), Escape, tutup modal.
- Peta: Leaflet di-stub chainable; `ResizeObserver`, `getZoom`, `scrollIntoView`, clipboard, `window.open`, `URL.createObjectURL` juga di-stub.

**Tombol yang TIDAK diklik:** `➕ Pasang Unit`, `✏️ Pindah Unit`, `🔁 Tukar Unit`, `🔄 Pindah Pompa Sumur`, `🔄 Sinkron dari Sumber Air`, `🛠 Perbaikan format`, dan submit form PIN. Hanya keberadaan 7 handler `window.FSEdit` yang diverifikasi. Ini menjaga batas no-write: uji tulis nyata tetap memerlukan **salinan spreadsheet + deployment Apps Script terpisah + PIN uji**.

---

## 7. Perubahan yang diterapkan pada repo

| Berkas | Perubahan |
|---|---|
| `assets/js/config.js` | `trendSnapshotSrc()`, `pageSizeFromStorage()` (helper murni) |
| `assets/js/app.js` | `fromCache` diteruskan ke snapshot; sanitasi ukuran halaman; fallback state select |
| `index.html`, `sw.js` | `?v=86` → **`?v=87`**, `fs-pg2-v86` → **`fs-pg2-v87`** (15 referensi) |
| `tests/audit-regression.test.js` | Suite baru 34 pemeriksaan |
| `tests/ui-smoke.test.js` | Smoke UI jsdom opsional, 19 cek × 2 viewport |
| `tests/run-all.js` | 9 suite wajib + `ui-smoke` otomatis bila `jsdom` terpasang |
| `package.json`, `.gitignore` | Skrip `npm test` / `npm run test:ui`; `package-lock.json` diabaikan |
| `README.md`, `docs/RENCANA-IMPROVEMENT-2026-12-12.md`, `docs/VERIFIKASI-DEPLOY-2026-12-13.md` | Tahap 6, jumlah regresi, versi v87, §10 verifikasi |
| `docs/AUDIT-MENYELURUH-2026-12-13.md` | Laporan ini |

**Regresi:** `npm test` → **9 suite / 438 pemeriksaan / 0 gagal**; `npm run test:ui` → **38 cek / 0 error / 0 warning**; `git diff --check` bersih.

---

## 8. Yang masih menunggu pemilik

1. Keputusan `snapshotTrend()` write-on-load / write-on-Sync.
2. Tahap 3c: kanal JSON ringkas, `tq`, dan pembatasan akses baca (bisa memutus PWA offline) — butuh salinan + uji A/B.
3. Tahap 4: uji tulis nyata pada salinan + deployment Apps Script terpisah + PIN uji.
4. Rapikan sumber data: 132 `Komoditi` kosong, 7 koordinat kosong, spasi `Keterangan Ukur`, standarisasi `Trend!A2`, perluasan rentang `tb_trend`.
5. `Pompa=nanas/pisang` tetap dipertahankan sampai ada instruksi eksplisit baru.
6. Salin ulang `apps-script/PEMELIHARAAN-DATA-2026-12-13.gs` ke editor Apps Script bila pemeliharaan tanggal / `Keterangan Ukur` memang ingin dijalankan; "sudah clear" bukan bukti sel berubah.

---

## 9. Batas audit

Audit ini **tidak** melakukan:

- perubahan sel spreadsheet produksi;
- deploy / eksekusi Apps Script;
- pengaturan PIN atau Script Properties;
- POST ke Web App produksi;
- pemanggilan `?action=snapshot` nyata;
- perubahan `apps-script/Code.gs`, `writeApi.url`, atau kanal baca default;
- screenshot perangkat nyata / pengukuran FPS atau Core Web Vitals lapangan.

Semua angka produksi berasal dari pembacaan read-only tanggal 13 Desember 2026; angka historis web berasal dari render publik `?v=86` sebelum versi `?v=87` dirilis.
