/* =====================================================================
 *  Uji KONTRAK TULIS-BALIK — Tahap 4 (DRY-RUN, tanpa jaringan)
 *  Jalankan: node tests/writeback.test.js   (atau node tests/run-all.js)
 *
 *  TIDAK ADA POST dan TIDAK ADA perubahan spreadsheet di tes ini.
 *  apps-script/Code.gs dijalankan di vm dengan layanan Apps Script tiruan;
 *  semua handler penulis diganti spy, sehingga kita bisa membuktikan:
 *    - PIN salah / belum diatur → TIDAK ADA handler penulis yang dipanggil
 *    - PIN benar → aksi diteruskan ke handler yang tepat
 *    - nama sheet, header log, dan daftar aksi cocok dengan edit.js & snapshot
 *
 *  Ini jaring pengaman SEBELUM pemilik menjalankan uji nyata pada SALINAN
 *  spreadsheet (lihat docs/UJI-TULIS-BALIK-2026-12-13.md).
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };

const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const cfgSrc = read('assets/js/config.js');
const editSrc = read('assets/js/edit.js');
const gsSrc = read('apps-script/Code.gs');
const fx = JSON.parse(read('tests/fixtures/headers.json'));

/* ---------- config.js (untuk nama sheet & URL) ---------- */
const cfgSb = { window: {}, console };
cfgSb.window.window = cfgSb.window;
vm.createContext(cfgSb);
vm.runInContext(cfgSrc, cfgSb);
const CFG = cfgSb.window.APP_CONFIG;

/* ---------- server tiruan ---------- */
function makeServer(pinValue) {
  const log = { writes: 0, texts: [] };
  const sb = {
    console,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'PIN' ? pinValue : null) }) },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: txt => ({ setMimeType: () => { log.texts.push(txt); return { _text: txt }; } })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getName: () => 'SALINAN UJI', getSheetByName: () => null }),
      openById: () => ({ getName: () => 'SALINAN UJI', getSheetByName: () => null }),
      flush: () => {}
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }
  };
  vm.createContext(sb);
  vm.runInContext(gsSrc, sb); // hanya deklarasi var + function, tanpa efek samping
  const HANDLERS = ['move_', 'withdraw_', 'install_', 'swap_', 'pump_', 'syncPompaSumur_', 'repairCells_', 'snapshotTrend_'];
  HANDLERS.forEach(fn => {
    if (typeof sb[fn] !== 'function') throw new Error('Handler ' + fn + ' tidak ditemukan di Code.gs');
    sb[fn] = () => { log.writes++; return { ok: true, spy: fn }; }; // spy: JANGAN jalankan penulis asli
  });
  return { sb, log };
}
// Handler asli membungkus hasil lewat out_(), sedangkan spy mengembalikan objek polos.
// Terima keduanya agar tes tetap fokus pada keputusan dispatcher, bukan format respons.
const unwrap = r => (r && typeof r._text === 'string' ? JSON.parse(r._text) : r);
const post = (sb, body) => unwrap(sb.doPost({ postData: { contents: JSON.stringify(body) } }));
const get = (sb, params) => unwrap(sb.doGet({ parameter: params }));

