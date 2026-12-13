# Audit kualitas isian spreadsheet — 13 Desember 2026

**Sifat: READ-ONLY.** Tidak ada satu pun sel yang diubah, tidak ada baris yang ditambah/dihapus, tidak ada rumus atau format yang disentuh. Semua angka di bawah diambil langsung dari spreadsheet produksi `Draft Dashboard` (`1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4`) lewat Google Sheets API (`query_table` / `get_values`, `FORMATTED_VALUE`). Dokumen ini adalah **daftar temuan untuk ditindaklanjuti pemilik data**, bukan perubahan data.

Bagian dari Tahap 4 `docs/RENCANA-IMPROVEMENT-2026-12-12.md`. Protokol uji tombol tulis-balik ada di `docs/UJI-TULIS-BALIK-2026-12-13.md`.

Untuk temuan yang ingin dijalankan lewat Apps Script, pemilik dapat menempel **`apps-script/PEMELIHARAAN-DATA-2026-12-13.gs`** mengikuti **`docs/PANDUAN-APPS-SCRIPT-2026-12-13.md`**. Skrip tersebut tidak dijalankan dari sesi ini.

> **Audit ulang read-only 13-12-2026 03:57 UTC** (diperbarui setelah dua percobaan Apps Script yang gagal): seluruh angka di bawah masih sama (`Trend Terpasang` 16 baris dengan `A2 = 11/28/2026`; PG2 `" Ukur "` 206 / `" Belum Ukur "` 9; 22 Detail; 188 `Log Perpindahan`; `Log Pompa Sumur` hanya header). Fungsi pemeliharaan belum berhasil dijalankan; kedua error terjadi sebelum/bersamaan dengan pembatalan batch tulis, jadi **tidak ada sel produksi yang berubah**. Rincian: `docs/VERIFIKASI-DEPLOY-2026-12-13.md` §7–8.

---

## 1. Ringkasan temuan (diurutkan prioritas)

| # | Prioritas | Temuan | Jumlah | Dampak ke dashboard | Rekomendasi |
|---|---|---|---|---|---|
| 1 | **Tinggi** | Format tanggal `Trend Terpasang` campur | 1 baris (`A2`) | Parser `looseDate` menanganinya, tetapi grafik rentang tanggal rentan salah urut bila format baru muncul | Samakan `A2` ke `2026-11-28` (`yyyy-mm-dd`) |
| 2 | **Sedang** | Koordinat kosong pada `Sumber Air` | **7** baris (PG2 4, PG3 2, PG1 1) | Titik tidak tampil di tab Peta | Isi `Koordinat X` / `Koordinat Y` |
| 3 | **Sedang** | Spasi awal/akhir pada `Keterangan Ukur` | 215 sel PG2 | Sudah dinormalkan `data.js cleanCell`, tapi filter/rumus di sheet bisa terpengaruh | `Data → Trim whitespace` pada kolom P (opsional) |
| 4 | **Rendah / perlu keputusan** | `Mesin.Komoditi` kosong | 132 dari 154 | Tidak memengaruhi KPI; 130 di antaranya `Standby`, 2 `Rusak` | **Jangan diisi massal** sebelum pemilik memutuskan apakah komoditi berlaku untuk unit standby |
| 5 | Info | `Pompa` di luar domain (`nanas` / `pisang`) | 119 + 5 = 124 | Dikeluarkan dari KPI/agregasi, 1 temuan info per nilai | **JANGAN diubah** — keputusan pemilik 11-12-2026 (`e6ccc78`) |
| 6 | Info | `Kode Irigator` kosong di `Detail Terpasang` | 22 dari 22 | Wajar: BANANA/GUAVA memakai irigasi tetes | **JANGAN diubah** (`dripCommodities`) |
| 7 | Info | `Detail Terpasang` 0 unit di AW08–AW15 | 0 dari 22 | Filter bawaan tab Detail menyembunyikan semua baris | ✅ **Sudah diperbaiki di PR #4** (`?v=85`): `CONFIG.detail.defaultFilters` dihapus, semua wilayah tampil sejak tab dibuka |
| 8 | Info | `Pipa` kondisi Poor/Reject | 4.779 dari 19.820 dinilai (24,1%) | Memang kondisi lapangan, bukan bug | Tindak lanjut operasional, bukan perbaikan data |

