# Protokol uji tombol tulis-balik — Tahap 4 (13 Desember 2026)

Dokumen ini adalah **prosedur yang harus dijalankan pemilik pada SALINAN spreadsheet**, bukan hasil eksekusi.
Kode yang perlu ditempel ke Apps Script beserta cara deploy Web App, `PIN`, dan `?action=ping` kini ada di **`docs/PANDUAN-APPS-SCRIPT-2026-12-13.md`** + **`apps-script/PEMELIHARAAN-DATA-2026-12-13.gs`** (diserahkan ke pemilik, tidak dipasang dari sesi ini).

Status per **13-12-2026 03:57 UTC** (pembaruan: `docs/VERIFIKASI-DEPLOY-2026-12-13.md`):

- ✅ Kontrak tulis-balik sudah diuji **offline** (`tests/writeback.test.js`, 73 pemeriksaan).
- ✅ Kualitas isian sudah diaudit **read-only**, lalu diaudit ulang dengan hasil yang sama (`docs/KUALITAS-DATA-2026-12-13.md`).
- ✅ Deployment **produksi** v17 terverifikasi lewat `?action=ping`: `pinSet:true`, `info.spreadsheet: "Draft Dashboard"`, `sheetDetail:true`. **Ini bukan deployment uji.**
- ✅ Skrip pemeliharaan diperbarui untuk project Apps Script **standalone** (fallback `openById`) **dan** kolom `Tanggal` bertipe `DATE` (nilai di-`flush` sebelum format opsional); pemilik perlu **salin ulang** `Pemeliharaan.gs` sebelum menjalankan fungsi penulis.
- ❌ **Belum ada** salinan spreadsheet, deployment Apps Script uji, PIN uji, atau satu pun tombol tulis yang ditekan. `list_spreadsheets` + pencarian `FS PG2` pada konektor Sheets mengembalikan 0 hasil.
- ❌ Spreadsheet produksi **tidak pernah ditulis** dari sesi ini.

Alasan: sandbox ini tidak memiliki browser, tidak dapat membuat/deploy Web App Apps Script, dan tidak boleh mengubah data produksi tanpa keputusan tertulis pemilik. URL produksi yang sudah aktif **tidak boleh** dipakai untuk matriks uji di bawah; tetap gunakan salinan + deployment terpisah + PIN uji.

---

## 1. Prasyarat (dilakukan pemilik, di akun Google-nya)

1. Buka spreadsheet produksi `Draft Dashboard` → **File → Make a copy**. Beri nama jelas, mis. `FS PG2 — UJI TULIS 2026-12-13`. **Catat ID salinan** (bagian `/d/<ID>/` pada URL).
2. Pada **salinan**, buka **Extensions → Apps Script**, tempel seluruh `apps-script/Code.gs` dari repo, Simpan.
3. **Project Settings ⚙ → Script Properties → Add property**: `PIN` = PIN uji yang **berbeda** dari PIN produksi. Jangan pernah memakai PIN produksi di sini.
4. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone** → Deploy → Authorize. Salin **Web app URL** yang berakhiran `/exec`.
5. Uji koneksi di tab terpisah: `<URL_UJI>?action=ping` harus mengembalikan `{"ok":true,"app":"FS PG2 writer","version":17,...}` dengan `info.spreadsheet` bernama salinan dan `info.pinSet: true`.

> ⚠️ `Code.gs` berisi `SPREADSHEET_ID` produksi sebagai *fallback*. Karena project diikat ke salinan, `SpreadsheetApp.getActiveSpreadsheet()` akan memakai salinan. Tetap pastikan `info.spreadsheet` pada `ping` menunjukkan **nama salinan** sebelum melanjutkan.

---

## 2. Isolasi dashboard ke salinan (tanpa mengubah repo)

Buka dashboard (boleh versi lokal / pratinjau) dan jalankan di **Console browser** pada tab khusus uji:

