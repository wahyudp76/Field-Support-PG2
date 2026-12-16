# Peningkatan performa scroll & grafik — v90

**Tanggal:** 16 Desember 2026
**Cakupan:** UI web statis saja. Tidak ada perubahan Apps Script, endpoint tulis, spreadsheet, PIN, atau data.

## Gejala dan pendekatan

Setelah lapisan visual light-aurora diterapkan, elemen dekoratif terus bergerak dan permukaan kaca memproses blur backdrop saat konten di-scroll. Grafik juga dibuat serentak, termasuk grafik yang masih jauh di bawah viewport. Perubahan ini mengurangi pekerjaan paint/compositing dan menunda kerja grafik sampai dibutuhkan, sambil mempertahankan palet aurora dan seluruh semantik data.

## Perubahan

- Aurora tetap memakai radial gradient biru/cyan/violet, tetapi tidak lagi memakai blob besar ber-filter blur yang bergerak tanpa henti.
- `backdrop-filter` dihapus dari header, sidebar, panel, navigasi bawah, sheet, modal, dan legenda peta. Latar diganti dengan warna/gradient hampir opak agar tampilan tetap bersih tanpa backdrop blur saat scroll.
- Bayangan global diringankan; animasi pulsa status, wobble peringatan, pulse marker peta, dan animasi perpindahan seluruh `.view` dihapus. Animasi spinner loader otomatis berhenti setelah loader disembunyikan.
- Grafik Overview, trend, timeline, dan tab menunggu `IntersectionObserver` hingga kanvas mendekati viewport (margin awal 320 px); chart pada tab tersembunyi baru dirender setelah tab aktif. Browser tanpa `IntersectionObserver` tetap memakai fallback `requestAnimationFrame`.
- Animasi chart dibuat singkat pada perangkat yang memadai dan otomatis dimatikan bila `prefers-reduced-motion`, `Save-Data`, memori perangkat ≤4 GB, atau concurrency CPU ≤4 terdeteksi. Rasio raster canvas dibatasi maksimal **1,5×** untuk menghindari canvas retina terlalu besar.
- Perbaikan chart: tipe `line` sekarang diberikan langsung saat konstruksi Chart.js, bukan membuat chart `doughnut` lalu mengganti tipe dan memanggil `update()` kedua kali.
- Cache aplikasi/PWA dinaikkan ke **`?v=90` / `fs-pg2-v90`** agar stylesheet, script, manifest, dan aset mengambil konfigurasi terbaru.

## Validasi

- `tests/performance.test.js`: **14 pemeriksaan, 0 gagal**.
- `npm test`: **13/13 suite, 647 pemeriksaan, 0 gagal** (termasuk UI smoke).
- `npm run test:ui`: **36/36 desktop 1440 px** dan **36/36 mobile 375 px**, tanpa error/warning.
- `node --check`, parsing manifest JSON, dan `git diff --check`: bersih.

Tes UI berbasis jsdom memvalidasi fungsi/layout, bukan mengukur FPS atau waktu frame perangkat. Peningkatan diarahkan pada sumber kerja render yang ditemukan di CSS/Chart.js; uji rasa akhir di ponsel target tetap menjadi tolok ukur praktis.
