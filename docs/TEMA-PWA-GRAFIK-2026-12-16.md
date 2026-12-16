# Penyegaran ikon PWA & palet grafik — v89

**Tanggal:** 16 Desember 2026
**Cakupan:** presentasi web/PWA saja; tidak ada perubahan sumber atau makna data.

## Ikon PWA

Ikon launcher/favicons sebelumnya memakai tile abu-abu, tidak cocok dengan tema light-aurora. Seluruh ukuran yang dipakai browser/PWA kini memakai gradasi aurora biru–cyan–violet dan emblem irigasi resmi putih yang sama. Ikon `maskable` memakai latar penuh tanpa bingkai agar aman saat bentuknya dipotong Android/launcher; varian standar tetap memiliki garis bingkai glass. Favicon SVG memakai artwork bergradasi yang sama; PNG/ICO dan Apple touch icon tersedia dalam ukuran yang diminta.

`manifest.webmanifest` kini memakai `theme_color` dan `background_color` `#f5f7fc`, konsisten dengan latar halaman. URL manifest, favicon, aset halaman, dan seluruh `src` ikon diberi versi **v89** agar browser/PWA mengambil aset terbaru. `sw.js` memakai cache `fs-pg2-v89` dan memasukkan semua ukuran ikon/favicons ke shell offline.

## Palet grafik

Warna utama grafik dipusatkan di `CHART_COLOR`/`PALETTE` pada `assets/js/app.js`: biru `#4f7cff`, cyan `#1fc7bd`, violet `#a56bff`, teal `#0e938b`, hijau `#16845d`, amber `#bd7b18`, dan coral `#cf4f63`. Palet ini diterapkan ke grafik umum, trend/timeline, ringkasan Sumur Bor, kondisi Pipa, aktivitas Unit Pendukung, Riwayat, dan warna marker Peta. Teks/grid grafik memakai kontras biru-slate yang sesuai dengan panel glass.

Alias untuk literal palet lama tetap tersedia agar konfigurasi lama aman, tetapi tidak lagi menjadi warna aktif grafik. Tone status tetap menjaga makna: kondisi baik/hijau, perhatian/amber, rusak/coral, serta kategori netral slate.

## Validasi

- `npm test`: **12/12 suite lulus, 632 pemeriksaan, 0 gagal** (termasuk UI smoke setelah `jsdom` dipasang sebagai dev dependency lokal).
- UI smoke: **36/36** pada 1440 px dan **36/36** pada 375 px; 0 error, 0 warning, 11 fetch, **0 POST**.
- `tests/theme-assets.test.js`: **63 pemeriksaan, 0 gagal**; memeriksa signature/dimensi PNG, cache manifest/service worker, konsistensi tema, serta larangan palet lama di warna aktif.
- `git diff --check`: bersih.

Tidak ada Apps Script, PIN, endpoint tulis, snapshot, atau spreadsheet produksi yang dijalankan/diubah.