```js
// 1) Arahkan semua TULIS ke deployment uji
localStorage.setItem('fs_write_url', 'URL_UJI/exec');
localStorage.removeItem('fs_write_pin');
localStorage.removeItem('fs_write_user');

// 2) Arahkan juga BACA ke salinan (kalau tidak, dashboard menulis ke salinan
//    tapi masih membaca produksi → hasil uji tidak valid)
APP_CONFIG.spreadsheetId = 'ID_SALINAN';

// 3) Buang cache data produksi agar tidak tampil sesaat sebelum sinkron
localStorage.removeItem('fs_pg2_data_v1');

// 4) Muat ulang dari salinan
window.loadData(true);
```

Mengapa ini aman:

- `edit.js apiUrl()` memprioritaskan `localStorage['fs_write_url']` di atas `APP_CONFIG.writeApi.url`. Jadi URL produksi tidak tersentuh dan tidak perlu diubah di `config.js`.
- `trendSnapshotUrl()` memakai kunci yang **sama**, sehingga snapshot trend harian juga pergi ke deployment uji (sheet trend produksi aman).
- `APP_CONFIG.csvUrl()` memakai `this.spreadsheetId`, jadi mengganti properti di memori mengalihkan seluruh pembacaan ke salinan.
- Semua perubahan di atas **hanya berlaku di tab itu** dan hilang saat reload; tidak ada berkas repo yang diedit.

Sebelum mulai, pastikan `node tests/run-all.js` hijau dan catat **jumlah baris awal** tiap sheet yang akan terpengaruh.

---

## 3. Matriks skenario uji

Jalankan **satu aksi per kali**, cocokkan hasil, lalu lanjut. `action` mengacu pada `doPost` di `Code.gs`; daftar lengkap ada di `tests/writeback.test.js`.

| # | Aksi / tombol | Langkah singkat | Yang harus terjadi | Cara cek di salinan |
|---|---|---|---|---|
| 0 | `verify` | POST `{action:'verify', pin:PIN_UJI}` dengan `Content-Type: text/plain;charset=utf-8` | `{"ok":true}`; tidak ada perubahan | jumlah baris tetap |
| 0b | `ping` | GET `?action=ping` | `version:17`, `pinSet:true`, nama = salinan | — |
| 1 | **Pindah Unit** (`move`) | Tab Detail → klik baris → ✏️ Pindah → ubah `Lokasi` → isi PIN uji → Simpan | Baris **diperbarui** (bukan ditambah); `Lokasi`, `Wil`, `Tanggal`, `Sumber Air`, `Kode Air`, `Keterangan` berubah; 1 baris baru di `Log Perpindahan` | `select count(A)` Detail tetap 22; log +1 |
| 2 | **Tarik ke Bengkel** (`withdraw`) | Panel detail → Tarik → PIN | Baris dihapus dari Detail; status unit di `Mesin`/`Irrigator` jadi Standby; log +1 | Detail −1; log +1 |
| 3 | **Pasang Unit** (`install`) | Form Pasang → pilih unit standby + lokasi + sumber air → PIN | 1 baris baru di Detail; status unit jadi Terpasang; log +1 | Detail +1; log +1 |
| 4 | **Tukar Unit** (`swap`) | Panel detail → 🔁 Tukar Unit → dua mode (dengan lokasi lain / dengan standby) → PIN | Hanya `Kode Engine`/`Kode Irigator` bertukar; `Tanggal` & `Keterangan` terisi; status master ikut; log +1 | jumlah baris Detail tetap |
| 5 | **Pindah Pompa** (`pump`) | Form pompa → pilih sumur asal & tujuan → PIN | `Pompa` di `Sumber Air` berubah; 1+ baris di `Log Pompa Sumur` | `select Y, count(Y) group by Y` sebelum/sesudah |
| 6 | **Sinkron dari Sumber Air** (`syncPompaSumur`) | Modal peringatan / panel pompa → Sinkron | Baris `Pompa Sumur` ditambah/diarsipkan sesuai `Sumber Air`; log +1 | bandingkan jumlah baris `Pompa Sumur` & arsip |
| 7 | **Repair all format** (`repairCells`) | Modal ⚠️ peringatan data → 🛠 Repair all format → PIN | Sel tanggal/angka/error rumus diperbaiki; `Log Perbaikan Format` bertambah | cek nilai lama vs baru di log |
| 8 | **Snapshot trend** | GET `?action=snapshot` atau buka dashboard dengan `?src=` | **1 baris per tanggal**, baris hari sama diperbarui (bukan ditambah); format `yyyy-mm-dd` | jumlah baris `Trend Terpasang` tidak bertambah dua kali |

