/* =====================================================================
 *  APP — Dashboard Field Support Irigasi PG 2   (v2)
 *  - Filter multi-pilih (checklist) per kolom
 *  - Ukuran halaman tabel dapat dipilih
 *  - Render malas (lazy) per tab + debounce + cache pencarian
 * ===================================================================== */
(function () {
  'use strict';
  const { toNumber } = DataLayer;

  /* ---------- Tahap 3b: auto-sync ringan OPS-IN ----------
   * Bawaan TETAP autoRefreshMs = 0 (sinkron manual). Auto-sync hanya hidup bila
   * pengguna sengaja menambahkan ?auto=<menit> (5–60) pada URL, mis. /?auto=10.
   * Tidak disimpan di localStorage → tidak mengubah tab/perangkat/pengguna lain.
   * Aturan murni ada di config.autoSyncFromQuery / autoSyncGate (diuji offline). */
  const OPTIN_AUTO_MS = APP_CONFIG.autoSyncFromQuery ? APP_CONFIG.autoSyncFromQuery(location.search) : 0;
  if (OPTIN_AUTO_MS) APP_CONFIG.autoRefreshMs = OPTIN_AUTO_MS;
  /* Tahap 3c (prasyarat): ?diag=1 hanya mencatat ukuran unduhan ke konsol.
   * Tidak ada perubahan URL baca, parsing, KPI, cache, atau izin spreadsheet. */
  const DIAG_ON = APP_CONFIG.diagFromQuery ? APP_CONFIG.diagFromQuery(location.search) : false;
  const PAGE_SIZES = [25, 50, 100, 250, 'Semua'];
  const NUM_PAGE_SIZES = PAGE_SIZES.filter(x => typeof x === 'number');
  // localStorage bisa berisi nilai lama/rusak (mis. 999). Tanpa sanitasi, <select>
  // jatuh ke 25 sementara state tetap 999 → UI dan jumlah baris tidak cocok.
  const pageSizeFromStorage = () => APP_CONFIG.pageSizeFromStorage
    ? APP_CONFIG.pageSizeFromStorage(localStorage.getItem('fs_pagesize'), NUM_PAGE_SIZES)
    : (Number(localStorage.getItem('fs_pagesize')) || 25);
  // Analitik memakai warna yang sama dengan identitas light-aurora (biru, cyan, teal, violet).
  const CHART_COLOR = Object.freeze({
    blue: '#4f7cff', cyan: '#1fc7bd', violet: '#a56bff', water: '#267dca', teal: '#0e938b',
    green: '#16845d', amber: '#bd7b18', gold: '#d99b32', coral: '#cf4f63', orange: '#df7944',
    purple: '#7c3aed', sky: '#58a5d4', rose: '#c9679c', slate: '#7f8da8', pale: '#d7e2f2'
  });
  const PALETTE = [
    CHART_COLOR.blue, CHART_COLOR.cyan, CHART_COLOR.violet, CHART_COLOR.water,
    CHART_COLOR.teal, CHART_COLOR.gold, CHART_COLOR.coral, '#6b76dc',
    '#4aa982', '#ba6ac6', '#4e9bd0', '#a780da', '#dc765e', CHART_COLOR.slate
  ];
  // Kompatibilitas untuk warna lama dari konfigurasi/data status; semua dipetakan ke tone aurora.
  const LEGACY_COLOR_MAP = {
    '#22c55e': CHART_COLOR.green, '#4ade80': CHART_COLOR.green, '#16a34a': CHART_COLOR.green,
    '#f59e0b': CHART_COLOR.amber, '#fbbf24': CHART_COLOR.gold, '#f97316': CHART_COLOR.orange,
    '#ef4444': CHART_COLOR.coral, '#f87171': '#e1798a', '#dc2626': '#b9435b',
    '#38bdf8': CHART_COLOR.water, '#0ea5e9': CHART_COLOR.water,
    '#a78bfa': CHART_COLOR.violet, '#8b5cf6': CHART_COLOR.purple,
    '#14b8a6': CHART_COLOR.teal, '#6366f1': '#6b76dc', '#ec4899': CHART_COLOR.rose,
    '#84cc16': '#43a987', '#111827': '#101a2f', '#374151': '#465675', '#4b5563': '#465675', '#2563eb': CHART_COLOR.blue,
    '#64748b': CHART_COLOR.slate, '#475569': '#465675', '#94a3b8': CHART_COLOR.slate,
    '#6b94c2': CHART_COLOR.water, '#5f9f78': CHART_COLOR.green, '#4c8a66': CHART_COLOR.green,
    '#b8893a': CHART_COLOR.amber, '#d4b06a': CHART_COLOR.gold, '#b25454': CHART_COLOR.coral,
    '#7a6a99': CHART_COLOR.purple, '#5b9aa0': CHART_COLOR.teal, '#5b8bb8': CHART_COLOR.water,
    '#6b7fb8': '#6b76dc', '#8aa65a': '#43a987', '#c4844f': CHART_COLOR.orange,
    '#c98585': '#e1798a', '#c27a9c': CHART_COLOR.rose, '#8fb0d0': CHART_COLOR.sky,
    '#9cc3a8': '#4aa982', '#a797c2': CHART_COLOR.violet, '#4f6f8f': CHART_COLOR.blue,
    '#9b3b3b': '#b9435b', '#4b7a5e': CHART_COLOR.green, '#8aa58f': '#4aa982',
    '#b08a4a': CHART_COLOR.amber, '#a85d4a': CHART_COLOR.coral, '#8e7cc3': CHART_COLOR.violet,
    '#d4a24a': CHART_COLOR.gold, '#4f7fb5': CHART_COLOR.water, '#9aa3af': CHART_COLOR.slate,
    '#7a8aa6': CHART_COLOR.slate, '#8b8fa3': CHART_COLOR.slate, '#c98b5a': CHART_COLOR.orange,
    '#9a8fbf': CHART_COLOR.violet, '#e5e7eb': CHART_COLOR.pale, '#cbd5e1': '#c1cee1'
  };
  const mapLegacyColor = color => (typeof color === 'string' && LEGACY_COLOR_MAP[color.toLowerCase()]) || color;
  // Kurangi waktu gambar dan ukuran canvas pada perangkat terbatas/layar retina.
  const CHART_ANIMATION = (() => {
    const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const constrained = !!(connection && connection.saveData) ||
      !!(navigator.deviceMemory && navigator.deviceMemory <= 4) ||
      !!(navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    return reducedMotion || constrained ? false : { duration: 180, easing: 'easeOutQuad' };
  })();
  const CHART_PIXEL_RATIO = Math.min(window.devicePixelRatio || 1, 1.5);
  if (window.Chart) Chart.register({ id: 'auroraColors', beforeUpdate(chart) {
    chart.data.datasets.forEach(dataset => ['backgroundColor', 'hoverBackgroundColor', 'borderColor', 'hoverBorderColor', 'pointBackgroundColor', 'pointBorderColor'].forEach(key => {
      const value = dataset[key];
      if (Array.isArray(value)) dataset[key] = value.map(mapLegacyColor);
      else if (typeof value === 'string') dataset[key] = mapLegacyColor(value);
    }));
  } });

  /* ---------- helper ---------- */
  const $ = id => document.getElementById(id);
  const pendingChartWork = new WeakMap();
  let chartObserver = null;
  function scheduleChartWork(target, render) {
    const canvas = typeof target === 'string' ? $(target) : target;
    if (!canvas || !canvas.isConnected) return;
    const run = () => {
      if (!canvas.isConnected) return;
      const view = canvas.closest('.view');
      if (view && !view.classList.contains('active')) { scheduleChartWork(canvas, render); return; }
      render();
    };
    if (!window.IntersectionObserver) { requestAnimationFrame(run); return; }
    if (!chartObserver) chartObserver = new window.IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        chartObserver.unobserve(entry.target);
        const job = pendingChartWork.get(entry.target);
        pendingChartWork.delete(entry.target);
        if (job) requestAnimationFrame(job);
      });
    }, { rootMargin: '320px 0px' });
    pendingChartWork.set(canvas, run);
    chartObserver.observe(canvas);
  }
  function cancelScheduledCharts(root) {
    if (!root || !root.querySelectorAll) return;
    const nodes = root.matches && root.matches('canvas') ? [root, ...root.querySelectorAll('canvas')] : [...root.querySelectorAll('canvas')];
    nodes.forEach(canvas => { if (chartObserver) chartObserver.unobserve(canvas); pendingChartWork.delete(canvas); });
  }
  /* Ikon garis SVG inline: dipakai nav, tombol, kartu KPI, pencarian & peta.
     Alias emoji→nama membuat data konfigurasi lama tetap bisa dipakai tanpa
     mengubah semantik KPI, sementara semua ikon yang tampil seragam. */
  const ICON_ALIAS = {
    '🚜':'unit','✅':'check','🛠':'tool','📍':'pin','⚙':'gear','💦':'droplets','📝':'note',
    '🌊':'water','🏞':'water','🕳':'well','🔄':'sync','📐':'chart','📏':'chart','📈':'chart',
    '🛢':'well','🧱':'layers','🟠':'circle','⏰':'clock','🏭':'unit','⏸':'clock',
    '🔴':'circle','📊':'grid','🔩':'pipe','🕘':'history','🗺':'map','🚛':'truck','🚚':'truck',
    '🧲':'pipe','🧵':'pipe','♻':'sync','📦':'box','🟢':'circle','🟡':'circle','🧩':'box',
    '🏢':'unit','🏷':'note','➕':'plus','➡':'arrow-right','🔧':'tool',
    '🔁':'swap','✏':'edit','⚠':'warning','ℹ':'info',
    '🛰':'satellite','📄':'report','🔵':'circle','🟦':'well','🎯':'target','📲':'install',
    '📋':'report','🔍':'search','⬇':'download','⟳':'sync','✕':'close','✖':'close',
    '📤':'share','💬':'share','ⓘ':'info','✔':'check','⤢':'expand'
  };
  const svgIcon = (name, cls = '') => {
    const safe = String(name || 'sparkle').toLowerCase().replace(/[^a-z0-9-]/g, '');
    return `<svg class="ico ${cls}" aria-hidden="true" focusable="false"><use href="#i-${safe || 'sparkle'}"></use></svg>`;
  };
  const ico = svgIcon;
  const uiIcon = (value, cls = '') => {
    const raw = String(value ?? '').replace(/\uFE0F/g, '');
    if (raw.startsWith('@')) return svgIcon(raw.slice(1), cls);
    const found = Array.from(raw).find(ch => ICON_ALIAS[ch]);
    return svgIcon(ICON_ALIAS[found] || 'sparkle', cls);
  };
  const setBadge = (k, text, title) => document.querySelectorAll('[data-badge]').forEach(el => {
    if (el.dataset.badge !== k) return;
    el.textContent = text;
    if (title != null) el.title = title;
  });
  function setMoreNav(open) {
    const sheet = $('moreSheet'), btn = $('moreBtn'), scrim = $('moreScrim');
    document.body.classList.toggle('nav-more-open', !!open);
    if (sheet) sheet.setAttribute('aria-hidden', String(!open));
    if (scrim) scrim.setAttribute('aria-hidden', String(!open));
    if (btn) btn.setAttribute('aria-expanded', String(!!open));
  }
  const closeMoreNav = () => setMoreNav(false);
  window.closeMoreNav = closeMoreNav;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const cssId = s => String(s).replace(/[^a-z0-9]/gi, '_');
  const uniq = (rows, k) => [...new Set(rows.map(r => r[k]).filter(v => v !== '' && v != null))];
  const sortNat = arr => arr.sort((a, b) => String(a).localeCompare(String(b), 'id', { numeric: true }));
  const numv = (r, k) => { const n = r._num && r._num[k]; return n !== undefined ? n : toNumber(r[k]); };
  const sum = (rows, k) => { let a = 0; for (const r of rows) { const n = numv(r, k); if (!isNaN(n)) a += n; } return a; };
  // ambil nilai kolom, coba sinonim bila kolom tidak ada
  const val = (r, ...names) => { for (const n of names) if (r[n] !== undefined) return r[n]; return ''; };
  const fmt = (n, d = 0) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n || 0);
  const avgStr = (rows, k) => { const v = rows.map(r => parseFloat(String(r[k] || '').replace(',', '.'))).filter(n => isFinite(n)); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '–'; };
  // token kode lokasi: "007 F" → 007F, "001A C 006C C1 G" → 001A,001C,006C,006C1,006G
  const lokTokens = s => { const out = []; let num = null; for (const t of String(s || '').toUpperCase().replace(/[,;/]+/g, ' ').split(/\s+/)) { const m = /^(\d{3})([A-Z]\d*)?$/.exec(t); if (m) { num = m[1]; out.push(num + (m[2] || '')); } else if (/^[A-Z]\d*$/.test(t) && num) out.push(num + t); } return out; };
  /* Pompa Sumur: normalisasi LOKASI, tautkan ke Sumber Air (Kode Baru/Wilayah/Pompa/Status), hitung komponen bekas & umur maintenance */
  const SUMUR_DERIVED = ['Status Catatan', 'Kode Sumur', 'Wilayah', 'Pompa (Sumber Air)', 'Status (Sumber Air)', 'Komponen Bekas/Repair', 'Daftar Bekas/Repair', 'Hari Sejak Maintenance'];
  function enrichSumur(s) {
    if (!s || s.error || !s.headers.length) return;
    const S = RAW.sumber && !RAW.sumber.error ? RAW.sumber.rows : [];
    const byCode = new Map();
    S.forEach(r => { if (!/deep|sumur|bor/i.test(r['Jenis Sumber Air'] || '')) return; lokTokens(r['Lokasi']).forEach(c => { if (!byCode.has(c)) byCode.set(c, r); }); });
    S.forEach(r => { if (!/deep|sumur|bor/i.test(r['Jenis Sumber Air'] || '')) return; lokTokens(r['Kedekatan Lokasi']).forEach(c => { if (!byCode.has(c)) byCode.set(c, r); }); });
    const lokH = altKey(s.headers, 'LOKASI') || 'LOKASI', tglH = s.headers.find(h => /tgl|tanggal/i.test(h));
    const condCols = s.headers.filter(h => /^kondisi\s/i.test(h) && !/akhir sumur/i.test(h)).concat(s.headers.filter(h => /^baut\+mur pipa/i.test(h)));
    if (!s.headers.includes('Kode Sumur')) { const i = s.headers.indexOf(lokH) + 1; s.headers.splice(i, 0, ...SUMUR_DERIVED); }
    const today = Date.now();
    s.rows.forEach(r => {
      const lok = String(r[lokH] || '').trim().toUpperCase().replace(/\s+/g, ''); r[lokH] = lok;
      const sa = byCode.get(lok) || null;
      r['Kode Sumur'] = sa ? sa['Kode Baru'] : ''; r['Wilayah'] = sa ? String(sa['Wilayah'] || '').trim() : ''; r['Pompa (Sumber Air)'] = sa ? String(sa['Pompa'] || '').trim() : ''; r['Status (Sumber Air)'] = sa ? String(sa['Status'] || '').trim() : '';
      r['Status Catatan'] = !sa ? 'Lokasi tak dikenal' : /ada/i.test(sa['Pompa'] || '') ? 'Aktif' : 'Pompa sudah dipindah';
      r['Komponen Bekas/Repair'] = String(condCols.filter(h => /bekas|repair|rusak/i.test(r[h] || '')).length);
      const d = tglH && /^\d{4}-\d{2}-\d{2}$/.test(r[tglH] || '') ? new Date(r[tglH]) : null;
      r['Hari Sejak Maintenance'] = d ? String(Math.max(0, Math.round((today - d.getTime()) / 864e5))) : '';
      r._sumurParts = condCols.filter(h => /bekas|repair|rusak/i.test(r[h] || '')).map(h => h.replace(/^kondisi\s+/i, '').trim());
      r['Daftar Bekas/Repair'] = r._sumurParts.join(', ');
    });
    s.meta = s.meta || {}; s.meta.condCols = condCols; s.meta.lokH = lokH; s.meta.tglH = tglH;
  }
  function sumurPartStats(rows) { const m = new Map(); rows.forEach(r => (r._sumurParts || []).forEach(p => m.set(p, (m.get(p) || 0) + 1))); return [...m.entries()].sort((a, b) => b[1] - a[1]); }
  const count = (rows, k) => { const m = new Map(); for (const r of rows) { const v = r[k] || '(kosong)'; m.set(v, (m.get(v) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const isTrue = (v, re) => re.test(String(v || ''));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  function toast(msg, err) { const t = $('toast'); t.textContent = msg; t.className = 'toast show' + (err === 'warn' ? ' warn' : err ? ' err' : ''); clearTimeout(t._t); t._t = setTimeout(() => t.className = 'toast', 3500); }

  /* ---------- konfigurasi per tab ---------- */
  const CONFIG = {
    detail: {
      title: 'Detail Unit Terpasang', icon: '🚜',
      freezeUntil: 'Wil',
      // Tidak ada filter bawaan: seluruh unit aktif berada di BANANA/GUAVA (drip),
      // sehingga bawaan lama AW08–AW15 selalu menghasilkan 0 kecocokan dan memunculkan
      // chip "bawaan tidak ditemukan". Semua wilayah tampil; filter Wil tetap tersedia.
      // (Rekomendasi audit 11-12-2026; lihat docs/RENCANA-IMPROVEMENT-2026-12-12.md)
      filters: ['Wil', 'Bengkel', 'Jenis Engine', 'Sumber Air', 'Terpasang', 'Power', 'Tanggal'],
      kpis: [
        { label: 'Total Unit', icon: '🚜', c: '#bd7b18', fn: r => r.length },
        { label: 'Terpasang', icon: '✅', c: '#267dca', fn: r => r.filter(x => isTrue(val(x, 'Terpasang', 'Siram'), /terpasang/i)).length },
        { label: 'Rusak', icon: '🛠️', c: '#cf4f63', fn: r => r.filter(x => isTrue(val(x, 'Terpasang', 'Siram'), /rusak/i)).length },
        { label: 'Wilayah', icon: '📍', c: '#a56bff', fn: r => uniq(r, 'Wil').length },
        { label: 'Engine Unik', icon: '⚙️', c: '#bd7b18', fn: r => uniq(r, 'Kode Engine').length },
        { label: 'Irigator Unik', icon: '💦', c: '#c9679c', fn: r => uniq(r, 'Kode Irigator').length },
        { label: 'Ada Catatan', icon: '📝', c: '#df7944', fn: r => r.filter(x => x['Keterangan']).length },
      ],
      charts: [
        { id: 'c1', title: 'Unit per Wilayah', type: 'bar', key: 'Wil' },
        { id: 'c2', title: 'Jenis Engine', type: 'doughnut', key: 'Jenis Engine' },
        { id: 'c3', title: 'Sumber Air', type: 'doughnut', key: 'Sumber Air' },
        { id: 'c4', title: 'Pemasangan per Tanggal', type: 'line', key: 'Tanggal' },
      ],
      chips: {
        'Siram': v => /terpasang/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : 'chip-amber',
        'Terpasang': v => /terpasang/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : 'chip-amber',
        'Sumber Air': v => /deep|sumur/i.test(v) ? 'chip-blue' : 'chip-purple',
        'Jenis Engine': () => 'chip-gray',
        'Keterangan': () => 'chip-red'
      }
    },
    sumber: {
      title: 'Inventaris Sumber Air', icon: '🌊',
      freezeUntil: 'Wilayah',
      // filter bawaan: PG2 saja (PG1/PG3/PG4 tetap tersedia di dropdown PG — tanpa filter Wilayah bawaan agar PG lain tidak terlihat 0)
      defaultFilters: { PG: ['PG2'] },
      filters: ['Wilayah', 'PG', 'Jenis Sumber Air', 'Sumber Air Alami/Buatan', 'Keterangan (Aktif Irigasi/Tidak)', 'Keterangan Ukur', 'Kondisi Sumur', 'Pompa', 'Status', 'Tahun'],
      kpis: [
        { label: 'Total Sumber Air', icon: '🌊', c: '#267dca', fn: r => r.length },
        { label: 'Lebung / Reservoir', icon: '🏞️', c: '#16845d', fn: r => r.filter(x => isTrue(x['Jenis Sumber Air'], /reservoir|lebung/i)).length, sub: r => { const e = r.filter(x => /electric/i.test(x['Jenis Sumber Air'] || '') && /reservoir|lebung/i.test(x['Jenis Sumber Air'] || '')).length; return e ? e + ' electric' : ''; } },
        { label: 'Deep Well', icon: '🕳️', c: '#a56bff', fn: r => r.filter(x => isTrue(x['Jenis Sumber Air'], /deep|sumur/i)).length, sub: r => { const e = r.filter(x => /electric/i.test(x['Jenis Sumber Air'] || '') && /deep|sumur/i.test(x['Jenis Sumber Air'] || '')).length; return e ? e + ' electric' : ''; } },
        { label: 'Sumur Ada Pompa', icon: '🔄', c: '#267dca', fn: r => r.filter(x => /ada/i.test(x['Pompa'] || '')).length, sub: r => { const k = r.filter(x => /kosong/i.test(x['Pompa'] || '')).length, d = r.filter(x => /rusak/i.test(x['Pompa'] || '')).length; return (k || d) ? k + ' kosong · ' + d + ' rusak' : ''; } },
        { label: 'Aktif Irigasi', icon: '✅', c: '#bd7b18', fn: r => r.filter(x => isTrue(x['Keterangan (Aktif Irigasi/Tidak)'], /aktif/i) && !isTrue(x['Keterangan (Aktif Irigasi/Tidak)'], /tidak|non/i)).length },
        { label: 'Sudah Diukur', icon: '📐', c: '#0e938b', fn: r => r.filter(x => isTrue(x['Keterangan Ukur'], /^ukur/i)).length },
        { label: 'Vol. Real (m³)', icon: '📏', c: '#c9679c', fn: r => fmt(sum(r, 'Volume Real Ukur (Overflow Terbuka)')) },
        { label: 'Vol. Potensi (m³)', icon: '📈', c: '#6b76dc', fn: r => fmt(sum(r, 'Volume Potensi Maksimal (Overflow Terbuka)')) },
      ],
      charts: [
        { id: 'c1', title: 'Sumber Air per Wilayah', type: 'bar', key: 'Wilayah', limit: 30 },
        { id: 'c2', title: 'Jenis Sumber Air', type: 'doughnut', key: 'Jenis Sumber Air' },
        { id: 'c3', title: 'Status Pengukuran', type: 'doughnut', key: 'Keterangan Ukur', colors: { 'Ukur': '#267dca', 'Belum Ukur': '#bd7b18' } },
        { id: 'c4', title: 'Status Pompa Sumur Bor', type: 'doughnut', key: 'Status', exclude: /^lebung$/i, colors: { 'Siap Operasi': '#16845d', 'Siap Standby': '#4aa982', 'Kosong Standby': '#bd7b18', 'Kosong Operasi': '#cf4f63' } },
      ],
      chips: {
        'Keterangan (Aktif Irigasi/Tidak)': v => /tidak|non/i.test(v) ? 'chip-red' : 'chip-green',
        'Keterangan Ukur': v => /belum/i.test(v) ? 'chip-amber' : 'chip-blue',
        'Jenis Sumber Air': v => /deep|sumur/i.test(v) ? 'chip-purple' : 'chip-blue',
        'Pompa': v => /lebung/i.test(v) ? 'chip-gray' : /ada/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : 'chip-amber',
        'Status': v => /lebung/i.test(v) ? 'chip-gray' : /operasi/i.test(v) ? 'chip-green' : /standby/i.test(v) ? 'chip-amber' : 'chip-gray',
        'Kondisi Sumur': v => /baik/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : /perbaikan/i.test(v) ? 'chip-amber' : 'chip-gray'
      },
      numCols: ['Luas Badan Air', 'Volume Real Ukur (Overflow Terbuka)', 'Volume Potensi Maksimal (Overflow Terbuka)']
    },
    sumur: {
      title: 'Daftar Pompa Sumur Bor', icon: '🛢️',
      freezeUntil: 'Wilayah',
      filters: ['Status Catatan', 'Wilayah', 'Status (Sumber Air)', 'Jenis/Merk Pompa', 'Model Pondasi', 'Komponen Bekas/Repair', 'Daftar Bekas/Repair'],
      compactCols: ['LOKASI', 'Kode Sumur', 'Wilayah', 'Status Catatan', 'Status (Sumber Air)', 'Jenis/Merk Pompa', 'Model Pondasi', 'Jumlah Pipa Kolom (Batang)', 'Kedalaman pompa (m)', 'Kedalaman Sumur (m)', 'Statistic Water Level (m)', 'Komponen Bekas/Repair', 'Daftar Bekas/Repair', 'Tgl Maintenance terakhir', 'Hari Sejak Maintenance'],
      kpis: [
        { label: 'Pompa Aktif', icon: '🛢️', c: '#267dca', fn: r => r.filter(x => x['Status Catatan'] === 'Aktif').length, sub: r => { const h = r.filter(x => x['Status Catatan'] === 'Pompa sudah dipindah').length, u = r.filter(x => x['Status Catatan'] === 'Lokasi tak dikenal').length; return fmt(r.length) + ' catatan' + (h ? ' · ' + h + ' riwayat (pompa dipindah)' : '') + (u ? ' · ' + u + ' lokasi tak dikenal' : ''); } },
        { label: 'Rata-rata Pipa Kolom', icon: '🧱', c: '#16845d', fn: r => { const a = avgStr(r, 'Jumlah Pipa Kolom (Batang)'); return a === '–' ? a : a + ' btg'; }, sub: r => { const a = avgStr(r, 'Kedalaman pompa (m)'), b = avgStr(r, 'Kedalaman Sumur (m)'); return a !== '–' ? 'kedalaman pompa ' + a + ' m · sumur ' + b + ' m' : 'belum ada data'; } },
        // Catatan: sheet Pompa Sumur menyimpan riwayat pompa yang sudah dipindah. KPI kondisi hanya
        // dihitung untuk pompa AKTIF agar angkanya tidak melebihi jumlah pompa aktif (56).
        { label: 'Komponen Bekas / Repair', icon: '🟠', c: '#bd7b18', fn: r => { const a = r.filter(x => x['Status Catatan'] === 'Aktif'); const v = a.map(x => Number(x['Komponen Bekas/Repair'])).filter(n => isFinite(n)); return v.length ? fmt(Math.round(v.reduce((x, y) => x + y, 0) / v.length * 10) / 10, 1) + ' / pompa' : '–'; }, sub: r => { const a = r.filter(x => x['Status Catatan'] === 'Aktif'); const n = a.filter(x => Number(x['Komponen Bekas/Repair']) > 0).length; return n ? n + ' dari ' + a.length + ' pompa aktif memakai komponen bekas/repair' : 'semua komponen baru'; } },
        { label: 'Maintenance > 180 hari', icon: '⏰', c: '#cf4f63', fn: r => r.filter(x => x['Status Catatan'] === 'Aktif' && Number(x['Hari Sejak Maintenance']) > 180).length, sub: r => { const a = r.filter(x => x['Status Catatan'] === 'Aktif'); const t = a.filter(x => x['Hari Sejak Maintenance'] !== '').map(x => Number(x['Hari Sejak Maintenance'])); const n = a.length - t.length; return 'dari ' + a.length + ' pompa aktif' + (t.length ? ' · rata-rata ' + Math.round(t.reduce((x, y) => x + y, 0) / t.length) + ' hari' : '') + (n ? ' · ' + n + ' tanpa tanggal' : ''); } },
      ],
      charts: [],
      chips: {
        'Kondisi Akhir Sumur': v => /baik/i.test(v) ? 'chip-green' : 'chip-red',
        'Pompa (Sumber Air)': v => /ada/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : 'chip-amber',
        'Status (Sumber Air)': v => /siap operasi/i.test(v) ? 'chip-green' : /siap/i.test(v) ? 'chip-blue' : /kosong/i.test(v) ? 'chip-amber' : 'chip-gray',
        'Status Catatan': v => v === 'Aktif' ? 'chip-green' : v === 'Pompa sudah dipindah' ? 'chip-gray' : 'chip-amber',
        'Komponen Bekas/Repair': v => Number(v) > 0 ? 'chip-amber' : 'chip-green',
        'Daftar Bekas/Repair': () => 'chip-gray',
        'Hari Sejak Maintenance': v => Number(v) > 180 ? 'chip-red' : Number(v) > 90 ? 'chip-amber' : 'chip-green'
      }
    },
    mesin: {
      title: 'Inventaris Mesin / Engine', icon: '⚙️',
      freezeUntil: 'Asal Mesin',   // kolom paling kiri s.d. kolom ini dibekukan saat scroll horizontal
      filters: ['Asal Mesin', 'Komoditi', 'Jenis', 'Spec', 'Pompa', 'Power', 'KONDISI', 'Status', 'Kondisi Komponen'],
      kpis: [
        { label: 'Total Mesin', icon: '⚙️', c: '#bd7b18', fn: r => r.length },
        { label: 'Asal Mesin', icon: '🏭', c: '#267dca', fn: r => uniq(r, 'Asal Mesin').length },
        { label: 'Terpasang', icon: '✅', c: '#16845d', fn: r => r.filter(x => isTrue(x['Status'], /terpasang/i)).length },
        { label: 'Standby', icon: '⏸️', c: '#a56bff', fn: r => r.filter(x => isTrue(x['Status'], /standby/i)).length },
        { label: 'Rusak', icon: '🛠️', c: '#cf4f63', fn: r => r.filter(x => isTrue(x['Status'], /rusak/i)).length },
        { label: 'Komponen B/C', icon: '🟠', c: '#bd7b18', fn: r => r.filter(x => x['Kondisi Komponen'] && x['Kondisi Komponen'] !== 'A').length },
        { label: 'Kritis (Inspeksi)', icon: '🔴', c: '#cf4f63', fn: r => r.filter(x => /kritis/i.test(x['KONDISI'] || '')).length, sub: r => { const n = r.filter(x => /perhatian/i.test(x['KONDISI'] || '')).length; return n ? n + ' perlu perhatian' : ''; } },
        { label: 'Ada Catatan', icon: '📝', c: '#df7944', fn: r => r.filter(x => x['Keterangan']).length },
      ],
      charts: [
        { id: 'c1', title: 'Mesin per Komoditi', type: 'bar', key: 'Komoditi' },
        { id: 'c2', title: 'Asal Mesin', type: 'doughnut', key: 'Asal Mesin' },
        { id: 'c3', title: 'Kondisi Keseluruhan', type: 'doughnut', key: 'Kondisi Komponen', colors: { A: '#16845d', B: '#bd7b18', C: '#cf4f63' } },
        { id: 'c4', title: 'Komponen Paling Sering Bermasalah', type: 'hbar', custom: 'components' },
      ],
      chips: {
        'Kondisi Komponen': v => v === 'A' ? 'chip-green' : v === 'B' ? 'chip-amber' : 'chip-red',
        'KONDISI': v => /baik/i.test(v) ? 'chip-green' : /perhatian/i.test(v) ? 'chip-amber' : 'chip-red', // kolom KONDISI hasil inspeksi (Baik / Perlu Perhatian / Kritis) — menggantikan kolom Category
        'Status': v => /terpasang|siap|aktif/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : /standby/i.test(v) ? 'chip-amber' : 'chip-gray',
        'Pompa': v => /sumur/i.test(v) ? 'chip-blue' : 'chip-purple',
        'Jenis': () => 'chip-gray',
        'Keterangan': () => 'chip-red',
        'Komponen Bermasalah': () => 'chip-red'
      }
    },
    pipa: { title: 'Inventaris Pipa', icon: '🔩', custom: 'pipa', filters: [], kpis: [], charts: [] },
    pendukung: { title: 'Unit Pendukung', icon: '🚜', custom: 'pendukung', filters: [], kpis: [], charts: [] },
    riwayat:   { title: 'Riwayat Unit', icon: '🕘', custom: 'riwayat', filters: [], kpis: [], charts: [] },
    peta:      { title: 'Peta Titik Irigasi', icon: '🗺️', custom: 'peta', filters: [], kpis: [], charts: [] },
    irrigator: {
      title: 'Inventaris Irrigator', icon: '💦',
      freezeUntil: 'WILAYAH',
      filters: ['WILAYAH', 'Unit', 'KONDISI', 'Status', 'Nozzle', 'Kondisi Komponen'],
      kpis: [
        { label: 'Total Irrigator', icon: '💦', c: '#267dca', fn: r => r.length },
        { label: 'Terpasang', icon: '✅', c: '#16845d', fn: r => r.filter(x => isTrue(x['Status'], /terpasang/i)).length },
        { label: 'Rusak', icon: '🛠️', c: '#cf4f63', fn: r => r.filter(x => isTrue(x['Status'], /rusak/i)).length },
        { label: 'Wilayah', icon: '📍', c: '#a56bff', fn: r => uniq(r, 'WILAYAH').length },
        { label: 'Kondisi A — Baik', icon: '🟢', c: '#16845d', fn: r => r.filter(x => x['Kondisi Komponen'] === 'A').length },
        { label: 'Ada Komponen B/C', icon: '🟠', c: '#bd7b18', fn: r => r.filter(x => x['Kondisi Komponen'] !== 'A').length },
        { label: 'Kritis (Inspeksi)', icon: '🔴', c: '#cf4f63', fn: r => r.filter(x => /kritis/i.test(x['KONDISI'] || '')).length, sub: r => { const n = r.filter(x => /perhatian/i.test(x['KONDISI'] || '')).length; return n ? n + ' perlu perhatian' : ''; } },
      ],
      charts: [
        { id: 'c1', title: 'Irrigator per Wilayah', type: 'bar', key: 'WILAYAH' },
        { id: 'c2', title: 'Tipe Unit', type: 'doughnut', key: 'Unit' },
        { id: 'c3', title: 'Status', type: 'doughnut', key: 'Status', colors: { Terpasang: '#16845d', Rusak: '#cf4f63' } },
        { id: 'c4', title: 'Komponen Paling Sering Bermasalah', type: 'hbar', custom: 'components' },
      ],
      chips: {
        'Status': v => /terpasang/i.test(v) ? 'chip-green' : /rusak/i.test(v) ? 'chip-red' : 'chip-gray',
        'Kondisi Komponen': v => v === 'A' ? 'chip-green' : v === 'B' ? 'chip-amber' : 'chip-red',
        'KONDISI': v => /baik/i.test(v) ? 'chip-green' : /perhatian/i.test(v) ? 'chip-amber' : 'chip-red', // kolom KONDISI hasil inspeksi (Baik / Perlu Perhatian / Kritis) — menggantikan kolom Category
        'Komponen Bermasalah': () => 'chip-red'
      }
    }
  };

  /* ---------- state ---------- */
  const RAW = {}, state = {}, charts = {}, dirty = {}, built = {};
  let currentTab = 'overview', timer = null, loading = false;
  const newState = (k) => {
    const st = { filters: {}, search: '', sort: null, dir: 1, page: 1, size: pageSizeFromStorage() };
    const df = k && CONFIG[k] && CONFIG[k].defaultFilters;
    if (df && RAW[k] && !RAW[k].error) Object.entries(df).forEach(([f, vals]) => {
      if (!RAW[k].headers.includes(f)) return;
      const have = new Set(RAW[k].rows.map(r => r[f])); const set = new Set(vals.filter(v => have.has(v)));
      if (set.size) st.filters[f] = set;
      // tidak ada satu pun nilai bawaan di data → jangan diam-diam menampilkan semua baris
      else (st.skipped || (st.skipped = [])).push(f + ' = ' + (vals.length > 3 ? vals[0] + '–' + vals[vals.length - 1] : vals.join('/')));
    });
    return st;
  };

  /* ---------- theme ---------- */
  function applyTheme(t) { document.body.setAttribute('data-theme', t); const b = $('themeBtn'); if (b) b.innerHTML = (t === 'light' ? '☀️' : '🌙') + ' <span class="t">Tema</span>'; localStorage.setItem('fs_theme', t); }
  window.toggleTheme = () => { applyTheme(document.body.getAttribute('data-theme') === 'light' ? 'dark' : 'light'); rerenderAll(); };
  applyTheme('light'); // tema light-aurora tunggal (tanpa mode gelap)

  /* ---------- load ---------- */
  const CACHE_KEY = 'fs_pg2_data_v1';
  function saveCache(d) {
    try { const slim = {}; Object.keys(d.sheets).forEach(k => { const s = d.sheets[k]; if (!s.error) slim[k] = { key: k, name: s.name, headers: s.headers, issues: s.issues, meta: s.meta, rows: s.rows.map(r => { const o = {}; for (const h in r) if (h !== '_s') o[h] = r[h]; return o; }) }; });
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), sheets: slim })); } catch (e) { /* kuota penuh → abaikan */ }
  }
  function loadCache() {
    try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (!c || !c.sheets || Date.now() - c.at > 7 * 864e5) return null; return c; } catch (e) { return null; }
  }
  // Sinkron otomatis NONAKTIF secara bawaan (autoRefreshMs = 0): data dimuat saat halaman
  // dibuka/reload dan saat tombol Sync ditekan. Bila diaktifkan ops-in lewat ?auto=...,
  // timer dijeda saat tab tersembunyi (hemat kuota/baterai) atau form tulis-balik terbuka.
  const editOpen = () => { const m = document.getElementById('editModal'); return !!(m && m.classList.contains('show')); };
  function scheduleAuto(ms) {
    clearTimeout(timer); timer = null;
    if (!APP_CONFIG.autoRefreshMs || document.hidden) return;
    timer = setTimeout(() => {
      // Fallback bila config.js tersaji dari cache lama (offline) sementara app.js sudah baru.
      const gate = APP_CONFIG.autoSyncGate
        ? APP_CONFIG.autoSyncGate(document.hidden, editOpen())
        : (document.hidden ? 'hidden' : editOpen() ? 'form' : '');
      if (gate === 'hidden') { timer = null; return; }
      if (gate === 'form') { $('syncInfo').textContent = 'Sinkron otomatis ditunda (form terbuka)'; scheduleAuto(30000); return; }
      loadData(false);
    }, ms);
  }
  // Penanda umur data: tanpa auto-sync, ingatkan pengguna bila data sudah lama (>30 mnt) agar menekan Sync
  let lastSyncAt = 0;
  function tickAge() {
    if (!lastSyncAt || loading) return;
    const m = Math.round((Date.now() - lastSyncAt) / 60000), el = $('syncInfo'), dot = $('syncDot');
    if (!el || /gagal|offline|cache/i.test(el.textContent)) return;
    const t = new Date(lastSyncAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    el.textContent = 'Update ' + t + (m >= 1 ? ' · ' + (m < 60 ? m + ' mnt lalu' : Math.floor(m / 60) + ' jam lalu') : '');
    if (!APP_CONFIG.autoRefreshMs) { dot.className = m >= 30 ? 'dot stale' : 'dot'; el.title = m >= 30 ? 'Data sudah ' + m + ' menit — klik ⟳ Sync untuk memuat ulang dari spreadsheet' : 'Sinkron manual (tombol ⟳ Sync) atau saat halaman dibuka'; }
    else { dot.className = 'dot'; el.title = 'Sinkron otomatis aktif setiap ' + Math.round(APP_CONFIG.autoRefreshMs / 60000) + ' menit saat tab terlihat (ops-in ?auto=…)'; }
  }
  setInterval(tickAge, 60000);
  window.loadData = async function (manual) {
    if (!manual && APP_CONFIG.autoRefreshMs && (document.hidden || editOpen())) { scheduleAuto(30000); return; }
    if (loading) return; loading = true;
    // Simpan dulu penanda cache SEBELUM di-reset: sebelumnya trendSnapshotUrl()
    // membaca window.__fromCache yang sudah false, sehingga src= selalu 'sync'.
    const fromCache = window.__fromCache;
    const btn = $('refreshBtn'); btn.disabled = true; $('syncInfo').textContent = fromCache ? $('syncInfo').textContent : 'Sinkron…'; $('syncDot').className = 'dot'; window.__fromCache = false;
    try {
      const snap = snapshotTrend(!!manual, fromCache);
      const d = await DataLayer.fetchAll();
      if (DIAG_ON && DataLayer.diagReport) {
        const rep = DataLayer.diagReport();
        console.info('[diag] Payload gviz: ' + rep.total + ' byte / ' + rep.sheets + ' unduhan (?diag=1)');
        if (console.table) console.table(rep.rows);
      }
      onData(d);
      snap.then(j => { if (j && j.ok && (j.changed || !(RAW.trend && RAW.trend.rows.length))) return DataLayer.fetchSheet('trend').then(t => { if (t && !t.error) { RAW.trend = t; renderTrendAll(); } }); }).catch(() => {});
      if (!onData.failed) { saveCache(d); lastSyncAt = Date.now(); }
      if (manual && !onData.failed) toast('Data berhasil disinkronkan ✔');
      if (!onData.failed) {
        const b = $('refreshBtn');
        if (b) b.title = (APP_CONFIG.autoRefreshMs
          ? 'Sinkron otomatis aktif setiap ' + Math.round(APP_CONFIG.autoRefreshMs / 60000) + ' menit saat tab terlihat (ops-in ?auto=…). '
          : 'Sinkron manual — tidak ada sinkron otomatis. ') + 'Terakhir: ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      }
    } catch (e) {
      $('syncDot').className = 'dot err'; $('syncInfo').textContent = 'Gagal sinkron';
      toast('Gagal memuat data: ' + e.message, true);
    } finally {
      loading = false; btn.disabled = false; $('loader').classList.add('hide');
      if (APP_CONFIG.autoRefreshMs) scheduleAuto(APP_CONFIG.autoRefreshMs);
    }
  };

  function onData(d) {
    const errs = [], kept = [], staleSheets = new Set();
    // sheet pendamping tanpa tab sendiri (tb_aktwilayah) — diproses lebih dulu agar tersedia saat tab Unit Pendukung dibangun
    ['aktwil', 'bergerak', 'trend', 'log', 'logpompa'].forEach(k => {
      const s = d.sheets[k]; if (!s) return;
      if (s.error && APP_CONFIG.sheets[k].optional) { if (!(RAW[k] && RAW[k].rows.length)) RAW[k] = { key: k, name: s.name, headers: [], rows: [], missing: true }; return; } // sheet log belum dibuat → kosong tanpa peringatan
      if (s.error) { if (!(RAW[k] && RAW[k].rows.length)) { RAW[k] = s; errs.push(s.name + ' (' + k + '): ' + s.error); } else RAW[k].stale = true; return; }
      s.stale = !!s.stale;
      if (s.stale) staleSheets.add(s.name);
      RAW[k] = s;
    });
    Object.keys(CONFIG).forEach(k => {
      let s = d.sheets[k] || { headers: [], rows: [] };
      if (s.error && RAW[k] && RAW[k].rows.length) {
        // gagal ambil sheet ini → pertahankan data lama (jangan kosongkan dashboard)
        kept.push(RAW[k].name); RAW[k].stale = true; dirty[k] = true; return;
      }
      s.stale = !!s.stale;
      if (s.stale) staleSheets.add(s.name);
      // pre-compute string pencarian per baris (performa)
      s.rows.forEach(r => { r._s = s.headers.map(h => r[h]).join(' \u0001 ').toLowerCase(); });
      if (k === 'sumur') enrichSumur(s);
      // pre-compute ulang string pencarian bila kolom turunan ditambahkan
      if (k === 'sumur') s.rows.forEach(r => { r._s = s.headers.map(h => r[h]).join(' \u0001 ').toLowerCase(); });
      RAW[k] = s;
      if (s.error) errs.push(s.name + ': ' + s.error);
      if (!state[k]) state[k] = newState(k);
      setBadge(k, fmt(k === 'sumur' ? s.rows.filter(r => r['Status Catatan'] === 'Aktif').length : s.rows.length));
      if (k === 'sumur') setBadge(k, fmt(s.rows.filter(r => r['Status Catatan'] === 'Aktif').length), fmt(s.rows.length) + ' catatan di sheet Pompa Sumur · angka = pompa aktif (Ada Pompa di Sumber Air)');
      built[k] = false; // dibangun ulang saat tab dibuka (lazy)
      dirty[k] = true;
    });
    relationalChecks();
    updateIssues();
    try { setBadge('riwayat', fmt(histModel(true).ev.length)); setBadge('peta', fmt(mapModel(true).pts.length)); } catch (e) { console.warn(e); }
    renderOverview();
    if (currentTab !== 'overview') ensureView(currentTab);
    const t = d.generatedAt, allKept = kept.length === Object.keys(CONFIG).length;
    if (!allKept) {
      $('syncInfo').textContent = 'Update ' + t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      $('ftime').textContent = staleSheets.size ? 'Data dari cache — waktu pembaruan tidak diketahui' : 'Terakhir sinkron: ' + t.toLocaleString('id-ID');
    }
    $('syncInfo').title = '';
    if (kept.length || errs.length || staleSheets.size) {
      const hasRequestErrors = kept.length || errs.length;
      const staleNames = [...staleSheets];
      $('syncDot').className = hasRequestErrors ? 'dot err' : 'dot stale';
      if (staleNames.length) {
        const shown = staleNames.slice(0, 5).join(', ') + (staleNames.length > 5 ? ', …' : '');
        $('syncInfo').textContent = hasRequestErrors ? 'Sinkron gagal — data cache dipakai' : 'Data dari cache — belum terverifikasi';
        $('syncInfo').title = 'Service Worker memakai data tersimpan untuk: ' + shown + '. Tekan Sync saat tersambung untuk memverifikasi.';
      } else if (allKept) $('syncInfo').textContent = 'Offline — data terakhir';
      const messages = [];
      if (kept.length) messages.push('Gagal sinkron ' + kept.join(', ') + ' — menampilkan data terakhir.');
      if (errs.length) messages.push('Gagal dimuat: ' + errs.join(' | '));
      if (staleNames.length) messages.push('Sebagian data berasal dari cache dan belum terverifikasi.');
      toast(messages.join(' '), true);
      onData.failed = true;
    } else onData.failed = false;
    // Peringatan kolom konfigurasi yang tidak ditemukan (membantu saat header sheet diganti)
    const missing = [];
    Object.keys(CONFIG).forEach(k => { if (!RAW[k].headers.length) return; CONFIG[k].filters.forEach(f => { if (!altKey(RAW[k].headers, f)) missing.push(RAW[k].name + ' → ' + f); }); });
    if (missing.length) console.warn('[Dashboard] Kolom tidak ditemukan:', missing);
  }

  /* ---------- tabs ---------- */
  window.switchTab = function (t) {
    if (!t || (t !== 'overview' && !CONFIG[t])) t = 'overview';
    currentTab = t; if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
    document.querySelectorAll('.nav-item').forEach(x => {
      const on = x.dataset.tab === t;
      x.classList.toggle('active', on);
      if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current');
    });
    const hasBottomItem = [...document.querySelectorAll('.bottom-nav .nav-item')].some(x => x.dataset.tab === t);
    const moreBtn = $('moreBtn');
    if (moreBtn) {
      moreBtn.classList.toggle('active', !hasBottomItem);
      if (!hasBottomItem) moreBtn.setAttribute('aria-current', 'true'); else moreBtn.removeAttribute('aria-current');
    }
    closeMoreNav();
    document.querySelectorAll('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + t));
    closeAllDropdowns();
    if (t !== 'overview') ensureView(t);
    // peta butuh ukuran container final (tab tersembunyi = lebar 0) → hitung ulang setelah tampil
    if (t === 'peta') setTimeout(() => { try { if (typeof MAP !== 'undefined' && MAP.map) MAP.map.invalidateSize(); } catch (e) {} }, 160);
  };
  /* View dibangun saat tab pertama kali dibuka (bukan semuanya saat sinkron) → muat awal jauh lebih ringan */
  function ensureView(k) {
    if (!CONFIG[k] || !RAW[k] || RAW[k].error) return;
    if (!built[k]) { buildView(k); built[k] = true; dirty[k] = true; }
    if (dirty[k]) renderView(k);
  }
  function rerenderAll() { renderOverview(); Object.keys(CONFIG).forEach(k => { dirty[k] = true; }); if (currentTab !== 'overview') renderView(currentTab); }

  /* ---------- build view ---------- */
  function buildView(k) {
    const cfg = CONFIG[k], data = RAW[k], el = $('view-' + k);
    cancelScheduledCharts(el);
    if (data.error) { el.innerHTML = `<div class="alert">${ico('warning')} Sheet "<b>${esc(data.name)}</b>" gagal dimuat: ${esc(data.error)}</div>`; return; }
    if (cfg.custom === 'pipa') return buildPipa();
    if (cfg.custom === 'pendukung') return buildPend();
    if (cfg.custom === 'riwayat') return buildHist();
    if (cfg.custom === 'peta') return buildMap();
    // hancurkan chart lama milik tab ini (canvas akan dibuat ulang)
    Object.keys(charts).forEach(id => { if (id.startsWith(k + '-')) { try { charts[id].destroy(); } catch (e) {} delete charts[id]; } });
    const filters = [...new Set(cfg.filters.map(f => altKey(data.headers, f)).filter(Boolean))];
    // buang nilai filter lama yang sudah tidak ada di data
    Object.keys(state[k].filters).forEach(f => { if (!filters.includes(f)) delete state[k].filters[f]; });

    el.innerHTML = `
      <div class="kpis" id="${k}-kpis"></div>
      <div class="filters">
        <div class="fgroup search"><label>${ico('search')} Cari</label><input type="text" id="${k}-search" placeholder="Cari kode, lokasi, keterangan… (Enter)" autocomplete="off"></div>
        ${filters.map(f => `<div class="fgroup"><label title="${esc(f)}">${esc(f)}</label><div class="ms" data-f="${esc(f)}" id="${k}-ms-${cssId(f)}"><button type="button" class="ms-btn"><span class="ms-txt">Semua</span><span class="ms-caret">▾</span></button><div class="ms-dd"></div></div></div>`).join('')}
        <div class="fgroup" style="flex:0;min-width:auto"><label>&nbsp;</label><button class="btn btn-outline" id="${k}-reset">${ico('close')} Reset</button></div>
      </div>
      <div class="active-filters" id="${k}-af"></div>
      ${k === 'sumur' ? '<div class="sumur-dash" id="sumur-resume"></div>' : ''}
      ${k === 'detail' ? trendCardHTML('detail') : ''}
      <div class="charts">${cfg.charts.map(c => `<div class="card"><h3>${esc(c.title)}</h3><div class="chart-box"><canvas id="${k}-${c.id}"></canvas></div></div>`).join('')}</div>
      <div class="tbl-head">
        <h3>${uiIcon(cfg.icon)} ${esc(cfg.title)}</h3>
        <div class="tbl-tools">
          <span class="info" id="${k}-info"></span>
          ${k === 'detail' && window.FSEdit ? `<button class="btn btn-primary" type="button" id="detail-install" onclick="FSEdit.install()" title="Tambah baris unit baru di sheet Detail Terpasang">${ico('plus')} Pasang Unit</button>` : ''}
          ${k === 'sumber' && window.FSEdit ? `<button class="btn btn-primary" type="button" id="sumber-pump" onclick="FSEdit.pump()" title="Pindah / ubah ketersediaan pompa sumur bor (kolom Pompa di sheet Sumber Air)">${ico('sync')} Pindah Pompa Sumur</button>` : ''}
          ${k === 'sumur' && window.FSEdit ? `<button class="btn btn-primary" type="button" id="sumur-sync" onclick="FSEdit.syncSumur()" title="Tambahkan catatan untuk sumur ber-pompa (Sumber Air) yang belum ada di sheet Pompa Sumur">${ico('sync')} Sinkron dari Sumber Air</button>` : ''}
          ${cfg.compactCols ? `<label class="ps switch" title="Tampilkan hanya kolom utama; matikan untuk melihat semua kolom komponen"><input type="checkbox" id="${k}-compact" checked> ${ico('report')} Kolom ringkas</label>` : ''}
          <label class="ps switch" title="Bekukan kolom kiri s.d. ${esc(cfg.freezeUntil || '')}"><input type="checkbox" id="${k}-freeze" ${cfg.freezeUntil ? 'checked' : 'disabled'}> ${ico('layers')} Freeze kolom</label>
          <label class="ps">Tampilkan <select id="${k}-size">${PAGE_SIZES.map(s => `<option value="${s}">${s}</option>`).join('')}</select> baris</label>
        </div>
      </div>
      <div class="tbl-wrap"><table><thead id="${k}-thead"></thead><tbody id="${k}-tbody"></tbody></table></div>
      <div class="pager"><span id="${k}-pinfo"></span><div class="pg" id="${k}-pg"></div></div>`;

    // events
    const search = $(k + '-search');
    const doSearch = () => { const v = search.value; if (v !== state[k].search) { state[k].search = v; state[k].page = 1; renderView(k); } };
    search.addEventListener('input', debounce(doSearch, 250));
    search.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
    search.value = state[k].search;

    el.querySelectorAll('.ms').forEach(ms => initMultiSelect(k, ms));
    $(k + '-reset').addEventListener('click', () => resetFilters(k));
    $(k + '-thead').addEventListener('click', e => { const th = e.target.closest('th'); if (th) sortBy(k, th.dataset.h); });
    $(k + '-tbody').addEventListener('click', e => { const tr = e.target.closest('tr[data-i]'); if (tr) showDetail(k, +tr.dataset.i); });
    $(k + '-pg').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) { state[k].page = +b.dataset.p; renderView(k); el.querySelector('.tbl-wrap').scrollTop = 0; } });
    $(k + '-af').addEventListener('click', e => { const c = e.target.closest('[data-f]'); if (!c) return; const f = c.dataset.f, v = c.dataset.v; if (v !== undefined) state[k].filters[f].delete(v); else delete state[k].filters[f]; if (state[k].filters[f] && !state[k].filters[f].size) delete state[k].filters[f]; state[k].page = 1; syncMsButtons(k); renderView(k); });
    const fz = $(k + '-freeze');
    if (localStorage.getItem('fs_freeze_' + k) === '0') fz.checked = false;
    fz.addEventListener('change', () => { localStorage.setItem('fs_freeze_' + k, fz.checked ? '1' : '0'); applyFreeze(k); });
    const cp = $(k + '-compact');
    if (cp) { if (localStorage.getItem('fs_compact_' + k) === '0') cp.checked = false; cp.addEventListener('change', () => { localStorage.setItem('fs_compact_' + k, cp.checked ? '1' : '0'); if (state[k].sort && !viewHeaders(k).includes(state[k].sort)) state[k].sort = null; renderView(k); }); }
    const sizeSel = $(k + '-size');
    sizeSel.value = String(state[k].size === Infinity ? 'Semua' : state[k].size);
    if (sizeSel.selectedIndex < 0) { sizeSel.value = '25'; state[k].size = 25; }
    sizeSel.addEventListener('change', e => { const v = e.target.value; state[k].size = v === 'Semua' ? Infinity : APP_CONFIG.pageSizeFromStorage(v, NUM_PAGE_SIZES); localStorage.setItem('fs_pagesize', v === 'Semua' ? 'Infinity' : v); state[k].page = 1; renderView(k); });
  }

  /* ---------- multi-select (checklist) ---------- */
  function initMultiSelect(k, ms) {
    const f = ms.dataset.f, btn = ms.querySelector('.ms-btn'), dd = ms.querySelector('.ms-dd');
    btn.addEventListener('click', e => { e.stopPropagation(); const open = ms.classList.contains('open'); closeAllDropdowns(); if (!open) { renderDropdown(k, ms); ms.classList.add('open'); dd.querySelector('input[type=text]')?.focus(); } });
    dd.addEventListener('click', e => e.stopPropagation());
    dd.addEventListener('change', e => {
      const cb = e.target.closest('input[type=checkbox]'); if (!cb) return;
      const set = state[k].filters[f] || (state[k].filters[f] = new Set());
      cb.checked ? set.add(cb.value) : set.delete(cb.value);
      if (!set.size) delete state[k].filters[f];
      state[k].page = 1; syncMsButtons(k); renderView(k); renderDropdown(k, ms, dd.querySelector('input[type=text]')?.value || '');
    });
    dd.addEventListener('input', e => { if (e.target.matches('input[type=text]')) filterDropdownItems(dd, e.target.value); });
    dd.addEventListener('click', e => {
      const a = e.target.closest('[data-act]'); if (!a) return;
      const visible = [...dd.querySelectorAll('.ms-item:not(.hide) input')];
      const set = state[k].filters[f] || (state[k].filters[f] = new Set());
      if (a.dataset.act === 'all') visible.forEach(i => set.add(i.value));
      else if (a.dataset.act === 'none') delete state[k].filters[f];
      else if (a.dataset.act === 'inv') visible.forEach(i => set.has(i.value) ? set.delete(i.value) : set.add(i.value));
      if (state[k].filters[f] && !state[k].filters[f].size) delete state[k].filters[f];
      state[k].page = 1; syncMsButtons(k); renderView(k); renderDropdown(k, ms, dd.querySelector('input[type=text]')?.value || '');
    });
    syncMsButton(k, ms);
  }
  function renderDropdown(k, ms, q = '') {
    const f = ms.dataset.f, dd = ms.querySelector('.ms-dd'), set = state[k].filters[f] || new Set();
    // hitung jumlah per nilai berdasarkan filter LAIN yang aktif (cascading)
    const others = filtered(k, f);
    const cnt = new Map(); others.forEach(r => { const v = r[f]; if (v !== '') cnt.set(v, (cnt.get(v) || 0) + 1); });
    const vals = sortNat(uniq(RAW[k].rows, f));
    dd.innerHTML = `
      <div class="ms-top"><input type="text" placeholder="Cari nilai…" value="${esc(q)}"></div>
      <div class="ms-acts"><a data-act="all">Pilih semua</a><a data-act="inv">Balik</a><a data-act="none">Hapus</a></div>
      <div class="ms-list">${vals.map(v => `<label class="ms-item"><input type="checkbox" value="${esc(v)}" ${set.has(v) ? 'checked' : ''}><span class="ms-lbl">${esc(v)}</span><span class="ms-cnt">${cnt.get(v) || 0}</span></label>`).join('') || '<div class="empty" style="padding:14px">Tidak ada nilai</div>'}</div>`;
    if (q) filterDropdownItems(dd, q);
  }
  function filterDropdownItems(dd, q) { q = q.toLowerCase(); dd.querySelectorAll('.ms-item').forEach(it => it.classList.toggle('hide', !it.querySelector('.ms-lbl').textContent.toLowerCase().includes(q))); }
  function syncMsButton(k, ms) { const set = state[k].filters[ms.dataset.f]; const t = ms.querySelector('.ms-txt'); if (!set || !set.size) { t.textContent = 'Semua'; ms.classList.remove('has'); } else { t.textContent = set.size === 1 ? [...set][0] : set.size + ' dipilih'; ms.classList.add('has'); } }
  function syncMsButtons(k) { document.querySelectorAll(`#view-${k} .ms`).forEach(ms => syncMsButton(k, ms)); }
  function closeAllDropdowns() { document.querySelectorAll('.ms.open').forEach(m => m.classList.remove('open')); }
  document.addEventListener('click', closeAllDropdowns);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMoreNav(); closeAllDropdowns(); closeModal(); if (window.closeIssues) closeIssues(); if (window.closeGlobalSearch) closeGlobalSearch(); if (window.closeReport) closeReport(); } });

  /* ---------- filter / sort ---------- */
  function filtered(k, skipField) {
    const s = state[k], q = s.search.toLowerCase().trim();
    const active = Object.entries(s.filters).filter(([f, set]) => f !== skipField && set && set.size);
    let rows = RAW[k].rows;
    if (active.length || q) rows = rows.filter(r => {
      for (const [f, set] of active) if (!set.has(r[f])) return false;
      return !q || r._s.includes(q);
    });
    if (s.sort && !skipField) {
      const c = s.sort, d = s.dir, numeric = isNumericCol(k, c);
      rows = [...rows].sort((a, b) => {
        const x = a[c], y = b[c];
        if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1;
        return (numeric ? numv(a, c) - numv(b, c) : String(x).localeCompare(String(y), 'id', { numeric: true })) * d;
      });
    }
    return rows;
  }
  function isNumericCol(k, c) { return !!(RAW[k].meta && RAW[k].meta.numFmt && RAW[k].meta.numFmt[c]); }
  function resetFilters(k) { const size = state[k].size; state[k] = newState(k); state[k].size = size; $(k + '-search').value = ''; syncMsButtons(k); renderView(k); }
  function sortBy(k, c) { const s = state[k]; if (s.sort === c) s.dir *= -1; else { s.sort = c; s.dir = 1; } renderView(k); }

  /* ---------- render tab ---------- */
  function renderView(k) {
    if (!RAW[k] || RAW[k].error || !($(k + '-kpis') || (k === 'pendukung' && $('pend-hero')) || (k === 'riwayat' && $('hist-hero')) || (k === 'peta' && $('map-hero')))) return;
    dirty[k] = false;
    if (CONFIG[k].custom === 'pipa') return renderPipa();
    if (CONFIG[k].custom === 'pendukung') return renderPend();
    if (CONFIG[k].custom === 'riwayat') return renderHist();
    if (CONFIG[k].custom === 'peta') return renderMap();
    const cfg = CONFIG[k], rows = filtered(k), s = state[k], headers = viewHeaders(k);

    $(k + '-kpis').innerHTML = cfg.kpis.map(x => `<div class="kpi" style="--c:${mapLegacyColor(x.c)}"><div class="icon">${uiIcon(x.icon)}</div><div class="val">${x.fn(rows)}</div><div class="lbl">${x.label}</div>${x.sub && x.sub(rows) ? `<div class="sub">${esc(x.sub(rows))}</div>` : ''}</div>`).join('');

    if (k === 'sumur') renderSumurResume(rows);
    if (k === 'detail') scheduleChartWork('detail-tr-c', () => renderTrend('detail'));
    // chip filter aktif
    const af = [];
    Object.entries(s.filters).forEach(([f, set]) => set && set.size && (set.size <= 3
      ? [...set].forEach(v => af.push(`<span class="chip chip-blue" data-f="${esc(f)}" data-v="${esc(v)}" title="Hapus">${esc(f)}: <b>${esc(v)}</b> ${ico('close')}</span>`))
      : af.push(`<span class="chip chip-blue" data-f="${esc(f)}" title="Hapus semua">${esc(f)}: <b>${set.size} nilai</b> ${ico('close')}</span>`)));
    if (s.search) af.push(`<span class="chip chip-purple">${ico('search')} "${esc(s.search)}"</span>`);
    if (s.skipped && s.skipped.length) af.push(`<span class="chip chip-amber" title="Filter bawaan tab ini tidak diterapkan karena tidak ada baris yang cocok — semua baris ditampilkan">${ico('info')} bawaan tidak ditemukan: ${esc(s.skipped.join(' · '))}</span>`);
    if (CONFIG[k].defaultFilters && af.length) af.push(`<span class="chip chip-gray" title="Filter bawaan tab ini: ${esc(Object.entries(CONFIG[k].defaultFilters).map(([f, v]) => f + ' = ' + v.join('/')).join(' · '))}. Klik ✕ pada chip untuk melihat semua PG; tombol Reset mengembalikan ke bawaan">ⓘ bawaan: ${esc(Object.entries(CONFIG[k].defaultFilters).map(([f, v]) => v.length > 3 ? f + ' ' + v[0] + '–' + v[v.length - 1] : v.join('/')).join(' · '))}</span>`);
    $(k + '-af').innerHTML = af.join('');

    cfg.charts.forEach(c => scheduleChartWork(k + '-' + c.id, () => {
      if (c.custom === 'components') { drawChart(k + '-' + c.id, 'hbar', componentStats(k, rows), 10); return; }
      if (c.custom === 'sumurParts') { const st = sumurPartStats(rows); if (!st.length) { noChart(k + '-' + c.id, 'Komponen bekas/repair'); return; } drawChart(k + '-' + c.id, 'hbar', st, 10); return; }
      const key = altKey(headers, c.key);
      if (!key) { noChart(k + '-' + c.id, c.key); return; }
      const all = count(rows, key), blank = all.find(x => x[0] === '(kosong)');
      let e = all.filter(x => x[0] !== '(kosong)' && !(c.exclude && c.exclude.test(String(x[0]))));
      const note = $(k + '-' + c.id)?.closest('.card')?.querySelector('h3');
      if (note) { let sp = note.querySelector('.blank-note'); if (blank && e.length) { if (!sp) { sp = document.createElement('span'); sp.className = 'blank-note'; note.appendChild(sp); } sp.textContent = fmt(blank[1]) + ' belum diisi'; sp.title = 'Baris dengan kolom "' + key + '" kosong tidak ditampilkan di chart'; } else if (sp) sp.remove(); }
      if (c.type === 'line') e = e.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      else if (c.type === 'bar') e = e.sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'id', { numeric: true }));
      drawChart(k + '-' + c.id, c.type, e, c.type === 'line' ? 120 : (c.limit || 12), c.colors);
    }));

    // tabel
    const size = s.size === Infinity ? Math.max(rows.length, 1) : s.size;
    const pages = Math.max(1, Math.ceil(rows.length / size)); if (s.page > pages) s.page = pages;
    const start = (s.page - 1) * size, slice = rows.slice(start, start + size);
    $(k + '-info').textContent = `${fmt(rows.length)} dari ${fmt(RAW[k].rows.length)} baris` + (rows.length ? ` · menampilkan ${fmt(start + 1)}–${fmt(start + slice.length)}` : '');
    const nFreeze = freezeCount(k);
    $(k + '-thead').innerHTML = '<tr>' + headers.map((h, i) => `<th data-h="${esc(h)}" class="${s.sort === h ? 'sorted ' : ''}${i < nFreeze ? 'fz' : ''}${i === nFreeze - 1 ? ' fz-last' : ''}">${esc(h)}<span class="arrow">${s.sort === h ? (s.dir > 0 ? '▲' : '▼') : '⇅'}</span></th>`).join('') + '</tr>';
    const cells = new Array(slice.length);
    for (let i = 0; i < slice.length; i++) { const r = slice[i]; let t = `<tr class="clickable" data-i="${r._i}">`; for (let j = 0; j < headers.length; j++) { const h = headers[j]; const fl = r._flag && r._flag[h] && r._flag[h].level !== 'info' ? r._flag[h] : null; const cls = (j < nFreeze ? 'fz' + (j === nFreeze - 1 ? ' fz-last' : '') : '') + (fl ? ' bad' + (fl.level === 'error' ? ' err' : '') : ''); t += cls ? `<td class="${cls}"${fl ? ` title="${esc(fl.reason)} — ${esc(fl.suggest)}"` : ''}>${cell(k, h, r[h], r)}</td>` : `<td>${cell(k, h, r[h])}</td>`; } cells[i] = t + '</tr>'; }
    $(k + '-tbody').innerHTML = cells.length ? cells.join('') : `<tr><td colspan="${headers.length}" class="empty">Tidak ada data yang cocok dengan filter</td></tr>`;
    $(k + '-pinfo').textContent = `Halaman ${s.page} / ${pages}`;
    let pg = ''; const btn = (p, l, cur) => `<button class="btn btn-outline ${cur ? 'cur' : ''}" data-p="${p}">${l}</button>`;
    if (pages > 1) {
      if (s.page > 1) pg += btn(1, '«') + btn(s.page - 1, '‹');
      for (let p = Math.max(1, s.page - 2); p <= Math.min(pages, s.page + 2); p++) pg += btn(p, p, p === s.page);
      if (s.page < pages) pg += btn(s.page + 1, '›') + btn(pages, '»');
    }
    $(k + '-pg').innerHTML = pg;
    requestAnimationFrame(() => applyFreeze(k));
  }

  /* ---------- kolom beku (sticky kiri) ---------- */
  function viewHeaders(k) { const cfg = CONFIG[k], cb = $(k + '-compact'); if (cfg.compactCols && (!cb || cb.checked)) { const h = cfg.compactCols.filter(c => RAW[k].headers.includes(c)); if (h.length) return h; } return RAW[k].headers; }
  function freezeCount(k) {
    const cfg = CONFIG[k], fz = $(k + '-freeze'), hs = viewHeaders(k);
    if (!cfg.freezeUntil || (fz && !fz.checked)) return 0;
    const key = altKey(hs, cfg.freezeUntil);
    const idx = key ? hs.indexOf(key) : -1;
    return idx < 0 ? 0 : idx + 1;
  }
  function applyFreeze(k) {
    const wrap = document.querySelector(`#view-${k} .tbl-wrap`); if (!wrap) return;
    const n = freezeCount(k), ths = wrap.querySelectorAll('thead th');
    let st = $(k + '-fzstyle'); if (!st) { st = document.createElement('style'); st.id = k + '-fzstyle'; document.head.appendChild(st); }
    wrap.classList.toggle('frozen', n > 0);
    if (!n) { st.textContent = ''; return; }
    // ukur lebar header sekali, tulis aturan CSS nth-child → tidak ada penulisan style per sel
    let acc = 0, css = '';
    for (let i = 0; i < n; i++) { css += `#view-${k} .tbl-wrap.frozen tr>:nth-child(${i + 1}){left:${acc}px}`; acc += ths[i] ? ths[i].getBoundingClientRect().width : 0; }
    st.textContent = css;
  }
  let rzT; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (currentTab !== 'overview') applyFreeze(currentTab); }, 150); });

  // cari nama kolom alternatif (case-insensitive / sinonim) jika header sheet berubah
  const SYN = APP_CONFIG.synonyms || {};
  function altKey(headers, key) {
    if (headers.includes(key)) return key;
    const low = headers.find(h => h.toLowerCase() === String(key).toLowerCase()); if (low) return low;
    return (SYN[key] || []).find(a => headers.includes(a)) || null;
  }
  function noChart(id, key) {
    const c = $(id); if (!c) return;
    if (charts[id]) { try { charts[id].destroy(); } catch (e) {} delete charts[id]; }
    const box = c.parentElement; box.innerHTML = `<div class="empty" style="padding:70px 10px 0;font-size:12.5px">Kolom "<b>${esc(key)}</b>" tidak ditemukan di sheet</div><canvas id="${id}" hidden></canvas>`;
  }
  function componentCols(k) { return (RAW[k].meta && RAW[k].meta.compCols) || []; }
  function componentStats(k, rows) {
    const comp = componentCols(k), m = new Map();
    for (const r of rows) for (const h of comp) { const v = r[h]; if (v === 'B' || v === 'C' || v === 'b' || v === 'c') m.set(h, (m.get(h) || 0) + 1); }
    const e = [...m.entries()].sort((a, b) => b[1] - a[1]);
    return e.length ? e : [['Semua komponen kondisi A', 0]];
  }

  function cell(k, h, v, r) {
    if (v === '' || v == null) return '<span class="dash">—</span>';
    if (r && r._flag && r._flag[h]) return `<span class="bad-v" title="${esc(r._flag[h].reason)} — ${esc(r._flag[h].suggest)}">${esc(v)}</span>`;
    const cfg = CONFIG[k];
    if (cfg.numCols && cfg.numCols.includes(h)) { const n = toNumber(v); if (!isNaN(n)) return `<span class="num">${fmt(n, 2)}</span>`; }
    if (h === 'Komponen Bermasalah') return `<span class="chip chip-red" title="${esc(v)}">${esc(v.length > 60 ? v.slice(0, 57) + '…' : v)}</span>`;
    if (cfg.chips && cfg.chips[h]) return `<span class="chip ${cfg.chips[h](String(v))}">${esc(v)}</span>`;
    if (v.length === 1 && (k === 'mesin' || k === 'irrigator')) { const sv = v.toUpperCase(); if (sv === 'A' || sv === 'B' || sv === 'C') return `<span class="cond cond-${sv}">${sv}</span>`; }
    return esc(v);
  }

  /* ---------- detail modal ---------- */
  function showDetail(k, i) {
    const r = RAW[k].rows.find(x => x._i === i); if (!r) return;
    const title = r['Kode Unit'] || r['KODE UNIT'] || r['Kode Engine'] || r['Kode Baru'] || (r['LOKASI'] ? 'Pompa Sumur ' + r['LOKASI'] + (r['Kode Sumur'] ? ' · ' + r['Kode Sumur'] : '') : '') || CONFIG[k].title;
    $('modalTitle').textContent = CONFIG[k].icon + ' ' + title;
    const editBar = k === 'detail' && window.FSEdit ? `<div class="kv edit-bar"><span>Pindahkan unit ini ke lokasi lain — perubahan langsung ditulis ke sheet <b>Detail Terpasang</b> (butuh PIN).</span><button class="btn btn-outline" type="button" onclick="FSEdit.swap(${r._i}, this.dataset.k)" data-k="${esc(String(r['Kode Engine'] || '') + '|' + String(r['Lokasi'] || '') + '|' + (r._row || r._i + 2))}" title="Tukar engine/irigator dengan lokasi lain, atau ganti dengan unit standby">${ico('swap')} Tukar Unit</button><button class="btn btn-primary" type="button" onclick="FSEdit.open(${r._i}, this.dataset.k)" data-k="${esc(String(r['Kode Engine'] || '') + '|' + String(r['Lokasi'] || '') + '|' + (r._row || r._i + 2))}">${ico('edit')} Pindah Unit</button></div>` : '';
    const pumpBar = k === 'sumber' && window.FSEdit && /deep|sumur|bor/i.test(r['Jenis Sumber Air'] || '') ? `<div class="kv edit-bar"><span>Pompa: <b>${esc(r['Pompa'] || 'belum diisi')}</b> — pindahkan pompa ke sumur lain atau ubah kondisinya; ditulis ke kolom <b>Pompa</b> sheet <b>Sumber Air</b> (butuh PIN).</span><button class="btn btn-primary" type="button" onclick="FSEdit.pump('${esc(String(r['Kode Baru'] || '')).replace(/'/g, '')}')">${ico('sync')} Pindah Pompa Sumur</button></div>` : '';
    const mapKode = k === 'sumber' ? r['Kode Baru'] : k === 'detail' ? (r['Kode Air'] || r['Lokasi']) : k === 'sumur' ? r['Kode Sumur'] : ''; const mapBtn = mapKode ? `<button type="button" class="btn btn-outline" onclick="showOnMap('${esc(mapKode)}')">${ico('pin')} Lihat di peta</button>` : '';
    const hCode = k === 'detail' ? (r['Kode Engine'] || r['Kode Irigator'] || r['Lokasi']) : k === 'mesin' ? r['Kode Unit'] : k === 'irrigator' ? (r['KODE UNIT'] || r['Kode Unit']) : k === 'sumber' ? (r['Kode Baru'] || r['Lokasi']) : k === 'sumur' ? (r['Kode Sumur'] || r['LOKASI']) : '';
    const hN = hCode && histModel().byCode.get(String(hCode).trim().toUpperCase()); const histBar = hCode ? `<div class="kv hist-bar"><span>${ico('history')} Riwayat perpindahan <b>${esc(hCode)}</b>${hN && hN.length ? ` — ${fmt(hN.length)} kejadian tercatat, terakhir ${histDate(hN[0].t)}` : ' — belum ada kejadian tercatat'}${k === 'detail' && r['Kode Irigator'] && r['Kode Engine'] ? ` · irrigator ${esc(r['Kode Irigator'])}` : ''}</span><span class="hist-bar-btns"><button type="button" class="btn btn-outline" onclick="showHistory('${esc(hCode)}',{k:'${k}',i:${r._i}})">${ico('history')} Lihat timeline</button>${k === 'detail' && r['Kode Irigator'] && r['Kode Engine'] ? `<button type="button" class="btn btn-outline" onclick="showHistory('${esc(r['Kode Irigator'])}',{k:'${k}',i:${r._i}})">${ico('droplets')} ${esc(r['Kode Irigator'])}</button>` : ''}${mapBtn}</span></div>` : '';
    $('modalBody').onclick = null;
    $('modalBody').innerHTML = editBar + pumpBar + histBar + RAW[k].headers.map(h => { const fl = r._flag && r._flag[h]; return `<div class="kv" ${fl ? 'style="outline:1px solid #bd7b18"' : ''}><b>${esc(h)}${fl ? ' ⚠️' : ''}</b>${cell(k, h, r[h], r)}${fl ? `<div style="font-size:11px;color:#bd7b18;margin-top:4px">${esc(fl.reason)}<br>${esc(fl.suggest)}</div>` : ''}</div>`; }).join('');
    $('modal').classList.add('show');
  }
  window.closeModal = () => $('modal').classList.remove('show');

  /* ---------- charts ---------- */
  function themeColors() { return { text: '#465675', grid: 'rgba(86,108,151,.20)', border: 'rgba(255,255,255,.92)' }; }
  const centerText = {
    id: 'centerText',
    afterDraw(chart) {
      if (chart.config.type !== 'doughnut') return;
      const total = chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
      const { ctx, chartArea: { left, right, top, bottom } } = chart;
      const x = (left + right) / 2, y = (top + bottom) / 2, tc = themeColors();
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 20px Inter, sans-serif'; ctx.fillStyle = tc.text; ctx.fillText(fmt(total), x, y - 7);
      ctx.font = '600 10px Inter, sans-serif'; ctx.fillStyle = tc.text; ctx.globalAlpha = .7; ctx.fillText('TOTAL', x, y + 11);
      ctx.restore();
    }
  };
  // Plugin: label angka pada setiap batang (tanpa library tambahan)
  const barValues = {
    id: 'barValues',
    afterDatasetsDraw(chart) {
      const meta = chart.getDatasetMeta(0); if (!meta || meta.hidden) return;
      const horiz = chart.options.indexAxis === 'y', g = chart.ctx, col = themeColors().text;
      g.save(); g.font = '700 11px Inter, system-ui, sans-serif'; g.fillStyle = col;
      g.textAlign = horiz ? 'left' : 'center'; g.textBaseline = horiz ? 'middle' : 'bottom';
      meta.data.forEach((bar, i) => {
        const v = chart.data.datasets[0].data[i]; if (v == null || isNaN(v)) return;
        const p = bar.getProps(['x', 'y', 'base'], true);
        if (horiz) g.fillText(fmt(v), p.x + 5, p.y); else g.fillText(fmt(v), p.x, p.y - 4);
      });
      g.restore();
    }
  };

  function drawChart(id, type, entries, limit = 12, colorMap) {
    const ctx = $(id); if (!ctx || typeof Chart === 'undefined') return;
    entries = entries.slice(0, limit);
    if (!entries.length || (entries.length === 1 && entries[0][1] === 0 && type === 'hbar')) {
      if (charts[id]) { try { charts[id].destroy(); } catch (e) {} delete charts[id]; }
      let ph = ctx.parentElement.querySelector('.empty'); if (!ph) { ph = document.createElement('div'); ph.className = 'empty chart-empty'; ctx.parentElement.appendChild(ph); }
      ph.textContent = entries.length ? '✅ ' + entries[0][0] : 'Tidak ada data untuk filter ini'; ctx.hidden = true; return;
    }
    if (ctx.hidden) { ctx.hidden = false; const ph = ctx.parentElement.querySelector('.empty'); if (ph) ph.remove(); }
    const tc = themeColors();
    const isBar = type === 'bar' || type === 'hbar', isLine = type === 'line', isPie = type === 'doughnut' || type === 'pie';
    const colors = colorMap ? entries.map((e, i) => colorMap[e[0]] || PALETTE[i % PALETTE.length]) : entries.map((_, i) => PALETTE[i % PALETTE.length]);
    const labels = entries.map(e => e[0]), data = entries.map(e => e[1]);

    // update in-place jika tipe sama (lebih ringan & animasi halus)
    let ex = charts[id];
    if (ex && (ex.canvas !== ctx || !ctx.isConnected)) { try { ex.destroy(); } catch (e) {} delete charts[id]; ex = null; }
    if (ex && ex._t === type) {
      ex.data.labels = labels; ex.data.datasets[0].data = data;
      if (isPie) ex.data.datasets[0].backgroundColor = colors;
      ex.options.plugins.legend.labels.color = tc.text;
      if (ex.options.scales.x) { ex.options.scales.x.ticks.color = tc.text; ex.options.scales.y.ticks.color = tc.text; ex.options.scales.x.grid.color = tc.grid; ex.options.scales.y.grid.color = tc.grid; }
      if (isPie) ex.data.datasets[0].borderColor = tc.border;
      ex.update(); return;
    }
    if (ex) ex.destroy();

    const dataset = isPie ? {
      data, backgroundColor: colors, borderColor: tc.border, borderWidth: 3, borderRadius: 14, spacing: 3, hoverOffset: 10, hoverBorderWidth: 0
    } : isLine ? {
      data, fill: true, tension: .4, pointRadius: 3, pointHoverRadius: 6, borderWidth: 2.5, borderColor: CHART_COLOR.blue, pointBackgroundColor: CHART_COLOR.blue,
      backgroundColor: c => { const { ctx: g, chartArea } = c.chart; if (!chartArea) return 'rgba(79,124,255,.15)'; const gr = g.createLinearGradient(0, chartArea.top, 0, chartArea.bottom); gr.addColorStop(0, 'rgba(79,124,255,.35)'); gr.addColorStop(1, 'rgba(79,124,255,0)'); return gr; }
    } : {
      data, backgroundColor: type === 'hbar' ? '#cf4f63' : '#267dca', hoverBackgroundColor: type === 'hbar' ? '#b9435b' : '#3563e9',
      borderRadius: 8, borderSkipped: false, maxBarThickness: 42
    };

    const chart = new Chart(ctx, {
      type: isBar ? 'bar' : isLine ? 'line' : 'doughnut',
      data: { labels, datasets: [dataset] },
      plugins: isPie ? [centerText] : isBar ? [barValues] : [],
      options: {
        responsive: true, maintainAspectRatio: false, locale: 'id-ID', animation: CHART_ANIMATION, devicePixelRatio: CHART_PIXEL_RATIO,
        indexAxis: type === 'hbar' ? 'y' : 'x',
        cutout: isPie ? '64%' : undefined,
        layout: { padding: isPie ? 6 : type === 'hbar' ? { right: 36 } : { top: 18 } },
        interaction: { intersect: false, mode: isLine ? 'index' : 'nearest' },
        plugins: {
          legend: { display: isPie, position: 'right', labels: { color: tc.text, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', padding: 10, font: { size: 11, weight: '600' } } },
          tooltip: {
            backgroundColor: 'rgba(16,26,47,.92)', padding: 10, cornerRadius: 10, titleFont: { weight: '700' }, displayColors: isPie,
            callbacks: {
              label: c => { const v = c.parsed.y ?? c.parsed.x ?? c.parsed; if (isPie) { const tot = c.dataset.data.reduce((a, b) => a + b, 0); return ` ${fmt(v)} unit (${tot ? Math.round(v / tot * 100) : 0}%)`; } return ' ' + fmt(v) + ' unit'; }
            }
          }
        },
        scales: (isBar || isLine) ? {
          x: { beginAtZero: true, grace: type === 'hbar' ? '10%' : 0, ticks: { color: tc.text, maxRotation: 45, autoSkip: true, precision: 0, font: { size: 11 } }, grid: { display: type === 'hbar', color: tc.grid }, border: { display: false } },
          y: { beginAtZero: true, grace: type === 'hbar' ? 0 : '8%', ticks: { color: tc.text, precision: 0, font: { size: 11 } }, grid: { display: type !== 'hbar', color: tc.grid }, border: { display: false } }
        } : {}
      }
    });
    chart._t = type; charts[id] = chart;
  }

  /* ---------- trend jumlah unit terpasang (sheet "Trend Terpasang" / tb_trend; 1 baris per tanggal) ---------- */
  const TR = { group: 'day', scope: (APP_CONFIG.trendDefaultScope || 'Total') }; // cakupan bawaan: Total (semua unit); 'AW08-AW15' dulu membuat kartu menampilkan 0
  function trendCardHTML(pfx) {
    return `<div class="card ov-timeline trend-card" id="${pfx}-tr-card">
        <h3>Trend Jumlah Unit Terpasang <span class="blank-note">sheet Trend Terpasang · tb_trend</span>
          <span class="tr-ctl"><select class="tr-scope" id="${pfx}-tr-scope" title="Cakupan wilayah"></select>
          <span class="seg tr-seg" id="${pfx}-tr-seg" role="tablist"><button type="button" data-g="day">Harian</button><button type="button" data-g="month">Bulanan</button></span></span>
        </h3>
        <div class="ov-tl-kpis" id="${pfx}-tr-kpis"></div>
        <div class="chart-box tl"><canvas id="${pfx}-tr-c"></canvas></div>
        <div class="ov-tl-foot" id="${pfx}-tr-foot"></div>
      </div>`;
  }
  function trendSnapshotUrl(fromCache) {
    const u = ((localStorage.getItem('fs_write_url') || (APP_CONFIG.writeApi && APP_CONFIG.writeApi.url) || '')).trim();
    const src = APP_CONFIG.trendSnapshotSrc ? APP_CONFIG.trendSnapshotSrc(!!fromCache) : (fromCache ? 'buka' : 'sync');
    return u ? u + (u.includes('?') ? '&' : '?') + 'action=snapshot&src=' + encodeURIComponent(src) : '';
  }
  // catat jumlah unit terpasang hari ini ke sheet Trend Terpasang (Apps Script; tanpa PIN, 1 baris per tanggal). Gagal → diabaikan (data lain tetap tampil)
  async function snapshotTrend(force, fromCache) {
    const u = trendSnapshotUrl(fromCache); if (!u || !navigator.onLine) return null;
    // Setiap pemuatan halaman dulu menulis ke spreadsheet (kuota Apps Script & baris trend terus ter-update).
    // Sekarang: maksimal sekali per jam per perangkat, atau saat pengguna menekan ⟳ Sync.
    const KEY = 'fs_trend_snap_at', last = Number(localStorage.getItem(KEY) || 0);
    if (!force && Date.now() - last < 3600000) return null;
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 12000);
      const r = await fetch(u, { redirect: 'follow', signal: ctrl.signal, cache: 'no-store' }); clearTimeout(t);
      const j = await r.json().catch(() => null);
      if (j && j.ok) { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }
      return j;
    } catch (e) { console.warn('[trend] snapshot gagal:', e.message); return null; }
  }
  function trendSeries() {
    const T = RAW.trend; if (!T || T.error || !T.rows.length) return { pts: [], scopes: [] };
    const H = T.headers, hT = altKey(H, 'Tanggal') || 'Tanggal';
    const skip = new Set([hT, 'Sumber', 'Waktu Catat'].map(x => x.toLowerCase()));
    const scopes = H.filter(h => !skip.has(String(h).toLowerCase()));
    const byDay = new Map();
    T.rows.forEach(r => { const d = tlParseDate(r[hT]); if (!d) return; const k = tlKey(d, 'day'); byDay.set(k, { d, r }); }); // baris terakhir per tanggal menang
    const pts = [...byDay.values()].sort((a, b) => a.d - b.d);
    return { pts, scopes };
  }
  function renderTrend(pfx) {
    const card = $(pfx + '-tr-card'); if (!card) return;
    const { pts, scopes } = trendSeries();
    const sel = $(pfx + '-tr-scope');
    if (sel) {
      const want = scopes.length ? scopes : ['Total', 'AW08-AW15'];
      const label = h => h === 'Total' ? 'Semua wilayah (Total)' : h === 'AW08-AW15' ? 'AW08–AW15' : 'Wil ' + h;
      const cur = want.includes(TR.scope) ? TR.scope : (want.includes('AW08-AW15') ? 'AW08-AW15' : want[0]);
      if (sel.dataset.sig !== want.join('|')) { sel.innerHTML = want.map(h => `<option value="${esc(h)}">${esc(label(h))}</option>`).join(''); sel.dataset.sig = want.join('|'); }
      sel.value = cur; TR.scope = cur;
      card.querySelectorAll('.tr-seg button').forEach(b => b.classList.toggle('on', b.dataset.g === TR.group));
    }
    const num = v => { const n = parseFloat(String(v ?? '').replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : null; };
    const vals = pts.map(p => ({ d: p.d, v: num(p.r[TR.scope]), src: p.r['Sumber'] || '' })).filter(x => x.v !== null);
    const ctx = $(pfx + '-tr-c'), cid = pfx + '-tr-c'; if (!ctx || typeof Chart === 'undefined') return;
    let ph = ctx.parentElement.querySelector('.empty');
    const T = RAW.trend;
    if (!vals.length) {
      if (charts[cid]) { try { charts[cid].destroy(); } catch (e) {} delete charts[cid]; }
      if (!ph) { ph = document.createElement('div'); ph.className = 'empty chart-empty'; ctx.parentElement.appendChild(ph); }
      ph.innerHTML = T && T.error ? 'Sheet "Trend Terpasang" belum bisa dibaca: ' + esc(T.error) : 'Belum ada catatan harian.<br><small>Baris pertama terisi otomatis saat Code.gs v17 aktif (snapshot saat Sync / trigger harian 23:00).</small>';
      ctx.hidden = true; $(pfx + '-tr-kpis').innerHTML = ''; $(pfx + '-tr-foot').innerHTML = ''; return;
    }
    if (ph) ph.remove(); ctx.hidden = false;
    // KPI: terkini, perubahan vs catatan sebelumnya, tertinggi, terendah (dalam cakupan terpilih)
    const last = vals[vals.length - 1], prev = vals.length > 1 ? vals[vals.length - 2] : null;
    const mx = vals.reduce((a, b) => b.v >= a.v ? b : a, vals[0]), mn = vals.reduce((a, b) => b.v <= a.v ? b : a, vals[0]);
    const delta = prev ? last.v - prev.v : 0, dl = tlLabel(tlKey(last.d, 'day'), 'day');
    const first = vals[0], since30 = vals.filter(x => (last.d - x.d) / 86400000 <= 30)[0];
    $(pfx + '-tr-kpis').innerHTML = [
      { v: fmt(last.v), l: 'Terpasang terkini', s: dl + (last.src ? ' · ' + esc(last.src) : '') },
      { v: (delta > 0 ? '+' : '') + fmt(delta), l: 'vs catatan sebelumnya', s: prev ? tlLabel(tlKey(prev.d, 'day'), 'day') + ' → ' + dl : 'baru 1 catatan', cls: delta > 0 ? 'up' : delta < 0 ? 'down' : '' },
      { v: fmt(mx.v), l: 'Puncak', s: tlLabel(tlKey(mx.d, 'day'), 'day') },
      { v: fmt(mn.v), l: 'Terendah', s: tlLabel(tlKey(mn.d, 'day'), 'day') },
      { v: (since30 && last.v - since30.v > 0 ? '+' : '') + fmt(since30 ? last.v - since30.v : 0), l: 'Perubahan 30 hari', s: since30 ? 'sejak ' + tlLabel(tlKey(since30.d, 'day'), 'day') : '—', cls: since30 && last.v - since30.v > 0 ? 'up' : since30 && last.v - since30.v < 0 ? 'down' : '' },
    ].map(x => `<div class="${x.cls || ''}"><b>${x.v}</b><span>${x.l}</span><small>${x.s}</small></div>`).join('');
    let labels = [], data = [], extra = [], type = 'line';
    if (TR.group === 'month') {
      type = 'bar';
      const m = new Map();
      vals.forEach(x => { const k = tlKey(x.d, 'month'); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
      [...m.keys()].sort().forEach(k => { const a = m.get(k), s = a.reduce((t, x) => t + x.v, 0); labels.push(tlLabel(k, 'month')); data.push(Math.round(s / a.length * 10) / 10); extra.push({ n: a.length, min: Math.min(...a.map(x => x.v)), max: Math.max(...a.map(x => x.v)), end: a[a.length - 1].v }); });
    } else {
      const maxN = 180, shown = vals.slice(-maxN);
      labels = shown.map(x => tlLabel(tlKey(x.d, 'day'), 'day')); data = shown.map(x => x.v); extra = shown.map(x => ({ src: x.src }));
    }
    const tc = themeColors(), ex = charts[cid];
    if (ex && ex.canvas === ctx && ctx.isConnected && ex._t === 'trend-' + type) { ex.data.labels = labels; ex.data.datasets[0].data = data; ex._extra = extra; ex.data.datasets[0].label = (TR.group === 'month' ? 'Rata-rata terpasang · ' : 'Unit terpasang · ') + TR.scope; ex.update(); }
    else {
      if (ex) { try { ex.destroy(); } catch (e) {} }
      const ch = new Chart(ctx, {
        type,
        data: { labels, datasets: [{ label: (TR.group === 'month' ? 'Rata-rata terpasang · ' : 'Unit terpasang · ') + TR.scope, data, borderColor: '#16845d', backgroundColor: type === 'bar' ? '#4aa982' : 'rgba(22,132,93,.14)', hoverBackgroundColor: '#16845d', fill: type === 'line', tension: .25, stepped: false, pointRadius: data.length > 60 ? 0 : 3, pointHoverRadius: 5, borderWidth: 2.2, borderRadius: 6, borderSkipped: false, maxBarThickness: 40 }] },
        options: {
          responsive: true, maintainAspectRatio: false, locale: 'id-ID', animation: CHART_ANIMATION, devicePixelRatio: CHART_PIXEL_RATIO, interaction: { intersect: false, mode: 'index' },
          plugins: {
            legend: { display: true, position: 'top', align: 'end', labels: { color: tc.text, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', padding: 12, font: { size: 11, weight: '600' } } },
            tooltip: { backgroundColor: 'rgba(16,26,47,.92)', padding: 10, cornerRadius: 10, titleFont: { weight: '700' },
              callbacks: { label: c => ' ' + c.dataset.label + ': ' + fmt(c.parsed.y, TR.group === 'month' ? 1 : 0) + ' unit',
                afterBody: items => { const e = (charts[cid] || {})._extra?.[items[0].dataIndex]; if (!e) return []; return TR.group === 'month' ? ['', e.n + ' catatan · terendah ' + fmt(e.min) + ' · tertinggi ' + fmt(e.max) + ' · akhir bulan ' + fmt(e.end)] : (e.src ? ['', 'Sumber: ' + e.src] : []); } } }
          },
          scales: {
            x: { ticks: { color: tc.text, maxRotation: 45, autoSkip: true, maxTicksLimit: 16, font: { size: 11 } }, grid: { display: false }, border: { display: false } },
            y: { beginAtZero: true, title: { display: true, text: 'Unit terpasang', color: tc.text, font: { size: 11 } }, ticks: { color: tc.text, precision: 0, font: { size: 11 } }, grid: { color: tc.grid }, border: { display: false } }
          }
        }
      });
      ch._t = 'trend-' + type; ch._extra = extra; charts[cid] = ch;
    }
    const nDays = Math.round((last.d - first.d) / 86400000) + 1;
    $(pfx + '-tr-foot').innerHTML = `<b>${fmt(vals.length)}</b> catatan harian · rentang <b>${tlLabel(tlKey(first.d, 'day'), 'day')}</b> – <b>${dl}</b> (${fmt(nDays)} hari)` +
      (TR.group === 'month' ? ' · nilai bulanan = rata-rata catatan harian (arahkan kursor untuk terendah/tertinggi/akhir bulan)' : (vals.length > 180 ? ' · menampilkan 180 catatan terakhir' : '')) +
      ' · pencatatan otomatis: trigger harian 23:00, saat Sync, serta setelah Pasang Unit / Tarik ke Bengkel.';
  }
  function renderTrendAll() {
    if (currentTab === 'overview') scheduleChartWork('ov-tr-c', () => renderTrend('ov'));
    else if (currentTab === 'detail') scheduleChartWork('detail-tr-c', () => renderTrend('detail'));
  }
  document.addEventListener('click', e => { const b = e.target.closest('.tr-seg button'); if (!b) return; TR.group = b.dataset.g; renderTrendAll(); });
  document.addEventListener('change', e => { const sel = e.target.closest('.tr-scope'); if (!sel) return; TR.scope = sel.value; renderTrendAll(); });

  /* ---------- overview: pemasangan engine per tanggal (kolom Tanggal sheet Detail Terpasang) ---------- */
  let tlGroup = 'day';
  const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function tlParseDate(v) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '').trim()); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function tlKey(d, g) {
    if (g === 'month') return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    if (g === 'week') { const x = new Date(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function tlLabel(k, g) {
    const [y, m, dd] = k.split('-').map(Number);
    if (g === 'month') return MONTHS_ID[m - 1] + ' ' + y;
    if (g === 'week') return 'Mg ' + dd + ' ' + MONTHS_ID[m - 1] + (g === 'week' && m === 1 && dd <= 7 ? ' ' + y : '');
    return dd + ' ' + MONTHS_ID[m - 1] + (y !== new Date().getFullYear() ? ' ' + String(y).slice(2) : '');
  }
  function renderTimeline() {
    const card = $('ov-tl-card'); if (!card) return;
    const D = RAW.detail; const rows = D && !D.error ? D.rows : [];
    const hT = altKey(D?.headers || [], 'Tanggal') || 'Tanggal', hE = altKey(D?.headers || [], 'Kode Engine') || 'Kode Engine', hL = altKey(D?.headers || [], 'Lokasi') || 'Lokasi', hW = altKey(D?.headers || [], 'Wil') || 'Wil';
    const dated = rows.map(r => ({ r, d: tlParseDate(r[hT]) })).filter(x => x.d).sort((a, b) => a.d - b.d);
    const noDate = rows.length - dated.length;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dayMs = 86400000, ago = n => dated.filter(x => (today - x.d) / dayMs <= n && x.d <= today).length;
    const last = dated[dated.length - 1], lastDay = last ? dated.filter(x => +x.d === +last.d) : [];
    $('ov-tl-kpis').innerHTML = [
      { v: fmt(dated.length), l: 'Engine terpasang (ada tanggal)', s: noDate ? noDate + ' baris tanpa tanggal' : 'semua baris bertanggal' },
      { v: fmt(ago(7)), l: 'Pemasangan 7 hari terakhir', s: 'sejak ' + tlLabel(tlKey(new Date(today - 6 * dayMs), 'day'), 'day') },
      { v: fmt(ago(30)), l: 'Pemasangan 30 hari terakhir', s: fmt(ago(90)) + ' dalam 90 hari' },
      { v: last ? tlLabel(tlKey(last.d, 'day'), 'day') : '—', l: 'Pemasangan terakhir', s: last ? lastDay.length + ' unit · ' + lastDay.slice(0, 3).map(x => esc(x.r[hE] || x.r[hL] || '')).join(', ') + (lastDay.length > 3 ? ' …' : '') : 'belum ada tanggal' },
    ].map(x => `<div><b>${x.v}</b><span>${x.l}</span><small>${x.s}</small></div>`).join('');
    // agregasi per periode + kumulatif (timeline kontinu agar hari/minggu/bulan tanpa pemasangan tetap terlihat 0)
    const per = new Map(); dated.forEach(x => { const k = tlKey(x.d, tlGroup); per.set(k, (per.get(k) || 0) + 1); });
    const keys = [];
    if (dated.length) {
      let c = new Date(dated[0].d); const end = today > last.d ? today : last.d;
      if (tlGroup === 'month') c.setDate(1); if (tlGroup === 'week') c.setDate(c.getDate() - (c.getDay() + 6) % 7);
      let guard = 0;
      while (c <= end && guard++ < 2000) { keys.push(tlKey(c, tlGroup)); if (tlGroup === 'month') c.setMonth(c.getMonth() + 1); else c.setDate(c.getDate() + (tlGroup === 'week' ? 7 : 1)); }
    }
    // batasi panjang sumbu agar tetap terbaca: harian 120 titik terakhir, mingguan 78, bulanan 36
    const maxN = tlGroup === 'day' ? 120 : tlGroup === 'week' ? 78 : 36;
    const shown = keys.slice(-maxN), hidden = keys.length - shown.length;
    let cum = 0; keys.slice(0, hidden).forEach(k => { cum += per.get(k) || 0; });
    const bars = [], line = [];
    shown.forEach(k => { const n = per.get(k) || 0; cum += n; bars.push(n); line.push(cum); });
    const labels = shown.map(k => tlLabel(k, tlGroup));
    const detailOf = k => dated.filter(x => tlKey(x.d, tlGroup) === k).map(x => (x.r[hE] || '?') + '@' + (x.r[hL] || '?') + (x.r[hW] ? ' (' + x.r[hW] + ')' : ''));
    const ctx = $('ov-c5'); if (!ctx || typeof Chart === 'undefined') return;
    const tc = themeColors();
    let ph = ctx.parentElement.querySelector('.empty');
    if (!shown.length) { if (charts['ov-c5']) { try { charts['ov-c5'].destroy(); } catch (e) {} delete charts['ov-c5']; } if (!ph) { ph = document.createElement('div'); ph.className = 'empty chart-empty'; ctx.parentElement.appendChild(ph); } ph.textContent = 'Belum ada tanggal pemasangan yang valid'; ctx.hidden = true; $('ov-tl-foot').textContent = ''; return; }
    if (ph) ph.remove(); ctx.hidden = false;
    const ex = charts['ov-c5'];
    if (ex && ex.canvas === ctx && ctx.isConnected) { ex.data.labels = labels; ex.data.datasets[0].data = bars; ex.data.datasets[1].data = line; ex._keys = shown; ex.update(); }
    else {
      if (ex) { try { ex.destroy(); } catch (e) {} }
      const ch = new Chart(ctx, {
        type: 'bar',
        data: { labels, datasets: [
          { type: 'bar', label: 'Pemasangan', data: bars, backgroundColor: '#267dca', hoverBackgroundColor: '#3563e9', borderRadius: 6, borderSkipped: false, maxBarThickness: 34, yAxisID: 'y', order: 2 },
          { type: 'line', label: 'Kumulatif terpasang', data: line, borderColor: '#16845d', backgroundColor: 'rgba(22,132,93,.12)', fill: true, tension: .3, pointRadius: 2, pointHoverRadius: 5, borderWidth: 2.2, yAxisID: 'y2', order: 1 },
        ] },
        options: {
          responsive: true, maintainAspectRatio: false, locale: 'id-ID', animation: CHART_ANIMATION, devicePixelRatio: CHART_PIXEL_RATIO,
          interaction: { intersect: false, mode: 'index' },
          plugins: {
            legend: { display: true, position: 'top', align: 'end', labels: { color: tc.text, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', padding: 12, font: { size: 11, weight: '600' } } },
            tooltip: { backgroundColor: 'rgba(16,26,47,.92)', padding: 10, cornerRadius: 10, titleFont: { weight: '700' }, displayColors: true,
              callbacks: { label: c => ' ' + c.dataset.label + ': ' + fmt(c.parsed.y) + ' unit',
                afterBody: items => { const k = (charts['ov-c5'] || {})._keys?.[items[0].dataIndex]; const ls = k ? detailOf(k) : []; return ls.length ? ['', ...ls.slice(0, 8), ls.length > 8 ? '… +' + (ls.length - 8) + ' lagi' : ''].filter(x => x !== '') : []; } } }
          },
          scales: {
            x: { ticks: { color: tc.text, maxRotation: 45, autoSkip: true, maxTicksLimit: 18, font: { size: 11 } }, grid: { display: false }, border: { display: false } },
            y: { beginAtZero: true, position: 'left', title: { display: true, text: 'Pemasangan', color: tc.text, font: { size: 11 } }, ticks: { color: tc.text, precision: 0, font: { size: 11 } }, grid: { color: tc.grid }, border: { display: false } },
            y2: { beginAtZero: true, position: 'right', title: { display: true, text: 'Kumulatif', color: tc.text, font: { size: 11 } }, ticks: { color: tc.text, precision: 0, font: { size: 11 } }, grid: { drawOnChartArea: false }, border: { display: false } }
          }
        }
      });
      ch._t = 'timeline'; ch._keys = shown; charts['ov-c5'] = ch;
    }
    const busiest = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
    $('ov-tl-foot').innerHTML = `Rentang data <b>${tlLabel(tlKey(dated[0].d, 'day'), 'day')}</b> – <b>${tlLabel(tlKey(last.d, 'day'), 'day')}</b>${hidden ? ` · menampilkan ${shown.length} periode terakhir (${hidden} periode sebelumnya terakumulasi dalam garis kumulatif)` : ''}${busiest ? ` · pemasangan terbanyak: <b>${tlLabel(busiest[0], tlGroup)}</b> (${busiest[1]} unit)` : ''}${noDate ? ` · <b>${noDate}</b> baris tanpa tanggal tidak dihitung` : ''}. Arahkan kursor/ketuk batang untuk melihat kode engine yang dipasang.`;
  }
  document.addEventListener('click', e => { const b = e.target.closest('#ov-tl-seg button'); if (!b) return; tlGroup = b.dataset.g; document.querySelectorAll('#ov-tl-seg button').forEach(x => x.classList.toggle('on', x === b)); renderTimeline(); });

  /* ---------- overview ---------- */
  function renderOverview() {
    const d = RAW.detail?.rows || [], s = RAW.sumber?.rows || [], m = RAW.mesin?.rows || [], ir = RAW.irrigator?.rows || [];
    const su = RAW.sumur && !RAW.sumur.error ? RAW.sumur.rows : [];
    const wilH = altKey(RAW.detail?.headers || [], 'Wil') || 'Wil', tglH = altKey(RAW.detail?.headers || [], 'Tanggal') || 'Tanggal';
    const isAW = w => /^AW(0[89]|1[0-5])$/i.test(String(w || '').trim());
    const d30 = Date.now() - 30 * 864e5, recent = d.filter(r => /^\d{4}-\d{2}-\d{2}/.test(r[tglH] || '') && new Date(r[tglH]).getTime() >= d30).length;
    const nAW = d.filter(r => isAW(r[wilH])).length, nWil = uniq(d, wilH).length;
    const lebung = s.filter(x => isTrue(x['Jenis Sumber Air'], /reservoir|lebung/i)).length, deep = s.filter(x => isTrue(x['Jenis Sumber Air'], /deep|sumur/i)).length, adaPompa = s.filter(x => /deep|sumur|bor/i.test(x['Jenis Sumber Air'] || '') && /ada/i.test(x['Pompa'] || '')).length, pg2 = s.filter(x => /^pg\s*2$/i.test(String(x['PG'] || '').trim())).length;
    const vol = sum(s, 'Volume Real Ukur (Overflow Terbuka)');
    const suAct = su.filter(x => x['Status Catatan'] === 'Aktif'), suAkt = suAct.length, suOver = suAct.filter(x => Number(x['Hari Sejak Maintenance']) > 180).length, suPipa = avgStr(suAct, 'Jumlah Pipa Kolom (Batang)'), suBekas = suAct.filter(x => Number(x['Komponen Bekas/Repair']) > 0).length;
    const PM = pipaModel(), poor = (PM.cond.Poor || 0) + (PM.cond.Reject || 0);
    const kond = arr => { const c = count(arr, 'Kondisi Komponen'); const g = k => (c.find(x => x[0] === k) || [0, 0])[1]; return { A: g('A'), B: g('B'), C: g('C'), none: g('(kosong)') }; };
    const mK = kond(m), iK = kond(ir), st = (arr, re) => arr.filter(x => isTrue(x['Status'], re)).length;
    const mPas = st(m, /terpasang/i), mSby = st(m, /standby/i), iPas = st(ir, /terpasang/i), iRsk = st(ir, /rusak/i), iSby = st(ir, /standby/i);
    const PD = pendModel(), bAct = PD.bRows.filter(r => !PD.isFada(r[PD.bNopol])).length, tVol = PD.okA ? PD.aRows.reduce((a, r) => { const n = numv(r, PD.aVol); return a + (isNaN(n) ? 0 : n); }, 0) : 0;
    const card = x => `<button type="button" class="pend-card ov-card" style="--c:${mapLegacyColor(x.c)}" data-t="${x.t}" title="Buka tab ${esc(x.l)}">
        <div class="pc-head"><span class="pc-ico">${uiIcon(x.i)}</span><span class="pc-note">${esc(x.note || '')}</span></div>
        <div class="pc-val">${x.v}</div><div class="pc-lbl">${esc(x.l)}</div>
        <div class="pc-stats">${x.st.map(([b, l, cls]) => `<div class="${cls || ''}"><b>${b}</b><span>${esc(l)}</span></div>`).join('')}</div>
        <div class="pc-cta">Buka tab ${esc(x.l)} →</div></button>`;
    const K1 = [
      { l: 'Unit Terpasang', v: fmt(d.length), i: '🚜', c: '#bd7b18', t: 'detail', note: 'Detail Terpasang', st: [[fmt(nAW), 'di AW08–AW15'], [fmt(nWil), 'wilayah aktif'], [fmt(recent), 'dipasang 30 hari terakhir', recent ? '' : 'muted'], [fmt(d.length - nAW), 'BANANA / GUAVA / lainnya', 'muted']] },
      { l: 'Sumber Air', v: fmt(s.length), i: '🌊', c: '#267dca', t: 'sumber', note: pg2 ? 'PG2 ' + fmt(pg2) + ' titik' : 'semua PG', st: [[fmt(lebung), 'lebung / reservoir'], [fmt(deep), 'deep well'], [fmt(adaPompa), 'sumur ada pompa'], [fmt(vol) + ' m³', 'volume real ukur']] },
      { l: 'Sumur Bor', v: fmt(suAkt), i: '🛢️', c: '#0e938b', t: 'sumur', note: fmt(su.length) + ' catatan · ' + fmt(su.length - suAkt) + ' riwayat', st: [[suPipa === '–' ? '–' : suPipa + ' btg', 'rata-rata pipa kolom'], [fmt(suBekas), 'pakai komponen bekas', suBekas ? 'warn' : ''], [fmt(suOver), 'maintenance > 180 hari', suOver ? 'warn' : ''], [fmt(adaPompa - suAkt > 0 ? adaPompa - suAkt : 0), 'ber-pompa tanpa catatan', adaPompa - suAkt > 0 ? 'warn' : 'muted']] },
      { l: 'Pipa', v: fmt(PM.grand), i: '🔩', c: '#7c3aed', t: 'pipa', note: 'batang · ' + PM.places.length + ' penempatan', st: [[fmt(PM.cond.Good || 0), 'baik'], [fmt(PM.cond.Average || 0), 'cukup'], [fmt(poor), 'buruk / afkir', poor ? 'warn' : ''], [PM.graded ? Math.round(poor / PM.graded * 100) + '%' : '–', 'buruk/afkir dari yang dinilai', 'muted']] },
    ];
    const K2 = [
      { l: 'Mesin', v: fmt(m.length), i: '⚙️', c: '#cf4f63', t: 'mesin', note: fmt(uniq(m, 'Asal Mesin').length) + ' asal mesin', st: [[fmt(mPas), 'terpasang'], [fmt(mSby), 'standby'], [fmt(mK.A), 'kondisi A (baik)'], [fmt(mK.B + mK.C), 'kondisi B / C', (mK.B + mK.C) ? 'warn' : '']] },
      { l: 'Irrigator', v: fmt(ir.length), i: '💦', c: '#16845d', t: 'irrigator', note: fmt(uniq(ir, 'WILAYAH').length) + ' wilayah', st: [[fmt(iPas), 'terpasang'], [fmt(iSby), 'standby'], [fmt(iRsk), 'rusak', iRsk ? 'warn' : ''], [fmt(iK.B + iK.C), 'kondisi B / C', (iK.B + iK.C) ? 'warn' : '']] },
      { l: 'Unit Pendukung', v: fmt(PD.pRows.length), i: '🚛', c: '#7f8da8', t: 'pendukung', note: PD.wil.length + ' wilayah · ' + PD.jenis.length + ' jenis', st: [[fmt(PD.aRows.length), 'tangki air'], [tVol ? fmt(tVol) + ' L' : '–', 'kapasitas tangki'], [fmt(bAct), 'unit bergerak aktif'], [fmt(PD.bRows.length - bAct), 'dilelang (FADA)', 'muted']] },
    ];
    $('ov-kpis').innerHTML = K1.map(card).join('');
    $('ov-kpis2').innerHTML = K2.map(card).join('');
    const nz = a => a.filter(x => x[0] !== '(kosong)');
    scheduleChartWork('ov-c1', () => {
      const wils = nz(count(d, wilH)).map(x => x[0]).sort((a, b) => String(a).localeCompare(String(b), 'id', { numeric: true }));
      const jen = nz(count(d, 'Jenis Engine')).map(x => x[0]);
      if (wils.length && jen.length) drawStacked('ov-c1', wils, jen.map((j, i) => ({ label: j, data: wils.map(w => d.filter(r => r[wilH] === w && r['Jenis Engine'] === j).length), backgroundColor: PALETTE[(i + 1) % PALETTE.length] })), 'unit');
      else drawChart('ov-c1', 'bar', nz(count(d, wilH)));
    });
    scheduleChartWork('ov-c2', () => drawChart('ov-c2', 'doughnut', nz(count(d, 'Jenis Engine'))));
    scheduleChartWork('ov-c3', () => drawChart('ov-c3', 'doughnut', nz(count(s, 'Jenis Sumber Air'))));
    scheduleChartWork('ov-c4', () => drawChart('ov-c4', 'doughnut', nz(count(ir, 'Status')), 12, { Terpasang: '#16845d', Standby: '#267dca', Rusak: '#cf4f63' }));
    scheduleChartWork('ov-tr-c', () => renderTrend('ov'));
    scheduleChartWork('ov-c5', renderTimeline);
    const wil = count(d, wilH).filter(x => x[0] !== '(kosong)').slice(0, 12), mx = wil[0]?.[1] || 1;
    $('ov-wil').innerHTML = wil.map(([w, n], i) => `<li><em>${i + 1}</em><b>${esc(w)}</b><div class="sb-bar"><span style="width:${n / mx * 100}%;background:${isAW(w) ? '#267dca' : '#bd7b18'}"></span></div><span>${n}</span></li>`).join('') || '<li class="empty">Belum ada data</li>';
    const segRow = (label, total, parts) => `<div class="ov-kd"><div class="ov-kd-h"><b>${label}</b><span>${fmt(total)} unit</span></div><div class="sb-seg">${parts.filter(p => p[1]).map(p => `<i style="flex:${p[1]};background:${p[2]}" title="${esc(p[0])}: ${p[1]}"></i>`).join('')}</div><div class="ov-kd-l">${parts.map(p => `<span><i style="background:${p[2]}"></i>${esc(p[0])} <b>${fmt(p[1])}</b></span>`).join('')}</div></div>`;
    $('ov-kondisi').innerHTML =
      segRow('⚙️ Mesin — kondisi komponen', m.length, [['A · Baik', mK.A, '#16845d'], ['B · Perlu perhatian', mK.B, '#d99b32'], ['C · Perlu perbaikan', mK.C, '#cf4f63'], ['Belum dinilai', mK.none, '#d7e2f2']]) +
      segRow('⚙️ Mesin — status', m.length, [['Terpasang', mPas, '#16845d'], ['Standby', mSby, '#267dca'], ['Lainnya', m.length - mPas - mSby, '#c1cee1']]) +
      segRow('💦 Irrigator — kondisi komponen', ir.length, [['A · Baik', iK.A, '#16845d'], ['B · Perlu perhatian', iK.B, '#d99b32'], ['C · Perlu perbaikan', iK.C, '#cf4f63'], ['Belum dinilai', iK.none, '#d7e2f2']]) +
      segRow('💦 Irrigator — status', ir.length, [['Terpasang', iPas, '#16845d'], ['Standby', iSby, '#267dca'], ['Rusak', iRsk, '#cf4f63'], ['Lainnya', ir.length - iPas - iSby - iRsk, '#c1cee1']]);
    renderPipaResume();
    renderPendResume();
  }
  $('ov-kpis2').addEventListener('click', e => { const c = e.target.closest('[data-t]'); if (c) switchTab(c.dataset.t); });
  $('ov-kpis').addEventListener('click', e => { const c = e.target.closest('[data-t]'); if (c) switchTab(c.dataset.t); });


  /* ---------- SUMUR BOR: ringkasan analisa (tata letak kartu) ---------- */
  const SUMUR_ST_C = { 'Siap Operasi': '#16845d', 'Siap Standby': '#267dca', 'Kosong Standby': '#bd7b18', 'Kosong Operasi': '#cf4f63' };
  function renderSumurResume(rows) {
    const el = $('sumur-resume'); if (!el) return;
    const all = RAW.sumur.rows, meta = RAW.sumur.meta || {}, S = RAW.sumber && !RAW.sumber.error ? RAW.sumber.rows : [];
    if (!all.length) { el.innerHTML = '<div class="card"><h3>Resume Analisa Sumur Bor</h3><div class="empty">Belum ada data pada sheet Pompa Sumur</div></div>'; return; }
    const n = rows.length, lokH = meta.lokH, tglH = meta.tglH;
    const num = (r, h) => { const v = parseFloat(String(r[h] || '').replace(',', '.')); return isFinite(v) ? v : null; };
    const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
    const chipLok = (x, label) => `<span class="chip chip-gray clickable" data-lok="${esc(x[lokH] || '')}" title="Buka detail">${esc(label || x[lokH])}</span>`;
    const lokList = (arr, f, max = 10) => arr.slice(0, max).map(x => chipLok(x, f ? f(x) : x[lokH])).join(' ') + (arr.length > max ? ` <small class="more">+${arr.length - max} lagi</small>` : '');
    const bar = (v, max, c) => `<div class="sb-bar"><span style="width:${max ? Math.max(2, v / max * 100) : 0}%;background:${c || 'var(--g500)'}"></span></div>`;
    const dist = (key, unit) => { const e = count(rows, key).filter(x => x[0] !== '(kosong)').sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'id', { numeric: true })); const mx = Math.max(1, ...e.map(x => x[1])); return e.length ? e.map(([v, c]) => `<li><b>${esc(v)}${unit ? ' ' + unit : ''}</b>${bar(c, mx)}<span>${c}</span></li>`).join('') : '<li class="muted">belum diisi</li>'; };
    const facet = key => { const e = count(rows, key).filter(x => x[0] !== '(kosong)'); return e.length ? e.map(([v, c]) => `<span class="chip chip-gray">${esc(v)} <b>${c}</b></span>`).join(' ') : '<span class="muted">belum diisi</span>'; };

    // --- per wilayah × status sumber air ---
    const wils = [...new Set(rows.map(r => r['Wilayah']).filter(Boolean))].sort();
    const sts = [...new Set(rows.map(r => r['Status (Sumber Air)'] || 'Tidak diketahui'))].sort((a, b) => (Object.keys(SUMUR_ST_C).indexOf(a) + 99) - (Object.keys(SUMUR_ST_C).indexOf(b) + 99) || a.localeCompare(b));
    const stDs = sts.map((st, i) => ({ label: st, data: wils.map(w => rows.filter(r => r['Wilayah'] === w && (r['Status (Sumber Air)'] || 'Tidak diketahui') === st).length), backgroundColor: SUMUR_ST_C[st] || PALETTE[i % PALETTE.length] }));
    const stTot = sts.map(st => [st, rows.filter(r => (r['Status (Sumber Air)'] || 'Tidak diketahui') === st).length]);

    // --- kondisi komponen ---
    const comps = (meta.condCols || []).map(h => { const lab = h.replace(/^kondisi\s+/i, '').trim(); const v = rows.map(r => String(r[h] || '').trim()); const baru = v.filter(x => /baru/i.test(x)).length, bekas = v.filter(x => /bekas/i.test(x)).length, rep = v.filter(x => /repair|rusak/i.test(x)).length, kosong = v.filter(x => !x).length, lain = n - baru - bekas - rep - kosong; return { lab, baru, bekas, rep, kosong, lain, isi: n - kosong }; }).filter(c => c.isi > 0).sort((a, b) => (b.bekas + b.rep) - (a.bekas + a.rep));
    const compNoData = (meta.condCols || []).length - comps.length;
    const seg = (v, c, t) => v ? `<i style="flex:${v};background:${c}" title="${esc(t)}: ${v} (${pct(v, n)})"></i>` : '';
    const compRows = comps.map(c => `<tr><td class="cl">${esc(c.lab)}</td><td><div class="sb-seg">${seg(c.baru, '#16845d', 'Baru')}${seg(c.bekas, '#d99b32', 'Bekas')}${seg(c.rep, '#cf4f63', 'Repair')}${seg(c.lain, '#7f8da8', 'Lainnya')}${seg(c.kosong, '#d7e2f2', 'Belum diisi')}</div></td><td class="num g">${c.baru || '–'}</td><td class="num a">${c.bekas || '–'}</td><td class="num r">${c.rep || '–'}</td><td class="num m">${c.kosong || '–'}</td></tr>`).join('');

    // --- maintenance ---
    const days = rows.filter(x => x['Hari Sejak Maintenance'] !== '').map(x => ({ r: x, d: Number(x['Hari Sejak Maintenance']) }));
    const noDate = n - days.length;
    const buckets = [['≤ 90 hari', d => d <= 90, '#16845d'], ['91–180 hari', d => d > 90 && d <= 180, '#267dca'], ['181–270 hari', d => d > 180 && d <= 270, '#d99b32'], ['> 270 hari', d => d > 270, '#cf4f63']].map(([l, f, c]) => [l, days.filter(x => f(x.d)).length, c]);
    const bmax = Math.max(1, ...buckets.map(b => b[1]));
    const over = days.filter(x => x.d > 180).sort((a, b) => b.d - a.d).map(x => x.r);
    const sortedByDate = rows.filter(x => x[tglH]).sort((a, b) => String(b[tglH]).localeCompare(String(a[tglH])));
    const last = sortedByDate[0], first = sortedByDate[sortedByDate.length - 1];
    const months = count(sortedByDate, tglH).reduce((m, [d, c]) => { const k = String(d).slice(0, 7); m[k] = (m[k] || 0) + c; return m; }, {});
    const monthE = Object.entries(months).sort(); const mmax = Math.max(1, ...monthE.map(x => x[1]));
    const mLabel = ym => { const [y, m] = ym.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][+m - 1] + ' ' + y; };

    // --- relasi sumber air ---
    const linked = rows.filter(x => x['Kode Sumur']), unlinked = rows.filter(x => !x['Kode Sumur']);
    const hist = rows.filter(x => x['Status Catatan'] === 'Pompa sudah dipindah');
    const recorded = new Set(all.map(x => x[lokH]));
    const saPumps = S.filter(r => /deep|sumur|bor/i.test(r['Jenis Sumber Air'] || '') && /ada/i.test(r['Pompa'] || ''));
    const saNoRecord = saPumps.filter(r => !lokTokens(r['Lokasi']).some(c => recorded.has(c)) && !lokTokens(r['Kedekatan Lokasi']).some(c => recorded.has(c)));
    const relOk = !unlinked.length && !hist.length && !saNoRecord.length;

    // --- spesifikasi ---
    const spec = [['Jumlah Pipa Kolom (Batang)', 'batang', 'btg'], ['Kedalaman pompa (m)', 'm', 'm'], ['Kedalaman Sumur (m)', 'm', 'm'], ['Statistic Water Level (m)', 'm', 'm']].map(([h, u, su]) => { const v = rows.map(r => num(r, h)).filter(x => x !== null); return { h, u: su, n: v.length, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null }; });
    const specRows = spec.map(x => `<tr><td class="cl">${esc(x.h.replace(/\s*\(.*\)$/, ''))}</td><td class="num"><b>${x.avg === null ? '–' : fmt(Math.round(x.avg * 10) / 10, 1)}</b> ${x.u}</td><td class="num m">${x.min === null ? '–' : fmt(x.min)}</td><td class="num m">${x.max === null ? '–' : fmt(x.max)}</td><td class="num m">${x.n}/${n}</td></tr>`).join('');

    el.innerHTML = `
      <div class="sumur-row top">
        <div class="card"><h3>Pompa per Wilayah <span class="blank-note">status sumur menurut Sumber Air</span></h3>
          <div class="chart-box"><canvas id="sumur-cw"></canvas></div>
          <div class="sb-legend">${stTot.map(([st, c]) => `<span><i style="background:${SUMUR_ST_C[st] || '#7f8da8'}"></i>${esc(st)} <b>${c}</b></span>`).join('')}</div>
        </div>
        <div class="card"><h3>Kondisi Komponen Pompa <span class="blank-note">${fmt(n)} pompa · diurutkan dari komponen bekas/repair terbanyak</span></h3>
          ${comps.length ? `<div class="sb-tbl-wrap"><table class="sb-tbl"><thead><tr><th>Komponen</th><th style="width:38%">Komposisi</th><th class="num g">Baru</th><th class="num a">Bekas</th><th class="num r">Repair</th><th class="num m">Kosong</th></tr></thead><tbody>${compRows}</tbody></table></div>` : '<div class="empty">Tidak ada kolom kondisi komponen</div>'}
          <div class="sb-foot"><span><i style="background:#16845d"></i>Baru</span><span><i style="background:#d99b32"></i>Bekas</span><span><i style="background:#cf4f63"></i>Repair</span><span><i style="background:#d7e2f2"></i>Belum diisi</span>${compNoData ? `<span class="muted">· ${compNoData} komponen belum pernah diisi (${(meta.condCols || []).map(h => h.replace(/^kondisi\s+/i, '').trim()).filter(l => !comps.some(c => c.lab === l)).join(', ')})</span>` : ''}</div>
        </div>
      </div>
      <div class="sumur-row three">
        <div class="card"><h3>Spesifikasi Pompa</h3>
          <div class="sb-tbl-wrap"><table class="sb-tbl spec"><thead><tr><th>Ukuran</th><th class="num">Rata-rata</th><th class="num m">Min</th><th class="num m">Maks</th><th class="num m">Terisi</th></tr></thead><tbody>${specRows}</tbody></table></div>
          <div class="sb-facets">
            <div><span class="fl">Jenis / Merk</span>${facet('Jenis/Merk Pompa')}</div>
            <div><span class="fl">Model Pondasi</span>${facet('Model Pondasi')}</div>
            <div><span class="fl">Baut + Mur Pipa Kolom</span>${facet('Baut+Mur Pipa Kolom')}</div>
            <div><span class="fl">Kondisi Akhir Sumur</span>${facet('Kondisi Akhir Sumur')}</div>
          </div>
          <div class="sb-sub"><span class="fl">Sebaran jumlah pipa kolom</span><ul class="sb-list">${dist('Jumlah Pipa Kolom (Batang)', 'btg')}</ul></div>
        </div>
        <div class="card"><h3>Maintenance <span class="blank-note">${days.length ? 'tanggal terakhir per pompa' : 'belum ada tanggal'}</span></h3>
          <ul class="sb-list bucket">${buckets.map(([l, c, col]) => `<li><b>${l}</b>${bar(c, bmax, col)}<span>${c}</span></li>`).join('')}${noDate ? `<li class="muted"><b>Tanpa tanggal</b>${bar(noDate, bmax, '#c1cee1')}<span>${noDate}</span></li>` : ''}</ul>
          <div class="sb-kv">${last ? `<div><span>Terbaru</span><b>${esc(last[tglH])}</b><small>${esc(last[lokH])}</small></div><div><span>Terlama</span><b>${esc(first[tglH])}</b><small>${esc(first[lokH])}</small></div>` : ''}<div><span>Rata-rata</span><b>${days.length ? Math.round(days.reduce((a, x) => a + x.d, 0) / days.length) + ' hari' : '–'}</b><small>sejak maintenance</small></div></div>
          ${monthE.length ? `<div class="sb-sub"><span class="fl">Pompa dirawat per bulan</span><ul class="sb-list">${monthE.map(([m, c]) => `<li><b>${mLabel(m)}</b>${bar(c, mmax, '#267dca')}<span>${c}</span></li>`).join('')}</ul></div>` : ''}
          <div class="sb-sub"><span class="fl">${over.length ? '⏰ Lewat 180 hari — paling lama dulu' : '✓ Semua pompa dirawat dalam 6 bulan terakhir'}</span>${over.length ? '<div class="chips">' + lokList(over, x => x[lokH] + ' · ' + x['Hari Sejak Maintenance'] + ' hr', 12) + '</div>' : ''}</div>
        </div>
        <div class="card"><h3>Relasi dengan Sumber Air <span class="blank-note">${pct(linked.length, n)} lokasi dikenali</span></h3>
          <ul class="sb-check">
            <li class="${unlinked.length ? 'warn' : 'ok'}"><b>${unlinked.length ? '⚠️' : '✓'}</b><div><span>${unlinked.length ? unlinked.length + ' lokasi tidak ditemukan di sheet Sumber Air' : 'Semua lokasi cocok dengan sumur bor di Sumber Air'}</span>${unlinked.length ? '<div class="chips">' + lokList(unlinked) + '</div><small>Periksa ejaan kode lokasi (mis. 114E) di sheet Pompa Sumur.</small>' : ''}</div></li>
            <li class="${hist.length ? 'info' : 'ok'}"><b>${hist.length ? 'ℹ️' : '✓'}</b><div><span>${hist.length ? hist.length + ' catatan riwayat — pompa di sumur ini sudah dipindah' : 'Semua catatan masih berpompa menurut Sumber Air'}</span>${hist.length ? '<div class="chips">' + lokList(hist, x => x[lokH] + ' (' + (x['Pompa (Sumber Air)'] || 'kosong') + ')') + '</div><small>Tidak dihitung sebagai pompa aktif; dibiarkan sebagai riwayat.</small>' : ''}</div></li>
            <li class="${saNoRecord.length ? 'warn' : 'ok'}"><b>${saNoRecord.length ? '⚠️' : '✓'}</b><div><span>${saNoRecord.length ? saNoRecord.length + ' sumur "Ada Pompa" di Sumber Air belum punya catatan di sini' : 'Semua sumur ber-pompa (' + saPumps.length + ') sudah punya catatan'}</span>${saNoRecord.length ? '<div class="chips">' + saNoRecord.slice(0, 12).map(r => '<span class="chip chip-gray">' + esc(r['Kode Baru']) + ' · ' + esc(String(r['Lokasi']).trim()) + '</span>').join(' ') + (saNoRecord.length > 12 ? ' <small class="more">+' + (saNoRecord.length - 12) + ' lagi</small>' : '') + '</div><small>Gunakan tombol <b>Sinkron dari Sumber Air</b> di tabel bawah.</small>' : ''}</div></li>
          </ul>
          <div class="sb-kv"><div><span>Pompa aktif</span><b>${rows.filter(x => x['Status Catatan'] === 'Aktif').length}</b><small>dari ${n} catatan</small></div><div><span>Sumur ber-pompa</span><b>${saPumps.length}</b><small>di sheet Sumber Air</small></div><div><span>Status</span><b>${relOk ? 'Sinkron ✓' : 'Perlu cek'}</b><small>${relOk ? 'tidak ada selisih' : (unlinked.length + hist.length + saNoRecord.length) + ' temuan'}</small></div></div>
        </div>
      </div>`;
    el.onclick = e => { const c = e.target.closest('[data-lok]'); if (!c) return; const r = RAW.sumur.rows.find(x => x[lokH] === c.dataset.lok); if (r) showDetail('sumur', r._i); };
    requestAnimationFrame(() => { if (wils.length) drawStacked('sumur-cw', wils, stDs, 'pompa'); else noChart('sumur-cw', 'Wilayah'); });
  }
  // dipakai tab lain (Pindah Pompa): deskripsi ringkas pompa sumur untuk sebuah lokasi / kode sumur
  function sumurInfo(lokOrKode) {
    const s = RAW.sumur; if (!s || s.error) return null; const meta = s.meta || {}; const q = String(lokOrKode || '').trim().toUpperCase().replace(/\s+/g, '');
    const r = s.rows.find(x => x[meta.lokH] === q || x['Kode Sumur'] === q); if (!r) return null;
    const parts = (r._sumurParts || []);
    const desc = ['Pompa sumur ' + r[meta.lokH], r['Jenis/Merk Pompa'] ? String(r['Jenis/Merk Pompa']).trim() : '', r['Jumlah Pipa Kolom (Batang)'] ? r['Jumlah Pipa Kolom (Batang)'] + ' pipa kolom' : '', r['Kedalaman pompa (m)'] ? 'kedalaman pompa ' + r['Kedalaman pompa (m)'] + ' m' : '', r['Kedalaman Sumur (m)'] ? 'sumur ' + r['Kedalaman Sumur (m)'] + ' m' : '', r['Statistic Water Level (m)'] ? 'SWL ' + r['Statistic Water Level (m)'] + ' m' : '', r[meta.tglH] ? 'maint. ' + r[meta.tglH] : '', parts.length ? 'bekas/repair: ' + parts.join(', ') : 'komponen baru'].filter(Boolean).join(' · ');
    return { row: r, lokasi: r[meta.lokH], desc };
  }

  /* ---------- PIPA (matriks ringkasan: Placement × jenis × kondisi) ---------- */
  const PIPA_COND = ['Good', 'Average', 'Poor', 'Reject'];
  const PIPA_COND_C = { Good: '#16845d', Average: '#bd7b18', Poor: '#df7944', Reject: '#cf4f63' };
  const PIPA_COND_ID = { Good: 'Baik', Average: 'Cukup', Poor: 'Buruk', Reject: 'Afkir' };
  const pipaState = { place: new Set(), jenis: new Set() };
  let pipaCache = null;

  // Bangun model dari header secara otomatis:
  //  "Total <Jenis>" → daftar jenis; "<Jenis> <Good|Average|Poor|Reject>" → kondisi; "<Jenis> <lainnya>" → kategori (mis. 100M, >50M)
  function pipaModel(force) {
    if (pipaCache && !force && pipaCache.src === RAW.pipa) return pipaCache;
    const sh = RAW.pipa, H = (sh && sh.headers) || [], rows = (sh && !sh.error && sh.rows) || [];
    const norm = h => h.replace(/\s+/g, ' ').trim();
    const placeCol = H.find(h => /placement|penempatan|lokasi|wilayah/i.test(h)) || H[0];
    const grandCol = H.find(h => /^grand\s*total/i.test(norm(h)));
    const jenis = [];
    H.forEach(h => { const m = norm(h).match(/^total\s+(.+)$/i); if (m) jenis.push({ name: m[1].trim(), totalCol: h, cols: [] }); });
    H.forEach(h => {
      if (h === placeCol || h === grandCol || jenis.some(j => j.totalCol === h)) return;
      const n = norm(h); const j = jenis.filter(j => n.toLowerCase().startsWith(j.name.toLowerCase() + ' ')).sort((a, b) => b.name.length - a.name.length)[0];
      if (!j) return;
      const sub = n.slice(j.name.length).trim();
      const cond = PIPA_COND.find(c => c.toLowerCase() === sub.toLowerCase());
      j.cols.push({ col: h, sub: cond || sub, cond: cond || null });
    });
    const places = rows.map(r => {
      const o = { name: String(r[placeCol] || '').trim() || '(kosong)', row: r, jenis: {}, total: 0, totalSheet: numv(r, grandCol), cond: { Good: 0, Average: 0, Poor: 0, Reject: 0 }, graded: 0 };
      jenis.forEach(j => {
        const parts = {}; let t = 0;
        j.cols.forEach(c => { const v = numv(r, c.col); const n = isNaN(v) ? 0 : v; parts[c.sub] = n; t += n; if (c.cond) { o.cond[c.cond] += n; o.graded += n; } });
        o.jenis[j.name] = { parts, total: t, totalSheet: numv(r, j.totalCol) };
        o.total += t;
      });
      return o;
    });
    const byJenis = {}; jenis.forEach(j => { byJenis[j.name] = { total: 0, parts: {} }; j.cols.forEach(c => byJenis[j.name].parts[c.sub] = 0); });
    const cond = { Good: 0, Average: 0, Poor: 0, Reject: 0 }; let grand = 0, graded = 0;
    places.forEach(p => { grand += p.total; graded += p.graded; PIPA_COND.forEach(c => cond[c] += p.cond[c]); jenis.forEach(j => { const x = p.jenis[j.name]; byJenis[j.name].total += x.total; Object.keys(x.parts).forEach(k => byJenis[j.name].parts[k] += x.parts[k]); }); });
    const gradedJenis = jenis.filter(j => j.cols.some(c => c.cond)).map(j => j.name), ungradedJenis = jenis.filter(j => !j.cols.some(c => c.cond)).map(j => j.name);
    // Cek silang total di sheet vs penjumlahan komponen → peringatan kualitas data
    const issues = [];
    places.forEach(p => {
      jenis.forEach(j => { const x = p.jenis[j.name]; if (!isNaN(x.totalSheet) && x.totalSheet !== x.total) issues.push({ row: (p.row._row || p.row._i + 2), col: j.totalCol, value: p.row[j.totalCol], level: 'warn', reason: `Total ${j.name} di sheet (${fmt(x.totalSheet)}) ≠ jumlah komponen (${fmt(x.total)}) pada ${p.name}`, suggest: 'Periksa rumus/isian kolom komponen; dashboard memakai jumlah komponen' }); });
      if (grandCol && !isNaN(p.totalSheet) && p.totalSheet !== p.total) issues.push({ row: (p.row._row || p.row._i + 2), col: grandCol, value: p.row[grandCol], level: 'warn', reason: `Grand Total di sheet (${fmt(p.totalSheet)}) ≠ jumlah komponen (${fmt(p.total)}) pada ${p.name}`, suggest: 'Periksa rumus Grand Total; dashboard memakai jumlah komponen' });
    });
    if (sh && !sh.error) { sh.issues = (sh.issues || []).filter(x => !x._calc); issues.forEach(x => { x._calc = true; x.id = x.row; x.sheet = sh.name; sh.issues.push(x); }); }
    pipaCache = { src: sh, placeCol, grandCol, jenis, places, byJenis, cond, grand, graded, gradedJenis, ungradedJenis, ok: !!(sh && !sh.error && rows.length && jenis.length) };
    return pipaCache;
  }
  const pipaPct = (n, d) => d ? (n / d * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%' : '–';

  function buildPipa() {
    const el = $('view-pipa');
    pipaModel(true); // hitung model + cek silang total SEBELUM panel peringatan diperbarui
    Object.keys(charts).forEach(id => { if (id.startsWith('pipa-')) { try { charts[id].destroy(); } catch (e) {} delete charts[id]; } });
    el.innerHTML = `
      <div class="kpis" id="pipa-kpis"></div>
      <div class="filters" id="pipa-filters"></div>
      <div class="active-filters" id="pipa-af"></div>
      <div class="charts">
        <div class="card"><h3>Pipa per Penempatan &amp; Jenis</h3><div class="chart-box"><canvas id="pipa-c1"></canvas></div></div>
        <div class="card"><h3>Komposisi Jenis Pipa</h3><div class="chart-box"><canvas id="pipa-c2"></canvas></div></div>
        <div class="card"><h3>Kondisi Pipa <span class="blank-note" id="pipa-c3-note"></span></h3><div class="chart-box"><canvas id="pipa-c3"></canvas></div></div>
        <div class="card"><h3>Kondisi per Penempatan <span class="blank-note" id="pipa-c4-note"></span></h3><div class="chart-box"><canvas id="pipa-c4"></canvas></div></div>
      </div>
      <div class="tbl-head"><h3>🔩 Matriks Inventaris Pipa <span class="blank-note">satuan: batang</span></h3><div class="tbl-tools"><span class="info" id="pipa-info"></span></div></div>
      <div class="tbl-wrap"><table class="pipa-tbl"><thead id="pipa-thead"></thead><tbody id="pipa-tbody"></tbody><tfoot id="pipa-tfoot"></tfoot></table></div>
      <div class="grid-2" style="margin-top:14px">
        <div class="card"><h3>Analisa per Jenis Pipa</h3><div id="pipa-jenis"></div></div>
        <div class="card"><h3>Analisa per Penempatan</h3><div id="pipa-place"></div></div>
      </div>`;
    el.onclick = e => { // satu handler saja (bukan addEventListener) agar tidak ganda saat view dibangun ulang setelah sinkron
      const b = e.target.closest('[data-pf]'); if (!b) return;
      if (b.dataset.pf === 'all') { pipaState.place.clear(); pipaState.jenis.clear(); return renderPipa(); }
      const set = pipaState[b.dataset.pf], v = b.dataset.v;
      if (v === '') set.clear(); else set.has(v) ? set.delete(v) : set.add(v);
      renderPipa();
    };
  }

  function pipaView() {
    const M = pipaModel();
    const places = M.places.filter(p => !pipaState.place.size || pipaState.place.has(p.name));
    const jenis = M.jenis.filter(j => !pipaState.jenis.size || pipaState.jenis.has(j.name));
    const cond = { Good: 0, Average: 0, Poor: 0, Reject: 0 }; let total = 0, graded = 0; const byJ = {}, byP = [];
    jenis.forEach(j => byJ[j.name] = { total: 0, parts: {}, cond: { Good: 0, Average: 0, Poor: 0, Reject: 0 }, graded: 0 });
    places.forEach(p => {
      const o = { name: p.name, total: 0, jenis: {}, cond: { Good: 0, Average: 0, Poor: 0, Reject: 0 }, graded: 0 };
      jenis.forEach(j => {
        const x = p.jenis[j.name]; o.jenis[j.name] = x.total; o.total += x.total; byJ[j.name].total += x.total;
        j.cols.forEach(c => { const n = x.parts[c.sub] || 0; byJ[j.name].parts[c.sub] = (byJ[j.name].parts[c.sub] || 0) + n; if (c.cond) { o.cond[c.cond] += n; o.graded += n; byJ[j.name].cond[c.cond] += n; byJ[j.name].graded += n; cond[c.cond] += n; graded += n; } });
      });
      total += o.total; byP.push(o);
    });
    return { M, places, jenis, cond, total, graded, byJ, byP };
  }

  function renderPipa() {
    const V = pipaView(), M = V.M; dirty.pipa = false;
    if (!M.ok) { $('pipa-kpis').innerHTML = `<div class="alert">${ico('warning')} Struktur sheet "Pipa" tidak dikenali (butuh kolom Placement, "Total &lt;Jenis&gt;" dan "&lt;Jenis&gt; Good/Average/Poor/Reject").</div>`; return; }
    const bad = V.cond.Poor + V.cond.Reject;
    const kp = [
      { l: 'Total Pipa', v: fmt(V.total), i: '🔩', c: '#df7944' },
      ...V.jenis.map((j, i) => ({ l: j.name, v: fmt(V.byJ[j.name].total), i: ['🧲', '🧵', '♻️'][i] || '📦', c: PALETTE[(i + 1) % PALETTE.length] })),
      { l: 'Kondisi Baik (Good)', v: fmt(V.cond.Good), s: pipaPct(V.cond.Good, V.graded) + ' dari yang dinilai', i: '🟢', c: '#16845d' },
      { l: 'Cukup (Average)', v: fmt(V.cond.Average), s: pipaPct(V.cond.Average, V.graded), i: '🟡', c: '#bd7b18' },
      { l: 'Buruk + Afkir (Poor/Reject)', v: fmt(bad), s: pipaPct(bad, V.graded), i: '🔴', c: '#cf4f63' },
      { l: 'Penempatan', v: fmt(V.places.length), i: '📍', c: '#267dca' },
    ];
    $('pipa-kpis').innerHTML = kp.map(x => `<div class="kpi" style="--c:${mapLegacyColor(x.c)}"><div class="icon">${x.i}</div><div class="val">${x.v}</div><div class="lbl">${esc(x.l)}${x.s ? `<span class="kpi-sub">${esc(x.s)}</span>` : ''}</div></div>`).join('');
    const chipRow = (label, key, items) => `<div class="fgroup"><label>${label}</label><div class="pchips">${[['', 'Semua']].concat(items.map(x => [x, x])).map(([v, t]) => `<button type="button" class="pchip ${(v === '' ? !pipaState[key].size : pipaState[key].has(v)) ? 'on' : ''}" data-pf="${key}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div></div>`;
    $('pipa-filters').innerHTML = chipRow(`${ico('pin')} Penempatan`, 'place', M.places.map(p => p.name)) + chipRow(`${ico('pipe')} Jenis Pipa`, 'jenis', M.jenis.map(j => j.name));
    $('pipa-af').innerHTML = (pipaState.place.size || pipaState.jenis.size) ? `<span class="chip chip-blue">Filter aktif: ${[...pipaState.place, ...pipaState.jenis].map(esc).join(', ')}</span> <button class="btn btn-outline btn-sm" data-pf="all" data-v="">${ico('close')} Reset</button>` : '';
    $('pipa-info').textContent = `${fmt(V.places.length)} penempatan · ${fmt(V.jenis.length)} jenis · ${fmt(V.total)} batang`;

    requestAnimationFrame(() => {
      drawStacked('pipa-c1', V.byP.map(p => p.name), V.jenis.map((j, i) => ({ label: j.name, data: V.byP.map(p => p.jenis[j.name]), backgroundColor: PALETTE[(i + 1) % PALETTE.length] })));
      drawChart('pipa-c2', 'doughnut', V.jenis.map(j => [j.name, V.byJ[j.name].total]).filter(x => x[1] > 0));
      drawChart('pipa-c3', 'doughnut', PIPA_COND.map(c => [c + ' — ' + PIPA_COND_ID[c], V.cond[c]]).filter(x => x[1] > 0), 12, Object.fromEntries(PIPA_COND.map(c => [c + ' — ' + PIPA_COND_ID[c], PIPA_COND_C[c]])));
      drawStacked('pipa-c4', V.byP.map(p => p.name), PIPA_COND.map(c => ({ label: c, data: V.byP.map(p => p.cond[c]), backgroundColor: PIPA_COND_C[c] })));
    });
    const ung = M.ungradedJenis.filter(n => V.jenis.some(j => j.name === n));
    const note = ung.length ? `${ung.join(', ')} tidak dinilai kondisi` : ''; $('pipa-c3-note').textContent = note; $('pipa-c4-note').textContent = note;

    // matriks (seperti sheet) + baris total (dihitung) + tanda bila total sheet berbeda
    const cols = []; V.jenis.forEach(j => { j.cols.forEach(c => cols.push({ j, c })); cols.push({ j, total: true }); });
    $('pipa-thead').innerHTML = `<tr><th rowspan="2">${esc(M.placeCol)}</th>${V.jenis.map(j => `<th colspan="${j.cols.length + 1}" class="grp">${esc(j.name)}</th>`).join('')}<th rowspan="2">Grand Total</th></tr><tr>${cols.map(x => x.total ? `<th class="tot">Total</th>` : `<th>${esc(x.c.sub)}</th>`).join('')}</tr>`;
    const cell = (n, cls = '') => `<td class="num ${cls}">${n ? fmt(n) : '<span class="dim">–</span>'}</td>`;
    const mism = (a, b) => !isNaN(b) && a !== b ? ` title="Di sheet tertulis ${fmt(b)}" class="num tot mismatch"` : ' class="num tot"';
    $('pipa-tbody').innerHTML = V.places.map(p => `<tr><td><b>${esc(p.name)}</b></td>${cols.map(x => x.total ? `<td${mism(p.jenis[x.j.name].total, p.jenis[x.j.name].totalSheet)}>${fmt(p.jenis[x.j.name].total)}</td>` : cell(p.jenis[x.j.name].parts[x.c.sub], x.c.cond ? 'cond-' + x.c.cond : '')).join('')}<td${mism(V.jenis.length === M.jenis.length ? p.total : NaN, p.totalSheet)}><b>${fmt(V.jenis.reduce((a, j) => a + p.jenis[j.name].total, 0))}</b></td></tr>`).join('');
    $('pipa-tfoot').innerHTML = `<tr><td><b>Total</b></td>${cols.map(x => x.total ? `<td class="num tot"><b>${fmt(V.byJ[x.j.name].total)}</b></td>` : cell(V.byJ[x.j.name].parts[x.c.sub])).join('')}<td class="num tot"><b>${fmt(V.total)}</b></td></tr>`;

    // analisa per jenis
    const bar = (parts, colors) => `<div class="pbar">${parts.filter(p => p[1] > 0).map(p => `<span style="width:${p[1] / Math.max(1, parts.reduce((a, b) => a + b[1], 0)) * 100}%;background:${colors[p[0]] || '#7f8da8'}" title="${esc(p[0])}: ${fmt(p[1])}"></span>`).join('')}</div>`;
    $('pipa-jenis').innerHTML = V.jenis.map(j => { const b = V.byJ[j.name], gr = j.cols.some(c => c.cond); return `<div class="prow"><div class="prow-h"><b>${esc(j.name)}</b><span>${fmt(b.total)} batang · ${pipaPct(b.total, V.total)} dari total</span></div>${bar(Object.entries(b.parts), gr ? PIPA_COND_C : Object.fromEntries(Object.keys(b.parts).map((k, i) => [k, PALETTE[(i + 5) % PALETTE.length]])))}<div class="plegend">${Object.entries(b.parts).map(([k, n]) => `<span><i style="background:${gr ? PIPA_COND_C[k] : PALETTE[(Object.keys(b.parts).indexOf(k) + 5) % PALETTE.length]}"></i>${esc(k)}${PIPA_COND_ID[k] ? ' (' + PIPA_COND_ID[k] + ')' : ''}: <b>${fmt(n)}</b> ${b.total ? '· ' + pipaPct(n, b.total) : ''}</span>`).join('')}</div>${gr ? `<div class="pnote">${b.cond.Poor + b.cond.Reject ? `⚠️ ${fmt(b.cond.Poor + b.cond.Reject)} batang (${pipaPct(b.cond.Poor + b.cond.Reject, b.graded)}) kondisi Poor/Reject — prioritas penggantian` : '✅ Tidak ada pipa Poor/Reject'}</div>` : `<div class="pnote">ℹ️ Kategori ukuran, tidak dinilai kondisi</div>`}</div>`; }).join('');
    // analisa per penempatan
    const mx = Math.max(1, ...V.byP.map(p => p.total));
    $('pipa-place').innerHTML = V.byP.slice().sort((a, b) => b.total - a.total).map(p => `<div class="prow"><div class="prow-h"><b>${esc(p.name)}</b><span>${fmt(p.total)} batang · ${pipaPct(p.total, V.total)}</span></div><div class="pbar one"><span style="width:${p.total / mx * 100}%;background:#df7944"></span></div><div class="plegend">${V.jenis.map(j => `<span>${esc(j.name)}: <b>${fmt(p.jenis[j.name])}</b></span>`).join('')}</div><div class="pnote">${p.graded ? `Baik ${pipaPct(p.cond.Good, p.graded)} · Cukup ${pipaPct(p.cond.Average, p.graded)} · Poor/Reject <b>${fmt(p.cond.Poor + p.cond.Reject)}</b> (${pipaPct(p.cond.Poor + p.cond.Reject, p.graded)})` : ''}</div></div>`).join('');
  }

  function renderPipaResume() {
    const el = $('ov-pipa'); if (!el) return;
    const M = pipaModel();
    if (!M.ok) { el.innerHTML = `<ul class="mini-list"><li class="empty">${RAW.pipa && RAW.pipa.error ? 'Sheet Pipa gagal dimuat' : 'Belum ada data pipa'}</li></ul>`; return; }
    const bad = M.cond.Poor + M.cond.Reject;
    el.innerHTML = `
      <div class="ov-pipa-top"><div><div class="big">${fmt(M.grand)}</div><div class="lbl">Total batang · ${M.places.length} penempatan</div></div>
        <div class="ov-pipa-cond">${PIPA_COND.map(c => `<span><i style="background:${PIPA_COND_C[c]}"></i>${PIPA_COND_ID[c]} <b>${fmt(M.cond[c])}</b></span>`).join('')}</div></div>
      <div class="pbar">${PIPA_COND.map(c => `<span style="width:${M.graded ? M.cond[c] / M.graded * 100 : 0}%;background:${PIPA_COND_C[c]}" title="${c}: ${fmt(M.cond[c])}"></span>`).join('')}</div>
      <div class="pnote" style="margin:4px 0 10px">${bad ? `⚠️ <b>${fmt(bad)}</b> batang (${pipaPct(bad, M.graded)} dari yang dinilai) kondisi Poor/Reject` : '✅ Tidak ada pipa Poor/Reject'}${M.ungradedJenis.length ? ` · ${M.ungradedJenis.join(', ')} tidak dinilai` : ''}</div>
      <div class="ov-pipa-grid"><div class="chart-box" style="height:220px"><canvas id="ov-pipa-chart"></canvas></div><div style="overflow:auto"><table class="mini-tbl"><thead><tr><th>${esc(M.placeCol)}</th>${M.jenis.map(j => `<th class="num">${esc(j.name)}</th>`).join('')}<th class="num">Total</th><th class="num">Poor/Rej.</th></tr></thead>
      <tbody>${M.places.map(p => `<tr><td><b>${esc(p.name)}</b></td>${M.jenis.map(j => `<td class="num">${fmt(p.jenis[j.name].total)}</td>`).join('')}<td class="num"><b>${fmt(p.total)}</b></td><td class="num ${p.cond.Poor + p.cond.Reject ? 'warn' : ''}">${fmt(p.cond.Poor + p.cond.Reject)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td><b>Total</b></td>${M.jenis.map(j => `<td class="num"><b>${fmt(M.byJenis[j.name].total)}</b></td>`).join('')}<td class="num"><b>${fmt(M.grand)}</b></td><td class="num"><b>${fmt(bad)}</b></td></tr></tfoot></table></div></div>
      <div style="text-align:right;margin-top:8px"><a href="#pipa" class="btn btn-outline btn-sm" onclick="switchTab('pipa');return false;">Buka analisa Pipa →</a></div>`;
    requestAnimationFrame(() => drawStacked('ov-pipa-chart', M.places.map(p => p.name), M.jenis.map((j, i) => ({ label: j.name, data: M.places.map(p => p.jenis[j.name].total), backgroundColor: PALETTE[(i + 1) % PALETTE.length] }))));
  }


  /* ---------- UNIT PENDUKUNG (tb_pendukung + tb_aktwilayah) ---------- */
  const pendState = { wil: new Set(), jenis: new Set(), akt: new Set(), div: new Set(), bjenis: new Set(), bstat: new Set(), q: '' };
  const AKT_C = { Herbi: '#a56bff', Cor: '#bd7b18', 'Air Bersih': '#267dca' };
  let pendCache = null;
  function pendModel(force) {
    const P = RAW.pendukung, A = RAW.aktwil, B = RAW.bergerak;
    if (pendCache && !force && pendCache.P === P && pendCache.A === A && pendCache.B === B) return pendCache;
    const pRows = (P && !P.error && P.rows) || [], aRows = (A && !A.error && A.rows) || [];
    const ph = (P && P.headers) || [], ah = (A && A.headers) || [];
    const pWil = altKey(ph, 'Wilayah') || 'Wilayah', pJenis = altKey(ph, 'Aktivitas') || ph.find(h => /jenis|aktivitas|unit/i.test(h) && !/kode/i.test(h)) || 'Aktivitas', pKode = altKey(ph, 'Kode Unit') || ph.find(h => /kode/i.test(h)) || 'Kode Unit';
    const aWil = altKey(ah, 'Wilayah') || 'Wilayah', aAkt = altKey(ah, 'Aktivitas') || 'Aktivitas', aKode = altKey(ah, 'Kode') || 'Kode', aVol = ah.find(h => /volume|kapasitas/i.test(h)) || 'Volume';
    const wil = [...new Set([...pRows.map(r => r[pWil]), ...aRows.map(r => r[aWil])].filter(Boolean))].sort();
    const jenis = [...new Set(pRows.map(r => r[pJenis]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
    const akt = [...new Set(aRows.map(r => r[aAkt]).filter(Boolean))].sort();
    // Pemeriksaan kualitas: kode duplikat, kode placeholder 0000, prefix kode ≠ mayoritas jenis, volume jauh di bawah median aktivitas
    const issues = [];
    const byKode = new Map(); pRows.forEach(r => { const k = (r[pKode] || '').trim(); if (!k) return; byKode.set(k, (byKode.get(k) || []).concat(r)); });
    byKode.forEach((rs, k) => { if (/0{4}$/.test(k)) rs.forEach(r => issues.push({ row: (r._row || r._i + 2), col: pKode, value: k, level: 'info', reason: 'Kode unit placeholder (…0000) — unit belum diberi nomor', suggest: 'Isi kode unit sebenarnya' })); else if (rs.length > 1) rs.forEach(r => issues.push({ row: (r._row || r._i + 2), col: pKode, value: k, level: 'warn', reason: 'Kode unit duplikat (' + rs.length + '× : ' + rs.map(x => x[pWil]).join(', ') + ')', suggest: 'Pastikan satu kode untuk satu unit' })); });
    const pref = {}; pRows.forEach(r => { const m = (r[pKode] || '').match(/^[A-Z]+/); if (!m || !r[pJenis]) return; (pref[r[pJenis]] = pref[r[pJenis]] || {})[m[0]] = (pref[r[pJenis]][m[0]] || 0) + 1; });
    const major = {}; Object.keys(pref).forEach(j => { major[j] = Object.entries(pref[j]).sort((a, b) => b[1] - a[1])[0][0]; });
    // awalan kode yang menjadi mayoritas pada jenis lain → kemungkinan salah jenis / salah kode (info)
    const owner = {}; Object.keys(major).forEach(j => { const p = major[j]; if (!owner[p] || pref[j][p] > pref[owner[p]][p]) owner[p] = j; });
    pRows.forEach(r => { const m = (r[pKode] || '').match(/^[A-Z]+/); if (!m || !r[pJenis] || /0{4}$/.test(r[pKode])) return; const o = owner[m[0]]; if (o && o !== r[pJenis]) issues.push({ row: (r._row || r._i + 2), col: pKode, value: r[pKode], level: 'info', reason: 'Awalan kode "' + m[0] + '" umumnya dipakai jenis ' + o + ', tetapi unit ini tercatat sebagai ' + r[pJenis], suggest: 'Periksa apakah jenis unit atau kode yang keliru' }); });
    const medAkt = {}; akt.forEach(a => { const v = aRows.filter(r => r[aAkt] === a).map(r => numv(r, aVol)).filter(n => !isNaN(n) && n > 0).sort((x, y) => x - y); medAkt[a] = v.length ? v[Math.floor(v.length / 2)] : 0; });
    aRows.forEach(r => { const n = numv(r, aVol); if (!isNaN(n) && n > 0 && medAkt[r[aAkt]] && n < medAkt[r[aAkt]] * 0.4) issues.push({ row: (r._row || r._i + 2), col: aVol, value: r[aVol], level: 'info', reason: 'Volume jauh di bawah median aktivitas ' + r[aAkt] + ' (' + fmt(medAkt[r[aAkt]]) + ') — mungkin salah ketik', suggest: 'Periksa, mis. seharusnya ' + fmt(n * 10) + '?' }); });
    const dupA = new Map(); aRows.forEach(r => { const k = (r[aKode] || '').trim(); if (k) dupA.set(k, (dupA.get(k) || 0) + 1); }); aRows.forEach(r => { if (dupA.get((r[aKode] || '').trim()) > 1) issues.push({ row: (r._row || r._i + 2), col: aKode, value: r[aKode], level: 'warn', reason: 'Kode tangki duplikat', suggest: 'Pastikan satu kode untuk satu tangki' }); });
    if (P && !P.error) { P.issues = (P.issues || []).filter(x => !x._calc); issues.filter(x => x.col === pKode || x.col === pJenis).forEach(x => { x._calc = true; x.sheet = P.name + ' › tb_pendukung'; x.id = x.value; P.issues.push(x); }); }
    if (A && !A.error) { A.issues = (A.issues || []).filter(x => !x._calc); issues.filter(x => x.col === aVol || x.col === aKode).forEach(x => { x._calc = true; x.sheet = A.name + ' › tb_aktwilayah'; x.id = x.value; A.issues.push(x); }); }
    // tb_unitbergerak: kendaraan/unit bergerak per divisi (PG2 / OP2 / FM4) — Jenis Unit, Kode Unit, Nopol
    const bRows = (B && !B.error && B.rows) || [], bh = (B && B.headers) || [];
    const bDiv = altKey(bh, 'Divisi') || 'Divisi', bJenis = altKey(bh, 'Jenis Unit') || bh.find(h => /jenis/i.test(h)) || 'Jenis Unit', bKode = altKey(bh, 'Kode Unit') || bh.find(h => /kode/i.test(h)) || 'Kode Unit', bNopol = altKey(bh, 'Nopol') || bh.find(h => /nopol|plat/i.test(h)) || 'Nopol';
    const divOrder = ['PG2', 'OP2', 'FM4'];
    const div = [...new Set(bRows.map(r => r[bDiv]).filter(Boolean))].sort((a, b) => (divOrder.indexOf(a) + 1 || 99) - (divOrder.indexOf(b) + 1 || 99) || a.localeCompare(b));
    const bjenis = [...new Set(bRows.map(r => r[bJenis]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
    // Nopol "FADA" = unit sudah DILELANG / DIJUAL (usang) → status Dilelang, bukan nopol kosong
    const isFada = v => /^fada$/i.test(String(v || '').trim());
    const bStat = r => isFada(r[bNopol]) ? 'Dilelang (FADA)' : 'Aktif';
    const noNopol = v => { const t = String(v || '').trim(); return !t || /^(tidak ada|-|belum|n\/a)$/i.test(t); };
    const bIssues = [];
    const dupB = new Map(); bRows.forEach(r => { const k = (r[bKode] || '').trim(); if (k) dupB.set(k, (dupB.get(k) || []).concat(r)); });
    dupB.forEach((rs, k) => { if (rs.length > 1) rs.forEach(r => bIssues.push({ row: (r._row || r._i + 2), col: bKode, value: k, level: 'warn', reason: 'Kode unit bergerak tercatat ' + rs.length + '× (divisi: ' + rs.map(x => x[bDiv] || '?').join(', ') + ')', suggest: 'Sisakan satu baris per unit' })); });
    bRows.forEach(r => { if (isFada(r[bNopol]) || !noNopol(r[bNopol])) return; if (!/traktor/i.test(r[bJenis] || '')) bIssues.push({ row: (r._row || r._i + 2), col: bNopol, value: r[bNopol] || '', level: 'info', reason: 'Nopol belum diisi untuk ' + (r[bJenis] || 'unit') + ' ' + (r[bKode] || ''), suggest: 'Lengkapi nomor polisi' }); });
    if (B && !B.error) { B.issues = (B.issues || []).filter(x => !x._calc); bIssues.forEach(x => { x._calc = true; x.sheet = B.name + ' › tb_unitbergerak'; x.id = x.value; B.issues.push(x); }); }
    pendCache = { P, A, B, pRows, aRows, bRows, pWil, pJenis, pKode, aWil, aAkt, aKode, aVol, bDiv, bJenis, bKode, bNopol, noNopol, isFada, bStat, bstat: ['Aktif', 'Dilelang (FADA)'], wil, jenis, akt, div, bjenis, ok: !!(P && !P.error && pRows.length), okA: !!(A && !A.error && aRows.length), okB: !!(B && !B.error && bRows.length) };
    return pendCache;
  }

  function buildPend() {
    const el = $('view-pendukung');
    pendModel(true);
    Object.keys(charts).forEach(id => { if (id.startsWith('pend-')) { try { charts[id].destroy(); } catch (e) {} delete charts[id]; } });
    if (!pendState.sec) pendState.sec = 'unit';
    const sec = (id, icon, title, note, ch1, ch2, mxTitle, listTitle, listId) => `
      <section class="pend-sec" data-sec="${id}" id="pend-sec-${id}">
        <div class="pend-toolbar">
          <div class="pend-filters" id="pend-f-${id}"></div>
          <div class="pend-actions"><input type="text" class="pend-q" data-q="${id}" placeholder="Cari kode / jenis / nopol…" autocomplete="off"><button type="button" class="btn btn-outline btn-sm" data-pf="all" data-v="">${ico('close')} Reset</button></div>
        </div>
        <div class="active-filters" id="pend-af-${id}"></div>
        <div class="pend-row charts2">
          <div class="card"><h3>${ch1.t} <span class="blank-note">${note}</span></h3><div class="chart-box"><canvas id="${ch1.id}"></canvas></div></div>
          <div class="card"><h3>${ch2.t}</h3><div class="chart-box"><canvas id="${ch2.id}"></canvas></div></div>
        </div>
        <div class="pend-row data2">
          <div class="card"><h3>${mxTitle} <span class="blank-note">${note}</span></h3><div class="mx-wrap"><table class="pipa-tbl mini-tbl" id="pend-mx-${id}"></table></div><div class="mx-foot" id="pend-mxf-${id}"></div></div>
          <div class="card list-card"><h3>${icon} ${listTitle} <span class="info" id="pend-info-${id}"></span></h3><div class="tbl-wrap pend-list"><table><thead id="pend-th-${id}"></thead><tbody id="pend-tb-${id}"></tbody></table></div></div>
        </div>
      </section>`;
    el.innerHTML = `
      <div class="pend-hero" id="pend-hero"></div>
      ${sec('unit', '🚜', 'Unit Pendukung', 'tb_pendukung', { id: 'pend-c1', t: 'Unit per Wilayah &amp; Jenis' }, { id: 'pend-c2', t: 'Komposisi Jenis Unit' }, 'Matriks Jenis Unit × Wilayah', 'Daftar Unit Pendukung', 'unit')}
      ${sec('tangki', '🛢️', 'Tangki Aktivitas', 'tb_aktwilayah', { id: 'pend-c3', t: 'Tangki per Wilayah &amp; Aktivitas' }, { id: 'pend-c4', t: 'Rata-rata Volume Tangki (L)' }, 'Matriks Aktivitas × Wilayah', 'Daftar Tangki Aktivitas', 'tangki')}
      ${sec('bergerak', '🚚', 'Unit Bergerak', 'tb_unitbergerak', { id: 'pend-c5', t: 'Unit Bergerak per Divisi &amp; Jenis' }, { id: 'pend-c6', t: 'Komposisi Jenis Unit Bergerak' }, 'Matriks Jenis Unit × Divisi', 'Daftar Unit Bergerak', 'bergerak')}`;
    el.onclick = e => {
      const h = e.target.closest('[data-sec-btn]'); if (h) { pendState.sec = h.dataset.secBtn; renderPend(); return; }
      const b = e.target.closest('[data-pf]'); if (!b) return;
      if (b.dataset.pf === 'all') { ['wil', 'jenis', 'akt', 'div', 'bjenis', 'bstat'].forEach(k => pendState[k].clear()); pendState.q = ''; el.querySelectorAll('.pend-q').forEach(i => { i.value = ''; }); return renderPend(); }
      const set = pendState[b.dataset.pf], v = b.dataset.v;
      if (v === '') set.clear(); else set.has(v) ? set.delete(v) : set.add(v);
      renderPend();
    };
    el.querySelectorAll('.pend-q').forEach(inp => { inp.oninput = debounce(() => { pendState.q = inp.value.toLowerCase().trim(); el.querySelectorAll('.pend-q').forEach(i => { if (i !== inp) i.value = inp.value; }); renderPendList(); }, 200); });
  }

  function pendView() {
    const M = pendModel();
    const p = M.pRows.filter(r => (!pendState.wil.size || pendState.wil.has(r[M.pWil])) && (!pendState.jenis.size || pendState.jenis.has(r[M.pJenis])));
    const a = M.aRows.filter(r => (!pendState.wil.size || pendState.wil.has(r[M.aWil])) && (!pendState.akt.size || pendState.akt.has(r[M.aAkt])));
    const wil = M.wil.filter(w => !pendState.wil.size || pendState.wil.has(w));
    const jenis = M.jenis.filter(j => !pendState.jenis.size || pendState.jenis.has(j));
    const akt = M.akt.filter(x => !pendState.akt.size || pendState.akt.has(x));
    const b = M.bRows.filter(r => (!pendState.div.size || pendState.div.has(r[M.bDiv])) && (!pendState.bjenis.size || pendState.bjenis.has(r[M.bJenis])) && (!pendState.bstat.size || pendState.bstat.has(M.bStat(r))));
    const div = M.div.filter(d => !pendState.div.size || pendState.div.has(d));
    const bjenis = M.bjenis.filter(j => !pendState.bjenis.size || pendState.bjenis.has(j));
    return { M, p, a, b, wil, jenis, akt, div, bjenis };
  }

  const avg = (rows, k) => { const v = rows.map(r => numv(r, k)).filter(n => !isNaN(n)); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0; };
  function renderPend() {
    const V = pendView(), M = V.M; dirty.pendukung = false;
    const hero = $('pend-hero'); if (!hero) return;
    if (!M.ok) { hero.innerHTML = `<div class="alert">${ico('warning')} Tabel tb_pendukung (kolom Wilayah / Aktivitas / Kode Unit) tidak ditemukan di sheet "Unit Pendukung".</div>`; return; }
    const sec = pendState.sec || 'unit';
    const topJ = count(M.pRows, M.pJenis).filter(x => x[0] !== '(kosong)')[0] || ['–', 0];
    const bAct = M.bRows.filter(r => !M.isFada(r[M.bNopol])), bFada = M.bRows.length - bAct.length;
    const cards = [
      { id: 'unit', i: '🚜', c: '#43a987', v: fmt(M.pRows.length), l: 'Unit Pendukung', note: 'tb_pendukung', st: [[fmt(M.wil.length), 'wilayah'], [fmt(M.jenis.length), 'jenis'], [esc(topJ[0]), 'terbanyak · ' + topJ[1]], [fmt(M.pRows.filter(r => /0{4}$/.test(r[M.pKode] || '')).length), 'kode …0000', 'warn']] },
      { id: 'tangki', i: '🛢️', c: '#0e938b', v: fmt(M.aRows.length), l: 'Tangki Aktivitas', note: 'tb_aktwilayah', st: M.okA ? [[fmt(sum(M.aRows, M.aVol)) + ' L', 'kapasitas total'], [fmt(avg(M.aRows, M.aVol)) + ' L', 'rata-rata'], [M.akt.join(' · '), 'aktivitas']] : [['–', 'tabel tidak terbaca', 'warn']] },
      { id: 'bergerak', i: '🚚', c: '#df7944', v: fmt(bAct.length), l: 'Unit Bergerak Aktif', note: 'tb_unitbergerak', st: M.okB ? [[M.div.map(d => d + ' ' + bAct.filter(r => r[M.bDiv] === d).length).join(' · '), 'per divisi'], [fmt(bFada), 'dilelang / dijual (FADA)', bFada ? 'muted' : ''], [fmt(bAct.filter(r => M.noNopol(r[M.bNopol])).length), 'aktif tanpa nopol', 'warn']] : [['–', 'tabel tidak terbaca', 'warn']] },
    ];
    hero.innerHTML = cards.map(k => `<button type="button" class="pend-card ${sec === k.id ? 'on' : ''}" data-sec-btn="${k.id}" style="--c:${k.c}">
        <div class="pc-head"><span class="pc-ico">${uiIcon(k.i)}</span><span class="pc-note">${k.note}</span></div>
        <div class="pc-val">${k.v}</div><div class="pc-lbl">${k.l}</div>
        <div class="pc-stats">${k.st.map(x => `<div class="${x[2] || ''}"><b>${x[0]}</b><span>${x[1]}</span></div>`).join('')}</div>
        <div class="pc-cta">${sec === k.id ? 'Sedang ditampilkan' : 'Lihat analisa →'}</div></button>`).join('');
    document.querySelectorAll('.pend-sec').forEach(x => x.classList.toggle('show', x.dataset.sec === sec));

    const chipRow = (label, key, items) => items.length ? `<div class="fgroup"><label>${label}</label><div class="pchips">${[['', 'Semua']].concat(items.map(x => [x, x])).map(([v, t]) => `<button type="button" class="pchip ${(v === '' ? !pendState[key].size : pendState[key].has(v)) ? 'on' : ''}" data-pf="${key}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div></div>` : '';
    const afHtml = keys => { const act = keys.flatMap(k => [...pendState[k]]); return act.length ? `<span class="chip chip-blue">Filter aktif: ${act.map(esc).join(', ')}</span>` : ''; };
    $('pend-f-unit').innerHTML = chipRow(`${ico('pin')} Wilayah`, 'wil', M.wil) + chipRow(`${ico('box')} Jenis Unit`, 'jenis', M.jenis);
    $('pend-f-tangki').innerHTML = chipRow(`${ico('pin')} Wilayah`, 'wil', M.wil) + chipRow(`${ico('well')} Aktivitas`, 'akt', M.akt);
    $('pend-f-bergerak').innerHTML = chipRow(`${ico('unit')} Divisi`, 'div', M.div) + chipRow(`${ico('truck')} Jenis Unit`, 'bjenis', M.bjenis) + chipRow(`${ico('note')} Status`, 'bstat', M.bstat);
    $('pend-af-unit').innerHTML = afHtml(['wil', 'jenis']); $('pend-af-tangki').innerHTML = afHtml(['wil', 'akt']); $('pend-af-bergerak').innerHTML = afHtml(['div', 'bjenis', 'bstat']);

    const byWJ = w => j => V.p.filter(r => r[M.pWil] === w && r[M.pJenis] === j).length;
    requestAnimationFrame(() => {
      if (sec === 'unit') {
        drawStacked('pend-c1', V.wil, V.jenis.map((j, i) => ({ label: j, data: V.wil.map(w => byWJ(w)(j)), backgroundColor: PALETTE[i % PALETTE.length] })), 'unit');
        drawChart('pend-c2', 'doughnut', count(V.p, M.pJenis).filter(x => x[0] !== '(kosong)'), 14);
      } else if (sec === 'tangki') {
        if (M.okA) {
          drawStacked('pend-c3', V.wil, V.akt.map((a, i) => ({ label: a, data: V.wil.map(w => V.a.filter(r => r[M.aWil] === w && r[M.aAkt] === a).length), backgroundColor: AKT_C[a] || PALETTE[(i + 3) % PALETTE.length] })), 'tangki');
          drawGrouped('pend-c4', V.wil, V.akt.map((a, i) => ({ label: a, data: V.wil.map(w => Math.round(avg(V.a.filter(r => r[M.aWil] === w && r[M.aAkt] === a), M.aVol))), backgroundColor: AKT_C[a] || PALETTE[(i + 3) % PALETTE.length] })), 'L');
        } else { noChart('pend-c3', 'tb_aktwilayah'); noChart('pend-c4', 'tb_aktwilayah'); }
      } else if (M.okB) {
        drawStacked('pend-c5', V.div, V.bjenis.map((j, i) => ({ label: j, data: V.div.map(d => V.b.filter(r => r[M.bDiv] === d && r[M.bJenis] === j).length), backgroundColor: PALETTE[(i + 5) % PALETTE.length] })), 'unit');
        drawChart('pend-c6', 'doughnut', count(V.b, M.bJenis).filter(x => x[0] !== '(kosong)'), 14);
      } else { noChart('pend-c5', 'tb_unitbergerak'); noChart('pend-c6', 'tb_unitbergerak'); }
    });

    const cellN = n => `<td class="num">${n ? fmt(n) : '<span class="dim">–</span>'}</td>`;
    const mx = (rowsLbl, cols, rowsK, cell, tot, colTot, grand) => `<thead><tr><th>${rowsLbl}</th>${cols.map(c => `<th class="num">${esc(c)}</th>`).join('')}<th class="num tot">Total</th></tr></thead><tbody>${rowsK.map(r => `<tr><td><b>${esc(r)}</b></td>${cols.map(c => cell(c, r)).join('')}<td class="num tot">${tot(r)}</td></tr>`).join('')}</tbody><tfoot><tr><td><b>Total</b></td>${cols.map(c => `<td class="num"><b>${colTot(c)}</b></td>`).join('')}<td class="num tot"><b>${grand}</b></td></tr></tfoot>`;
    $('pend-mx-unit').innerHTML = mx('Jenis Unit', V.wil, V.jenis, (w, j) => cellN(byWJ(w)(j)), j => fmt(V.p.filter(r => r[M.pJenis] === j).length), w => fmt(V.p.filter(r => r[M.pWil] === w).length), fmt(V.p.length));
    $('pend-mxf-unit').textContent = 'Jumlah unit per jenis dan wilayah (sesuai filter).';
    if (M.okA) {
      const cellA = rows => rows.length ? `<td class="num"><b>${fmt(rows.length)}</b> <span class="dim2">· ${fmt(avg(rows, M.aVol))} L</span></td>` : '<td class="num"><span class="dim">–</span></td>';
      $('pend-mx-tangki').innerHTML = mx('Aktivitas', V.wil, V.akt, (w, a) => cellA(V.a.filter(r => r[M.aWil] === w && r[M.aAkt] === a)), a => { const rs = V.a.filter(r => r[M.aAkt] === a); return `${fmt(rs.length)} <span class="dim2">· ${fmt(avg(rs, M.aVol))} L</span>`; }, w => { const rs = V.a.filter(r => r[M.aWil] === w); return `${fmt(rs.length)} <span class="dim2">· ${fmt(avg(rs, M.aVol))} L</span>`; }, `${fmt(V.a.length)} <span class="dim2">· ${fmt(avg(V.a, M.aVol))} L</span>`);
      $('pend-mxf-tangki').textContent = 'Format sel: jumlah tangki · rata-rata volume (liter).';
    } else $('pend-mx-tangki').innerHTML = '<tbody><tr><td class="empty">tb_aktwilayah tidak terbaca</td></tr></tbody>';
    if (M.okB) {
      const byDJ = (d, j) => V.b.filter(r => r[M.bDiv] === d && r[M.bJenis] === j).length;
      $('pend-mx-bergerak').innerHTML = mx('Jenis Unit', V.div, V.bjenis, (d, j) => cellN(byDJ(d, j)), j => fmt(V.b.filter(r => r[M.bJenis] === j).length), d => fmt(V.b.filter(r => r[M.bDiv] === d).length), fmt(V.b.length));
      $('pend-mxf-bergerak').textContent = pendState.bstat.size ? 'Sesuai filter status.' : 'Termasuk unit yang sudah dilelang/dijual (FADA) — gunakan filter Status untuk memisahkan.';
    } else $('pend-mx-bergerak').innerHTML = '<tbody><tr><td class="empty">tb_unitbergerak tidak terbaca</td></tr></tbody>';
    renderPendList();
  }

  function renderPendList() {
    const V = pendView(), M = V.M, q = pendState.q;
    const divChip = v => v ? `<span class="chip ${v === 'PG2' ? 'chip-green' : v === 'OP2' ? 'chip-blue' : 'chip-amber'}">${esc(v)}</span>` : '';
    // unit pendukung
    const ph = M.P.headers, rows = q ? V.p.filter(r => ph.some(h => String(r[h] || '').toLowerCase().includes(q))) : V.p;
    $('pend-th-unit').innerHTML = '<tr><th>#</th>' + ph.map(h => `<th>${esc(h)}</th>`).join('') + '</tr>';
    $('pend-tb-unit').innerHTML = rows.map((r, i) => `<tr><td class="dim">${i + 1}</td>${ph.map(h => { const v = r[h] ?? ''; if (h === M.pWil) return `<td>${divChip(v)}</td>`; if (h === M.pKode) return `<td class="mono ${/0{4}$/.test(v) ? 'cell-warn' : ''}" ${/0{4}$/.test(v) ? 'title="Kode placeholder — unit belum diberi nomor"' : ''}>${esc(v)}</td>`; return `<td>${esc(v)}</td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="${ph.length + 1}" class="empty">Tidak ada data</td></tr>`;
    $('pend-info-unit').textContent = `${fmt(rows.length)} dari ${fmt(M.pRows.length)} unit`;
    // tangki
    if (M.okA) {
      const ah = M.A.headers, ar = q ? V.a.filter(r => ah.some(h => String(r[h] || '').toLowerCase().includes(q))) : V.a;
      $('pend-th-tangki').innerHTML = '<tr>' + ah.map(h => `<th class="${h === M.aVol ? 'num' : ''}">${esc(h)}</th>`).join('') + '</tr>';
      $('pend-tb-tangki').innerHTML = ar.map(r => `<tr>${ah.map(h => { const n = h === M.aVol ? numv(r, M.aVol) : NaN; const fl = r._flag && r._flag[h]; if (h === M.aWil) return `<td>${divChip(r[h])}</td>`; return `<td class="${h === M.aVol ? 'num' : ''}${fl ? ' bad' : ''}${h === M.aKode ? ' mono' : ''}" ${fl ? `title="${esc(fl.reason)}"` : ''}>${h === M.aVol && !isNaN(n) ? fmt(n) : esc(r[h] ?? '')}</td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="${ah.length}" class="empty">Tidak ada data</td></tr>`;
      $('pend-info-tangki').textContent = `${fmt(ar.length)} dari ${fmt(M.aRows.length)} tangki · total ${fmt(sum(ar, M.aVol))} L`;
    }
    // unit bergerak
    if (M.okB) {
      const bh = M.B.headers, br = q ? V.b.filter(r => bh.some(h => String(r[h] || '').toLowerCase().includes(q))) : V.b;
      $('pend-th-bergerak').innerHTML = '<tr><th>#</th>' + bh.filter(h => h !== 'NO').map(h => `<th>${esc(h)}</th>`).join('') + '<th>Status</th></tr>';
      $('pend-tb-bergerak').innerHTML = br.map((r, i) => { const fada = M.isFada(r[M.bNopol]), nn = !fada && M.noNopol(r[M.bNopol]); return `<tr class="${fada ? 'row-fada' : ''}"><td class="dim">${i + 1}</td>${bh.filter(h => h !== 'NO').map(h => { const v = r[h] ?? ''; if (h === M.bDiv) return `<td>${divChip(v)}</td>`; if (h === M.bKode) { const fl = r._flag && r._flag[h]; return `<td class="mono ${fl ? 'bad' : ''}" ${fl ? `title="${esc(fl.reason)}"` : ''}>${esc(v)}</td>`; } if (h === M.bNopol) return `<td class="mono ${nn ? 'cell-warn' : ''}" ${nn ? 'title="Nopol belum diisi"' : ''}>${fada ? '<span class="dim">FADA</span>' : (v ? esc(v) : '<span class="dim">—</span>')}</td>`; return `<td>${esc(v)}</td>`; }).join('')}<td>${fada ? '<span class="chip chip-gray" title="FADA = sudah dilelang / dijual (usang)">🏷️ Dilelang / dijual</span>' : '<span class="chip chip-green">Aktif</span>'}</td></tr>`; }).join('') || `<tr><td colspan="${bh.length + 1}" class="empty">Tidak ada data</td></tr>`;
      $('pend-info-bergerak').textContent = `${fmt(br.length)} dari ${fmt(M.bRows.length)} unit · ${M.div.map(d => d + ' ' + fmt(br.filter(r => r[M.bDiv] === d).length)).join(' · ')} · ${fmt(br.filter(r => M.isFada(r[M.bNopol])).length)} FADA`;
    }
  }

  function renderPendResume() {
    const el = $('ov-pend'); if (!el) return;
    cancelScheduledCharts(el);
    const M = pendModel();
    if (!M.ok) { el.innerHTML = `<ul class="mini-list"><li class="empty">${RAW.pendukung && RAW.pendukung.error ? 'Sheet Unit Pendukung gagal dimuat' : 'Belum ada data unit pendukung'}</li></ul>`; return; }
    const top = count(M.pRows, M.pJenis).filter(x => x[0] !== '(kosong)').slice(0, 5);
    el.innerHTML = `
      <div class="ov-pipa-top"><div><div class="big" style="color:#43a987">${fmt(M.pRows.length)}</div><div class="lbl">Unit pendukung · ${M.wil.length} wilayah · ${M.jenis.length} jenis</div></div>
        <div><div class="big" style="color:#0e938b;font-size:24px">${fmt(M.aRows.length)} <span style="font-size:12px;font-weight:600;color:var(--muted)">tangki</span></div><div class="lbl">Rata-rata ${fmt(avg(M.aRows, M.aVol))} L · total ${fmt(sum(M.aRows, M.aVol))} L</div></div>
        <div><div class="big" style="color:#df7944;font-size:24px">${fmt(M.bRows.filter(r => !M.isFada(r[M.bNopol])).length)} <span style="font-size:12px;font-weight:600;color:var(--muted)">unit bergerak aktif</span></div><div class="lbl">${M.okB ? M.div.map(d => d + ' ' + M.bRows.filter(r => r[M.bDiv] === d && !M.isFada(r[M.bNopol])).length).join(' · ') + ' · ' + fmt(M.bRows.filter(r => M.isFada(r[M.bNopol])).length) + ' dilelang (FADA)' : 'tb_unitbergerak tidak terbaca'}</div></div></div>
      <div class="ov-pipa-grid"><div class="chart-box" style="height:220px"><canvas id="ov-pend-chart"></canvas></div><div style="overflow:auto">
      <table class="mini-tbl"><thead><tr><th>Wilayah</th><th class="num">Unit</th>${top.map(t => `<th class="num" title="${esc(t[0])}">${esc(t[0].replace(/^Tangki /, 'T. ').replace(/^Trailer /, 'Tr. ').replace(/^Bak Trailer /, 'Bak Tr. '))}</th>`).join('')}<th class="num">Tangki</th><th class="num">Ø Vol (L)</th></tr></thead>
      <tbody>${M.wil.map(w => { const pr = M.pRows.filter(r => r[M.pWil] === w), ar = M.aRows.filter(r => r[M.aWil] === w); return `<tr><td><b>${esc(w)}</b></td><td class="num"><b>${fmt(pr.length)}</b></td>${top.map(t => `<td class="num">${fmt(pr.filter(r => r[M.pJenis] === t[0]).length) || '<span class="dim">–</span>'}</td>`).join('')}<td class="num">${fmt(ar.length)}</td><td class="num">${ar.length ? fmt(avg(ar, M.aVol)) : '–'}</td></tr>`; }).join('')}</tbody>
      <tfoot><tr><td><b>Total</b></td><td class="num"><b>${fmt(M.pRows.length)}</b></td>${top.map(t => `<td class="num"><b>${fmt(t[1])}</b></td>`).join('')}<td class="num"><b>${fmt(M.aRows.length)}</b></td><td class="num"><b>${fmt(avg(M.aRows, M.aVol))}</b></td></tr></tfoot></table></div></div>
      <div style="text-align:right;margin-top:8px"><a href="#pendukung" class="btn btn-outline btn-sm" onclick="switchTab('pendukung');return false;">Buka analisa Unit Pendukung →</a></div>`;
    scheduleChartWork('ov-pend-chart', () => drawStacked('ov-pend-chart', M.wil, M.jenis.map((j, i) => ({ label: j, data: M.wil.map(w => M.pRows.filter(r => r[M.pWil] === w && r[M.pJenis] === j).length), backgroundColor: PALETTE[i % PALETTE.length] })), 'unit'));
  }

  // Chart batang berkelompok (grouped) dengan label nilai
  function drawGrouped(id, labels, datasets, unit) {
    const ctx = $(id); if (!ctx || typeof Chart === 'undefined') return;
    const tc = themeColors(); datasets = datasets.map(d => ({ ...d, borderRadius: 5, borderSkipped: false, maxBarThickness: 40 }));
    let ex = charts[id];
    if (ex && (ex.canvas !== ctx || !ctx.isConnected || ex._t !== 'grouped')) { try { ex.destroy(); } catch (e) {} delete charts[id]; ex = null; }
    if (ex) { ex.data.labels = labels; ex.data.datasets = datasets; ex.options.plugins.legend.labels.color = tc.text; ex.options.scales.x.ticks.color = ex.options.scales.y.ticks.color = tc.text; ex.options.scales.y.grid.color = tc.grid; ex.update(); return; }
    const groupValues = { id: 'groupValues', afterDatasetsDraw(c) { const g = c.ctx; g.save(); g.font = '700 10px Inter, system-ui, sans-serif'; g.fillStyle = themeColors().text; g.textAlign = 'center'; g.textBaseline = 'bottom'; c.data.datasets.forEach((d, di) => { if (!c.isDatasetVisible(di)) return; c.getDatasetMeta(di).data.forEach((bar, i) => { const v = d.data[i]; if (v) g.fillText(fmt(v), bar.x, bar.y - 3); }); }); g.restore(); } };
    const chart = new Chart(ctx, {
      type: 'bar', data: { labels, datasets }, plugins: [groupValues],
      options: {
        responsive: true, maintainAspectRatio: false, locale: 'id-ID', animation: CHART_ANIMATION, devicePixelRatio: CHART_PIXEL_RATIO, layout: { padding: { top: 16 } },
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: true, position: 'bottom', labels: { color: tc.text, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', padding: 10, font: { size: 11, weight: '600' } } },
          tooltip: { backgroundColor: 'rgba(16,26,47,.92)', padding: 10, cornerRadius: 10, titleFont: { weight: '700' }, callbacks: { label: c => ` ${c.dataset.label}: ${fmt(c.parsed.y)} ${unit || ''}` } }
        },
        scales: {
          x: { ticks: { color: tc.text, font: { size: 11 } }, grid: { display: false }, border: { display: false } },
          y: { beginAtZero: true, grace: '10%', ticks: { color: tc.text, precision: 0, font: { size: 11 } }, grid: { color: tc.grid }, border: { display: false } }
        }
      }
    });
    chart._t = 'grouped'; charts[id] = chart;
  }

  // Chart batang bertumpuk (stacked) dengan total di atas tiap batang
  const stackTotals = {
    id: 'stackTotals',
    afterDatasetsDraw(chart) {
      const g = chart.ctx, tot = chart.data.labels.map((_, i) => chart.data.datasets.reduce((a, d, di) => a + (chart.isDatasetVisible(di) ? (+d.data[i] || 0) : 0), 0));
      g.save(); g.font = '700 11px Inter, system-ui, sans-serif'; g.fillStyle = themeColors().text; g.textAlign = 'center'; g.textBaseline = 'bottom';
      const last = [...chart.data.datasets.keys()].reverse().find(di => chart.isDatasetVisible(di));
      if (last === undefined) { g.restore(); return; }
      chart.getDatasetMeta(last).data.forEach((bar, i) => { if (!tot[i]) return; let y = bar.y; chart.data.datasets.forEach((d, di) => { if (chart.isDatasetVisible(di)) y = Math.min(y, chart.getDatasetMeta(di).data[i].y); }); g.fillText(fmt(tot[i]), bar.x, y - 4); });
      g.restore();
    }
  };
  function drawStacked(id, labels, datasets, unit = 'batang') {
    const ctx = $(id); if (!ctx || typeof Chart === 'undefined') return;
    const tc = themeColors(); datasets = datasets.map(d => ({ ...d, borderRadius: 4, borderSkipped: false, maxBarThickness: 54 }));
    let ex = charts[id];
    if (ex && (ex.canvas !== ctx || !ctx.isConnected || ex._t !== 'stacked')) { try { ex.destroy(); } catch (e) {} delete charts[id]; ex = null; }
    if (ex) { ex.data.labels = labels; ex.data.datasets = datasets; ex.options.plugins.legend.labels.color = tc.text; ex.options.scales.x.ticks.color = ex.options.scales.y.ticks.color = tc.text; ex.options.scales.y.grid.color = tc.grid; ex.update(); return; }
    const chart = new Chart(ctx, {
      type: 'bar', data: { labels, datasets }, plugins: [stackTotals],
      options: {
        responsive: true, maintainAspectRatio: false, locale: 'id-ID', animation: CHART_ANIMATION, devicePixelRatio: CHART_PIXEL_RATIO, layout: { padding: { top: 18 } },
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: true, position: 'bottom', labels: { color: tc.text, boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', padding: 10, font: { size: 11, weight: '600' } } },
          tooltip: { backgroundColor: 'rgba(16,26,47,.92)', padding: 10, cornerRadius: 10, titleFont: { weight: '700' }, callbacks: { label: c => ` ${c.dataset.label}: ${fmt(c.parsed.y)} ${unit}`, footer: it => 'Total: ' + fmt(it.reduce((a, c) => a + c.parsed.y, 0)) + ' ' + unit } }
        },
        scales: {
          x: { stacked: true, ticks: { color: tc.text, font: { size: 11 } }, grid: { display: false }, border: { display: false } },
          y: { stacked: true, beginAtZero: true, grace: '8%', ticks: { color: tc.text, precision: 0, font: { size: 11 } }, grid: { color: tc.grid }, border: { display: false } }
        }
      }
    });
    chart._t = 'stacked'; charts[id] = chart;
  }


  /* ---------- Pemeriksaan relasi antar sheet (titik irigasi ↔ engine ↔ irrigator ↔ sumber air) ---------- */
  function relationalChecks() {
    const D = RAW.detail, M = RAW.mesin, I = RAW.irrigator, S = RAW.sumber;
    const clear = sh => { if (sh && !sh.error) { sh.issues = (sh.issues || []).filter(x => !x._rel); sh.rows.forEach(r => { if (r._flag) { Object.keys(r._flag).forEach(k => { if (r._flag[k]._rel) delete r._flag[k]; }); if (!Object.keys(r._flag).length) r._flag = null; } }); } };
    [D, M, I, S].forEach(clear);
    if (!D || D.error || !D.rows.length) return;
    const h = D.headers, K = n => altKey(h, n) || n;
    const cLok = K('Lokasi'), cEng = K('Kode Engine'), cIrr = K('Kode Irigator'), cSrc = K('Sumber Air'), cAir = K('Kode Air'), cWil = K('Wil');
    const add = (sh, r, col, chk) => { const x = { row: (r._row || r._i + 2), col, value: r[col] || '(kosong)', id: r[cLok] || r[col] || '', sheet: sh.name, _rel: true, _calc: true, ...chk }; sh.issues.push(x); (r._flag || (r._flag = {}))[col] = { ...chk, _rel: true }; };
    const idLabel = r => (r[cLok] ? 'titik ' + r[cLok] : 'baris ' + ((r._row || r._i + 2))) + (r[cWil] ? ' (' + r[cWil] + ')' : '');
    const v = (r, c) => String(r[c] || '').trim();
    // kunci referensi dari sheet lain
    const mKey = M && !M.error ? (altKey(M.headers, 'Kode Unit') || 'Kode Unit') : null, mStat = M && !M.error ? (altKey(M.headers, 'Status') || 'Status') : null;
    const iKey = I && !I.error ? (altKey(I.headers, 'KODE UNIT') || altKey(I.headers, 'Kode Unit') || 'KODE UNIT') : null, iStat = I && !I.error ? (altKey(I.headers, 'Status') || 'Status') : null;
    const sKeys = S && !S.error ? S.headers.filter(x => /kode/i.test(x)) : [];
    const mSet = new Map(), iSet = new Map(), sSet = new Set();
    if (mKey) M.rows.forEach(r => { const k = v(r, mKey); if (k) mSet.set(k, r); });
    if (iKey) I.rows.forEach(r => { const k = v(r, iKey); if (k) iSet.set(k, r); });
    if (sKeys.length) S.rows.forEach(r => sKeys.forEach(c => { const k = v(r, c); if (k) sSet.add(k); }));
    // hitung pemakaian ganda
    const useEng = new Map(), useIrr = new Map(), useLok = new Map();
    D.rows.forEach(r => { const e = v(r, cEng), i = v(r, cIrr), l = v(r, cLok); if (e) useEng.set(e, (useEng.get(e) || []).concat(r)); if (i) useIrr.set(i, (useIrr.get(i) || []).concat(r)); if (l) useLok.set(l, (useLok.get(l) || []).concat(r)); });
    D.rows.forEach(r => {
      const e = v(r, cEng), i = v(r, cIrr), a = v(r, cAir), src = v(r, cSrc);
      // kelengkapan titik irigasi
      if (!e) add(D, r, cEng, { level: 'warn', reason: 'Titik irigasi tanpa engine — ' + idLabel(r), suggest: 'Isi Kode Engine yang terpasang di titik ini' });
      const drip = (APP_CONFIG.dripCommodities || []).some(c => { const re = new RegExp('\\b' + c + '\\b', 'i'); return re.test(v(r, cWil)) || re.test(v(r, K('Komoditi'))); });
      if (!i && !drip) add(D, r, cIrr, { level: 'warn', reason: 'Titik irigasi tanpa irrigator — ' + idLabel(r), suggest: 'Isi Kode Irigator (komoditi selain ' + (APP_CONFIG.dripCommodities || []).join('/') + ' memakai irrigator)' });
      if (i && drip) add(D, r, cIrr, { level: 'info', reason: 'Komoditi drip (' + v(r, cWil) + ') tercatat memakai irrigator ' + i + ' — ' + idLabel(r), suggest: 'Pastikan benar; komoditi ini biasanya memakai irigasi tetes tanpa irrigator' });
      if (!a && !src) add(D, r, cAir, { level: 'warn', reason: 'Titik irigasi tanpa sumber air — ' + idLabel(r), suggest: 'Isi Sumber Air dan Kode Air (kode lebung/deep well)' });
      else if (!a) add(D, r, cAir, { level: 'warn', reason: 'Kode Air kosong padahal Sumber Air terisi (' + src + ') — ' + idLabel(r), suggest: 'Isi Kode Air sesuai sheet Sumber Air' });
      else if (!src) add(D, r, cSrc, { level: 'warn', reason: 'Jenis Sumber Air kosong padahal Kode Air terisi (' + a + ') — ' + idLabel(r), suggest: 'Isi jenis sumber air' });
      // pemakaian ganda
      // engine/irrigator dipakai >1 baris: bedakan "baris duplikat" (lokasi sama) dari "dipakai di titik berbeda"
      const dupMsg = (what, code, list) => {
        const loks = list.map(x => x[cLok] || ('baris ' + ((x._row || x._i + 2)))), brs = list.map(x => 'baris ' + ((x._row || x._i + 2))).join(' & ');
        return new Set(loks).size === 1
          ? { reason: 'Baris duplikat: titik ' + loks[0] + ' dengan ' + what + ' ' + code + ' tercatat ' + list.length + ' kali (' + brs + ')', suggest: 'Hapus salah satu baris ganda di sheet Detail Terpasang' }
          : { reason: what.charAt(0).toUpperCase() + what.slice(1) + ' ' + code + ' dipakai di ' + list.length + ' titik irigasi: ' + loks.join(', ') + ' (' + brs + ')', suggest: 'Satu ' + what + ' hanya boleh terpasang di satu titik — periksa kode yang salah ketik atau baris lama yang belum dihapus' };
      };
      if (e && useEng.get(e).length > 1) add(D, r, cEng, { level: 'error', ...dupMsg('engine', e, useEng.get(e)) });
      if (i && useIrr.get(i).length > 1) add(D, r, cIrr, { level: 'error', ...dupMsg('irrigator', i, useIrr.get(i)) });
      // referensi silang ke sheet master
      if (e && mKey && !mSet.has(e)) add(D, r, cEng, { level: 'warn', reason: 'Kode Engine ' + e + ' tidak ditemukan di sheet Mesin — ' + idLabel(r), suggest: 'Periksa ejaan kode atau tambahkan unit ke sheet Mesin' });
      else if (e && mKey && mStat && v(mSet.get(e), mStat) && !/terpasang/i.test(v(mSet.get(e), mStat))) add(D, r, cEng, { level: 'warn', reason: 'Engine ' + e + ' terpasang di ' + idLabel(r) + ' tetapi di sheet Mesin berstatus "' + v(mSet.get(e), mStat) + '"', suggest: 'Samakan status di sheet Mesin atau perbarui titik irigasi', fix: { kind: 'status', value: 'Terpasang', target: { sheet: M.name, row: (mSet.get(e)._row || mSet.get(e)._i + 2), col: mStat }, label: 'Mesin ' + e + ': "' + v(mSet.get(e), mStat) + '" → Terpasang' } });
      if (i && iKey && !iSet.has(i)) add(D, r, cIrr, { level: 'warn', reason: 'Kode Irigator ' + i + ' tidak ditemukan di sheet Irrigator — ' + idLabel(r), suggest: 'Periksa ejaan kode atau tambahkan unit ke sheet Irrigator' });
      else if (i && iKey && iStat && v(iSet.get(i), iStat) && !/terpasang/i.test(v(iSet.get(i), iStat))) add(D, r, cIrr, { level: 'warn', reason: 'Irrigator ' + i + ' terpasang di ' + idLabel(r) + ' tetapi di sheet Irrigator berstatus "' + v(iSet.get(i), iStat) + '"', suggest: 'Samakan status di sheet Irrigator atau perbarui titik irigasi', fix: { kind: 'status', value: 'Terpasang', target: { sheet: I.name, row: (iSet.get(i)._row || iSet.get(i)._i + 2), col: iStat }, label: 'Irrigator ' + i + ': "' + v(iSet.get(i), iStat) + '" → Terpasang' } });
      if (a && sKeys.length && !sSet.has(a)) add(D, r, cAir, { level: 'warn', reason: 'Kode Air ' + a + ' tidak ditemukan di sheet Sumber Air — ' + idLabel(r), suggest: 'Periksa kode (Kode Baru/Kode Lama) di sheet Sumber Air' });
    });
    // lokasi tercatat lebih dari sekali (bisa sah: 2 engine di 1 lokasi) → info
    useLok.forEach((rs, l) => { if (rs.length > 1) rs.forEach(r => add(D, r, cLok, { level: 'info', reason: 'Lokasi ' + l + ' tercatat ' + rs.length + ' kali (engine: ' + rs.map(x => x[cEng] || '-').join(', ') + ')', suggest: 'Pastikan memang ada ' + rs.length + ' unit di lokasi ini, bukan baris ganda' })); });
    // unit berstatus Terpasang di sheet master tetapi tidak tercatat di titik manapun
    if (mKey && mStat) M.rows.forEach(r => { const k = v(r, mKey); if (k && /terpasang/i.test(v(r, mStat)) && !useEng.has(k)) { M.issues.push({ row: (r._row || r._i + 2), col: mStat, value: r[mStat], id: k, sheet: M.name, level: 'warn', _rel: true, _calc: true, reason: 'Mesin ' + k + ' berstatus Terpasang tetapi tidak tercatat di titik irigasi manapun (Detail Terpasang)', suggest: 'Tambahkan ke Detail Terpasang atau ubah status menjadi Standby' }); (r._flag || (r._flag = {}))[mStat] = { level: 'warn', reason: 'Tidak tercatat di Detail Terpasang', _rel: true }; } });
    if (iKey && iStat) I.rows.forEach(r => { const k = v(r, iKey); if (k && /terpasang/i.test(v(r, iStat)) && !useIrr.has(k)) { I.issues.push({ row: (r._row || r._i + 2), col: iStat, value: r[iStat], id: k, sheet: I.name, level: 'warn', _rel: true, _calc: true, reason: 'Irrigator ' + k + ' berstatus Terpasang tetapi tidak tercatat di titik irigasi manapun (Detail Terpasang)', suggest: 'Tambahkan ke Detail Terpasang atau ubah status menjadi Standby' }); (r._flag || (r._flag = {}))[iStat] = { level: 'warn', reason: 'Tidak tercatat di Detail Terpasang', _rel: true }; } });
    // ---- Pompa Sumur ↔ Sumber Air: setiap sumur "Ada Pompa" (PG2) harus punya catatan; catatan yang sumurnya tak lagi ber-pompa = riwayat ----
    const PS = RAW.sumur;
    if (PS && !PS.error && S && !S.error) {
      clear(PS);
      const lokH = (PS.meta && PS.meta.lokH) || 'LOKASI', have = new Set(PS.rows.map(r => String(r[lokH] || '').trim().toUpperCase()).filter(Boolean));
      const pgOk = r => { const df = CONFIG.sumber.defaultFilters || {}; return !df.PG || !r['PG'] || df.PG.includes(String(r['PG']).trim()); };
      const codeOf = r => lokTokens(r['Lokasi'])[0] || String(r['Lokasi'] || '').trim().toUpperCase();
      S.rows.forEach(r => {
        if (!/deep|sumur|bor/i.test(r['Jenis Sumber Air'] || '') || !pgOk(r)) return;
        const pompa = String(r['Pompa'] || '').trim(), code = codeOf(r);
        if (!pompa) { S.issues.push({ row: (r._row || r._i + 2), col: 'Pompa', value: '(kosong)', id: r['Kode Baru'], sheet: S.name, level: 'warn', _rel: true, _calc: true, reason: 'Sumur bor ' + r['Kode Baru'] + ' (' + r['Lokasi'] + ') belum diisi kolom Pompa', suggest: 'Isi Ada Pompa / Kosong / Rusak (atau lewat Pindah Pompa Sumur)' }); return; }
        if (/ada/i.test(pompa) && code && !lokTokens(r['Lokasi']).some(c => have.has(c))) S.issues.push({ row: (r._row || r._i + 2), col: 'Pompa', value: pompa, id: r['Kode Baru'], sheet: S.name, level: 'info', _rel: true, _calc: true, reason: 'Sumur ' + r['Kode Baru'] + ' (' + r['Lokasi'] + ') ber-pompa tetapi belum ada catatan di sheet Pompa Sumur', suggest: 'Tab Sumur Bor → Sinkron dari Sumber Air' });
      });
      PS.rows.forEach(r => {
        const st = r['Status Catatan'];
        if (st === 'Lokasi tak dikenal') PS.issues.push({ row: (r._row || r._i + 2), col: lokH, value: r[lokH], id: r[lokH], sheet: PS.name, level: 'warn', _rel: true, _calc: true, reason: 'Lokasi ' + r[lokH] + ' tidak cocok dengan sumur bor manapun di Sumber Air', suggest: 'Periksa ejaan kode lokasi (mis. 114E) di sheet Pompa Sumur' });
        else if (st === 'Pompa sudah dipindah') PS.issues.push({ row: (r._row || r._i + 2), col: lokH, value: r[lokH], id: r[lokH], sheet: PS.name, level: 'info', _rel: true, _calc: true, reason: 'Catatan ' + r[lokH] + ': pompa di sumur ini sudah ' + (r['Pompa (Sumber Air)'] || 'tidak ada') + ' menurut Sumber Air (riwayat)', suggest: 'Tab Sumur Bor → Sinkron dari Sumber Air untuk mengarsipkan' });
      });
    }
  }

  /* ---------- Peringatan kualitas data ---------- */
  let ISSUES = [], lastIssueSig = '';
  function updateIssues() {
    ISSUES = [];
    if (RAW.aktwil && !RAW.aktwil.error) (RAW.aktwil.issues || []).forEach(x => ISSUES.push({ ...x, key: 'pendukung' }));
    if (RAW.bergerak && !RAW.bergerak.error) (RAW.bergerak.issues || []).forEach(x => ISSUES.push({ ...x, key: 'pendukung' }));
    Object.keys(CONFIG).forEach(k => {
      (RAW[k].issues || []).forEach(x => ISSUES.push({ ...x, key: k }));
      // header kolom yang dipakai filter/chart/KPI tidak ditemukan → peringatan terlihat (bukan hanya console)
      if (RAW[k].headers && RAW[k].headers.length) {
        const need = new Set([...(CONFIG[k].filters || []), ...(CONFIG[k].charts || []).filter(c => c.key).map(c => c.key)]);
        need.forEach(f => { if (!altKey(RAW[k].headers, f)) ISSUES.push({ key: k, sheet: RAW[k].name, row: 1, col: f, value: '(header tidak ada)', level: 'warn', reason: 'Kolom "' + f + '" tidak ditemukan di baris header sheet — filter/chart terkait kosong', suggest: 'Kembalikan nama header menjadi "' + f + '" atau tambahkan sinonimnya di config.js' }); });
      }
    });
    // Isu status ukur vs volume real: informasikan anomali yang perlu verifikasi lapangan,
    // tanpa menebak status dan tanpa menulis kembali ke spreadsheet.
    const S = RAW.sumber;
    if (S && !S.error) {
      const hMeasure = altKey(S.headers || [], 'Keterangan Ukur') || 'Keterangan Ukur';
      const hVolume = altKey(S.headers || [], 'Volume Real Ukur (Overflow Terbuka)') || 'Volume Real Ukur (Overflow Terbuka)';
      S.rows.forEach(r => {
        const measure = String(r[hMeasure] || '').trim(), volume = r._num && r._num[hVolume];
        if (!/^belum\s+ukur$/i.test(measure) || !Number.isFinite(volume) || volume <= 0) return;
        const row = r._row || r._i + 2;
        const chk = { level: 'warn', reason: 'Keterangan Ukur "Belum Ukur" tetapi Volume Real bernilai positif (' + volume + ' m³)',
          suggest: 'Verifikasi catatan ukur dan nilai volume; ubah status hanya setelah dikonfirmasi.' };
        ISSUES.push({ key: 'sumber', sheet: S.name, row, id: r['Kode Baru'] || '', col: hMeasure, value: r[hMeasure], ...chk });
        (r._flag || (r._flag = {}))[hMeasure] = { ...chk, _calc: true };
      });
    }
    // Trend bersifat otomatis, tetapi tanggal masa depan dapat membuat KPI "terkini"
    // tampak melampaui hari ini. Tandai untuk verifikasi; jangan menghapus/mengubah baris.
    const T = RAW.trend;
    if (T && !T.error) {
      const hDate = altKey(T.headers || [], 'Tanggal') || 'Tanggal';
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const todayKey = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      T.rows.forEach(r => {
        const d = tlParseDate(r[hDate]); if (!d) return;
        d.setHours(0, 0, 0, 0); if (d <= today) return;
        const row = r._row || r._i + 2, value = r[hDate];
        ISSUES.push({ key: 'overview', sheet: T.name, row, col: hDate, value, id: value, level: 'warn',
          reason: 'Tanggal Trend ' + value + ' lebih besar dari tanggal perangkat (' + todayKey + ')',
          suggest: 'Verifikasi jam/zona waktu Apps Script dan spreadsheet. Jangan ubah tanggal sebelum dikonfirmasi.' });
      });
    }
    const order = { error: 0, warn: 1, info: 2 };
    ISSUES.sort((a, b) => order[a.level] - order[b.level] || a.sheet.localeCompare(b.sheet) || a.row - b.row);
    const important = ISSUES.filter(x => x.level !== 'info');
    const btn = $('issuesBtn');
    btn.style.display = ISSUES.length ? '' : 'none';
    $('issuesCount').textContent = important.length || ISSUES.length;
    btn.classList.toggle('btn-warn', important.length > 0); btn.classList.toggle('btn-glass', important.length === 0);
    btn.innerHTML = `${ico(important.length ? 'warning' : 'info')} <span id="issuesCount">${important.length || ISSUES.length}</span> <span class="t">${important.length ? 'peringatan data' : 'info data'}</span>`;
    const sel = $('iss-sheet'); const cur = sel.value;
    sel.innerHTML = '<option value="">Semua sheet</option>' + [...new Set(ISSUES.map(x => x.sheet))].map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(''); sel.value = cur;
    // notifikasi bila ada temuan baru dibanding sync sebelumnya
    const sig = important.map(x => x.sheet + x.row + x.col + x.value).join('|');
    if (important.length && sig !== lastIssueSig) {
      const nErr = important.filter(x => x.level === 'error').length;
      const nRel = important.filter(x => x._rel).length;
      setTimeout(() => toast(`⚠️ ${important.length} temuan data${nErr ? ` (${nErr} error)` : ''}${nRel ? ` · ${nRel} relasi titik irigasi/engine/irrigator/sumber air` : ''} — klik tombol "peringatan data" untuk detail`, 'warn'), 1200);
    }
    lastIssueSig = sig;
    if ($('issuesModal').classList.contains('show')) renderIssues();
  }
  function renderIssues() {
    const lv = { error: $('iss-err').checked, warn: $('iss-warn').checked, info: $('iss-info').checked }, sh = $('iss-sheet').value;
    const list = ISSUES.filter(x => lv[x.level] && (!sh || x.sheet === sh));
    const chip = l => l === 'error' ? '<span class="chip chip-red">Error</span>' : l === 'warn' ? '<span class="chip chip-amber">Peringatan</span>' : '<span class="chip chip-gray">Info</span>';
    $('issuesBody').innerHTML = list.length ? list.slice(0, 500).map(x => `<tr class="clickable" data-key="${x.key}" data-row="${x.row}"><td>${chip(x.level)}</td><td>${esc(x.sheet)}</td><td><b>${x.row}</b></td><td>${esc(x.id)}</td><td>${esc(x.col)}</td><td class="v">${esc(x.value)}</td><td>${esc(x.reason)}</td><td class="s">${esc(x.suggest)}</td></tr>`).join('') + (list.length > 500 ? `<tr><td colspan="8" class="empty">… ${list.length - 500} lainnya (export CSV untuk lengkap)</td></tr>` : '')
      : '<tr><td colspan="8" class="empty">✅ Tidak ada temuan untuk filter ini</td></tr>';
  }
  window.openIssues = () => { if (!ISSUES.some(x => x.level !== 'info')) $('iss-info').checked = true; $('issuesModal').classList.add('show'); renderIssues(); const n = ISSUES.filter(x => x.fix && x.fix.kind).length, b = $('iss-repair'); if (b) { b.innerHTML = ico('tool') + ' Perbaikan format' + (n ? ' (' + n + ')' : ''); b.disabled = false; b.classList.toggle('btn-primary', !!n); b.classList.toggle('btn-outline', !n); b.title = n ? n + ' sel salah format tanggal/angka/rumus bisa diperbaiki otomatis' : 'Saat ini tidak ada sel salah format — klik untuk melihat penjelasan'; } };
  window.repairIssues = () => { if (window.FSEdit && FSEdit.repairAll) FSEdit.repairAll(ISSUES); };
  window.closeIssues = () => $('issuesModal').classList.remove('show');
  window.exportIssues = () => {
    const h = ['Level', 'Sheet', 'Baris', 'Kode', 'Kolom', 'Nilai Terinput', 'Masalah', 'Saran'];
    const csv = [h.join(','), ...ISSUES.map(x => [x.level, x.sheet, x.row, x.id, x.col, x.value, x.reason, x.suggest].map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); a.download = `peringatan_data_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('issuesBtn').addEventListener('click', openIssues);
  $('issuesModal').addEventListener('click', e => { if (e.target.id === 'issuesModal') closeIssues(); });
  ['iss-err', 'iss-warn', 'iss-info', 'iss-sheet'].forEach(id => $(id).addEventListener('change', renderIssues));
  // klik baris temuan → buka tab terkait, cari kode-nya, tampilkan detail
  $('issuesBody').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-key]'); if (!tr) return;
    const k = tr.dataset.key, i = +tr.dataset.row - 2, id = tr.cells[3] ? tr.cells[3].textContent.trim() : ''; closeIssues(); switchTab(k);
    if (k === 'pendukung') { // view kustom: cari lewat kotak pencarian, lalu sorot baris
      pendState.wil.clear(); pendState.jenis.clear(); pendState.akt.clear(); pendState.q = id.toLowerCase();
      if ($("pend-q")) $("pend-q").value = id; renderPend();
      const row = [...document.querySelectorAll('#pend-tb tr, #pend-tbA tr')].find(x => [...x.cells].some(c => c.textContent.trim() === id));
      if (row) { row.classList.add('row-hl'); row.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => row.classList.remove('row-hl'), 3000); }
      return;
    }
    if (k === 'pipa' || !RAW[k] || RAW[k].error || !state[k]) return; // view tanpa tabel baris/sheet gagal: cukup pindah tab
    const r = RAW[k].rows.find(x => (x._row || x._i + 2) === i + 2) || RAW[k].rows[i]; if (!r) return;
    const idc = RAW[k].meta.idCol; resetFilters(k); if ($(k + '-search')) $(k + '-search').value = r[idc] || ''; state[k].search = r[idc] || ''; renderView(k); showDetail(k, r._i);
  });

  /* ---------- export ---------- */
  window.exportCSV = function () {
    const k = currentTab === 'overview' ? 'detail' : currentTab; if (!RAW[k] || RAW[k].error) { toast('Tidak ada data untuk diekspor'); return; }
    const dl = (name, h, rows) => {
      const csv = [h.join(','), ...rows.map(r => h.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `${name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return a.download;
    };
    if (k === 'riwayat') { const H = ['Waktu', 'Jenis', 'Kode Engine', 'Kode Irigator', 'Lokasi Lama', 'Wil Lama', 'Lokasi Baru', 'Wil Baru', 'Kode Air Baru', 'Sumber Air', 'Keterangan', 'Pengguna', 'Baris']; const rows = histFiltered().map(e => ({ Waktu: e.t ? e.t.toLocaleString('id-ID') : '', Jenis: HT[e.type].l + (e.tag ? ' (' + e.tag + ')' : ''), 'Kode Engine': e.eng, 'Kode Irigator': e.irr, 'Lokasi Lama': e.from.lok, 'Wil Lama': e.from.wil, 'Lokasi Baru': e.to.lok, 'Wil Baru': e.to.wil, 'Kode Air Baru': e.to.ka, 'Sumber Air': e.to.sa, Keterangan: e.ket, Pengguna: e.user, Baris: e.row })); toast('Diunduh: ' + dl('Riwayat_Unit', H, rows)); return; }
    if (k === 'peta') { const H = ['Kode', 'Lokasi', 'Wil', 'Jenis', 'Kondisi', 'Lintang', 'Bujur', 'Volume', 'Pompa', 'Hari Sejak Maintenance', 'Unit Terpasang', 'Peringatan']; const rows = mapFiltered().map(p => ({ Kode: p.kode, Lokasi: p.lok, Wil: p.wil, Jenis: p.r['Jenis Sumber Air'] || '', Kondisi: p.kond, Lintang: p.ll[0], Bujur: p.ll[1], Volume: p.vol || '', Pompa: p.pompa, 'Hari Sejak Maintenance': p.days ?? '', 'Unit Terpasang': p.units.map(u => (u['Kode Engine'] || '') + (u['Kode Irigator'] ? '+' + u['Kode Irigator'] : '')).join(' '), Peringatan: p.iss.length })); toast('Diunduh: ' + dl('Peta_Titik_Irigasi', H, rows)); return; }
    if (k === 'pendukung') { // view kustom: ekspor sesuai filter aktif, dua berkas (unit + tangki aktivitas)
      const V = pendView(); if (!V.M.ok) { toast('Data unit pendukung belum siap'); return; }
      const f1 = dl(RAW.pendukung.name + '_tb_pendukung', V.M.P.headers, V.p);
      let msg = `Export ${fmt(V.p.length)} unit → ${f1}`;
      if (V.M.okA) { const f2 = dl(RAW.pendukung.name + '_tb_aktwilayah', V.M.A.headers, V.a); msg += ` · ${fmt(V.a.length)} tangki → ${f2}`; }
      toast(msg); return;
    }
    const h = RAW[k].headers, rows = (k === 'pipa' || !state[k]) ? RAW[k].rows : filtered(k);
    const f = dl(RAW[k].name, h, rows);
    toast(`Export ${fmt(rows.length)} baris → ${f}`);
  };

  /* ---------- init ---------- */
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  const moreBtn = $('moreBtn'), moreClose = $('moreClose'), moreScrim = $('moreScrim');
  if (moreBtn) moreBtn.addEventListener('click', () => {
    const open = !document.body.classList.contains('nav-more-open');
    setMoreNav(open);
    if (open && moreClose) moreClose.focus();
  });
  if (moreClose) moreClose.addEventListener('click', closeMoreNav);
  if (moreScrim) moreScrim.addEventListener('click', closeMoreNav);
  window.addEventListener('resize', () => { if (window.innerWidth > 900) closeMoreNav(); });
  $('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  $('sheetLink').href = 'https://docs.google.com/spreadsheets/d/' + APP_CONFIG.spreadsheetId;
  window.addEventListener('hashchange', () => switchTab(location.hash.replace('#', '')));
  // Tab tersembunyi → matikan timer (hemat kuota & baterai). Tab aktif lagi →
  // lanjutkan SISA jeda; bila data sudah tertinggal, sinkron setelah 1,5 dtk.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(timer); timer = null; return; }
    if (!APP_CONFIG.autoRefreshMs) return;
    const sisa = APP_CONFIG.autoRefreshMs - (Date.now() - lastSyncAt);
    scheduleAuto(sisa > 0 ? sisa : 1500);
  });
  window.addEventListener('error', e => { if (/Chart/.test(e.message)) toast('Library grafik gagal dimuat — periksa koneksi internet', true); });
  if (typeof Chart === 'undefined') toast('Library grafik (Chart.js) tidak termuat — grafik disembunyikan', true);
  else Chart.defaults.font.family = 'Inter, system-ui, sans-serif';

  /* ---------- PWA install prompt ---------- */
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; const b = $('installBtn'); if (b) b.style.display = ''; });
  $('installBtn')?.addEventListener('click', async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('installBtn').style.display = 'none'; });
  window.addEventListener('appinstalled', () => { toast('Aplikasi berhasil dipasang ✔'); const b = $('installBtn'); if (b) b.style.display = 'none'; });

  /* ---------- jembatan untuk modul edit (edit.js) ---------- */
  /* =====================================================================
     RIWAYAT UNIT (timeline) — sumber: sheet "Log Perpindahan" (Pasang/Pindah/Tarik/Tukar, ditulis otomatis Apps Script)
     + "Log Pompa Sumur" (pindah pompa). Tidak ada rekonstruksi ke belakang: hanya kejadian yang tercatat di log.
     ===================================================================== */
  const HT = { // jenis kejadian
    PASANG: { l: 'Pasang', i: '➕', c: '#16845d' }, PINDAH: { l: 'Pindah', i: '➡️', c: '#267dca' }, TARIK: { l: 'Tarik ke Bengkel', i: '🔧', c: '#cf4f63' },
    TUKAR: { l: 'Tukar Unit', i: '🔁', c: '#bd7b18' }, POMPA: { l: 'Pompa Sumur', i: '🛢️', c: '#0e938b' }, KOREKSI: { l: 'Koreksi Data', i: '✏️', c: '#7f8da8' }
  };
  const histState = { q: '', types: new Set(), days: 0, wil: '', built: 0 };
  function parseWaktu(v) {
    const s = String(v || '').trim(); if (!s) return null;
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const d = new Date(s); return isNaN(d) ? null : d;
  }
  const up = v => String(v || '').trim().toUpperCase();
  function histModel(force) {
    const L = RAW.log, P = RAW.logpompa, key = (L ? L.rows.length : 0) + ':' + (P ? P.rows.length : 0) + ':' + (RAW.detail ? RAW.detail.rows.length : 0);
    if (!force && histModel._m && histModel._m.key === key) return histModel._m;
    const ev = [];
    (L && !L.error ? L.rows : []).forEach(r => {
      const t = parseWaktu(r['Waktu']); const fromL = up(r['Lokasi Lama']), toL0 = String(r['Lokasi Baru'] || '').trim(), toL = up(toL0);
      let type = 'PINDAH', tag = '';
      if (fromL === 'PASANG BARU') type = 'PASANG';
      else if (toL === 'TARIK KE BENGKEL') type = 'TARIK';
      else if (/\(.+\)$/.test(toL0)) { type = 'TUKAR'; tag = toL0.replace(/^.*\((.+)\)$/, '$1'); }
      else if (fromL && fromL === toL.replace(/\s+/g, '')) type = 'KOREKSI';
      const kaNew = String(r['Kode Air Baru'] || '').replace(/\s*\(rumus\)\s*$/i, '');
      ev.push({ t, ts: t ? t.getTime() : 0, user: r['Pengguna'] || '', type, tag, eng: up(r['Kode Engine']), irr: up(r['Kode Irigator']), row: r['Baris'],
        from: { lok: type === 'PASANG' ? '' : fromL, wil: r['Wil Lama'] || '', ka: r['Kode Air Lama'] || '' },
        to: { lok: type === 'TARIK' ? '' : (type === 'TUKAR' ? up(toL0.replace(/\s*\(.+\)$/, '')) : toL), wil: r['Wil Baru'] || '', ka: kaNew, sa: r['Sumber Air Baru'] || '' },
        ket: String(r['Keterangan'] || '').replace(/^\s*\|\s*/, ''), src: 'Log Perpindahan', _r: r._row });
    });
    (P && !P.error ? P.rows : []).forEach(r => {
      const t = parseWaktu(r['Waktu']);
      ev.push({ t, ts: t ? t.getTime() : 0, user: r['Pengguna'] || '', type: 'POMPA', tag: String(r['Aksi'] || ''), eng: '', irr: '', pump: [up(r['Pompa Lama']), up(r['Pompa Baru'])].filter(Boolean), row: r['Baris'],
        from: { lok: '', wil: '', ka: r['Pompa Lama'] || '' }, to: { lok: up(r['Lokasi']), wil: '', ka: r['Pompa Baru'] || '', sa: r['Kode Sumur'] || '' }, ket: String(r['Keterangan'] || ''), src: 'Log Pompa Sumur', _r: r._row });
    });
    ev.sort((a, b) => b.ts - a.ts);
    ev.forEach((e, i) => { e.id = i; e.wils = [e.from.wil, e.to.wil].filter(Boolean); e.codes = [e.eng, e.irr, e.from.lok, e.to.lok].concat(e.pump || []).filter(Boolean); e._s = (e.codes.join(' ') + ' ' + e.user + ' ' + e.ket + ' ' + e.tag + ' ' + HT[e.type].l).toLowerCase(); });
    // indeks per kode unit / lokasi
    const byCode = new Map(); ev.forEach(e => e.codes.forEach(c => { if (!byCode.has(c)) byCode.set(c, []); byCode.get(c).push(e); }));
    const m = { key, ev, byCode, missing: !!(L && L.missing) && !!(P && P.missing), wils: [...new Set(ev.flatMap(e => e.wils))].sort() };
    histModel._m = m; return m;
  }
  // status unit saat ini (dari Detail Terpasang / Mesin / Irrigator / Sumber Air)
  function unitNow(code) {
    code = up(code); const out = { code, kind: '', det: null, mesin: null, irr: null, sumber: null };
    const D = RAW.detail && !RAW.detail.error ? RAW.detail.rows : [];
    out.det = D.find(r => up(r['Kode Engine']) === code) || D.find(r => up(r['Kode Irigator']) === code) || null;
    if (RAW.mesin && !RAW.mesin.error) out.mesin = RAW.mesin.rows.find(r => up(r['Kode Unit']) === code) || null;
    if (RAW.irrigator && !RAW.irrigator.error) out.irr = RAW.irrigator.rows.find(r => up(r['KODE UNIT'] || r['Kode Unit']) === code) || null;
    if (out.mesin) out.kind = 'mesin'; else if (out.irr) out.kind = 'irrigator';
    if (!out.kind) { const S = RAW.sumber && !RAW.sumber.error ? RAW.sumber.rows : []; out.sumber = S.find(r => up(r['Kode Baru']) === code) || S.find(r => up(r['Lokasi']).replace(/\s+/g, '') === code && r['PG'] === 'PG2') || null; if (out.sumber) out.kind = 'lokasi'; else if (!out.det) { if (D.some(r => up(r['Lokasi']) === code)) out.kind = 'lokasi'; } }
    if (!out.kind && out.det) out.kind = up(out.det['Kode Engine']) === code ? 'mesin' : 'irrigator';
    if (out.kind === 'lokasi') out.det = D.find(r => up(r['Lokasi']) === code) || null;
    return out;
  }
  const histDate = t => t ? t.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '–';
  const histTime = t => t ? t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  const daysAgo = t => t ? Math.max(0, Math.floor((Date.now() - t.getTime()) / 864e5)) : null;
  const codeChip = c => c ? `<a class="hist-code" data-code="${esc(c)}" title="Riwayat ${esc(c)}">${esc(c)}</a>` : '';
  function evTitle(e, focus) {
    const f = up(focus);
    const who = e.type === 'POMPA' ? '' : [e.eng ? codeChip(e.eng) : '', e.irr ? codeChip(e.irr) : ''].filter(Boolean).join(' <span class="muted">+</span> ');
    if (e.type === 'PASANG') return `${who} dipasang di ${codeChip(e.to.lok)}${e.to.wil ? ` <span class="hist-wil">${esc(e.to.wil)}</span>` : ''}`;
    if (e.type === 'TARIK') return `${who} ditarik ke bengkel dari ${codeChip(e.from.lok)}${e.from.wil ? ` <span class="hist-wil">${esc(e.from.wil)}</span>` : ''}`;
    if (e.type === 'TUKAR') return `${who} — ${esc(e.tag || 'tukar unit')} di ${codeChip(e.to.lok)}`;
    if (e.type === 'POMPA') return `${esc(e.tag || 'Pompa sumur')} ${codeChip(e.to.lok)}${e.to.sa ? ' <span class="muted">' + esc(e.to.sa) + '</span>' : ''}${e.from.ka || e.to.ka ? `: <b>${esc(e.from.ka || '–')}</b> → <b>${esc(e.to.ka || '–')}</b>` : ''}`;
    if (e.type === 'KOREKSI') return `${who} data titik ${codeChip(e.to.lok)} dikoreksi${e.from.wil !== e.to.wil ? ` (Wil ${esc(e.from.wil || '–')} → ${esc(e.to.wil || '–')})` : ''}`;
    return `${who} dipindah ${codeChip(e.from.lok)}${e.from.wil && e.from.wil !== e.to.wil ? ` <span class="hist-wil">${esc(e.from.wil)}</span>` : ''} → ${codeChip(e.to.lok)}${e.to.wil ? ` <span class="hist-wil">${esc(e.to.wil)}</span>` : ''}`;
  }
  function evMeta(e) {
    const parts = [];
    if (e.type !== 'POMPA' && (e.from.ka || e.to.ka) && e.type !== 'TARIK') parts.push('Kode air ' + (e.from.ka && e.from.ka !== e.to.ka ? esc(e.from.ka) + ' → ' : '') + esc(e.to.ka || '–') + (e.to.sa ? ' (' + esc(e.to.sa) + ')' : ''));
    if (e.type === 'TARIK' && e.from.ka) parts.push('Kode air sebelumnya ' + esc(e.from.ka));
    if (e.ket) parts.push(esc(e.ket));
    if (e.user) parts.push('oleh ' + esc(e.user.replace(/@.*/, '')));
    if (e.row) parts.push('baris ' + esc(e.row));
    return parts.join(' · ');
  }
  function evItem(e, focus) {
    const h = HT[e.type];
    return `<li class="hist-item" style="--c:${h.c}"><span class="hist-dot">${uiIcon(h.i)}</span><div class="hist-body"><div class="hist-top"><span class="hist-type">${h.l}</span><span class="hist-when">${histDate(e.t)} ${histTime(e.t)}</span></div><div class="hist-title">${evTitle(e, focus)}</div><div class="hist-meta">${evMeta(e)}</div></div></li>`;
  }
  function timelineHTML(list, focus, limit) {
    if (!list.length) return '<div class="empty">Belum ada kejadian tercatat</div>';
    const show = limit ? list.slice(0, limit) : list; const groups = [];
    show.forEach(e => { const k = e.t ? e.t.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) : 'Tanpa tanggal'; const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(e); else groups.push({ k, items: [e] }); });
    return groups.map(g => `<div class="hist-day"><div class="hist-dayhead">${esc(g.k)} <span>${g.items.length} kejadian</span></div><ul class="hist-list">${g.items.map(e => evItem(e, focus)).join('')}</ul></div>`).join('') +
      (limit && list.length > limit ? `<div class="hist-more"><button type="button" class="btn btn-outline" id="hist-more" data-n="${limit}">Tampilkan ${fmt(Math.min(100, list.length - limit))} kejadian lagi (${fmt(list.length - limit)} tersisa)</button></div>` : '');
  }
  function histFiltered() {
    const M = histModel(), q = histState.q, cut = histState.days ? Date.now() - histState.days * 864e5 : 0;
    return M.ev.filter(e => (!histState.types.size || histState.types.has(e.type)) && (!cut || e.ts >= cut) && (!histState.wil || e.wils.includes(histState.wil)) && (!q || e._s.includes(q)));
  }
  function buildHist() {
    const el = $('view-riwayat'); if (!el) return;
    el.innerHTML = `
      <div class="pend-hero hist-hero" id="hist-hero"></div>
      <div class="pend-toolbar hist-toolbar">
        <div class="hist-search"><label>🔍 Cari unit / lokasi</label><input type="search" class="pend-q" id="hist-q" placeholder="Kode engine, irrigator, lokasi, pengguna… (mis. SPC0090, 157J)" value="${esc(histState.q)}"></div>
        <div class="hist-ctl"><label>Jenis kejadian</label><div class="hist-types" id="hist-types">${Object.keys(HT).map(k => `<button type="button" class="chip chip-gray hist-tbtn ${histState.types.has(k) ? 'on' : ''}" data-t="${k}" style="--c:${HT[k].c}">${uiIcon(HT[k].i)} ${HT[k].l}</button>`).join('')}</div></div>
        <div class="hist-ctl"><label>Periode</label><select id="hist-days">${[[0, 'Semua'], [7, '7 hari terakhir'], [30, '30 hari terakhir'], [90, '90 hari terakhir'], [365, '1 tahun terakhir']].map(([v, l]) => `<option value="${v}" ${histState.days === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="hist-ctl"><label>Wilayah</label><select id="hist-wil"><option value="">Semua</option></select></div>
        <div class="hist-ctl hist-reset"><label>&nbsp;</label><button type="button" class="btn btn-outline" id="hist-clear">Reset</button></div>
      </div>
      <div class="hist-grid">
        <div class="card hist-main"><h3>Linimasa kejadian <span class="muted" id="hist-count"></span></h3><div id="hist-timeline"></div></div>
        <div class="hist-side">
          <div class="card"><h3>Unit paling sering berpindah</h3><div id="hist-rank"></div></div>
          <div class="card"><h3>Titik paling sering berganti unit</h3><div id="hist-rank-lok"></div></div>
          <div class="card"><h3>Aktivitas per bulan</h3><div id="hist-month"></div></div>
        </div>
      </div>`;
    $('hist-q').oninput = debounce(() => { histState.q = $('hist-q').value.toLowerCase().trim(); renderHist(); }, 200);
    $('hist-types').onclick = e => { const b = e.target.closest('.hist-tbtn'); if (!b) return; const t = b.dataset.t; histState.types.has(t) ? histState.types.delete(t) : histState.types.add(t); b.classList.toggle('on'); renderHist(); };
    $('hist-days').onchange = () => { histState.days = +$('hist-days').value; renderHist(); };
    $('hist-wil').onchange = () => { histState.wil = $('hist-wil').value; renderHist(); };
    $('hist-clear').onclick = () => { histState.q = ''; histState.types.clear(); histState.days = 0; histState.wil = ''; buildHist(); renderHist(); };
    el.onclick = e => {
      const c = e.target.closest('.hist-code'); if (c) { showHistory(c.dataset.code); return; }
      const m = e.target.closest('#hist-more'); if (m) { histState.limit = (+m.dataset.n || 60) + 100; renderHist(); return; }
      const k = e.target.closest('.hist-kpi'); if (k && k.dataset.t) { const t = k.dataset.t; histState.types.clear(); if (t !== 'ALL') histState.types.add(t); el.querySelectorAll('.hist-tbtn').forEach(b => b.classList.toggle('on', histState.types.has(b.dataset.t))); renderHist(); }
    };
  }
  function renderHist() {
    const el = $('view-riwayat'); if (!el || !$('hist-hero')) return;
    const M = histModel(), rows = histFiltered(), all = M.ev;
    setBadge('riwayat', fmt(all.length));
    // hero KPI
    const d30 = all.filter(e => e.ts >= Date.now() - 30 * 864e5).length, last = all[0];
    const cnt = t => all.filter(e => e.type === t).length;
    const kpi = (t, v, l, note, st) => `<button type="button" class="pend-card hist-kpi ${(t === 'ALL' ? !histState.types.size : histState.types.size === 1 && histState.types.has(t)) ? 'on' : ''}" data-t="${t}" style="--c:${t === 'ALL' ? '#465675' : HT[t].c}"><div class="pc-head"><span class="pc-ico">${uiIcon(t === 'ALL' ? '🕘' : HT[t].i)}</span><span class="pc-note">${esc(note)}</span></div><div class="pc-val">${v}</div><div class="pc-lbl">${esc(l)}</div><div class="pc-stats">${st.map(([b, l2, cls]) => `<div class="${cls || ''}"><b>${b}</b><span>${esc(l2)}</span></div>`).join('')}</div></button>`;
    const units = new Set(all.flatMap(e => [e.eng, e.irr].filter(Boolean))).size;
    $('hist-hero').innerHTML = M.missing && !all.length
      ? `<div class="alert" style="grid-column:1/-1">ℹ️ Sheet <b>Log Perpindahan</b> belum ada di spreadsheet — sheet ini dibuat otomatis oleh Apps Script saat pertama kali ada aksi Pasang / Pindah / Tarik / Tukar dari dashboard. Riwayat akan muncul setelah itu.</div>`
      : kpi('ALL', fmt(all.length), 'Total kejadian tercatat', last ? 'terakhir ' + histDate(last.t) : 'belum ada', [[fmt(d30), '30 hari terakhir'], [fmt(units), 'unit terlibat'], [fmt(cnt('POMPA')), 'pindah pompa sumur', cnt('POMPA') ? '' : 'muted'], [fmt(cnt('KOREKSI')), 'koreksi data', 'muted']])
        + kpi('PASANG', fmt(cnt('PASANG')), 'Pemasangan', 'unit dipasang', [[fmt(all.filter(e => e.type === 'PASANG' && e.ts >= Date.now() - 30 * 864e5).length), '30 hari terakhir'], [fmt(new Set(all.filter(e => e.type === 'PASANG').map(e => e.to.lok)).size), 'titik berbeda']])
        + kpi('PINDAH', fmt(cnt('PINDAH')), 'Perpindahan', 'antar titik', [[fmt(all.filter(e => e.type === 'PINDAH' && e.ts >= Date.now() - 30 * 864e5).length), '30 hari terakhir'], [fmt(all.filter(e => e.type === 'PINDAH' && e.from.wil && e.to.wil && e.from.wil !== e.to.wil).length), 'lintas wilayah']])
        + kpi('TARIK', fmt(cnt('TARIK')), 'Tarik ke bengkel', 'unit ditarik', [[fmt(all.filter(e => e.type === 'TARIK' && e.ts >= Date.now() - 30 * 864e5).length), '30 hari terakhir'], [fmt(cnt('TUKAR')), 'tukar unit', cnt('TUKAR') ? '' : 'muted']]);
    // wil options
    const wsel = $('hist-wil'); if (wsel.options.length <= 1) M.wils.forEach(w => { const o = document.createElement('option'); o.value = w; o.textContent = w; wsel.appendChild(o); }); wsel.value = histState.wil;
    $('hist-count').textContent = rows.length === all.length ? `· ${fmt(all.length)} kejadian` : `· ${fmt(rows.length)} dari ${fmt(all.length)} kejadian`;
    $('hist-timeline').innerHTML = timelineHTML(rows, '', histState.limit || 60);
    // ranking unit (engine/irrigator) berdasarkan kejadian PINDAH+TARIK+PASANG dalam filter periode/wil
    const base = all.filter(e => (!histState.days || e.ts >= Date.now() - histState.days * 864e5) && (!histState.wil || e.wils.includes(histState.wil)));
    const rank = (keyFn, label) => { const m = new Map(); base.forEach(e => keyFn(e).forEach(c => { if (!c) return; const o = m.get(c) || { n: 0, last: 0, types: {} }; o.n++; o.last = Math.max(o.last, e.ts); o.types[e.type] = (o.types[e.type] || 0) + 1; m.set(c, o); })); const arr = [...m.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, 10); const mx = Math.max(1, ...arr.map(x => x[1].n));
      return arr.length ? `<ul class="sb-list rank hist-rank">${arr.map(([c, o], i) => `<li><span class="rk">${i + 1}</span><b>${codeChip(c)}</b><div class="sb-bar"><span style="width:${o.n / mx * 100}%;background:${PALETTE[i % PALETTE.length]}"></span></div><span title="${esc(Object.entries(o.types).map(([t, n]) => HT[t].l + ' ' + n).join(', '))}">${o.n}×</span></li>`).join('')}</ul>` : `<div class="empty">Belum ada ${label}</div>`; };
    $('hist-rank').innerHTML = rank(e => e.type === 'POMPA' ? [] : [e.eng], 'data unit');
    $('hist-rank-lok').innerHTML = rank(e => e.type === 'POMPA' ? [e.to.lok] : [e.from.lok, e.to.lok].filter((v, i, a) => v && a.indexOf(v) === i), 'data titik');
    // per bulan
    const months = {}; base.forEach(e => { if (!e.t) return; const k = e.t.getFullYear() + '-' + String(e.t.getMonth() + 1).padStart(2, '0'); months[k] = months[k] || {}; months[k][e.type] = (months[k][e.type] || 0) + 1; });
    const mk = Object.keys(months).sort().slice(-12), mmax = Math.max(1, ...mk.map(k => Object.values(months[k]).reduce((a, b) => a + b, 0)));
    const mLabel = ym => { const [y, m] = ym.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][+m - 1] + ' ' + y.slice(2); };
    $('hist-month').innerHTML = mk.length ? `<ul class="sb-list hist-months">${mk.map(k => { const tot = Object.values(months[k]).reduce((a, b) => a + b, 0); return `<li><b>${mLabel(k)}</b><div class="hist-mbar"><div class="sb-seg" title="${esc(Object.entries(months[k]).map(([t, n]) => HT[t].l + ' ' + n).join(', '))}" style="width:${Math.max(3, tot / mmax * 100)}%">${Object.keys(HT).filter(t => months[k][t]).map(t => `<i style="flex:${months[k][t]};background:${HT[t].c}"></i>`).join('')}</div></div><span>${tot}</span></li>`; }).join('')}</ul><div class="sb-legend">${Object.keys(HT).map(t => `<span><i style="background:${HT[t].c}"></i>${HT[t].l}</span>`).join('')}</div>` : '<div class="empty">Belum ada data</div>';
  }
  /* ---- timeline satu unit / titik (modal) ---- */
  window.showHistory = function (code, back) {
    code = up(code); if (!code) return;
    const M = histModel(), list = M.byCode.get(code) || [], now = unitNow(code);
    const kindLbl = { mesin: 'Mesin', irrigator: 'Irrigator', lokasi: 'Titik / Lokasi' }[now.kind] || 'Unit';
    const first = list[list.length - 1], lastE = list[0];
    const nPindah = list.filter(e => e.type === 'PINDAH').length, nTarik = list.filter(e => e.type === 'TARIK').length, nPasang = list.filter(e => e.type === 'PASANG').length;
    // jejak lokasi (urutan waktu) untuk unit
    const path = now.kind !== 'lokasi' ? [...list].reverse().filter(e => e.type !== 'POMPA' && e.type !== 'KOREKSI').flatMap(e => [e.from.lok || (e.type === 'PASANG' ? 'Bengkel' : ''), e.type === 'TARIK' ? 'Bengkel' : e.to.lok]).filter((v, i, a) => v && v !== a[i - 1]) : [];
    let st = '';
    if (now.kind === 'mesin' && now.mesin) st = `Status <b>${esc(now.mesin['Status'] || '–')}</b> · Asal <b>${esc(now.mesin['Asal Mesin'] || '–')}</b>` + (now.mesin['KONDISI'] ? ` · Kondisi <b>${esc(now.mesin['KONDISI'])}</b>` : '');
    if (now.kind === 'irrigator' && now.irr) st = `Status <b>${esc(now.irr['STATUS'] || now.irr['Status'] || '–')}</b>` + (now.irr['WILAYAH'] ? ` · Wilayah <b>${esc(now.irr['WILAYAH'])}</b>` : '') + (now.irr['KONDISI'] ? ` · Kondisi <b>${esc(now.irr['KONDISI'])}</b>` : '');
    if (now.kind === 'lokasi' && now.sumber) st = `${esc(now.sumber['Jenis Sumber Air'] || '')} <b>${esc(now.sumber['Kode Baru'] || '')}</b>` + (now.sumber['Pompa'] ? ` · Pompa <b>${esc(now.sumber['Pompa'])}</b>` : '');
    const det = now.det ? (now.kind === 'lokasi'
      ? `Terpasang: <b>${esc(now.det['Kode Engine'] || '–')}</b> + <b>${esc(now.det['Kode Irigator'] || '–')}</b> · Wil <b>${esc(now.det['Wil'] || '–')}</b> · sejak ${esc(now.det['Tanggal'] || '–')}`
      : `Terpasang di <b>${esc(now.det['Lokasi'] || '–')}</b> (Wil ${esc(now.det['Wil'] || '–')}) · pasangan <b>${esc(up(now.det['Kode Engine']) === code ? now.det['Kode Irigator'] || '–' : now.det['Kode Engine'] || '–')}</b> · Kode air <b>${esc(now.det['Kode Air'] || '–')}</b> · sejak ${esc(now.det['Tanggal'] || '–')}`)
      : (now.kind === 'lokasi' ? 'Tidak ada unit terpasang di titik ini saat ini' : 'Tidak tercatat di Detail Terpasang (standby / bengkel)');
    const since = lastE && lastE.t ? daysAgo(lastE.t) : null;
    $('modalTitle').innerHTML = ico('history') + ' Riwayat ' + esc(code);
    $('modalBody').innerHTML = `
      <div class="hist-now" style="--c:${now.kind === 'lokasi' ? '#0e938b' : now.kind === 'irrigator' ? '#267dca' : '#bd7b18'}">
        <div class="hist-now-head"><span class="chip chip-gray">${esc(kindLbl)}</span>${back ? `<button type="button" class="btn btn-outline hist-back" id="hist-back">${ico('arrow-left')} Kembali ke detail</button>` : ''}</div>
        <div class="hist-now-st">${st}</div><div class="hist-now-det">${det}</div>
        <div class="hist-stats"><div><b>${fmt(list.length)}</b><span>kejadian tercatat</span></div><div><b>${fmt(nPasang)}</b><span>pasang</span></div><div><b>${fmt(nPindah)}</b><span>pindah</span></div><div><b>${fmt(nTarik)}</b><span>tarik bengkel</span></div><div><b>${since == null ? '–' : since + ' hr'}</b><span>sejak kejadian terakhir</span></div><div><b>${first && first.t ? histDate(first.t) : '–'}</b><span>catatan pertama</span></div></div>
        ${path.length > 1 ? `<div class="hist-path"><span class="muted">Jejak:</span> ${path.map(p => p === 'Bengkel' ? `<span class="chip chip-red">${ico('tool')} Bengkel</span>` : codeChip(p)).join(' <span class="muted">→</span> ')}</div>` : ''}
      </div>
      <div class="hist-modal-tl">${timelineHTML(list, code)}</div>
      <div class="muted hist-foot">Sumber: sheet Log Perpindahan${RAW.logpompa && !RAW.logpompa.missing ? ' & Log Pompa Sumur' : ''} — hanya kejadian yang dilakukan lewat dashboard yang tercatat.</div>`;
    const body = $('modalBody');
    body.onclick = e => { const c = e.target.closest('.hist-code'); if (c) { showHistory(c.dataset.code, back); return; } const b = e.target.closest('#hist-back'); if (b && back) showDetail(back.k, back.i); };
    $('modal').classList.add('show');
  };

  /* =====================================================================
     PENCARIAN GLOBAL — satu kotak cari untuk semua tab (tombol 🔍, tombol "/" atau Ctrl+K)
     ===================================================================== */
  const GS = { q: '', sel: 0, res: [], limitPer: 6 };
  const GS_SRC = [ // key, label, ikon, kolom judul, kolom ringkasan
    { k: 'detail', l: 'Detail Terpasang', i: '🚜', id: r => r['Kode Engine'] || r['Kode Irigator'] || r['Lokasi'], sub: r => ['Lokasi ' + (r['Lokasi'] || '–'), r['Wil'], r['Kode Irigator'] ? 'Irrigator ' + r['Kode Irigator'] : '', r['Kode Air'] ? 'Air ' + r['Kode Air'] : ''] },
    { k: 'mesin', l: 'Mesin', i: '⚙️', id: r => r['Kode Unit'], sub: r => [r['Spec'], r['Status'], r['Asal Mesin'], r['KONDISI'] ? 'Kondisi ' + r['KONDISI'] : ''] },
    { k: 'irrigator', l: 'Irrigator', i: '💦', id: r => r['KODE UNIT'] || r['Kode Unit'], sub: r => [r['JENIS'] || r['Jenis'], r['STATUS'] || r['Status'], r['WILAYAH'], r['KONDISI'] ? 'Kondisi ' + r['KONDISI'] : ''] },
    { k: 'sumber', l: 'Sumber Air', i: '🌊', id: r => r['Kode Baru'], sub: r => [r['Lokasi'] ? 'Lokasi ' + r['Lokasi'] : '', r['Jenis Sumber Air'], r['PG'], r['Pompa'] ? 'Pompa: ' + r['Pompa'] : '', r['KONDISI'] || r['Kondisi']] },
    { k: 'sumur', l: 'Sumur Bor', i: '🛢️', id: r => (RAW.sumur.meta && RAW.sumur.meta.lokH ? r[RAW.sumur.meta.lokH] : r['LOKASI']), sub: r => [r['Kode Sumur'], r['Wilayah'], r['Status Catatan'], r['Hari Sejak Maintenance'] !== '' && r['Hari Sejak Maintenance'] != null ? r['Hari Sejak Maintenance'] + ' hari sejak maintenance' : ''] },
    { k: 'pendukung', l: 'Unit Pendukung', i: '🚜', id: r => r['Kode Unit'], sub: r => [r['Aktivitas'], r['Wilayah']] },
    { k: 'bergerak', l: 'Unit Bergerak', i: '🚛', id: r => r['Kode Unit'], sub: r => [r['Jenis Unit'], r['Divisi'], r['Nopol'] ? 'Nopol ' + r['Nopol'] : ''], tab: 'pendukung' }
  ];
  const gsNorm = v => String(v || '').toLowerCase();
  function gsSearch(q0) {
    const q = gsNorm(q0).trim(); if (q.length < 2) return [];
    const terms = q.split(/\s+/).filter(Boolean), qc = q.replace(/\s+/g, '');
    const out = [];
    GS_SRC.forEach(src => {
      const S = RAW[src.k]; if (!S || S.error || !S.rows.length) return;
      const hits = [];
      for (const r of S.rows) {
        const id = gsNorm(src.id(r)), hay = r._s || (r._s = S.headers.map(h => r[h]).join(' \u0001 ').toLowerCase());
        if (!terms.every(t => hay.includes(t))) continue;
        const idc = id.replace(/\s+/g, '');
        const score = idc === qc ? 0 : idc.startsWith(qc) ? 1 : id.includes(q) ? 2 : 3;
        hits.push({ r, score });
      }
      hits.sort((a, b) => a.score - b.score);
      if (hits.length) out.push({ src, total: hits.length, best: hits[0].score, rows: hits.slice(0, GS.limitPer).map(h => h.r) });
    });
    // riwayat (log)
    try { const M = histModel(); const ev = M.ev.filter(e => terms.every(t => e._s.includes(t))); if (ev.length) out.push({ src: { k: 'riwayat', l: 'Riwayat', i: '🕘' }, total: ev.length, best: 4, rows: ev.slice(0, GS.limitPer) }); } catch (e) {}
    out.sort((a, b) => a.best - b.best || b.total - a.total);
    return out;
  }
  const gsMark = (txt, q) => { const s = esc(txt); if (!q) return s; const terms = q.trim().split(/\s+/).filter(t => t.length > 1).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (!terms.length) return s; return s.replace(new RegExp('(' + terms.join('|') + ')', 'gi'), '<mark>$1</mark>'); };
  function gsRender() {
    const body = $('gsBody'), q = GS.q.trim();
    if (q.length < 2) {
      const ex = ['SPE0002', '109D1', 'LW08027', 'DEM0032', 'Standby FM4', 'FADA'];
      body.innerHTML = `<div class="gs-hint">Ketik minimal 2 huruf. Mencari di <b>${GS_SRC.map(s => s.l).join(', ')}</b> dan <b>Riwayat</b> sekaligus — beberapa kata = semua harus cocok.<div class="gs-ex">${ex.map(e => `<button type="button" class="chip chip-gray" data-ex="${e}">${e}</button>`).join('')}</div></div>`;
      $('gsInfo').textContent = ''; GS.res = []; return;
    }
    GS.res = gsSearch(q); const flat = []; let n = 0;
    body.innerHTML = GS.res.length ? GS.res.map(g => `<div class="gs-group"><div class="gs-gh"><span>${uiIcon(g.src.i)} ${esc(g.src.l)}</span><span class="muted">${fmt(g.total)} hasil${g.total > g.rows.length ? ` · ${g.rows.length} teratas` : ''}</span></div>${g.rows.map(r => {
      const idx = n++;
      if (g.src.k === 'riwayat') { flat.push({ k: 'riwayat', ev: r }); return `<button type="button" class="gs-item" data-i="${idx}"><span class="gs-ii" style="--c:${HT[r.type].c}">${uiIcon(HT[r.type].i)}</span><span class="gs-it"><b>${gsMark(HT[r.type].l + ' · ' + [r.eng, r.irr].filter(Boolean).join(' + ') + (r.type === 'POMPA' ? r.to.lok : ''), q)}</b><small>${gsMark(histDate(r.t) + ' · ' + (r.from.lok ? r.from.lok + ' → ' : '') + (r.to.lok || 'Bengkel') + (r.ket ? ' · ' + r.ket : ''), q)}</small></span></button>`; }
      flat.push({ k: g.src.k, r, tab: g.src.tab || g.src.k });
      const sub = g.src.sub(r).filter(Boolean).join(' · ');
      return `<button type="button" class="gs-item" data-i="${idx}"><span class="gs-ii">${uiIcon(g.src.i)}</span><span class="gs-it"><b>${gsMark(g.src.id(r) || '(tanpa kode)', q)}</b><small>${gsMark(sub, q)}</small></span><span class="gs-go">${esc(g.src.l)} →</span></button>`;
    }).join('')}${g.total > g.rows.length ? `<button type="button" class="gs-all" data-k="${g.src.tab || g.src.k}">Lihat semua ${fmt(g.total)} di tab ${esc(g.src.l)} →</button>` : ''}</div>`).join('')
      : `<div class="gs-hint">Tidak ada hasil untuk "<b>${esc(q)}</b>".</div>`;
    GS.flat = flat; GS.sel = Math.min(GS.sel, flat.length - 1); if (GS.sel < 0) GS.sel = 0; gsHl();
    $('gsInfo').textContent = GS.res.length ? fmt(GS.res.reduce((a, g) => a + g.total, 0)) + ' hasil di ' + GS.res.length + ' bagian' : '';
  }
  function gsHl() { document.querySelectorAll('#gsBody .gs-item').forEach((el, i) => { el.classList.toggle('sel', i === GS.sel); if (i === GS.sel) el.scrollIntoView({ block: 'nearest' }); }); }
  function gsOpenItem(it) {
    if (!it) return; closeGlobalSearch();
    if (it.k === 'riwayat') { switchTab('riwayat'); const code = it.ev.eng || it.ev.to.lok; if (code) showHistory(code); return; }
    const k = it.k, r = it.r;
    if (k === 'bergerak' || k === 'pendukung') {
      switchTab('pendukung'); const id = String(r['Kode Unit'] || '');
      if (k === 'bergerak' && typeof pendState !== 'undefined') pendState.sec = 'bergerak';
      pendState.wil.clear(); pendState.jenis.clear(); pendState.akt.clear(); pendState.div.clear(); pendState.bjenis.clear(); pendState.bstat.clear(); pendState.q = id.toLowerCase();
      renderPend(); document.querySelectorAll('.pend-q').forEach(i => { i.value = id; });
      setTimeout(() => { const row = [...document.querySelectorAll('#view-pendukung tbody tr')].find(x => [...x.cells].some(c => c.textContent.trim() === id)); if (row) { row.classList.add('row-hl'); row.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => row.classList.remove('row-hl'), 3000); } }, 50);
      return;
    }
    switchTab(k); if (!state[k]) return;
    const src = GS_SRC.find(s => s.k === k), id = src ? String(src.id(r) || '') : '';
    resetFilters(k); state[k].search = id; if ($(k + '-search')) $(k + '-search').value = id; renderView(k); showDetail(k, r._i);
  }
  window.openGlobalSearch = function (q) {
    const m = $('gsModal'); if (!m) return; m.classList.add('show'); const inp = $('gsInput');
    if (typeof q === 'string') { inp.value = q; GS.q = q; }
    GS.sel = 0; gsRender(); setTimeout(() => { inp.focus(); inp.select(); }, 30);
  };
  window.closeGlobalSearch = function () { const m = $('gsModal'); if (m) m.classList.remove('show'); };
  (function initGS() {
    const m = $('gsModal'); if (!m) return;
    const inp = $('gsInput');
    inp.addEventListener('input', debounce(() => { GS.q = inp.value; GS.sel = 0; gsRender(); }, 120));
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); GS.sel = Math.min((GS.flat || []).length - 1, GS.sel + 1); gsHl(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); GS.sel = Math.max(0, GS.sel - 1); gsHl(); }
      else if (e.key === 'Enter') { e.preventDefault(); gsOpenItem((GS.flat || [])[GS.sel]); }
      else if (e.key === 'Escape') { closeGlobalSearch(); }
    });
    m.addEventListener('click', e => {
      if (e.target === m) { closeGlobalSearch(); return; }
      const ex = e.target.closest('[data-ex]'); if (ex) { inp.value = ex.dataset.ex; GS.q = ex.dataset.ex; GS.sel = 0; gsRender(); inp.focus(); return; }
      const it = e.target.closest('.gs-item'); if (it) { gsOpenItem((GS.flat || [])[+it.dataset.i]); return; }
      const all = e.target.closest('.gs-all'); if (all) { const k = all.dataset.k, q = GS.q.trim(); closeGlobalSearch(); switchTab(k); if (k === 'pendukung') { pendState.q = q.toLowerCase(); document.querySelectorAll('.pend-q').forEach(i => { i.value = q; }); renderPend(); } else if (state[k]) { resetFilters(k); state[k].search = q; if ($(k + '-search')) $(k + '-search').value = q; renderView(k); } }
    });
    document.addEventListener('keydown', e => {
      const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openGlobalSearch(); return; }
      if (e.key === '/' && !typing && !document.querySelector('.modal-bg.show')) { e.preventDefault(); openGlobalSearch(); }
    });
  })();
  /* =====================================================================
     PETA TITIK IRIGASI — koordinat dari sheet Sumber Air (Koordinat X = bujur, Y = lintang)
     Leaflet dimuat saat tab dibuka (CDN, di-cache service worker). Bila gagal (offline pertama kali) → peta skematik SVG.
     ===================================================================== */
  const MAP = { L: null, map: null, layers: {}, base: null, bases: {}, ready: false, loading: null, failed: false, sel: null, focus: null, model: null, markers: new Map(), svg: false };
  const mapState = { wil: new Set(), layers: { lebung: true, sumur: true, unit: true, pompa: true, issue: true }, kond: '', q: '', base: localStorage.getItem('fs_map_base') || 'sat' };
  const WIL_C = { AW08: '#bd7b18', AW09: '#267dca', AW10: '#16845d', AW11: '#cf4f63', AW12: '#a56bff', AW13: '#0e938b', AW14: '#d99b32', AW15: '#7f8da8', BANANA: '#df7944', GUAVA: '#a56bff' };
  const wilOf = r => { const w = String(r['Wilayah'] || '').trim().toUpperCase(); return /^W\d\d$/.test(w) ? 'A' + w : w; };
  const coordOf = r => { const x = numv(r, 'Koordinat X'), y = numv(r, 'Koordinat Y'); if (!isFinite(x) || !isFinite(y) || !x || !y) return null; return (Math.abs(y) <= 90 && Math.abs(x) > 90) ? [y, x] : (Math.abs(x) <= 90 && Math.abs(y) > 90 ? [x, y] : null); };
  function mapModel(force) {
    const S = RAW.sumber && !RAW.sumber.error ? RAW.sumber.rows : [], D = RAW.detail && !RAW.detail.error ? RAW.detail.rows : [], P = RAW.sumur && !RAW.sumur.error ? RAW.sumur.rows : [];
    const key = S.length + ':' + D.length + ':' + P.length + ':' + ISSUES.length + ':' + (RAW.sumber && RAW.sumber.meta ? RAW.sumber.meta.fetchedAt : 0) + ':' + (RAW.detail && RAW.detail.meta ? RAW.detail.meta.fetchedAt : 0);
    if (!force && MAP.model && MAP.model.key === key) return MAP.model;
    const byKode = new Map(), byLok = new Map();
    S.forEach(r => { const k = up(r['Kode Baru']); if (k) byKode.set(k, r); const l = up(r['Lokasi']).replace(/\s+/g, ''); if (l && r['PG'] === 'PG2' && !byLok.has(l)) byLok.set(l, r); });
    const issueByKode = new Map(); ISSUES.forEach(x => { const id = up(x.id); if (!id) return; if (!issueByKode.has(id)) issueByKode.set(id, []); issueByKode.get(id).push(x); });
    const issueByLok = new Map(); ISSUES.forEach(x => { if (x.key !== 'detail') return; const r = D.find(d => (d._row || d._i + 2) === x.row); const l = r ? up(r['Lokasi']) : ''; if (!l) return; if (!issueByLok.has(l)) issueByLok.set(l, []); issueByLok.get(l).push(x); });
    const pumpByKode = new Map(); P.forEach(r => { const k = up(r['Kode Sumur']); if (k && r['Status Catatan'] === 'Aktif') pumpByKode.set(k, r); });
    const pts = [], noCoord = [], unitNoMap = [];
    S.forEach(r => {
      if (r['PG'] !== 'PG2') return;
      const ll = coordOf(r); const kode = up(r['Kode Baru']); const isWell = /deep|sumur|bor/i.test(r['Jenis Sumber Air'] || '');
      if (!ll) { noCoord.push(r); return; }
      const units = D.filter(d => up(d['Kode Air']) === kode || (!d['Kode Air'] && up(d['Lokasi']) === up(r['Lokasi']).replace(/\s+/g, '')));
      const pump = isWell ? pumpByKode.get(kode) : null; const days = pump && pump['Hari Sejak Maintenance'] !== '' ? Number(pump['Hari Sejak Maintenance']) : null;
      const iss = [].concat(issueByKode.get(kode) || [], ...units.map(u => issueByLok.get(up(u['Lokasi'])) || []));
      const kondS = String(r['Kondisi Sumur'] || '').trim(), pompa = String(r['Pompa'] || '').trim();
      const kond = isWell ? (/rusak/i.test(kondS) || /rusak/i.test(pompa) ? 'Kritis' : /perbaikan/i.test(kondS) ? 'Perlu Perhatian' : (days != null && days > 180 ? 'Perlu Perhatian' : 'Baik')) : (/non|tidak/i.test(r['Keterangan (Aktif Irigasi/Tidak)'] || '') ? 'Non Irigasi' : 'Baik');
      const vol = numv(r, 'Volume Real Ukur (Overflow Terbuka)');
      pts.push({ r, kode, lok: String(r['Lokasi'] || '').trim(), ll, isWell, wil: wilOf(r), units, pump, days, iss, kond, pompa, vol: isFinite(vol) ? vol : 0, _s: (kode + ' ' + r['Lokasi'] + ' ' + units.map(u => u['Kode Engine'] + ' ' + u['Kode Irigator']).join(' ') + ' ' + (pump ? pump[(RAW.sumur.meta || {}).lokH || 'LOKASI'] : '')).toLowerCase() });
    });
    const mapped = new Set(pts.flatMap(p => p.units.map(u => u._i)));
    D.forEach(d => { if (!mapped.has(d._i)) unitNoMap.push(d); });
    const m = { key, pts, noCoord, unitNoMap, wils: [...new Set(pts.map(p => p.wil).filter(Boolean))].sort(), hasCoord: pts.length > 0 };
    MAP.model = m; return m;
  }
  function mapFiltered() {
    const M = mapModel(), q = mapState.q;
    return M.pts.filter(p => (!mapState.wil.size || mapState.wil.has(p.wil)) && (!mapState.kond || p.kond === mapState.kond) && (!q || p._s.includes(q)) &&
      ((mapState.layers.lebung && !p.isWell) || (mapState.layers.sumur && p.isWell)) && (!mapState.layers.unitOnly || p.units.length));
  }
  const ptColor = p => p.kond === 'Kritis' ? '#cf4f63' : p.kond === 'Perlu Perhatian' ? '#d99b32' : p.kond === 'Non Irigasi' ? '#7f8da8' : (p.isWell ? '#0e938b' : '#267dca');
  const pumpColor = d => d == null ? '#7f8da8' : d > 180 ? '#cf4f63' : d > 90 ? '#d99b32' : '#16845d';
  function loadLeaflet() {
    if (window.L) { MAP.L = window.L; return Promise.resolve(window.L); }
    if (MAP.loading) return MAP.loading;
    MAP.loading = new Promise((res, rej) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'; css.crossOrigin = 'anonymous'; document.head.appendChild(css);
      const js = document.createElement('script'); js.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'; js.crossOrigin = 'anonymous'; js.async = true;
      const t = setTimeout(() => rej(new Error('timeout')), 15000);
      js.onload = () => { clearTimeout(t); MAP.L = window.L; res(window.L); }; js.onerror = () => { clearTimeout(t); rej(new Error('gagal memuat Leaflet')); };
      document.head.appendChild(js);
    });
    return MAP.loading;
  }
  function buildMap() {
    const el = $('view-peta'); if (!el) return;
    el.innerHTML = `
      <div class="pend-hero map-hero" id="map-hero"></div>
      <div class="map-wrap card">
        <div class="map-toolbar">
          <div class="map-search"><input type="search" class="pend-q" id="map-q" placeholder="Cari kode air, lokasi, engine, irrigator…" value="${esc(mapState.q)}"></div>
          <div class="map-wils" id="map-wils"></div>
          <select id="map-kond" title="Kondisi"><option value="">Semua kondisi</option><option>Baik</option><option>Perlu Perhatian</option><option>Kritis</option><option>Non Irigasi</option></select>
          <div class="map-layers" id="map-layers">
            ${[['lebung', 'circle', 'Lebung'], ['sumur', 'well', 'Sumur bor'], ['unit', 'unit', 'Unit terpasang'], ['pompa', 'well', 'Status pompa'], ['issue', 'warning', 'Peringatan'], ['unitOnly', 'target', 'Hanya titik berunit']].map(([k, n, l]) => `<label class="map-lyr ${mapState.layers[k] ? 'on' : ''}"><input type="checkbox" data-l="${k}" ${mapState.layers[k] ? 'checked' : ''}>${ico(n)} ${l}</label>`).join('')}
          </div>
          <div class="map-base"><button type="button" class="chip chip-gray ${mapState.base === 'sat' ? 'on' : ''}" data-b="sat">${ico('satellite')} Satelit</button><button type="button" class="chip chip-gray ${mapState.base === 'osm' ? 'on' : ''}" data-b="osm">${ico('map')} Jalan</button><button type="button" class="chip chip-gray" id="map-fit" title="Tampilkan semua titik">${ico('expand')} Semua</button><button type="button" class="chip chip-gray" id="map-me" title="Lokasi saya (GPS)">${ico('pin')} Saya</button></div>
        </div>
        <div class="map-stage"><div id="map-canvas" class="map-canvas"></div><div id="map-fallback" class="map-fallback" hidden></div><div class="map-legend" id="map-legend"></div><div class="map-status" id="map-status">Memuat peta…</div></div>
      </div>
      <div class="map-side">
        <div class="card"><h3>Titik terpilih</h3><div id="map-selected" class="empty">Klik titik di peta untuk melihat ringkasan dan aksi.</div></div>
        <div class="card"><h3>Belum terpetakan <span class="muted" id="map-nomap-n"></span></h3><div id="map-nomap"></div></div>
      </div>`;
    $('map-q').oninput = debounce(() => { mapState.q = $('map-q').value.toLowerCase().trim(); renderMap(); }, 200);
    $('map-kond').value = mapState.kond; $('map-kond').onchange = () => { mapState.kond = $('map-kond').value; renderMap(); };
    $('map-layers').onchange = e => { const c = e.target.closest('input[data-l]'); if (!c) return; mapState.layers[c.dataset.l] = c.checked; c.parentElement.classList.toggle('on', c.checked); renderMap(); };
    el.querySelector('.map-base').onclick = e => {
      const b = e.target.closest('[data-b]'); if (b) { mapState.base = b.dataset.b; localStorage.setItem('fs_map_base', mapState.base); el.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', x.dataset.b === mapState.base)); setBase(); return; }
      if (e.target.closest('#map-fit')) { fitAll(); return; }
      if (e.target.closest('#map-me')) locateMe();
    };
    $('map-wils').onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; const w = b.dataset.w; if (w === 'ALL') mapState.wil.clear(); else mapState.wil.has(w) ? mapState.wil.delete(w) : mapState.wil.add(w); renderMap(); };
    el.onclick = e => {
      const a = e.target.closest('[data-act]'); if (!a) return; const act = a.dataset.act, kode = a.dataset.kode;
      if (act === 'focus') { focusPoint(kode); return; }
      if (act === 'detail') { const r = (RAW.sumber.rows || []).find(x => up(x['Kode Baru']) === kode); if (r) showDetail('sumber', r._i); return; }
      if (act === 'unit') { const r = (RAW.detail.rows || []).find(x => x._i === +a.dataset.i); if (r) showDetail('detail', r._i); return; }
      if (act === 'hist') { showHistory(kode); return; }
      if (act === 'pump') { if (window.FSEdit) FSEdit.pump(kode); return; }
      if (act === 'move') { if (window.FSEdit) FSEdit.open(+a.dataset.i, 'detail'); return; }
      if (act === 'sumur') { const r = (RAW.sumur.rows || []).find(x => up(x['Kode Sumur']) === kode && x['Status Catatan'] === 'Aktif'); if (r) showDetail('sumur', r._i); }
    };
    MAP.ready = false; MAP.map = null; MAP.markers.clear(); MAP.svg = false;
    loadLeaflet().then(() => initLeaflet()).catch(() => { MAP.failed = true; initFallback(); }).finally(() => renderMap());
  }
  function initLeaflet() {
    const L = MAP.L, c = $('map-canvas'); if (!c || !L) return;
    const map = L.map(c, { zoomControl: true, attributionControl: true, preferCanvas: true, zoomSnap: .5 });
    MAP.bases.sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Citra: Esri, Maxar, Earthstar Geographics' });
    MAP.bases.osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
    MAP.bases.lbl = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, opacity: .9 });
    MAP.layers.lebung = L.layerGroup().addTo(map); MAP.layers.sumur = L.layerGroup().addTo(map); MAP.layers.unit = L.layerGroup().addTo(map); MAP.layers.issue = L.layerGroup().addTo(map); MAP.layers.me = L.layerGroup().addTo(map);
    map.setView([-4.76, 105.13], 12);
    let tileErr = 0; Object.values(MAP.bases).forEach(t => t.on('tileerror', () => { if (++tileErr === 6) $('map-status').textContent = 'Peta dasar tidak dapat dimuat (offline?) — titik tetap ditampilkan'; }));
    map.on('click', () => { MAP.sel = null; renderSelected(); });
    MAP.map = map; MAP.ready = true; setBase();
    // ukuran kontainer bisa 0 saat tab belum aktif → hitung ulang saat tab dibuka / resize
    const ro = new ResizeObserver(() => { if (MAP.map) MAP.map.invalidateSize(); }); ro.observe(c);
  }
  function setBase() {
    if (!MAP.ready) return; const map = MAP.map;
    Object.entries(MAP.bases).forEach(([k, t]) => { if (map.hasLayer(t)) map.removeLayer(t); });
    MAP.bases[mapState.base].addTo(map); if (mapState.base === 'sat') MAP.bases.lbl.addTo(map);
  }
  function initFallback() {
    const fb = $('map-fallback'); if (!fb) return; fb.hidden = false; $('map-canvas').style.display = 'none'; MAP.svg = true;
    $('map-status').textContent = 'Mode offline: peta skematik (tanpa citra satelit)';
  }
  function fitAll() {
    const pts = mapFiltered(); if (!pts.length) return;
    if (MAP.ready) { MAP.map.fitBounds(MAP.L.latLngBounds(pts.map(p => p.ll)).pad(.08), { maxZoom: 16 }); }
  }
  function locateMe() {
    if (!navigator.geolocation) return toast('GPS tidak tersedia di perangkat ini', true);
    $('map-status').textContent = 'Mencari posisi GPS…';
    navigator.geolocation.getCurrentPosition(pos => {
      const ll = [pos.coords.latitude, pos.coords.longitude]; $('map-status').textContent = 'Posisi: ' + ll[0].toFixed(5) + ', ' + ll[1].toFixed(5) + ' (±' + Math.round(pos.coords.accuracy) + ' m)';
      if (MAP.ready) { MAP.layers.me.clearLayers(); MAP.L.circleMarker(ll, { radius: 8, color: '#fff', weight: 2, fillColor: '#4f7cff', fillOpacity: 1 }).addTo(MAP.layers.me).bindTooltip('Posisi saya'); MAP.L.circle(ll, { radius: pos.coords.accuracy, color: '#4f7cff', weight: 1, fillOpacity: .08 }).addTo(MAP.layers.me); MAP.map.setView(ll, Math.max(MAP.map.getZoom(), 15)); }
      // titik terdekat
      const near = mapModel().pts.map(p => ({ p, d: haversine(ll, p.ll) })).sort((a, b) => a.d - b.d).slice(0, 5);
      $('map-selected').innerHTML = `<div class="map-sel"><div class="ms-title">${ico('pin')} Titik terdekat dari posisi saya</div><ul class="sb-list">${near.map(x => `<li><b><a class="hist-code" data-act="focus" data-kode="${esc(x.p.kode)}">${esc(x.p.kode)}</a></b><span class="muted">${esc(x.p.lok)} · ${esc(x.p.wil)}</span><span>${x.d < 1000 ? Math.round(x.d) + ' m' : (x.d / 1000).toFixed(1) + ' km'}</span></li>`).join('')}</ul></div>`;
    }, err => { $('map-status').textContent = ''; toast('Gagal membaca GPS: ' + err.message, true); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }
  const haversine = (a, b) => { const R = 6371000, toR = x => x * Math.PI / 180, dLat = toR(b[0] - a[0]), dLon = toR(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[0])) * Math.cos(toR(b[0])) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  function ptTooltip(p) {
    return `<b>${esc(p.kode)}</b> · ${esc(p.lok)} <span class="muted">${esc(p.wil)}</span><br>${esc(p.r['Jenis Sumber Air'] || '')}${p.vol ? ' · ' + fmt(Math.round(p.vol)) + ' m³' : ''}${p.isWell ? ' · Pompa: ' + esc(p.pompa || '–') + (p.days != null ? ' · ' + p.days + ' hr sejak maintenance' : '') : ''}${p.units.length ? '<br>🚜 ' + p.units.map(u => esc(u['Kode Engine'] || '–') + (u['Kode Irigator'] ? ' + ' + esc(u['Kode Irigator']) : '')).join(', ') : ''}${p.iss.length ? '<br>⚠️ ' + p.iss.length + ' peringatan data' : ''}`;
  }
  function renderMap() {
    const el = $('view-peta'); if (!el || !$('map-hero')) return;
    const M = mapModel(), pts = mapFiltered(), all = M.pts;
    setBadge('peta', fmt(all.length));
    // hero
    const nUnit = pts.filter(p => p.units.length).length, nWell = pts.filter(p => p.isWell).length, nPump = pts.filter(p => p.isWell && /ada/i.test(p.pompa)).length, nOver = pts.filter(p => p.days != null && p.days > 180).length, nKritis = pts.filter(p => p.kond === 'Kritis').length, nIss = pts.filter(p => p.iss.length).length;
    const kpi = (i, v, l, c, st, note) => `<div class="pend-card map-kpi" style="--c:${c}"><div class="pc-head"><span class="pc-ico">${uiIcon(i)}</span><span class="pc-note">${esc(note || '')}</span></div><div class="pc-val">${v}</div><div class="pc-lbl">${esc(l)}</div><div class="pc-stats">${st.map(([b, l2, cls]) => `<div class="${cls || ''}"><b>${b}</b><span>${esc(l2)}</span></div>`).join('')}</div></div>`;
    $('map-hero').innerHTML = kpi('🗺️', fmt(pts.length), 'Titik ditampilkan', '#267dca', [[fmt(pts.length - nWell), 'lebung / reservoir'], [fmt(nWell), 'sumur bor']], fmt(all.length) + ' berkoordinat')
      + kpi('🚜', fmt(nUnit), 'Titik berunit terpasang', '#bd7b18', [[fmt(pts.reduce((a, p) => a + p.units.length, 0)), 'unit irigasi'], [fmt(M.unitNoMap.length), 'unit tak terpetakan', M.unitNoMap.length ? 'warn' : 'muted']], 'dari Detail Terpasang')
      + kpi('🛢️', fmt(nPump), 'Sumur ber-pompa', '#0e938b', [[fmt(nOver), 'maintenance > 180 hr', nOver ? 'warn' : ''], [fmt(nWell - nPump), 'sumur tanpa pompa', 'muted']], 'status pompa')
      + kpi('⚠️', fmt(nKritis + nIss), 'Perlu perhatian', '#cf4f63', [[fmt(nKritis), 'kondisi kritis', nKritis ? 'warn' : 'muted'], [fmt(nIss), 'ada peringatan data', nIss ? 'warn' : 'muted']], 'kritis + peringatan');
    // wil chips
    $('map-wils').innerHTML = `<button type="button" class="chip chip-gray ${!mapState.wil.size ? 'on' : ''}" data-w="ALL">Semua</button>` + M.wils.map(w => `<button type="button" class="chip chip-gray ${mapState.wil.has(w) ? 'on' : ''}" data-w="${esc(w)}" style="--c:${WIL_C[w] || '#777'}"><i class="map-wdot"></i>${esc(w)} <small>${all.filter(p => p.wil === w).length}</small></button>`).join('');
    // legend
    $('map-legend').innerHTML = `<div><i style="background:#267dca"></i>Lebung / reservoir (ukuran ≈ volume)</div><div><i class="sq" style="background:#0e938b"></i>Sumur bor</div><div><i style="background:#d99b32"></i>Perlu perhatian</div><div><i style="background:#cf4f63"></i>Kritis / rusak</div><div><i style="background:#7f8da8"></i>Non irigasi</div><div><i class="ring"></i>Cincin = ada unit terpasang (warna Wil)</div>${mapState.layers.pompa ? '<div><i class="pin" style="background:#16845d"></i>Pompa ≤ 90 hr <i class="pin" style="background:#d99b32"></i>≤ 180 <i class="pin" style="background:#cf4f63"></i>&gt; 180 hr</div>' : ''}`;
    // belum terpetakan
    const nm = M.noCoord.length + M.unitNoMap.length; $('map-nomap-n').textContent = nm ? '· ' + nm : '';
    $('map-nomap').innerHTML = nm ? `${M.noCoord.length ? `<div class="map-nm-h">Sumber air PG2 tanpa koordinat (${M.noCoord.length}) — isi kolom Koordinat X/Y di sheet Sumber Air</div><div class="map-nm-l">${M.noCoord.map(r => `<a class="hist-code" data-act="detail" data-kode="${esc(up(r['Kode Baru']))}">${esc(r['Kode Baru'])}</a> <span class="muted">${esc(r['Lokasi'] || '')}</span>`).join('<br>')}</div>` : ''}${M.unitNoMap.length ? `<div class="map-nm-h">Unit terpasang tanpa titik di peta (${M.unitNoMap.length}) — Kode Air kosong / tidak ada di Sumber Air</div><div class="map-nm-l">${M.unitNoMap.map(u => `<a class="hist-code" data-act="unit" data-i="${u._i}">${esc(u['Kode Engine'] || u['Kode Irigator'] || '–')}</a> <span class="muted">${esc(u['Lokasi'] || '')} · ${esc(u['Wil'] || '')}${u['Kode Air'] ? ' · ' + esc(u['Kode Air']) : ' · tanpa kode air'}</span>`).join('<br>')}</div>` : ''}` : '<div class="empty">Semua titik sudah terpetakan ✔</div>';
    if (MAP.ready) drawLeaflet(pts); else if (MAP.svg) drawSvg(pts);
    renderSelected();
    if (!M.hasCoord) $('map-status').textContent = 'Tidak ada koordinat pada sheet Sumber Air (kolom Koordinat X / Koordinat Y)';
    else if (MAP.ready || MAP.svg) $('map-status').textContent = fmt(pts.length) + ' titik ditampilkan' + (pts.length !== all.length ? ' dari ' + fmt(all.length) : '');
  }
  function drawLeaflet(pts) {
    const L = MAP.L, map = MAP.map; ['lebung', 'sumur', 'unit', 'issue'].forEach(k => MAP.layers[k].clearLayers()); MAP.markers.clear();
    const vmax = Math.max(1, ...pts.filter(p => !p.isWell).map(p => p.vol));
    pts.forEach(p => {
      const col = ptColor(p), ring = p.units.length && mapState.layers.unit, wc = WIL_C[p.wil] || '#444';
      let m;
      if (p.isWell) {
        const pc = mapState.layers.pompa && /ada/i.test(p.pompa) ? pumpColor(p.days) : col;
        m = L.marker(p.ll, { icon: L.divIcon({ className: 'map-well', html: `<span style="--c:${pc};--w:${ring ? wc : 'transparent'}" class="${ring ? 'ring' : ''} ${p.kond === 'Kritis' ? 'crit' : ''}">${/ada/i.test(p.pompa) ? ico('well') : ''}</span>`, iconSize: [20, 20], iconAnchor: [10, 10] }) });
      } else {
        const rad = 5 + Math.sqrt(p.vol / vmax) * 11;
        m = L.circleMarker(p.ll, { radius: rad, color: ring ? wc : '#fff', weight: ring ? 3 : 1, fillColor: col, fillOpacity: .78 });
      }
      m.bindTooltip(ptTooltip(p), { direction: 'top', offset: [0, -8], opacity: .95, className: 'map-tip' });
      m.on('click', e => { L.DomEvent.stopPropagation(e); MAP.sel = p.kode; renderSelected(); if (window.innerWidth <= 1100) setTimeout(() => $('map-selected').scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); });
      m.addTo(p.isWell ? MAP.layers.sumur : MAP.layers.lebung); MAP.markers.set(p.kode, m);
      if (ring) L.marker(p.ll, { icon: L.divIcon({ className: 'map-unitlbl', html: `<span style="--c:${wc}">${esc(p.units.map(u => u['Kode Engine'] || u['Kode Irigator'] || '?').join(', '))}</span>`, iconAnchor: [-10, 8] }), interactive: false }).addTo(MAP.layers.unit);
      if (p.iss.length && mapState.layers.issue) L.marker(p.ll, { icon: L.divIcon({ className: 'map-iss', html: ico('warning'), iconSize: [16, 16], iconAnchor: [-6, 18] }), interactive: false }).addTo(MAP.layers.issue);
    });
    if (!MAP.fitted && pts.length) { MAP.fitted = true; fitAll(); }
    if (MAP.focus) { const k = MAP.focus; MAP.focus = null; focusPoint(k); }
  }
  function drawSvg(pts) {
    const fb = $('map-fallback'); if (!fb) return; const all = mapModel().pts; if (!all.length) { fb.innerHTML = '<div class="empty">Tidak ada koordinat</div>'; return; }
    const lats = all.map(p => p.ll[0]), lons = all.map(p => p.ll[1]); const la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lons), lo1 = Math.max(...lons);
    const W = 1000, H = Math.round(W * ((la1 - la0) / Math.max(1e-6, (lo1 - lo0))) * Math.cos(la0 * Math.PI / 180)) || 600, pad = 30;
    const X = lo => pad + (lo - lo0) / Math.max(1e-9, lo1 - lo0) * (W - 2 * pad), Y = la => H - pad - (la - la0) / Math.max(1e-9, la1 - la0) * (H - 2 * pad);
    fb.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="map-svg" xmlns="http://www.w3.org/2000/svg">${pts.map(p => { const x = X(p.ll[1]), y = Y(p.ll[0]), c = ptColor(p), wc = WIL_C[p.wil] || '#444'; return p.isWell ? `<rect data-kode="${esc(p.kode)}" x="${x - 5}" y="${y - 5}" width="10" height="10" fill="${c}" stroke="${p.units.length ? wc : '#fff'}" stroke-width="${p.units.length ? 2.5 : 1}"><title>${esc(p.kode + ' ' + p.lok)}</title></rect>` : `<circle data-kode="${esc(p.kode)}" cx="${x}" cy="${y}" r="${4 + Math.sqrt(p.vol / 30000) * 6}" fill="${c}" fill-opacity=".8" stroke="${p.units.length ? wc : '#fff'}" stroke-width="${p.units.length ? 2.5 : 1}"><title>${esc(p.kode + ' ' + p.lok)}</title></circle>`; }).join('')}</svg>`;
    fb.onclick = e => { const t = e.target.closest('[data-kode]'); if (t) { MAP.sel = t.dataset.kode; renderSelected(); } };
  }
  function focusPoint(kode) {
    kode = up(kode); MAP.sel = kode; renderSelected();
    const p = mapModel().pts.find(x => x.kode === kode); if (!p) return;
    if (MAP.ready) { MAP.map.setView(p.ll, Math.max(MAP.map.getZoom(), 16), { animate: true }); const m = MAP.markers.get(kode); if (m) { m.openTooltip(); setTimeout(() => m.closeTooltip && m.closeTooltip(), 3500); } }
  }
  function renderSelected() {
    const box = $('map-selected'); if (!box) return; const p = MAP.sel && mapModel().pts.find(x => x.kode === MAP.sel);
    if (!p) { if (!/Titik terdekat/.test(box.innerHTML)) box.innerHTML = '<div class="empty">Klik titik di peta untuk melihat ringkasan dan aksi.</div>'; return; }
    const r = p.r, kv = (k, v, cls) => v ? `<div class="map-kv"><span>${esc(k)}</span><b class="${cls || ''}">${v}</b></div>` : '';
    box.innerHTML = `<div class="map-sel" style="--c:${ptColor(p)}">
      <div class="ms-title">${uiIcon(p.isWell ? '🛢️' : '🌊')} <a class="hist-code" data-act="detail" data-kode="${esc(p.kode)}">${esc(p.kode)}</a> <span class="hist-wil">${esc(p.wil)}</span><span class="chip ${p.kond === 'Baik' ? 'chip-green' : p.kond === 'Kritis' ? 'chip-red' : p.kond === 'Non Irigasi' ? 'chip-gray' : 'chip-amber'}">${esc(p.kond)}</span></div>
      ${kv('Lokasi', esc(p.lok))}${kv('Jenis', esc(r['Jenis Sumber Air'] || ''))}${kv('Volume ukur', p.vol ? fmt(Math.round(p.vol)) + ' m³' : '')}${kv('Status', esc(r['Status'] || ''))}${kv('Irigasi', esc(r['Keterangan (Aktif Irigasi/Tidak)'] || ''))}
      ${p.isWell ? kv('Pompa', esc(p.pompa || '–')) + kv('Kondisi sumur', esc(r['Kondisi Sumur'] || '')) + (p.pump ? kv('Maintenance', p.days != null ? `${p.days} hari lalu <span class="muted">(${esc(p.pump[(RAW.sumur.meta || {}).tglH] || '')})</span>` : 'belum ada tanggal', p.days > 180 ? 'warn' : '') + kv('Pipa kolom', esc(p.pump['Jumlah Pipa Kolom (Batang)'] || '')) : '') : ''}
      ${kv('Koordinat', p.ll[0].toFixed(6) + ', ' + p.ll[1].toFixed(6) + ` <a class="map-ext" href="https://www.google.com/maps?q=${p.ll[0]},${p.ll[1]}" target="_blank" rel="noopener">buka di Google Maps ↗</a>`)}
      <div class="map-units">${p.units.length ? p.units.map(u => `<div class="map-unit"><span>${ico('unit')} <a class="hist-code" data-act="unit" data-i="${u._i}">${esc(u['Kode Engine'] || '–')}</a>${u['Kode Irigator'] ? ' + <a class="hist-code" data-act="hist" data-kode="' + esc(u['Kode Irigator']) + '">' + esc(u['Kode Irigator']) + '</a>' : ''} <small class="muted">${esc(u['Jenis Engine'] || '')} · sejak ${esc(u['Tanggal'] || '–')}</small></span><span class="map-unit-act"><button type="button" class="btn btn-outline" data-act="hist" data-kode="${esc(u['Kode Engine'] || u['Kode Irigator'])}" title="Riwayat unit">${ico('history')}</button>${window.FSEdit ? `<button type="button" class="btn btn-outline" data-act="move" data-i="${u._i}">${ico('edit')} Pindah</button>` : ''}</span></div>`).join('') : '<div class="muted">Tidak ada unit terpasang di titik ini</div>'}</div>
      ${p.iss.length ? `<div class="map-iss-l">${p.iss.map(x => `<div>${ico('warning')} ${esc(x.reason)}</div>`).join('')}</div>` : ''}
      <div class="map-acts"><button type="button" class="btn btn-outline" data-act="detail" data-kode="${esc(p.kode)}">${ico('report')} Detail sumber air</button>${p.pump ? `<button type="button" class="btn btn-outline" data-act="sumur" data-kode="${esc(p.kode)}">${ico('well')} Catatan pompa</button>` : ''}${p.isWell && window.FSEdit ? `<button type="button" class="btn btn-outline" data-act="pump" data-kode="${esc(p.kode)}">${ico('sync')} Pindah pompa</button>` : ''}<button type="button" class="btn btn-outline" data-act="hist" data-kode="${esc(p.lok.replace(/\s+/g, ''))}">${ico('history')} Riwayat titik</button></div>
    </div>`;
  }
  window.showOnMap = function (kode) {
    kode = up(kode); const M = mapModel(); let p = M.pts.find(x => x.kode === kode);
    if (!p) { const D = RAW.detail && RAW.detail.rows || []; const d = D.find(x => up(x['Kode Engine']) === kode || up(x['Kode Irigator']) === kode); if (d) p = M.pts.find(x => x.units.includes(d)); }
    if (!p) p = M.pts.find(x => up(x.lok).replace(/\s+/g, '') === kode);
    if (!p) return toast('Titik ' + kode + ' belum punya koordinat di sheet Sumber Air', true);
    closeModal(); mapState.wil.clear(); mapState.kond = ''; mapState.q = ''; if ($('map-q')) $('map-q').value = ''; if ($('map-kond')) $('map-kond').value = '';
    switchTab('peta'); MAP.focus = p.kode; renderMap(); if (MAP.ready) { MAP.focus = null; setTimeout(() => focusPoint(p.kode), 80); }
  };

  /* =====================================================================
     RINGKASAN HARIAN SIAP KIRIM (WhatsApp) — teks dari data yang sedang dimuat; tidak menulis ke spreadsheet
     ===================================================================== */
  const RPT = { period: 'today', mode: 'full' };
  const WIL_AW = ['AW08', 'AW09', 'AW10', 'AW11', 'AW12', 'AW13', 'AW14', 'AW15'];
  const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  function rptRange() {
    const now = new Date(), t0 = dayStart(now);
    if (RPT.period === 'yesterday') { const y = new Date(t0); y.setDate(y.getDate() - 1); return { a: y, b: t0, label: 'KEMARIN (' + y.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + ')' }; }
    if (RPT.period === '7') { const y = new Date(t0); y.setDate(y.getDate() - 6); return { a: y, b: new Date(now.getTime() + 1), label: '7 HARI TERAKHIR (' + y.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + '–' + now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + ')' }; }
    return { a: t0, b: new Date(now.getTime() + 1), label: 'HARI INI' };
  }
  function buildReport() {
    const D = RAW.detail && !RAW.detail.error ? RAW.detail.rows : [], M = RAW.mesin && !RAW.mesin.error ? RAW.mesin.rows : [], I = RAW.irrigator && !RAW.irrigator.error ? RAW.irrigator.rows : [], S = RAW.sumber && !RAW.sumber.error ? RAW.sumber.rows.filter(r => r['PG'] === 'PG2') : [];
    const now = new Date(), L = [];
    const n = (arr, k, re) => arr.filter(x => re.test(String(x[k] || ''))).length;
    L.push('*LAPORAN HARIAN FIELD SUPPORT IRIGASI PG 2*');
    L.push(now.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) + ' · ' + now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB');
    // unit terpasang
    const wil = {}; D.forEach(r => { const w = String(r['Wil'] || '').trim().toUpperCase() || '(tanpa Wil)'; wil[w] = (wil[w] || 0) + 1; });
    const nAW = WIL_AW.reduce((a, w) => a + (wil[w] || 0), 0), others = Object.keys(wil).filter(w => !WIL_AW.includes(w)).sort();
    L.push(''); L.push('*🚜 UNIT TERPASANG: ' + fmt(D.length) + '*');
    L.push('AW08–AW15: ' + fmt(nAW) + (others.length ? ' · ' + others.map(w => w + ' ' + fmt(wil[w])).join(' · ') : ''));
    const has = WIL_AW.filter(w => wil[w]), zero = WIL_AW.filter(w => !wil[w]);
    if (has.length) L.push(has.map(w => '• ' + w + ': ' + fmt(wil[w])).join('   '));
    if (zero.length && RPT.mode === 'full') L.push('• ' + compressWil(zero) + ': 0');
    // kegiatan
    const R = rptRange(); let ev = [];
    try { ev = histModel().ev.filter(e => e.ts >= R.a.getTime() && e.ts < R.b.getTime() && e.type !== 'KOREKSI' && e.type !== 'POMPA'); } catch (e) {}
    const byT = t => ev.filter(e => e.type === t);
    L.push(''); L.push('*🔄 KEGIATAN ' + R.label + ' (' + fmt(ev.length) + ' kejadian)*');
    if (!ev.length) L.push('• Tidak ada perubahan tercatat');
    else {
      const sec = (t, lbl, f) => { const a = byT(t); L.push('• ' + lbl + ': ' + fmt(a.length)); if (RPT.mode === 'full' && a.length) groupWil(a, f).forEach(x => L.push('  ' + x)); };
      sec('PASANG', 'Pasang', e => [e.to.wil, (e.eng || e.irr || '?') + ' (' + e.to.lok + ')']);
      sec('PINDAH', 'Pindah', e => [e.to.wil || e.from.wil, (e.eng || e.irr || '?') + ' (' + e.from.lok + ' → ' + e.to.lok + ')']);
      sec('TARIK', 'Tarik ke bengkel', e => [e.from.wil, (e.eng || e.irr || '?') + ' (' + e.from.lok + ')']);
      if (byT('TUKAR').length) sec('TUKAR', 'Tukar unit', e => [e.to.wil || e.from.wil, (e.eng || e.irr || '?') + ' (' + e.to.lok + ')' + (e.tag ? ' ' + e.tag : '')]);
      const pm = ev.filter(e => e.type === 'POMPA'); if (pm.length) L.push('• Pindah pompa sumur: ' + fmt(pm.length));
    }
    // kesiapan unit
    const iSt = I.length && I[0]['STATUS'] !== undefined ? 'STATUS' : 'Status';
    L.push(''); L.push('*⚙️ KESIAPAN UNIT*');
    L.push('• Mesin: ' + fmt(M.length) + ' (' + fmt(n(M, 'Status', /terpasang/i)) + ' terpasang · ' + fmt(n(M, 'Status', /standby/i)) + ' standby' + (n(M, 'Status', /rusak|perbaikan/i) ? ' · ' + fmt(n(M, 'Status', /rusak|perbaikan/i)) + ' rusak/perbaikan' : '') + ')');
    L.push('• Irrigator: ' + fmt(I.length) + ' (' + fmt(n(I, iSt, /terpasang/i)) + ' terpasang · ' + fmt(n(I, iSt, /standby/i)) + ' standby' + (n(I, iSt, /rusak/i) ? ' · ' + fmt(n(I, iSt, /rusak/i)) + ' rusak' : '') + ')');
    // sumur bor
    const wells = S.filter(r => /deep|sumur|bor/i.test(r['Jenis Sumber Air'] || ''));
    L.push(''); L.push('*🛢️ SUMUR BOR: ' + fmt(wells.length) + '*');
    L.push('• Ada pompa: ' + fmt(n(wells, 'Pompa', /ada/i)));
    L.push('• Kosong: ' + fmt(n(wells, 'Pompa', /kosong/i)));
    L.push('• Rusak: ' + fmt(n(wells, 'Pompa', /rusak/i)));
    const other = wells.length - n(wells, 'Pompa', /ada|kosong|rusak/i); if (other > 0) L.push('• Belum diisi: ' + fmt(other));
    L.push(''); L.push('Dashboard: https://wahyudp76.github.io/Field-Support-PG2/');
    return L.join('\n');
  }
  function compressWil(arr) { // AW09,AW10,AW11,AW13 → AW09–AW11, AW13
    const idx = arr.map(w => WIL_AW.indexOf(w)).sort((a, b) => a - b), out = []; let s = idx[0], p = idx[0];
    for (let i = 1; i <= idx.length; i++) { if (idx[i] === p + 1) { p = idx[i]; continue; } out.push(s === p ? WIL_AW[s] : WIL_AW[s] + '–' + WIL_AW[p]); s = p = idx[i]; }
    return out.join(', ');
  }
  function groupWil(list, f) { const g = {}; list.forEach(e => { const [w, txt] = f(e); const k = w || '(tanpa Wil)'; (g[k] = g[k] || []).push(txt); }); return Object.keys(g).sort().map(w => w + ': ' + g[w].join(', ')); }
  function renderReport() {
    const ta = $('rpt-text'); if (!ta) return; const txt = buildReport(); ta.value = txt;
    $('rpt-len').textContent = txt.length + ' karakter · ' + txt.split('\n').length + ' baris';
    const R = rptRange(); $('rpt-note').textContent = 'Kegiatan diambil dari sheet Log Perpindahan (aksi lewat dashboard). Data lain sesuai sinkron terakhir' + (lastSyncAt ? ' ' + new Date(lastSyncAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '') + '.';
    document.querySelectorAll('#rpt-period button').forEach(b => b.classList.toggle('on', b.dataset.p === RPT.period));
    document.querySelectorAll('#rpt-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === RPT.mode));
  }
  window.openReport = function () { const m = $('rptModal'); if (!m) return; renderReport(); m.classList.add('show'); if (navigator.share) $('rpt-share').hidden = false; };
  window.closeReport = function () { const m = $('rptModal'); if (m) m.classList.remove('show'); };
  (function initReport() {
    const m = $('rptModal'); if (!m) return;
    m.addEventListener('click', e => { if (e.target === m) closeReport(); });
    $('rpt-period').onclick = e => { const b = e.target.closest('button'); if (b) { RPT.period = b.dataset.p; renderReport(); } };
    $('rpt-mode').onclick = e => { const b = e.target.closest('button'); if (b) { RPT.mode = b.dataset.m; renderReport(); } };
    const copy = async () => { const t = $('rpt-text').value; try { await navigator.clipboard.writeText(t); toast('Ringkasan tersalin — tinggal tempel di WhatsApp ✔'); } catch (e) { const ta = $('rpt-text'); ta.removeAttribute('readonly'); ta.select(); document.execCommand('copy'); ta.setAttribute('readonly', ''); toast('Ringkasan tersalin ✔'); } };
    $('rpt-copy').onclick = copy;
    $('rpt-wa').onclick = () => { window.open('https://wa.me/?text=' + encodeURIComponent($('rpt-text').value), '_blank', 'noopener'); };
    $('rpt-share').onclick = async () => { try { await navigator.share({ title: 'Laporan Harian Field Support Irigasi PG 2', text: $('rpt-text').value }); } catch (e) { if (e.name !== 'AbortError') copy(); } };
  })();

  window.__FS = { RAW, loadData, showHistory, openGlobalSearch, showOnMap, openReport, toast, esc, fmt, sumurInfo, showDetail, switchTab, closeModal: () => window.closeModal && window.closeModal(),
    refreshRow: (k, r) => { r._s = RAW[k].headers.map(h => r[h]).join(' \u0001 ').toLowerCase(); dirty[k] = true; closeModal(); renderView(k); },
    removeRow: (k, r) => { RAW[k].rows = RAW[k].rows.filter(x => x !== r); dirty[k] = true; closeModal(); renderView(k); setBadge(k, fmt(RAW[k].rows.length)); } };

  /* ---------- Service worker: notifikasi versi baru ---------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (window.__swReloading) return; window.__swReloading = true; location.reload(); });
    navigator.serviceWorker.getRegistration && navigator.serviceWorker.getRegistration().then(reg => {
      if (!reg) return;
      reg.addEventListener('updatefound', () => { const nw = reg.installing; nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Versi baru dashboard tersedia — memuat ulang…'); }); });
    });
  }

  const h0 = location.hash.replace('#', '');
  // Tampilkan data sync terakhir secara instan (jika ada), lalu sinkron dari spreadsheet di latar
  const cached = loadCache();
  if (cached) {
    try {
      onData({ generatedAt: new Date(cached.at), sheets: cached.sheets });
      $('syncInfo').textContent = 'Data tersimpan ' + new Date(cached.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' — memuat dari spreadsheet…';
      $('loader').classList.add('hide'); switchTab(h0 || 'overview'); window.__fromCache = true;
    } catch (e) { console.warn('cache rusak', e); localStorage.removeItem(CACHE_KEY); }
  }
  { const slot = $('ov-tr-slot'); if (slot) slot.outerHTML = trendCardHTML('ov'); }
  loadData(false).then(() => { if (!cached) switchTab(h0 || 'overview'); });
})();
