# Kode Apps Script yang perlu dipasang — 13 Desember 2026

Dokumen ini menemani dua berkas di folder `apps-script/`. **Sesuai arahan pemilik: kode diserahkan di sini, pemasangan ke project Apps Script dilakukan pemilik.** Dari sesi ini tidak ada deployment, tidak ada perubahan `Script Properties`, dan tidak ada eksekusi fungsi Apps Script.

| Berkas | Peran | Cara pasang |
|---|---|---|
| `apps-script/Code.gs` | **Web App penulis (v17)** — melayani 7 aksi tulis-balik, `?action=ping`, `?action=snapshot` | Tempel **menggantikan** `Code.gs` lama di project Apps Script, lalu deploy sebagai Web App |
| `apps-script/PEMELIHARAAN-DATA-2026-12-13.gs` | Fungsi pemeliharaan data (idempoten, manual) | Tambah sebagai berkas **baru** (mis. `Pemeliharaan.gs`). **Jangan** menggantikan `Code.gs` |

> ⚠️ Apps Script menggabungkan semua berkas dalam **satu scope global**. Karena itu seluruh nama di `PEMELIHARAAN-DATA-2026-12-13.gs` berawalan `pem_`, tidak mendefinisikan `doGet`/`doPost`, dan tidak memakai nama `SHEET_*` / `SPREADSHEET_ID` yang sudah dipakai `Code.gs`. Tes `tests/writeback.test.js` menjaga agar tidak ada bentrok nama.

---

## A. Pasang / perbarui Web App penulis (`Code.gs` v17)

1. Buka spreadsheet → **Extensions → Apps Script**.
2. Pastikan project **terikat ke spreadsheet yang benar** (cek `pem_periksaKontrak()` di bagian B).
3. Ganti seluruh isi `Code.gs` dengan isi `apps-script/Code.gs` dari repo → **Simpan**.
4. **Project Settings ⚙ → Script Properties** → pastikan properti `PIN` ada. Nilainya **hanya** ada di sini, tidak pernah di repo (`config.js`, `edit.js`, dan `Code.gs` tidak menyimpan PIN).
5. **Deploy → Manage deployments** → pilih deployment yang ada → ✎ **Edit** → **Version: New version** → **Deploy**. URL `/exec` tetap sama. Bila belum pernah ada: **Deploy → New deployment → Web app**, *Execute as: Me*, *Who has access: Anyone*.
6. Uji: buka `<URL>/exec?action=ping`. Harapan:
   ```json
   {"ok":true,"app":"FS PG2 writer","version":17,"info":{"spreadsheet":"Draft Dashboard","sheetDetail":true,"pinSet":true},...}
   ```
   Bila `pinSet:false`, tombol tulis akan gagal dengan pesan *"PIN belum diatur di Script Properties"*.
   ✅ **Terverifikasi pada produksi 13-12-2026 03:57 UTC**: respons `ping` persis sesuai harapan di atas (`version:17`, `sheetDetail:true`, `pinSet:true`, `spreadsheet:"Draft Dashboard"`). Rincian: `docs/VERIFIKASI-DEPLOY-2026-12-13.md`.
7. Pastikan URL `/exec` tersebut sama dengan `writeApi.url` di `assets/js/config.js` (atau diset per-perangkat lewat `localStorage['fs_write_url']`). URL yang dibagikan pemilik **sudah sama** dengan nilai ini; tidak ada perubahan `config.js`.

**Jangan** mengubah `SPREADSHEET_ID` di `Code.gs` untuk keperluan uji; gunakan salinan spreadsheet + deployment terpisah seperti `docs/UJI-TULIS-BALIK-2026-12-13.md`.

---

## B. Pasang & jalankan pemeliharaan data

1. Di project Apps Script yang sama: **+ → Script**, beri nama `Pemeliharaan`, tempel seluruh isi `PEMELIHARAAN-DATA-2026-12-13.gs`, **Simpan**.
2. **Disarankan**: jalankan lebih dulu pada **salinan** spreadsheet. Atau minimal buat **File → Version history → Name current version** agar mudah kembali.
3. Jalankan **satu per satu** dari dropdown fungsi di Editor (bukan otomatis, tidak ada trigger). Lihat hasilnya di **Execution log**.

| Urutan | Fungsi | Sifat | Hasil |
|---|---|---|---|
| 1 | `pem_periksaKontrak()` | read-only | Daftar sheet yang hilang, keberadaan kolom kunci, dan apakah PIN terpasang (tanpa mencetak nilainya) |
| 2 | `pem_daftarKoordinatKosong()` | read-only | Baris `Sumber Air` tanpa `Koordinat X/Y` — 7 kode tercantum di `docs/KUALITAS-DATA-2026-12-13.md` |
| 3 | `pem_ringkasanPompa()` | read-only | Distribusi nilai `Pompa` sebelum perubahan (kondisi awal) |
| 4 | `pem_rapikanTanggalTrend()` | **menulis kolom A** | Mengubah `Trend Terpasang!A2` dari `11/28/2026` menjadi tanggal `2026-11-28`, dan menetapkan format `yyyy-mm-dd` pada seluruh kolom A |
| 5 | `pem_rapikanSpasiKeteranganUkur()` | **menulis kolom P** | Memangkas `" Ukur "` → `"Ukur"`, `" Belum Ukur "` → `"Belum Ukur"` (termasuk NBSP) |
| 6 | ulangi 1–3 | read-only | Verifikasi tidak ada perubahan yang tidak diinginkan |

