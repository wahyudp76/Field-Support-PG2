/* =====================================================================
 *  Uji unit lapisan data (offline, tanpa jaringan)
 *  Jalankan: node tests/data.test.js
 *  Fokus: normalisasi sel, validasi identitas sheet, domain nilai,
 *         penomoran baris isu, parser angka & tanggal.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'data.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('  ✔ ' + name); } else { fail++; console.log('  ✖ ' + name + (extra ? '  → ' + extra : '')); } };

function makeCtx(fixtures, cfgSheets, extraCfg) {
  const g = {};
  g.window = g;
  g.console = console;
  g.APP_CONFIG = Object.assign({
    csvUrl: name => 'https://docs.google.com/spreadsheets/d/x/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent(name) + '&t=123',
    sheets: cfgSheets,
    domains: {},
    nonComponentCols: { mesin: ['Mesin', 'Prodo', 'KONDISI', 'TEMUAN (B/C)', 'PETUGAS'], irrigator: ['KONDISI', 'TEMUAN (B/C)', 'PETUGAS'] },
    synonyms: {}
  }, extraCfg || {});
  g.fetch = async (url) => {
    const name = decodeURIComponent((url.match(/sheet=([^&]+)/) || [])[1] || '');
    const body = fixtures[name];
    if (body == null) return { ok: true, status: 200, text: async () => '' };
    return { ok: true, status: 200, text: async () => body };
  };
  g.setTimeout = setTimeout; g.clearTimeout = clearTimeout; g.AbortController = AbortController;
  vm.createContext(g);
  vm.runInContext(SRC, g);
  return g;
}

const csv = rows => rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : String(c)).join(',')).join('\n') + '\n';

(async () => {
  console.log('\n== 1. Normalisasi sel (spasi/NBSP) ==');
  {
    const g = makeCtx({ S: csv([['Kode Baru', 'Wilayah', 'Jenis Sumber Air', 'Pompa', 'Volume', 'Keterangan Ukur'], ['LW08001', 'AW08', 'Reservoir', 'Lebung', '"1.234,5"'.replace(/"/g, ''), ' Ukur '], ['LW08002', 'AW08', 'Deep Well', 'Ada Pompa', '2.000', 'Belum Ukur ']]) },
      { sumber: { name: 'S', endHeader: 'Keterangan Ukur', mustCols: ['Kode Baru', 'Pompa'] } });
    const L = g.DataLayer;
    ok(L.cleanCell('  Ukur  ') === 'Ukur', 'cleanCell trim spasi awal/akhir');
    ok(L.cleanCell('a\u00a0b') === 'a b', 'cleanCell ubah NBSP → spasi');
    const s = await L.fetchSheet('sumber');
    ok(s.rows[0]['Keterangan Ukur'] === 'Ukur', 'nilai sel " Ukur " dinormalisasi', s.rows[0]['Keterangan Ukur']);
    ok(s.rows[1]['Keterangan Ukur'] === 'Belum Ukur', 'nilai "Belum Ukur " dinormalisasi');
    ok(Math.round(s.rows[0]._num['Volume'] * 10) / 10 === 1234.5, 'angka "1.234,5" → 1234.5', s.rows[0]._num['Volume']);
  }

  console.log('\n== 2. Validasi identitas sheet (gviz mengembalikan sheet pertama bila nama salah) ==');
  {
    // Sheet "Sumber Air" diminta, tetapi server mengembalikan isi "Log Perpindahan"
    const g = makeCtx({ 'Sumber Air': csv([['Waktu', 'Pengguna', 'Baris', 'Kode Engine', 'Keterangan'], ['01/12/2026', 'x', '5', 'SPC0001', 'Pindah']]) },
      { sumber: { name: 'Sumber Air', endHeader: 'Keterangan', mustCols: ['Kode Baru', 'Wilayah', 'Jenis Sumber Air'] } });
    let err = null;
    try { await g.DataLayer.fetchSheet('sumber'); } catch (e) { err = e.message; }
    ok(!!err && /tidak cocok/.test(err), 'sheet salah ditolak (mustCols)', err);
  }
  {
    const g = makeCtx({ 'Log Pompa Sumur': csv([['Waktu', 'Pengguna', 'Baris', 'Kode Engine', 'Keterangan'], ['01/12/2026', 'x', '5', 'SPC0001', 'Pindah']]) },
      { logpompa: { name: 'Log Pompa Sumur', endHeader: 'Keterangan', keyHeader: 'Kode Sumur', mustCols: ['Kode Sumur'], optional: true } });
    let err = null;
    try { await g.DataLayer.fetchSheet('logpompa'); } catch (e) { err = e.message; }
    ok(!!err && /Kode Sumur/.test(err), 'sheet Log Pompa Sumur yang tidak ada tidak dibaca sebagai Log Perpindahan', err);
  }

  console.log('\n== 3. Domain nilai sah kolom Pompa ==');
  {
    const g = makeCtx({ 'Sumber Air': csv([['Kode Baru', 'Wilayah', 'Jenis Sumber Air', 'Pompa', 'Keterangan'], ['A1', 'AW08', 'Reservoir', 'nanas', ''], ['A2', 'AW08', 'Reservoir', 'nanas', ''], ['A3', 'AW08', 'Deep Well', 'ada pompa', ''], ['A4', 'AW08', 'Deep Well', 'Rusak', '']]) },
      { sumber: { name: 'Sumber Air', endHeader: 'Keterangan', mustCols: ['Kode Baru'] } },
      { domains: { sumber: { 'Pompa': ['Ada Pompa', 'Kosong', 'Rusak', 'Lebung'] } } });
    const s = await g.DataLayer.fetchSheet('sumber');
    ok(s.rows[0]['Pompa'] === '', 'nilai di luar daftar (nanas) dikosongkan');
    ok(s.rows[2]['Pompa'] === 'Ada Pompa', 'nilai "ada pompa" dinormalkan ke "Ada Pompa"', s.rows[2]['Pompa']);
    const iss = s.issues.filter(x => x.col === 'Pompa');
    ok(iss.length === 1, 'satu temuan per nilai salah (bukan per baris)', 'dapat ' + iss.length);
    ok(iss[0] && iss[0].rows.length === 2 && iss[0].level === 'info', 'temuan memuat jumlah baris & level info', JSON.stringify(iss[0]));
  }

  console.log('\n== 4. Nomor baris isu (baris kosong di tengah sheet) ==');
  {
    const g = makeCtx({ 'Mesin': csv([['Kode Unit', 'Spec', 'KONDISI', 'Tgl Inspeksi', 'Amper Meter'], ['SPC0001', 'SPC', 'Baik', '01/02/2026', '12'], ['', '', '', '', ''], ['SPC0003', 'SPC', 'Baik', 'bukan-tanggal', '999.999.999']]) },
      { mesin: { name: 'Mesin', keyHeader: 'Kode Unit', mustCols: ['Kode Unit', 'KONDISI'] } });
    let err = null, s = null;
    try { s = await g.DataLayer.fetchSheet('mesin'); } catch (e) { err = e.message; }
    ok(!err, 'sheet dengan baris kosong tetap terbaca', err);
    ok(s && s.rows.length === 2 && s.rows[1]._row === 4, 'nomor baris sheet asli dipertahankan (baris 4)', s && s.rows[1]._row);
    const iss = (s && s.issues || []).filter(x => x.id === 'SPC0003');
    ok(iss.length > 0, 'isu baris 4 memakai id unit yang benar (bukan crash)', 'id: ' + (iss[0] || {}).id);
  }

  console.log('\n== 5. Parser angka ==');
  {
    const g = makeCtx({}, {});
    const L = g.DataLayer;
    const cases = [['130.317,78', 'id', 130317.78], ['130317.78', 'id', 130317.78], ['1.234', 'id', 1234], ['1.234', 'en', 1.234], ['1,234.56', 'en', 1234.56], ['-12,5', 'id', -12.5], ['45', 'int', 45]];
    cases.forEach(([v, f, want]) => ok(L.parseNum(v, f) === want, `parseNum("${v}", ${f}) = ${want}`, L.parseNum(v, f)));
    ok(L.checkNum('130317.78', 'id') && L.checkNum('130317.78', 'id').level === 'warn', 'pemisah salah terdeteksi sebagai peringatan');
  }

  console.log('\n== 6. Parser tanggal ==');
  {
    const g = makeCtx({}, {});
    const L = g.DataLayer;
    ok(L.toISODate('29-Mei-2026', 'dmy') === '2026-05-29', '29-Mei-2026 → 2026-05-29', L.toISODate('29-Mei-2026', 'dmy'));
    ok(L.toISODate('3-Des-2026', 'dmy') === '2026-12-03', '3-Des-2026 → 2026-12-03', L.toISODate('3-Des-2026', 'dmy'));
    ok(L.toISODate('11/28/2026', 'mdy') === '2026-11-28', '11/28/2026 (mdy) → 2026-11-28', L.toISODate('11/28/2026', 'mdy'));
    ok(L.toISODate('2026-12-11', 'auto') === '2026-12-11', 'ISO tetap ISO');
    ok(L.detectDateOrder(['11/28/2026', '2026-11-29', '03/12/2026']) === 'mdy', 'urutan tanggal terdeteksi mdy dari nilai 11/28', L.detectDateOrder(['11/28/2026', '2026-11-29', '03/12/2026']));
    ok(L.detectDateOrder(['03/12/2026', '29/12/2026']) === 'dmy', 'urutan dmy bila ada 29/12');
  }

  console.log('\n== 7. Timeout body respons & penanda cache Service Worker ==');
  {
    const g = makeCtx({}, { s: { name: 'S', endHeader: 'Kode', mustCols: ['Kode'] } });
    let timeoutMs = 0, clearCount = 0, releaseBody, bodyStarted;
    const started = new Promise(resolve => { bodyStarted = resolve; });
    g.setTimeout = (fn, ms) => { timeoutMs = ms; return { fn, ms }; };
    g.clearTimeout = timer => { if (timer && timer.ms === 20000) clearCount++; };
    g.fetch = async () => ({
      ok: true, status: 200,
      headers: { get: name => name === 'X-FS-Cache' ? 'stale' : null },
      text: () => { bodyStarted(); return new Promise(resolve => { releaseBody = resolve; }); }
    });
    const pending = g.DataLayer.fetchSheet('s');
    await started;
    ok(timeoutMs === 20000, 'timeout 20 detik dibuat untuk unduhan');
    ok(clearCount === 0, 'timeout tetap aktif saat body masih dibaca', clearCount);
    releaseBody('Kode\nA\n');
    const s = await pending;
    ok(clearCount === 1, 'timeout dibersihkan sesudah body selesai', clearCount);
    ok(s.stale === true && s.rows.length === 1, 'penanda cache stale diteruskan tanpa mengubah parsing CSV');
  }

  console.log(`\n================ HASIL: ${pass} lulus, ${fail} gagal ================`);
  process.exit(fail ? 1 : 0);
})();
