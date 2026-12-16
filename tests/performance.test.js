/* =====================================================================
 *  REGRESI PERFORMA UI v90 (offline, tanpa jaringan)
 *  Menjaga scroll ringan: tanpa backdrop blur/animasi dekoratif terus-menerus,
 *  grafik dibuat saat mendekati viewport dan canvas dibatasi ukurannya.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'assets/css/style.css'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (condition, label, extra) => {
  if (condition) { pass++; console.log('  ✔ ' + label); }
  else { fail++; console.log('  ✖ ' + label + (extra ? ' → ' + extra : '')); }
};

console.log('\n== 1. CSS hemat paint ketika halaman digulir ==');
ok(!/backdrop-filter\s*:/i.test(css), 'tidak ada backdrop-filter pada elemen fixed/sticky');
ok(!/auroraDrift|dotPulse|mapPulse|animation:wobble/i.test(css), 'animasi dekoratif berulang telah dihapus');
ok(!/\.aurora::(?:before|after)/.test(css), 'aurora tetap berwarna tanpa blob blur animasi');
ok(/#loader\.hide \.spinner\{animation-play-state:paused\}/.test(css), 'animasi loader berhenti setelah sinkron selesai');
ok(!/\.view\s*\{[^}]*animation:\s*viewIn/i.test(css), 'pergantian view tidak mengomposit seluruh halaman');
ok(/prefers-reduced-motion:reduce/.test(css), 'preferensi reduce-motion tetap dihormati');

console.log('\n== 2. Grafik dibuat dan diraster seperlunya ==');
ok(/function scheduleChartWork\([\s\S]*?IntersectionObserver[\s\S]*?rootMargin: '320px 0px'/.test(app), 'pekerjaan grafik dijadwalkan dekat viewport');
ok(/view\.classList\.contains\('active'\)/.test(app), 'grafik tab tersembunyi menunggu sampai tab aktif');
ok(/cfg\.charts\.forEach\(c => scheduleChartWork\(/.test(app) && /scheduleChartWork\('ov-c1'/.test(app) && /scheduleChartWork\('ov-c5'/.test(app), 'grafik tab dan Overview memakai render tertunda');
ok(/const CHART_PIXEL_RATIO = Math\.min\(window\.devicePixelRatio \|\| 1, 1\.5\)/.test(app), 'rasio pixel canvas dibatasi maksimum 1,5');
ok((app.match(/animation: CHART_ANIMATION, devicePixelRatio: CHART_PIXEL_RATIO/g) || []).length === 5, 'semua 5 jalur pembuatan grafik memakai setelan ringan');
ok(/navigator\.deviceMemory <= 4/.test(app) && /navigator\.hardwareConcurrency <= 4/.test(app) && /connection\.saveData/.test(app), 'animasi grafik dimatikan pada perangkat hemat daya');

console.log('\n== 3. Grafik garis tidak dirender dua kali ==');
ok(/type: isBar \? 'bar' : isLine \? 'line' : 'doughnut'/.test(app), 'Chart.js menerima tipe grafik yang benar saat dibuat');
ok(!/chart\.config\.type\s*=\s*'line'/.test(app), 'tidak ada konversi tipe + update ganda untuk grafik garis');

console.log('\n================ HASIL PERFORMA UI: ' + pass + ' lulus, ' + fail + ' gagal ================');
if (fail) process.exit(1);
