/* =====================================================================
 *  REGRESI REDESAIN NAVIGASI v89 (offline, tanpa jaringan)
 *  Menjaga keputusan desain: sidebar desktop + bottom nav mobile,
 *  10 view lama tetap ada, sprite SVG inline, dan tidak ada emoji/CDN
 *  pada navigasi maupun tombol.
 *  Jalankan: node tests/nav-redesign.test.js (atau tests/run-all.js)
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

const html = read('index.html');
const css = read('assets/css/style.css');
const app = read('assets/js/app.js');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));
const EMOJI = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
const block = re => (html.match(re) || [])[0] || '';
const header = block(/<header class="app-header"[\s\S]*?<\/header>/);
const sidebar = block(/<nav class="sidebar"[\s\S]*?<\/nav>/);
const bottom = block(/<nav class="bottom-nav"[\s\S]*?<\/nav>/);
const more = block(/<section class="more-sheet"[\s\S]*?<\/section>/);
const staticButtons = [...html.matchAll(/<button\b[\s\S]*?<\/button>/g)].map(m => m[0]);
const navItems = re => [...re.matchAll(/class="[^"]*nav-item[^"]*"\s+data-tab="([^"]+)"/g)].map(m => m[1]);
const EXPECTED = ['overview', 'detail', 'sumber', 'sumur', 'mesin', 'irrigator', 'pipa', 'pendukung', 'peta', 'riwayat'];

console.log('\n== 1. Struktur navigasi tunggal ==');
ok(!!header, 'header aplikasi baru tersedia');
ok(!!sidebar, 'sidebar desktop tersedia');
ok(!!bottom, 'bottom navigation mobile tersedia');
ok(!!more, 'sheet "Lainnya" tersedia');
ok(!/class="tabs"/.test(html) && !/class="tab[ "']/.test(html), 'strip 10 tab lama sudah dihapus dari HTML');
ok(!/\.tabs\{|\.tab\{/.test(css), 'CSS strip tab lama sudah dihapus');
const sideTabs = navItems(sidebar);
ok(sideTabs.length === 10, 'sidebar memuat 10 item navigasi', String(sideTabs.length));
ok(EXPECTED.every(t => sideTabs.includes(t)), 'sidebar memuat semua ID view lama', sideTabs.join(','));
ok(new Set(sideTabs).size === 10, 'ID navigasi sidebar unik');
const moreTabs = navItems(more);
ok(moreTabs.length === 10 && EXPECTED.every(t => moreTabs.includes(t)), 'sheet Lainnya memuat semua 10 halaman', moreTabs.join(','));
const bottomTabs = navItems(bottom);
ok(bottomTabs.length === 4, 'bottom nav memuat 4 halaman utama', bottomTabs.join(','));
ok(/id="moreBtn"/.test(bottom) && /aria-controls="moreSheet"/.test(bottom), 'tombol Lainnya mengontrol sheet navigasi');
ok((bottom.match(/class="bottom-item/g) || []).length === 5, 'bottom nav total 5 target sentuh');
const views = [...html.matchAll(/id="view-([a-z]+)"/g)].map(m => m[1]);
ok(EXPECTED.every(t => t === 'overview' || views.includes(t)), 'setiap halaman masih punya section view');
const badShortcuts = manifest.shortcuts.filter(s => {
  const m = (s.url || '').match(/#([a-z]+)$/);
  return !m || !EXPECTED.includes(m[1]);
});
ok(badShortcuts.length === 0, 'shortcut PWA tetap menunjuk halaman yang ada', badShortcuts.map(s => s.url).join(', '));

console.log('\n== 2. Ikon SVG garis inline, tanpa emoji/CDN ==');
const spriteIds = new Set([...html.matchAll(/<symbol id="(i-[a-z0-9-]+)"/g)].map(m => m[1]));
const iconRefs = [...html.matchAll(/<use href="#(i-[a-z0-9-]+)"\s*\/>/g)].map(m => m[1]);
ok(spriteIds.size >= 30, 'sprite SVG inline lengkap', String(spriteIds.size));
ok(iconRefs.length >= 20, 'navigasi/tombol memakai referensi use SVG', String(iconRefs.length));
ok(iconRefs.every(id => spriteIds.has(id)), 'semua use SVG punya symbol', iconRefs.filter(id => !spriteIds.has(id)).join(','));
const icoNames = [...new Set([...app.matchAll(/ico\('([a-z0-9-]+)'\)/g)].map(m => m[1]))];
ok(icoNames.length >= 10 && icoNames.every(n => spriteIds.has('i-' + n)), 'nama ikon dinamis tersedia di sprite', icoNames.filter(n => !spriteIds.has('i-' + n)).join(','));
const aliasBlock = (app.match(/const ICON_ALIAS = \{([\s\S]*?)\n  \};/) || [])[1] || '';
const aliasNames = [...new Set([...aliasBlock.matchAll(/:'([a-z0-9-]+)'/g)].map(m => m[1]))];
ok(aliasNames.length >= 20 && aliasNames.every(n => spriteIds.has('i-' + n)), 'alias emoji lama dipetakan ke sprite', aliasNames.filter(n => !spriteIds.has('i-' + n)).join(','));
ok(!/fontawesome|material-icons|iconfont|bootstrap-icons/i.test(html + css + app), 'tidak ada ikon font/CDN baru');
const controlHtml = header + sidebar + bottom + more + staticButtons.join('');
ok(!EMOJI.test(controlHtml), 'tidak ada emoji pada header, navigasi, dan tombol statis');
const renderedButtonFragments = [...app.matchAll(/<button\b[\s\S]*?<\/button>/g)].map(m => m[0]);
const rawEmojiButtons = renderedButtonFragments.filter(frag => {
  const cleaned = frag.replace(/uiIcon\([^)]*?\)/g, '').replace(/ico\('[^']*'\)/g, '');
  return EMOJI.test(cleaned);
});
ok(rawEmojiButtons.length === 0, 'tombol yang dirender app.js memakai ikon SVG, bukan emoji', String(rawEmojiButtons.length));
ok(/class="icon-sprite"/.test(html) && /\.icon-sprite\{/.test(css), 'sprite disembunyikan dengan aman');

console.log('\n== 3. Perilaku & responsivitas ==');
ok(/document\.querySelectorAll\('\.nav-item'\)/.test(app), 'switchTab menyelaraskan semua permukaan navigasi');
ok(!/document\.querySelectorAll\('\.tab'\)/.test(app), 'app.js tidak lagi bergantung pada .tab lama');
ok(/function setMoreNav\(open\)/.test(app) && /const closeMoreNav/.test(app), 'sheet Lainnya punya state buka/tutup');
ok(/moreBtn\.addEventListener\('click'/.test(app) && /moreScrim\.addEventListener\('click', closeMoreNav\)/.test(app), 'tombol & scrim menutup sheet');
ok(/window\.addEventListener\('resize'/.test(app) && /innerWidth > 900/.test(app), 'sheet tertutup saat kembali ke layout desktop');
ok(/closeMoreNav\(\); closeAllDropdowns\(\)/.test(app), 'Escape menutup sheet Lainnya');
ok(/\.sidebar\{[^}]*position:fixed/.test(css), 'sidebar desktop bersifat fixed');
ok(/\.bottom-nav\{[^}]*display:none/.test(css), 'bottom nav tersembunyi di desktop');
ok(/@media\(max-width:900px\)[\s\S]*?\.bottom-nav\{display:grid\}/.test(css), 'bottom nav aktif pada layar <=900px');
ok(/@media\(max-width:720px\)/.test(css) && /@media\(max-width:380px\)/.test(css), 'breakpoint mobile & layar kecil tetap ada');
ok(/min-height:44px/.test(css) && /@media\(pointer:coarse\)/.test(css), 'target sentuh navigasi >=44px');
ok(/prefers-reduced-motion:reduce/.test(css) && !/aurora::before|aurora::after/.test(css), 'aurora statis dan preferensi kurangi gerakan tetap dihormati');
ok(/const setBadge/.test(app) && /data-badge=/.test(html), 'badge navigasi tetap diperbarui tanpa ID duplikat');
const htmlVers = [...new Set([...html.matchAll(/\?v=(\d+)/g)].map(m => m[1]))];
const swVer = (sw.match(/VERSION\s*=\s*'fs-pg2-v(\d+)'/) || [])[1];
ok(htmlVers.length === 1 && htmlVers[0] === '90' && swVer === '90', 'aset & service worker naik ke v90', 'html=' + htmlVers.join(',') + ' sw=' + swVer);

console.log('\n================ HASIL NAV-REDESAIN: ' + pass + ' lulus, ' + fail + ' gagal ================');
if (fail) process.exit(1);