### Skenario wajib tambahan

- **PIN salah**: ulangi skenario 1 dengan PIN keliru → `{"ok":false,"code":"PIN","error":"PIN salah"}` dan **nol perubahan** di semua sheet. Sudah dibuktikan offline; tetap wajib dibuktikan pada deployment nyata.
- **Form terbuka + sinkron**: buka form tulis, biarkan `?auto=10` aktif, pastikan tidak ada sinkron yang menimpa input (perilaku Tahap 3b).
- **Dua perangkat bersamaan**: jalankan aksi 1 dari dua tab hampir bersamaan → `LockService` harus mencegah tulis ganda; hanya satu log untuk satu perubahan.
- **Offline**: matikan jaringan saat tombol ditekan → `fetch` gagal setelah 30 detik, pesan error tampil, data lokal tidak berubah.

### Yang harus dicatat per skenario

`waktu · aksi · PIN uji (jangan catat nilainya) · jumlah baris sebelum/sesudah · isi baris log · respon JSON · apakah dashboard perlu ⟳ Sync`.

---

## 4. Jika ada yang gagal

1. **Jangan** mengulang dengan URL produksi.
2. Salin pesan error & respons JSON ke catatan uji.
3. Periksa `?action=ping` (versi, `pinSet`, nama spreadsheet).
4. Periksa apakah deployment sudah **New version** setelah mengubah `Code.gs` (URL sama, versi harus baru).
5. Jalankan `node tests/writeback.test.js` untuk memastikan kontrak kode masih cocok.
6. Perbaiki di repo, lalu ulangi dari skenario 0 — masih pada salinan.

---

## 5. Kembali ke produksi & bersih-bersih

```js
// di tab uji
localStorage.removeItem('fs_write_url');
localStorage.removeItem('fs_write_pin');
localStorage.removeItem('fs_write_user');
localStorage.removeItem('fs_pg2_data_v1');
location.reload();              // APP_CONFIG.spreadsheetId kembali ke nilai config.js
```

Setelah itu:

- Hapus **deployment uji** (Deploy → Manage deployments → Archive).
- Hapus/arsipkan **spreadsheet salinan** setelah catatan uji diamankan.
- Pastikan `APP_CONFIG.writeApi.url` di repo masih menunjuk ke Web App **produksi** dan tidak pernah ikut terganti.
- Tidak ada perubahan `config.js` / `Code.gs` yang boleh di-commit hanya untuk keperluan uji.

---

## 6. Batas yang tidak boleh dilanggar

- ❌ Menjalankan skenario di atas pada spreadsheet produksi.
- ❌ Memakai PIN produksi pada deployment uji, atau sebaliknya.
- ❌ Mengganti `writeApi.url`, `SPREADSHEET_ID`, atau `PIN` di repo hanya agar uji "mudah".
- ❌ Mengisi `nanas` / `pisang`, `Kode Irigator` kosong, atau 132 `Mesin.Komoditi` kosong sebagai bagian dari uji tulis (lihat `docs/KUALITAS-DATA-2026-12-13.md`).
- ✅ Boleh: mengubah data **hanya di salinan**, satu aksi per kali, dengan catatan sebelum/sesudah.