---

## 2. Detail & cara menindaklanjuti

### 2.1 Format tanggal trend (prioritas tinggi)

`Trend Terpasang!A1:A17` berisi 16 baris data, 28 Nov 2026 – 13 Des 2026:

```
A2  = 11/28/2026     ← satu-satunya format m/d/yyyy
A3  = 2026-11-29
...
A17 = 2026-12-13     ← 15 baris ISO yyyy-mm-dd
```

`apps-script/Code.gs` sudah menulis `yyyy-mm-dd` (`setNumberFormat('yyyy-mm-dd')` di `snapshotTrend_`), jadi baris `A2` berasal dari rekonstruksi/entri manual awal. Cukup ubah **satu sel `A2`** menjadi `2026-11-28` (format tanggal yang sama dengan baris lain), atau jalankan `pem_rapikanTanggalTrend()` dari berkas pemeliharaan Apps Script — fungsi itu hanya menulis kolom A dan menetapkan format `yyyy-mm-dd`. Jangan mengubah `Total`, `AW08-AW15`, maupun kolom wilayah.

### 2.2 Koordinat kosong (prioritas sedang)

`Sumber Air` = 1.150 baris. Untuk PG2: 296 baris, **292** memiliki `Koordinat X` dan `Koordinat Y`, **4** kosong. Secara keseluruhan ada **7** baris tanpa koordinat:

| Kode Baru | PG | Lokasi | Kolom yang kosong |
|---|---|---|---|
| `LW13018` | PG2 | 148C | J, K |
| `LW13019` | PG2 | 143E | J, K |
| `LW14024` | PG2 | 162F | J, K |
| `LW14025` | PG2 | 162F | J, K |
| `LW06028` | PG1 | 094I9 | J, K |
| `LW18036` | PG3 | 530D | J, K |
| `LW20035` | PG3 | 548H2 | J, K |

Cari kode tersebut di kolom `A` (`Kode Baru`), lalu isi `J` (`Koordinat X`) dan `K` (`Koordinat Y`). Catatan: audit 11-12-2026 hanya menyebut 4 kode PG2; pemeriksaan hari ini menemukan 3 tambahan di PG1/PG3.

### 2.3 Spasi awal/akhir pada `Keterangan Ukur`

Untuk PG2, nilai kolom `P` tampil sebagai `" Ukur "` (206 baris) dan `" Belum Ukur "` (9 baris), sisanya kosong. `data.js cleanCell()` sudah memangkas spasi dan NBSP sehingga KPI **"Sudah Diukur" = 206** benar. Namun di dalam spreadsheet, nilai berspasi dapat menggagalkan `COUNTIF`, filter, atau validasi data. Bila pemilik ingin merapikan, gunakan `Data → Trim whitespace` **hanya pada kolom P**, atau jalankan `pem_rapikanSpasiKeteranganUkur()`, lalu jalankan `node tests/run-all.js` dan cek ulang KPI.

### 2.4 `Mesin.Komoditi` — jangan diisi massal dulu

| Komoditi | Jumlah |
|---|---|
| BANANA | 11 |
| GUAVA | 11 |
| kosong | **132** |

Dari 132 yang kosong: **130 berstatus `Standby`**, **2 `Rusak`**. Jumlah yang terisi (22) persis sama dengan jumlah unit terpasang (11 BANANA + 11 GUAVA di `Detail Terpasang`). Ini kuat menunjukkan kolom `Komoditi` memang hanya diisi untuk unit yang sedang terpasang — **bukan data yang hilang**. Rekomendasi audit lama "lengkapi 132 baris" sebaiknya ditunda sampai pemilik mengonfirmasi aturan bisnisnya; mengisi massal justru dapat mengubah agregasi per komoditi.

### 2.5 Nilai yang sengaja dibiarkan

