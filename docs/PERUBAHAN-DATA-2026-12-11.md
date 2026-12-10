# Catatan perubahan data spreadsheet — 11 Desember 2026

Spreadsheet: **Draft Dashboard** (`1WbGTDqC0Anh6O54twsJfiBiWcTri7FHyQjXIFrOoLz4`)
Dilakukan atas persetujuan pemilik data, sebagai bagian dari audit dashboard Field Support PG 2.

## Backup

Salinan kondisi **sebelum** perubahan: `backup/Draft-Dashboard-sebelum-perbaikan.xlsx`
(diekspor dari Google Sheets, 780 KB, 12 sheet, sebelum satu pun sel diubah).
Cara memulihkan satu nilai: buka backup, bandingkan sel, salin kembali. Semua perubahan di bawah ini bersifat sel-sel individual dan dapat dibalik manual.

## Daftar perubahan

| # | Sheet | Lokasi | Sebelum | Sesudah | Alasan |
|---|---|---|---|---|---|
| 1 | Mesin | baris 41, kolom `Status` (BC) | `Standby` | `Terpasang` | SPE0002 tercatat terpasang di `Detail Terpasang` (BANANA 109D1, 3-Jun-2026) tetapi master Mesin masih `Standby` → memicu peringatan relasi & membuat KPI kesiapan unit salah |
| 2 | Mesin | baris 153, kolom `No`, `Kode Unit`, `Pump`, `Asal Mesin`, `Pompa`, `Status`, `Komoditi`, `Keterangan` | (kosong) | `152`, `SPC0029`, `Reservoir`, `BANANA`, `Lebung`, `Terpasang`, `BANANA`, `Terpasang di 106J - data master belum lengkap (ditambahkan saat audit 11-12-2026)` | Unit terpasang di Detail Terpasang tetapi tidak ada di master Mesin |
| 3 | Mesin | baris 154 | (kosong) | `153`, `SPM0140`, dst. (116G) | idem |
| 4 | Mesin | baris 155 | (kosong) | `154`, `SPC0025`, dst. (116D) | idem |
| 5 | Sumber Air | 66 sel di kolom `Tahun` (G) | teks `belum ada` | (kosong) | Kolom `Tahun` adalah kolom angka; teks menghasilkan 66 temuan "teks di kolom angka". Kosong = informasi yang sama (tahun tidak diketahui) |
| 6 | *(sheet baru)* | `Log Pompa Sumur` | belum ada | header: Waktu, Pengguna, Aksi, Kode Sumur, Lokasi, Baris, Pompa Lama, Pompa Baru, Keterangan (baris 1 dibekukan) | Sheet ini dirujuk `config.js` + `Code.gs` tetapi tidak ada, sehingga fitur riwayat pindah pompa mati |

Yang **belum** diisi (perlu data lapangan, tidak boleh dikarang): `Spec`, `Power`, dan kondisi komponen untuk SPC0029 / SPM0140 / SPC0025.

## Yang sengaja TIDAK diubah

- **Kolom `Pompa` sheet `Sumber Air`** yang berisi `nanas` (119 baris) dan `pisang` (5 baris): maknanya ambigu (nama komoditi di kolom status pompa). Dashboard sudah mengabaikannya dari KPI dan menampilkannya sebagai 1 temuan info per nilai. **Keputusan pemilik data (11-12-2026): dibiarkan apa adanya** — sengaja tidak diubah.
- 132 baris `Mesin` tanpa `Komoditi`, 4 sumber air tanpa koordinat (`LW13018`, `LW13019`, `LW14024`, `LW14025`): butuh data lapangan.
- Format tanggal campuran di `Trend Terpasang`: parser dashboard sudah menangani; menulis ulang berisiko mengubah tipe kolom DATE.
- Kolom `No` di `Detail Terpasang`: penomoran per bengkel, bukan duplikat.
