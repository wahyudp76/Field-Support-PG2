# Audit read-only & perbaikan aman — 12 Desember 2026

## Ringkasan

Audit memeriksa kode repo, Google Sheets **Draft Dashboard**, dan proyek Supabase **Update-Spareparts-FS**. Semua pemeriksaan produksi dilakukan **read-only**: tidak ada nilai Sheets/Supabase yang ditulis, tidak ada aksi Apps Script `?action=snapshot` yang dipanggil, dan tidak ada perubahan pada `Code.gs` produksi.

Ada dua anomali tanggal/data yang perlu dikonfirmasi pemilik, bukan dikoreksi otomatis:

1. `Trend Terpasang` memuat 30 tanggal dari 28 Nov sampai **27 Des 2026**. Dengan tanggal audit **12 Des 2026 UTC**, 15 tanggal 13–27 Des berada di masa depan; nilai `Waktu Catat` pada baris-baris tersebut juga maju. Tren tetap berisi total 22.
2. Dua baris PG2 berstatus ` Belum Ukur ` tetapi memiliki `Volume Real Ukur` positif:
   - `LW13018`, lokasi `148C`: **11.095,032933 m³**.
   - `LW13019`, lokasi `143E`: **12.823,553402 m³**.

Jangan mengubah kedua jenis data itu sebelum jam/zona waktu sumber dan status ukur diverifikasi. Dashboard v91 kini menampilkan peringatan, tanpa membuang atau menulis ulang baris.

## Pemeriksaan data

### Trend dan waktu sumber

- Pembacaan langsung `Trend Terpasang!A1:O100` menunjukkan 30 tanggal harian 2026-11-28–2026-12-27.
- Baris 2026-12-13–2026-12-27 tercatat sebagai `Dashboard (buka)`, `Dashboard (sync)` atau `Trigger harian`; bukan hanya tanggal yang diketik di satu baris.
- Proyek Supabase dilaporkan `ACTIVE_HEALTHY`. `sync_runs` mengembalikan run `success` bertanggal 2026-12-27 (`master_locations`: 1.141 baris; `installed_units`: 22 baris). API proyek mengembalikan `created_at` 2026-12-19. Semuanya lebih baru daripada tanggal audit yang dinyatakan sistem.
- Ini konflik kronologi; audit tidak menyimpulkan apakah penyebabnya jam server, zona waktu, data uji, atau jam lingkungan. Periksa jam dan timezone spreadsheet/Apps Script/Supabase sebelum menganggap tanggal-tanggal tersebut sebagai data aktual.

### Status ukur dan volume

- PG2: 296 baris; 206 `Ukur`, 9 `Belum Ukur`, 81 kosong. Nilai status pada Sheet mengandung spasi luar, mis. `" Belum Ukur "`; pencarian literal tanpa trim tidak menemukan semuanya.
- Query yang menyejajarkan kode, lokasi, volume, dan status menemukan dua baris positif di atas. Keduanya tetap belum dikoreksi.
- Dashboard sekarang menandai kombinasi `Belum Ukur` + volume real positif sebagai peringatan dan meminta verifikasi; tidak ada auto-correct.

### Pemetaan Komoditi/Pompa

Pemeriksaan ulang berdasarkan kolom dan baris yang sama mengoreksi dugaan awal bahwa `nanas`/`pisang` ada di kolom Pompa:

- Header aktual: X=`Komoditi`, Y=`Pompa`, Z=`Update`.
- Pencarian di X menemukan 73 nilai ` nanas ` pada PG2; untuk 73 baris tersebut Y berisi status pompa yang sah (59 `Ada Pompa`, 13 `Kosong`, 1 `Rusak`).
- Distribusi keseluruhan kolom Y pada PG2: 67 `Ada Pompa`, 13 `Kosong`, 215 `Lebung`, 1 `Rusak`.
- Jadi temuan “nanas/pisang di Pompa” sebelumnya berasal dari pemetaan kolom query yang tidak tepat. Tidak ada perubahan data; label Pompa sesuai header dan domain kode.

### Mirror Supabase

Pencocokan read-only sebelumnya antara `public.installed_units` dan `Detail Terpasang` menemukan 22/22 pasangan, tanpa perbedaan pada bidang yang diperiksa. Namun, run sinkron yang terlihat bertanggal 26–27 Des, yang lebih baru daripada tanggal audit 12 Des; kecocokan isi tidak menyelesaikan anomali waktu. Tidak ada integrasi Supabase/PostgREST eksplisit yang ditemukan di jalur runtime repo; dashboard membaca gviz CSV dan menulis melalui Apps Script.

## Apps Script dan batas mutasi

- `GET ?action=snapshot` pada Apps Script menulis/memperbarui `Trend Terpasang` tanpa PIN; dashboard memanggilnya pada pemuatan (dengan throttle lokal) dan Sync manual. Ini jalur mutasi yang disengaja, tetapi perlu ditinjau dari sisi akses dan timezone.
- Endpoint snapshot **tidak dipanggil dalam audit**. `apps-script/Code.gs`, properti PIN, trigger, dan deployment Apps Script tidak diubah.
- Uji UI lokal memakai fetch tiruan; tidak mengirim POST atau snapshot produksi.

## Perbaikan kode yang disiapkan

- Timer 20 detik kini tetap aktif sampai `Response.text()` selesai. Sebelumnya timer dibersihkan setelah header respons, sehingga body yang macet dapat melewati timeout.
- Service worker memberi header internal `X-FS-Cache: stale` pada CSV fallback; fallback juga dipakai untuk HTTP 429/5xx bila salinan tersedia. Respons 4xx non-transien tetap diteruskan.
- Data layer meneruskan flag stale; UI menampilkan status/tooltip cache dan tidak menyimpan ulang respons stale seolah sinkron baru.
- Peringatan non-mutasi ditambahkan untuk tanggal Trend di masa depan dan pasangan `Belum Ukur` + volume positif.
- Versi aset/service worker dinaikkan ke **v91**.

## Tes

- `node tests/data.test.js`: 32 pemeriksaan lulus.
- `node tests/service-worker.test.js`: 10 pemeriksaan lulus.
- `npm run test:ui`: 41 pemeriksaan lulus pada 1440 px dan 375 px; 0 error, 0 warning, 0 POST.
- Hasil seluruh suite dicatat oleh `npm test` sebelum perubahan dipromosikan.

Tidak ada `npm audit` penuh: repo tidak memiliki lockfile; pemeriksaan sebelumnya gagal dengan `ENOLOCK`. Instalasi sementara `jsdom` melaporkan 2 kerentanan high pada tree dependency; tidak dilakukan `npm audit fix` atau upgrade paksa.

## Tindak lanjut yang memerlukan verifikasi pemilik

1. Cocokkan jam, timezone, dan trigger Apps Script dengan tanggal aktual; konfirmasi apakah baris Trend setelah 12 Des merupakan data uji atau snapshot yang salah waktu.
2. Periksa catatan pengukuran lapangan `LW13018` dan `LW13019` sebelum mengubah status atau volumenya.
3. Tinjau siapa yang dapat memanggil endpoint snapshot tanpa PIN dan apakah snapshot saat buka/Sync tetap diperlukan.
4. Audit dependency dengan lockfile yang disetujui sebelum melakukan pembaruan paket.
