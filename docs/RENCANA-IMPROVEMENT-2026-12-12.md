# Rencana peningkatan bertahap — 12 Desember 2026

Disusun setelah mempelajari struktur repo, kode, dan isi spreadsheet produksi.
Tujuan: menjalankan improvement **satu per satu**, tiap tahap diverifikasi sebelum lanjut, sehingga perubahan tidak memicu bug baru.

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
| **3b** | Arsitektur/kinerja lain: opsi auto-sync ringan saat tab aktif, evaluasi kanal JSON ringkas, penguatan akses baca | Sedang — menyentuh `app.js`/`config.js`/`data.js` | Tes + pratinjau + uji sinkron manual/offline | ⏳ Butuh keputusan pemilik |
| **4** | Kualitas isian spreadsheet & uji tombol tulis-balik | **Tinggi** — menyentuh data | Hanya pada **salinan** spreadsheet + deployment Apps Script terpisah + PIN uji | ⏳ Butuh salinan & persetujuan |

## Yang sudah disiapkan pada Tahap 1

- `tests/run-all.js` — satu perintah untuk seluruh suite (saat ini 4 suite / **210 pemeriksaan, 0 gagal**).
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
