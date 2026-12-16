/* =====================================================================
 *  REGRESI PWA & PALET ANALITIK v90 (offline, tanpa jaringan)
 *  Memastikan ikon PWA memakai warna light-aurora dan semua grafik tidak
 *  lagi memakai palet abu/muted v87. Jalankan: node tests/theme-assets.test.js
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); }
};
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));
function pngFirstPixel(bytes) {
  let offset = 8, depth = 0, colorType = 0;
  const idat = [];
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') { depth = data[8]; colorType = data[9]; }
    if (type === 'IDAT') idat.push(data);
    offset += length + 12;
    if (type === 'IEND') break;
  }
  if (depth !== 8 || colorType !== 6 || !idat.length) return null;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  return raw.length >= 5 ? [...raw.subarray(1, 5)] : null;
}
const html = read('index.html');
const sw = read('sw.js');
const app = read('assets/js/app.js');
const css = read('assets/css/style.css');
const manifest = JSON.parse(read('manifest.webmanifest'));
const svg = read('assets/icons/favicon.svg');

console.log('\n== 1. Ikon & tema PWA light-aurora ==');
ok(/linearGradient id="aurora"/.test(svg) && /radialGradient id="violetGlow"/.test(svg) && /radialGradient id="cyanGlow"/.test(svg),
  'ikon SVG memakai latar aurora berlapis');
ok(['#1fc7bd', '#267dca', '#4f7cff', '#a56bff'].every(c => svg.toLowerCase().includes(c)),
  'warna dasar ikon cocok dengan palet aurora web');
ok(/href="data:image\/png;base64,[A-Za-z0-9+/=]+"/.test(svg), 'emblem resmi transparan tertanam di favicon SVG');
ok(!/__LOGO_DATA__|#888888|#999999/i.test(svg), 'placeholder dan latar abu lama tidak tertinggal');
ok(manifest.theme_color === '#f5f7fc' && manifest.background_color === '#f5f7fc', 'warna shell PWA sama dengan latar tema terang');
ok(/<meta name="theme-color" content="#f5f7fc">/.test(html), 'warna browser chrome mengikuti tema web');
ok(/rel="manifest" href="manifest\.webmanifest\?v=90"/.test(html), 'manifest ikut diberi cache-buster v90');
const expectedIcons = new Map([
  ['72x72', 72], ['96x96', 96], ['128x128', 128], ['144x144', 144], ['152x152', 152],
  ['192x192', 192], ['384x384', 384], ['512x512', 512]
]);
const anyIcons = manifest.icons.filter(i => i.purpose === 'any');
const maskableIcons = manifest.icons.filter(i => i.purpose === 'maskable');
ok(anyIcons.length === 8 && maskableIcons.length === 2, 'manifest tetap menyediakan 8 ukuran any + 2 maskable');
manifest.icons.forEach(icon => {
  const file = icon.src.split('?')[0];
  const bytes = fs.readFileSync(path.join(ROOT, file));
  const validPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const width = validPng ? bytes.readUInt32BE(16) : 0;
  const height = validPng ? bytes.readUInt32BE(20) : 0;
  const wanted = expectedIcons.get(icon.sizes);
  ok(validPng && width === wanted && height === wanted, `${file} PNG valid ${icon.sizes}`, `${width}x${height}`);
  const pixel = validPng ? pngFirstPixel(bytes) : null;
  ok(!!pixel && pixel[3] > 0 && (pixel[0] !== pixel[1] || pixel[1] !== pixel[2]), `${file} memiliki latar berwarna, bukan grayscale`, pixel ? pixel.slice(0, 3).join(',') : 'PNG RGBA 8-bit diperlukan');
  ok(new URL(icon.src, 'https://local.test/').searchParams.get('v') === '90', `${file} URL ikon dibedakan untuk v90`);
});
['apple-touch-icon.png', 'favicon-16.png', 'favicon-32.png'].forEach(file => {
  ok(exists(path.join('assets/icons', file)), `${file} tersedia`);
});
const ico = fs.readFileSync(path.join(ROOT, 'assets/icons/favicon.ico'));
ok(ico.readUInt16LE(0) === 0 && ico.readUInt16LE(2) === 1 && ico.readUInt16LE(4) >= 2, 'favicon.ico berisi dua ukuran favicon');
const shell = (sw.match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || '';
manifest.icons.forEach(icon => ok(shell.includes('./' + icon.src.split('?')[0]), 'service worker cache ikon: ' + icon.src.split('?')[0]));
ok(/VERSION = 'fs-pg2-v90'/.test(sw), 'service worker menggunakan cache v90');

console.log('\n== 2. Palet grafik light-aurora ==');
const palette = (app.match(/const PALETTE = \[([\s\S]*?)\n  \];/) || [])[1] || '';
const chartTokens = (app.match(/const CHART_COLOR = Object\.freeze\(\{([\s\S]*?)\n  \}\);/) || [])[1] || '';
const paletteEntries = palette.split(',').map(s => s.trim()).filter(Boolean);
ok(paletteEntries.length >= 12, 'palet seri grafik memiliki minimal 12 warna', String(paletteEntries.length));
ok(['#4f7cff', '#1fc7bd', '#a56bff', '#267dca', '#0e938b'].every(c => chartTokens.includes(c)), 'token grafik memuat biru/cyan/violet/teal tema');
ok(/CHART_COLOR\.blue/.test(palette) && /CHART_COLOR\.cyan/.test(palette) && /CHART_COLOR\.violet/.test(palette), 'palet utama memakai token aurora bersama');
ok(!['#64748b', '#94a3b8', '#475569', '#5f9f78', '#b8893a', '#b25454'].some(c => palette.includes(c)), 'palet utama bebas tone muted/abu v87');
ok(/const CHART_COLOR = Object\.freeze/.test(app) && /id: 'auroraColors'/.test(app), 'token warna & plugin konversi warna legacy terpasang');
ok(/function themeColors\(\) \{ return \{ text: '#465675', grid: 'rgba\(86,108,151,\.20\)'/.test(app), 'teks/grid chart memakai kontras biru-abu lembut tema');
ok(/const PIPA_COND_C = \{ Good: '#16845d', Average: '#bd7b18', Poor: '#df7944', Reject: '#cf4f63' \}/.test(app), 'status kondisi pipa mengikuti hijau/amber/coral baru');
ok(/const AKT_C = \{ Herbi: '#a56bff', Cor: '#bd7b18', 'Air Bersih': '#267dca' \}/.test(app), 'seri aktivitas memakai warna tema');
const compatibility = (app.match(/const LEGACY_COLOR_MAP = \{[\s\S]*?\n  \};/) || [])[0] || '';
const activeApp = app.replace(compatibility, '');
const legacyColors = [
  '#64748b', '#6b94c2', '#5f9f78', '#b8893a', '#b25454', '#7a6a99', '#5b9aa0', '#94a3b8',
  '#8fb0d0', '#9cc3a8', '#d4b06a', '#c98585', '#a797c2', '#475569', '#22c55e', '#4ade80',
  '#16a34a', '#f59e0b', '#fbbf24', '#f97316', '#ef4444', '#f87171', '#dc2626', '#38bdf8',
  '#0ea5e9', '#a78bfa', '#8b5cf6', '#14b8a6', '#6366f1', '#ec4899', '#84cc16', '#111827',
  '#374151', '#e5e7eb', '#cbd5e1', '#4b5563', '#4f6f8f', '#4b7a5e', '#b08a4a', '#a85d4a',
  '#d4a24a', '#4f7fb5', '#9aa3af', '#7a8aa6', '#8b8fa3', '#8e7cc3', '#c98b5a', '#9a8fbf',
  '#8fbf9f', '#2563eb'
];
const leaks = legacyColors.filter(color => activeApp.toLowerCase().includes(color));
ok(leaks.length === 0, 'literal palet grafik lama hanya tinggal sebagai alias kompatibilitas', leaks.join(', '));
ok(/\.sr-wil li \.bar span\{background:var\(--water\)!important\}/.test(css), 'grafik batang ringkasan sumur bor ikut memakai biru tema');

console.log('\n================ HASIL TEMA PWA & GRAFIK: ' + pass + ' lulus, ' + fail + ' gagal ================');
if (fail) process.exit(1);
