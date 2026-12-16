# Redesain UI Field Support PG 2 — v88

**Tanggal:** 13-12-2026
**Permintaan pemilik:** tampilan web yang ada terlalu jadul; ganti tab yang terlalu banyak dengan satu navigation bar, serta buat tampilan lebih modern, elegan, futuristik — termasuk ikonnya.
**Keputusan desain yang dipilih pemilik:** sidebar desktop + bottom navigation HP, tema **light aurora glass**, **SVG garis inline** yang konsisten, lalu commit/PR/merge langsung.

## 1. Ringkasan perubahan

| Area | Sebelum | Sesudah |
|---|---|---|
| Navigasi desktop | 10 tab horizontal di atas panel | Satu sidebar kaca tetap, dikelompokkan menjadi **Ringkasan / Sumber & Aset / Analitik** |
| Navigasi mobile | Strip tab yang digeser horizontal | Bottom bar 5 target: Overview, Detail, Sumber Air, Peta, **Lainnya** |
| Akses 10 halaman | Semua tab selalu terlihat | Sidebar menampilkan 10 halaman; sheet **Lainnya** pada HP juga memuat 10 halaman |
| Ikon | Emoji campuran pada tab, header, tombol, KPI, dan peta | Sprite SVG inline dengan gaya garis seragam; tanpa CDN, icon font, atau emoji pada nav/tombol |
| Visual | Header gelap, kartu abu-abu, sudut 12 px | Latar aurora terang, panel glass blur, gradasi biru–cyan–ungu, radius 18–24 px, bayangan lembut |
| Header | Gradasi gelap penuh | Header kaca terang, brand mark aurora, status sinkron berbentuk pill, tombol aksi ber-ikon SVG |
| Tombol aksi | Emoji / glyph | Ikon SVG inline; label tetap dipertahankan pada desktop, ringkas pada mobile |
| KPI / pencarian / peta | Emoji dekoratif | Alias emoji lama dipetakan ke ikon SVG saat render, sehingga data konfigurasi & semantik KPI tidak berubah |

## 2. Yang sengaja dipertahankan

- 10 ID view tetap: `overview`, `detail`, `sumber`, `sumur`, `mesin`, `irrigator`, `pipa`, `pendukung`, `peta`, `riwayat`.
- `switchTab()` tetap memakai hash URL, `history.replaceState()`, render malas `ensureView()`, dan `invalidateSize()` untuk peta.
- Semua handler lama tetap ada: Ringkasan, Cari, Export CSV, Sync, Issues, Report, Global Search, Peta, Riwayat, dan `FSEdit.*`.
- Shortcut PWA `manifest.webmanifest` tetap menunjuk ke halaman yang valid.
- Kebijakan sinkron **manual** tidak berubah: `APP_CONFIG.autoRefreshMs = 0`; `?auto=<menit>` tetap ops-in.
- Kanal baca publik tetap `tqx=out:csv`; parser, cache offline 7 hari, KPI, filter, dan agregasi tidak diubah.
- Tidak ada perubahan `apps-script/Code.gs`, `writeApi.url`, PIN, Script Properties, deployment Apps Script, atau sel spreadsheet produksi.
- Badge jumlah data tetap diperbarui lewat helper `setBadge()`; tidak ada ID badge yang diduplikasi antar permukaan navigasi.

## 3. Detail implementasi

- `index.html`: menambahkan sprite `<symbol>` SVG inline, latar aurora, header baru, `<nav class="sidebar">`, `<nav class="bottom-nav">`, scrim, dan bottom sheet **Lainnya**. Mengganti emoji pada seluruh tombol statis/memori modal dengan `<svg><use href="#i-…"></use></svg>`.
- `assets/css/style.css`: sistem warna light-aurora, komponen glass dengan `backdrop-filter`, animasi latar yang halus, sidebar fixed desktop, bottom nav mobile <=900 px, target sentuh >=44 px, serta dukungan `prefers-reduced-motion`. Aturan strip tab lama dihapus.
- `assets/js/app.js`: helper `svgIcon()`, `ico()`, `uiIcon()` dan `setBadge()`; `switchTab()` menyelaraskan status aktif/`aria-current` pada sidebar, bottom bar, dan sheet; `setMoreNav()` mengelola `aria-expanded`, `aria-hidden`, scrim, Escape, hashchange, dan resize. Tombol yang dirender dinamis memakai ikon SVG inline.
- `sw.js`: `fs-pg2-v87` → **`fs-pg2-v88`**; seluruh referensi aset di `index.html` menjadi **`?v=88`** agar PWA tidak memakai CSS/JS lama.
- `tests/nav-redesign.test.js`: suite baru 38 pemeriksaan untuk struktur navigasi, 10 view, shortcut manifest, resolusi sprite, larangan emoji/CDN, state sheet, responsivitas, dan versi aset.
- `tests/static.test.js`, `tests/audit-regression.test.js`, `tests/ui-smoke.test.js`, `tests/run-all.js`: selector `.tab` lama diperbarui ke `.nav-item`; smoke test kini menguji tombol **Lainnya**, scrim, dan status aktif di semua permukaan navigasi.

## 4. Validasi sebelum merge

| Pemeriksaan | Hasil |
|---|---|
| `npm test` | **10 suite / 483 pemeriksaan / 0 gagal** |
| `NODE_PATH=/tmp/jsdom-audit/node_modules npm run test:ui` | **36 cek × desktop 1440 px & mobile 375 px / 0 error / 0 warning / 11 fetch / 0 POST** |
| `node --check` seluruh JS | Lulus, termasuk `tests/nav-redesign.test.js` |
| `git diff --check` | Bersih |
| Akses data produksi | Tidak ada tool tulis, tidak ada deploy Apps Script, tidak ada perubahan data |

## 5. Catatan penggunaan

- Desktop: gunakan sidebar kiri; kelompok dan badge membantu melihat jumlah baris tiap sheet.
- HP/tablet <=900 px: gunakan 4 halaman utama pada bottom bar; tekan **Lainnya** untuk membuka semua 10 halaman. Sheet dapat ditutup lewat tombol silang, area gelap, Escape, atau memilih halaman.
- Tema terang aurora dirancang untuk tetap terbaca di luar ruangan; bila sistem meminta **kurangi gerakan**, animasi aurora dan transisi dimatikan.
- Ikon baru seluruhnya berasal dari sprite inline di `index.html`, jadi tetap konsisten walau perangkat offline dan tidak ada permintaan ke CDN tambahan.