- `Sumber Air.Pompa`: `Lebung` 215 · `nanas` 119 · `Ada Pompa` 67 · `Kosong` 13 · `pisang` 5 · `Rusak` 1. Nilai `nanas`/`pisang` = 124 baris **sengaja dibiarkan** (keputusan pemilik 11-12-2026, `docs/PERUBAHAN-DATA-2026-12-11.md`, commit `e6ccc78`). `config.js domains.sumber.Pompa` hanya memuat 4 nilai sah; nilai lain dikosongkan dari tampilan/agregasi dan dilaporkan sebagai temuan info. **Jangan "dibersihkan" tanpa keputusan baru.**
- `Detail Terpasang`: 22 baris = 11 BANANA + 11 GUAVA, 0 di AW08–AW15, dan **semua 22 `Kode Irigator` kosong**. Ini wajar karena `dripCommodities = ['BANANA','GUAVA']` (irigasi tetes tidak memakai irrigator). `app.js` sudah mengecualikan kasus ini dari peringatan relasi.
- Satu `Kode Air` boleh melayani banyak titik; `No` pada Detail adalah nomor per bengkel — keduanya **bukan duplikat**.

### 2.6 Pipa (kondisi operasional, bukan bug)

| Placement | Grand Total |
|---|---|
| Central PG2 | 6.601 |
| OP2 | 6.704 |
| FM4 | 8.926 |
| **Total** | **22.231** |

Poor/Reject = Galvanis Poor 4.396 + Galvanis Reject 94 + HDPE Poor 289 + HDPE Reject 0 = **4.779** dari 19.820 batang yang dinilai (**24,1%**). Angka ini konsisten dengan audit 11-12-2026; tidak ada perbaikan data yang diperlukan, hanya tindak lanjut lapangan.

### 2.7 Log

| Sheet | Baris data | Catatan |
|---|---|---|
| `Log Perpindahan` | 188 | Riwayat pasang/pindah/tarik/tukar |
| `Log Pompa Sumur` | 0 | Baru berisi header |

Log berisi alamat email pengguna pada kolom `Pengguna`. Karena kanal baca dashboard adalah CSV publik, **siapa pun yang memiliki tautan spreadsheet dapat membaca log ini**. Ini bagian dari evaluasi 3c yang masih tertunda (lihat rencana); tidak ada perubahan izin dilakukan hari ini. Prasyarat pengukuran payload kini tersedia lewat `?diag=1`, tetapi keputusan izin tetap belum diambil.

---

## 3. Cara verifikasi ulang (read-only)

Semua kueri di bawah memakai `spreadsheet_id` di atas dan `header_rows: 1`.

| Temuan | Sheet | `range_a1` | Kueri |
|---|---|---|---|
| Tanggal campur | `Trend Terpasang` | `A1:A100` | `get_values` FORMATTED_VALUE; cari pola `m/d/yyyy` |
| Koordinat kosong | `Sumber Air` | `A1:AB1200` | `select A, B, F where J is null or K is null` |
| Komoditi kosong | `Mesin` | `A1:BN200` | `select BC, count(BC) where BD is null group by BC` |
| Pompa di luar domain | `Sumber Air` | `A1:AB1200` | `select Y, count(Y) where Y != '' group by Y` |
| Status ukur PG2 | `Sumber Air` | `A1:AB1200` | `select P, count(P) where B = 'PG2' group by P` |
| Unit per wilayah | `Detail Terpasang` | `A1:M100` | `select E, count(E) group by E` |

Catatan metodologi: `count()` pada kolom kosong menghasilkan `0`, jadi baris `[null, 0]` pada hasil agregasi berarti "tidak ada nilai", bukan "nol data". `FORMATTED_VALUE` dipakai agar spasi awal/akhir terlihat.

---

## 4. Yang TIDAK dilakukan dokumen ini

- Tidak menulis, menghapus, menyortir, menggabungkan sel, atau mengubah format spreadsheet.
- Tidak mengubah `config.js`, `data.js`, `app.js`, `edit.js`, maupun `apps-script/Code.gs`.
- Tidak membuat salinan spreadsheet dan tidak men-deploy Apps Script (lihat protokol terpisah).
- Tidak menjalankan tombol tulis-balik.

Semua perubahan isian di atas **menunggu keputusan dan tindakan pemilik data**.