(async () => {
  console.log('\n== 1. Gerbang PIN: tidak ada penulisan tanpa PIN benar ==');
  let s = makeServer('PIN-UJI');
  let j = post(s.sb, { action: 'move', pin: 'salah', row: 2 });
  ok(j.ok === false && j.code === 'PIN' && /PIN salah/.test(j.error), 'PIN salah → {ok:false, code:"PIN"}', JSON.stringify(j));
  ok(s.log.writes === 0, 'PIN salah → TIDAK ADA handler penulis dipanggil', String(s.log.writes));

  s = makeServer(null);
  j = post(s.sb, { action: 'move', pin: 'apa saja' });
  ok(j.ok === false && /belum diatur/.test(j.error), 'PIN belum diatur di Script Properties → ditolak', JSON.stringify(j));
  ok(s.log.writes === 0, 'PIN belum diatur → TIDAK ADA penulisan');

  s = makeServer('PIN-UJI');
  j = post(s.sb, { action: 'move' }); // tanpa field pin
  ok(j.ok === false && j.code === 'PIN', 'body tanpa field pin → ditolak');
  ok(s.log.writes === 0, 'body tanpa pin → TIDAK ADA penulisan');

  s = makeServer('PIN-UJI');
  j = post(s.sb, 'bukan-json'); // JSON.stringify("bukan-json") → bukan object
  ok(j.ok === true || j.ok === false, 'doPost selalu mengembalikan JSON terstruktur');

  console.log('\n== 2. Dispatcer aksi (dengan PIN benar) ==');
  s = makeServer('PIN-UJI');
  j = post(s.sb, { action: 'move', pin: 'PIN-UJI' });
  ok(j.ok === true && j.spy === 'move_', 'move → move_()', JSON.stringify(j));
  ok(s.log.writes === 1, 'tepat SATU handler dipanggil', String(s.log.writes));
  j = post(s.sb, { action: 'verify', pin: 'PIN-UJI' });
  ok(j.ok === true && s.log.writes === 1, 'verify → {ok:true} tanpa menulis');
  j = post(s.sb, { action: 'aksi-aneh', pin: 'PIN-UJI' });
  ok(j.ok === false && /Aksi tidak dikenal/.test(j.error), 'aksi tak dikenal → ditolak');
  ok(s.log.writes === 1, 'aksi tak dikenal → TIDAK ADA penulisan tambahan');

  console.log('\n== 3. doGet: ping & snapshot ==');
  s = makeServer('PIN-UJI');
  j = get(s.sb, { action: 'ping' });
  ok(j.ok === true && j.version === 17 && j.app === 'FS PG2 writer', '?action=ping → versi 17 & info spreadsheet', JSON.stringify(j));
  ok(j.info && j.info.pinSet === true && j.info.spreadsheet === 'SALINAN UJI', 'ping melaporkan PIN terpasang (tanpa membocorkan nilainya)');
  j = get(s.sb, { action: 'snapshot', src: 'uji' });
  ok(j.ok === true && j.spy === 'snapshotTrend_', '?action=snapshot → snapshotTrend_() (tanpa PIN, sesuai desain)');
  j = get(s.sb, {});
  ok(j.ok === false, 'doGet tanpa aksi → petunjuk penggunaan, bukan error tak terduga');

  console.log('\n== 4. Keselarasan aksi edit.js ↔ Code.gs ==');
  const sent = [...editSrc.matchAll(/action:\s*'([A-Za-z]+)'/g)].map(m => m[1]);
  const handled = [...gsSrc.matchAll(/body\.action === '([A-Za-z]+)'/g)].map(m => m[1]);
  ok(sent.length === 7, 'edit.js mengirim 7 aksi tulis', sent.join(', '));
  const missing = sent.filter(a => !handled.includes(a));
  ok(missing.length === 0, 'setiap aksi di edit.js punya handler di Code.gs', missing.join(', '));
  ok(handled.includes('verify'), 'Code.gs juga menyediakan action verify (uji PIN)');
  ok(/getScriptLock\(\)/.test(gsSrc), 'LockService dipakai untuk mencegah tulis bersamaan');
  const lockCount = (gsSrc.match(/LockService\.getScriptLock\(\)/g) || []).length;
  ok(lockCount >= 7, 'setiap handler tulis memakai LockService', String(lockCount));

  console.log('\n== 5. Nama sheet & header log identik dengan dashboard ==');
  const consts = {
    SHEET_DETAIL: 'Detail Terpasang', SHEET_LOG: 'Log Perpindahan', SHEET_MESIN: 'Mesin',
    SHEET_IRR: 'Irrigator', SHEET_SUMBER: 'Sumber Air', SHEET_LOG_POMPA: 'Log Pompa Sumur',
    SHEET_POMPA_SUMUR: 'Pompa Sumur', SHEET_TREND: 'Trend Terpasang'
  };
  Object.entries(consts).forEach(([k, v]) => {
    ok(new RegExp('var\\s+' + k + "\\s*=\\s*'" + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|" + k + "\\s*=\\s*'" + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'").test(gsSrc), `Code.gs ${k} = "${v}"`);
    ok(!!fx[v], `snapshot header untuk "${v}" tersedia`);
  });
  const q = a => a.map(x => "'" + x + "'").join(', ');
  ok(gsSrc.includes('sh.appendRow([' + q(fx['Log Perpindahan']) + '])'), 'header Log Perpindahan di Code.gs == snapshot fixture');
  ok(gsSrc.includes('lg.appendRow([' + q(fx['Log Pompa Sumur']) + '])'), 'header Log Pompa Sumur di Code.gs == snapshot fixture');
  const srv = makeServer('PIN-UJI');
  const trendHeader = ['Tanggal', 'Total', 'AW08-AW15'].concat(srv.sb.TREND_WIL_FIXED).concat(['Sumber', 'Waktu Catat']);
  ok(JSON.stringify(trendHeader) === JSON.stringify(fx['Trend Terpasang']), 'header Trend Terpasang di Code.gs == snapshot fixture', trendHeader.join(' | '));
  ok(gsSrc.includes("SPREADSHEET_ID = '" + CFG.spreadsheetId + "'"), 'ID spreadsheet Code.gs == config.js');

  console.log('\n== 6. Kebersihan kanal tulis (tanpa membocorkan kredensial) ==');
  ok(!/var\s+PIN\s*=\s*['"][^'"]+['"]/.test(gsSrc), 'tidak ada PIN hardcode di Code.gs');
  ok(/getProperty\('PIN'\)/.test(gsSrc), 'PIN dibaca dari Script Properties');
  ok(!/pin:\s*['"][^'"]+['"]/.test(editSrc), 'tidak ada PIN hardcode di edit.js');
  ok(!/pin\s*[:=]\s*['"][^'"]+['"]/i.test(cfgSrc), 'tidak ada PIN hardcode di config.js');
  ok(/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(CFG.writeApi.url), 'writeApi.url berbentuk Web App /exec');
  ok(/method:\s*'POST'/.test(editSrc), 'edit.js memakai POST');
  ok(/'Content-Type':\s*'text\/plain;charset=utf-8'/.test(editSrc), 'Content-Type text/plain (CORS-safelisted, tanpa preflight)');
  ok(!/'Content-Type':\s*'application\/json'/.test(editSrc), 'tidak memakai application/json yang memicu preflight');
  ok(/redirect:\s*'follow'/.test(editSrc) && /signal:\s*ctrl\.signal/.test(editSrc), 'redirect follow + AbortController timeout tetap ada');
  ok(/setTimeout\(\(\) => ctrl\.abort\(\), 30000\)/.test(editSrc), 'timeout tulis 30 detik');
  ok(/localStorage\.getItem\(LS_URL\) \|\| \(APP_CONFIG\.writeApi/.test(editSrc), 'URL uji bisa dioverride lewat localStorage (kunci protokol salinan)');
  ok(/MASTER_SHEET = 'Master Lokasi'/.test(editSrc) && !!fx['Master lokasi'], 'edit.js memakai "Master Lokasi" (gviz tidak peka huruf) & sheet fisik ada');

  console.log('\n== 7. Berkas pemeliharaan Apps Script (siap tempel, aman di scope global) ==');
  const pemPath = path.join(ROOT, 'apps-script/PEMELIHARAAN-DATA-2026-12-13.gs');
  ok(fs.existsSync(pemPath), 'apps-script/PEMELIHARAAN-DATA-2026-12-13.gs tersedia');
  if (fs.existsSync(pemPath)) {
    const pem = fs.readFileSync(pemPath, 'utf8');
    const globals = s => [...s.matchAll(/^(?:var|function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
    const clash = globals(pem).filter(n => globals(gsSrc).includes(n));
    ok(clash.length === 0, 'tidak ada nama global yang bentrok dengan Code.gs', clash.join(', '));
    ok(globals(pem).every(n => /^pem_/i.test(n)), 'semua global berawalan pem_/PEM_ (tidak menimpa Code.gs)');
    ok(!/function\s+doGet\b|function\s+doPost\b/.test(pem), 'tidak mendefinisikan ulang doGet/doPost penulis');
    ok(!/function\s+onOpen\b|function\s+onEdit\b|ScriptApp\.newTrigger/.test(pem), 'tidak ada trigger / auto-run saat ditempel');
    ok(/setNumberFormat\(PEM_DATE_FMT\)/.test(pem) && /PEM_DATE_FMT = 'yyyy-mm-dd'/.test(pem), 'trend dinormalkan ke yyyy-mm-dd');
    ok(/getRange\(2, 1, last - 1, 1\)/.test(pem), 'hanya kolom A Trend yang ditulis');
    ok(/indexOf\('Keterangan Ukur'\)/.test(pem), 'kolom P dicari berdasarkan nama header, bukan indeks keras');
    ok(!/getProperty\('PIN'\)\s*\|\|/.test(pem) && /pinTerpasang\s*=/.test(pem), 'PIN hanya dicek ada/tidak, nilainya tidak dicetak');
    ok(/nanas/.test(pem) === false || /tidak diubah/.test(pem), 'skrip tidak mengubah nilai Pompa nanas/pisang');
    const codeId = (gsSrc.match(/var SPREADSHEET_ID = '([^']+)'/) || [])[1];
    const pemId = (pem.match(/var PEM_SPREADSHEET_ID = '([^']+)'/) || [])[1];
    ok(!!codeId && pemId === codeId, 'PEM_SPREADSHEET_ID identik dengan SPREADSHEET_ID di Code.gs', String(pemId));
    ok(/function pem_ss_/.test(pem) && /getActiveSpreadsheet\(\)/.test(pem) && /openById\(PEM_SPREADSHEET_ID\)/.test(pem),
      'helper pem_ss_ menyediakan fallback untuk project standalone');
    ok(!/SpreadsheetApp\.getActiveSpreadsheet\(\)\.getSheetByName/.test(pem),
      'tidak ada getSheetByName langsung pada hasil getActiveSpreadsheet()');
    ok((pem.match(/pem_ss_\(\)/g) || []).length >= 5, 'kelima fungsi pemeliharaan memakai helper pem_ss_');
    ok(/sumberSpreadsheet/.test(pem), 'kontrak melaporkan mode terikat / openById');
    ok(/if \(ubah\) rng\.setValues\(vals\);\s*SpreadsheetApp\.flush\(\);/.test(pem),
      'nilai tanggal di-flush sebelum format angka dicoba');
    ok(/try \{[\s\S]{0,320}setNumberFormat\(PEM_DATE_FMT\)[\s\S]{0,320}\} catch/.test(pem),
      'setNumberFormat dibungkus try/catch untuk kolom bertipe / sedang diedit');
    ok(/formatStatus/.test(pem), 'hasil fungsi melaporkan status format');
    ok(fs.existsSync(path.join(ROOT, 'docs/PANDUAN-APPS-SCRIPT-2026-12-13.md')), 'panduan pemasangan tersedia');
    let syn = null;
    try { new vm.Script(pem, { filename: 'PEMELIHARAAN-DATA-2026-12-13.gs' }); } catch (e) { syn = e.message; }
    ok(!syn, 'sintaks berkas .gs valid sebagai JavaScript', syn);
  }

  console.log('\n============ HASIL TULIS-BALIK: ' + pass + ' lulus, ' + fail + ' gagal ============');
  if (fail) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