Catatan penting:

- **Hanya kolom yang disebut** yang ditulis. `pem_rapikanTanggalTrend()` tidak menyentuh `Total`, `AW08-AW15`, kolom wilayah, `Sumber`, maupun `Waktu Catat`.
- Semua fungsi **idempoten**: menjalankan ulang tidak menambah baris atau menggandakan data.
- Fungsi tidak membuat trigger, tidak mengirim email, dan tidak mengubah izin berbagi.
- `nanas` / `pisang` **tidak diubah** oleh skrip ini (keputusan pemilik 11-12-2026). `pem_ringkasanPompa()` hanya membaca.
- Koordinat **tidak diisi otomatis** — nilainya harus berasal dari pengukuran lapangan. Skrip hanya mendaftarkan kode yang perlu diisi.

Setelah menjalankan, muat ulang dashboard (atau tekan **⟳ Sync**) dan jalankan `node tests/run-all.js` di repo untuk memastikan kontrak sheet masih cocok.

---

## C. Yang harus dicek bila tombol tulis gagal

| Gejala | Penyebab umum | Perbaikan |
|---|---|---|
| `Respons bukan JSON` | Deployment bukan Web App / akses bukan *Anyone* / URL bukan `/exec` | Deploy ulang sesuai langkah A5 |
| `PIN belum diatur di Script Properties` | Properti `PIN` hilang | Tambahkan di Project Settings |
| `PIN salah` (`code:"PIN"`) | PIN di form berbeda dengan Script Properties | Samakan; dashboard otomatis menghapus PIN tersimpan saat kode `PIN` diterima |
| `Kolom "…" tidak ada di header` | Header sheet berubah | Jangan mengubah `Code.gs`; samakan header, lalu jalankan `node tests/run-all.js` |
| Perubahan kode tidak berlaku | Deploy masih versi lama | **Manage deployments → Edit → New version → Deploy** |
| `Sheet "…" tidak ditemukan` | Project Apps Script tidak terikat ke spreadsheet yang benar | Cek `pem_periksaKontrak()` |

Perilaku di atas sudah diuji **offline** oleh `tests/writeback.test.js` (65 pemeriksaan, termasuk penolakan PIN tanpa ada penulisan). Uji nyata pada salinan tetap mengikuti `docs/UJI-TULIS-BALIK-2026-12-13.md`.

---

## D. Batas yang tidak dilanggar

- Repo ini **tidak menyimpan** PIN, URL deployment uji, atau kredensial apa pun.
- `Code.gs` tidak diubah oleh pekerjaan ini; yang ditambahkan hanyalah berkas pemeliharaan terpisah.
- Menempel berkas **tidak menjalankan apa pun**. Semua eksekusi menjadi keputusan pemilik.
- Sebelum menempel, skrip pemeliharaan sudah diuji dry-run oleh `tests/pemeliharaan.test.js` (23 pemeriksaan) dan kontrak penulis oleh `tests/writeback.test.js` (65 pemeriksaan) — keduanya tanpa jaringan dan tanpa spreadsheet nyata.
- Tidak ada penulisan ke spreadsheet produksi dari sesi ini.

---

## E. Verifikasi deployment produksi (13-12-2026)

Pemilik membagikan URL `/exec` yang **sudah ada** di `assets/js/config.js` (`writeApi.url`). Pemeriksaan **read-only** mencatat:

| Yang dicek | Hasil |
|---|---|
| `GET ?action=ping` | `ok:true`, `app:"FS PG2 writer"`, `version:17`, `sheetDetail:true`, `pinSet:true` |
| Ikatan spreadsheet | `info.spreadsheet: "Draft Dashboard"` → **produksi**, bukan salinan |
| `?action=snapshot` | **Sengaja tidak dipanggil** karena menulis baris `Trend Terpasang` |
| Data produksi | Masih sama dengan audit awal: `A2 = 11/28/2026`, `" Ukur "` 206 / `" Belum Ukur "` 9, 22 Detail, 188 log |

Rincian lengkap + daftar alat tulis yang tidak dipakai: **`docs/VERIFIKASI-DEPLOY-2026-12-13.md`**. Karena tidak ada aset runtime yang berubah, versi `?v=85` / `fs-pg2-v85` tidak dinaikkan. Uji tombol tulis tetap menunggu salinan + deployment terpisah + PIN uji.
