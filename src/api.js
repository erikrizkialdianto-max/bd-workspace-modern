/* ===========================================================================
   api.js (D1) — koneksi Google Sheets: baca gviz, deteksi tipe tabel,
   sync penuh, push delta (B5), antrean offline, hapus-ke-Sheet (B4),
   banner skema, retry per tab, dan upload foto.
   =========================================================================== */
import { esc, toast, setSyncStatus, render, normalizeWA, gabungBaris } from './utils.js';
import { DB, save, seed, integrateLeads, mapRowsToTable, SKEMA_WAJIB, SKEMA_KURANG, checklistSOPRows, areas, sales, sopProgressRows, terapkanSopProgressConfig } from './store.js';
const PENDING_KEY = 'bd_pending_sync_v1';
let fotoKunjunganBase64 = '';
let fotoKunjunganPromise = Promise.resolve();

/* ============================================================================
   1. KONFIGURASI KONEKSI GOOGLE SHEETS
   ============================================================================ */
/* A6: ID Sheet, GID, URL Apps Script, dan token TIDAK lagi tertanam di HTML —
   semuanya dibaca dari config.js (salin config.example.js menjadi config.js).
   Bila config.js belum ada, aplikasi meminta pengisian lewat menu Koneksi. */
const _BC = window.BD_CONFIG || {};
export let SHEET_ID = String(_BC.SHEET_ID || '');
const DEFAULT_GID = String(_BC.GID || '');
const DEFAULT_WEBAPP = String(_BC.WEBAPP_URL || '');
const DEFAULT_TOKEN = String(_BC.TOKEN || '');   // A1: hanya untuk mode pengembangan lokal
/* Mode produksi: bila config.js tidak memuat WEBAPP_URL/TOKEN, semua tulis & baca
   dialihkan ke serverless proxy /api (token & URL Apps Script ada di Environment
   Variable Vercel, tidak pernah dikirim ke browser). */
const API_MODE = String(_BC.API_MODE || '').toLowerCase() === 'proxy' || (!_BC.WEBAPP_URL && !_BC.TOKEN);
export const IS_PROXY = API_MODE;
export const CFG_KEY = 'bd_sheet_cfg_v1';

export function getConfig(){
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    return {
      gid: String(saved.gid || DEFAULT_GID),
      webAppUrl: String(saved.webAppUrl !== undefined ? saved.webAppUrl : DEFAULT_WEBAPP),
      token: String(saved.token !== undefined ? saved.token : DEFAULT_TOKEN)
    };
  } catch(e){
    return { gid: DEFAULT_GID, webAppUrl: DEFAULT_WEBAPP, token: DEFAULT_TOKEN };
  }
}

export function openConnModal(){
  const cfg = getConfig();
  document.getElementById('cfg_sheet_id').value = SHEET_ID;
  document.getElementById('cfg_gid').value = cfg.gid;
  document.getElementById('cfg_webapp').value = cfg.webAppUrl;
  document.getElementById('cfg_token').value = cfg.token;
  // Mode proxy: URL & token dikelola server, jangan ditampilkan/diisi di browser.
  ['cfg_sheet_id', 'cfg_gid', 'cfg_webapp', 'cfg_token'].forEach(id => {
    const el = document.getElementById(id);
    if(el && el.parentElement) el.parentElement.style.display = IS_PROXY ? 'none' : '';
  });
  const info = document.getElementById('connProxyInfo');
  if(info) info.style.display = IS_PROXY ? 'block' : 'none';
  document.getElementById('connModal').style.display = 'flex';
}
export function closeConnModal(){ document.getElementById('connModal').style.display = 'none'; }
export function saveConnConfig(){
  const sheetIdBaru = document.getElementById('cfg_sheet_id').value.trim();
  if(sheetIdBaru) SHEET_ID = sheetIdBaru;
  const gid = document.getElementById('cfg_gid').value.trim() || DEFAULT_GID;
  const webAppUrl = document.getElementById('cfg_webapp').value.trim();
  const token = document.getElementById('cfg_token').value.trim();
  localStorage.setItem(CFG_KEY, JSON.stringify({ gid, webAppUrl, token }));
  closeConnModal();
  toast('Pengaturan koneksi disimpan');
  syncFromGoogleSheet();
}

/* ============================================================================
   B1 + B2: Kegagalan sync TIDAK lagi ditelan senyap. Setiap tab yang gagal
   dicatat di SYNC_ERRORS, ditampilkan lengkap dengan tombol "Coba lagi".
   ============================================================================ */
const SYNC_ERRORS = {};   // nama tab -> pesan kegagalan terakhir
export function pesanError(e){
  if(!e) return 'tidak diketahui';
  if(e.name === 'TypeError' && /fetch/i.test(e.message || '')) return 'tidak ada koneksi / diblokir CORS';
  return e.message || String(e);
}
export function catatErrorSync(nama, e){
  SYNC_ERRORS[nama] = pesanError(e);
  console.warn('[sync] ' + nama + ' gagal:', e);
  renderSyncErr();
}
export function renderSyncErr(){
  const el = document.getElementById('syncErr');
  if(!el) return;
  const keys = Object.keys(SYNC_ERRORS);
  if(!keys.length){ el.innerHTML = ''; return; }
  el.innerHTML = `<div class="warnbox">⚠️ <b>${keys.length} tab gagal dimuat:</b> `
    + keys.map(k => `<span style="margin-right:12px">${esc(k)} — ${esc(SYNC_ERRORS[k])}</span>`).join('')
    + `<div style="margin-top:8px"><button type="button" class="btn sm" data-act="retrySyncSemua">🔁 Coba lagi semua</button></div></div>`;
}
/** Coba lagi HANYA satu tab (B2) — tidak perlu sync ulang seluruh sheet. */
export async function retryTab(nama){
  delete SYNC_ERRORS[nama];
  renderSyncErr();
  setSyncStatus(`Mengulang tab ${nama}…`, 'wait');
  try{
    const n = await muatSatuTab(nama);
    render();
    setSyncStatus(`Tab ${nama} dimuat ulang (${n} baris) · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
    toast(`Tab ${nama} berhasil dimuat ulang`);
  }catch(e){
    catatErrorSync(nama, e);
    setSyncStatus(`Tab ${nama} masih gagal: ${pesanError(e)}`, 'wait');
  }
}
export function retrySyncSemua(){ syncFromGoogleSheet(); }

/* ============================================================================
   2. PEMBACAAN LANGSUNG DARI GOOGLE SHEETS (AMAN DARI BLOKIR CSP)
   ============================================================================ */
export function parseGvizJson(rawText){
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if(start === -1 || end === -1) return null;
  const parsed = JSON.parse(rawText.slice(start, end + 1));
  if(!parsed || !parsed.table) return null;
  const rawLabels = (parsed.table.cols || []).map(c => (c.label ?? c.id ?? '').trim());
  let cols = rawLabels;
  let dataRows = parsed.table.rows || [];
  // gviz kadang mengembalikan label kosong (contoh: tab SalesKit) sehingga baris
  // header ikut terbaca sebagai data. Jika semua label kosong dan baris pertama
  // berisi teks, anggap baris pertama sebagai header.
  const labelKosong = cols.length > 0 && cols.every((c, i) => !c || c === (parsed.table.cols[i] && parsed.table.cols[i].id));
  if(labelKosong && dataRows.length){
    const r0 = (dataRows[0].c || []).map(cell => cell ? String(cell.f ?? cell.v ?? '').trim() : '');
    if(r0.some(v => v)){
      cols = r0.map((v, i) => v || ('Col' + i));
      dataRows = dataRows.slice(1);
    }
  }
  const rows = dataRows.map(r => {
    const obj = {};
    (r.c || []).forEach((cell, i) => {
      const key = cols[i] || ('Col' + i);
      obj[key] = cell ? (cell.f !== undefined && cell.f !== null ? cell.f : cell.v) : '';
    });
    return obj;
  });
  return { cols, rows };
}

export function fetchSheetTabGviz(params){
  const q = new URLSearchParams(params);
  q.set('tqx', 'out:json');
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?${q.toString()}`;
  return fetch(url, { mode: 'cors', credentials: 'omit' })
    .then(res => {
      if(!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then(txt => parseGvizJson(txt));
}

/* Mode proxy: baca semua tabel (atau satu tabel) lewat serverless /api/tables.
   Token Apps Script tidak pernah dikirim ke browser. */
export async function fetchTablesProxy(table){
  const q = table ? ('?table=' + encodeURIComponent(table)) : '';
  let lastErr = null;
  // Apps Script (cold start) bisa lambat/putus sesekali: beri timeout 30 dtk
  // dan coba lagi maks. 2x agar badge "Menghubungkan..." tidak menggantung.
  for(let attempt = 0; attempt < 2; attempt++){
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    try{
      const res = await fetch('/api/tables' + q, { headers: { Accept: 'application/json' }, signal: ctl.signal });
      clearTimeout(timer);
      if(!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      if(!j || j.ok === false) throw new Error((j && j.error) || 'Respons proxy tidak valid');
      return j.tables || {};
    }catch(e){
      clearTimeout(timer);
      lastErr = e;
      if(attempt === 0) await new Promise(r => setTimeout(r, 1200));
    }
  }
  throw lastErr || new Error('Gagal menghubungi server');
}

/* C2: pemetaan EKSPLISIT nama tab -> jenis tabel (tidak lagi menebak dari nama kolom).
   Fungsi lama tetap dipakai hanya sebagai fallback bila nama tab tidak dikenal. */
export const TABEL_EKSPLISIT = {
  'visits': 'Visits',
  'toko': 'Toko',
  'tukang': 'Tukang',
  'produk': 'Produk',
  'saleskit': 'SalesKit',
  'checklist_sop': 'Checklist_SOP',
  'monitor_kompetitor': 'Monitor_Kompetitor',
  'prospek': 'Prospek'
};

export function detectTableType(cols, sheetName){
  if(sheetName){
    const byName = TABEL_EKSPLISIT[String(sheetName).trim().toLowerCase()];
    if(byName) return byName;
  }
  const lower = cols.map(c => String(c).toLowerCase());
  if(lower.some(c => c.includes('keahlian') || c.includes('tokolangganan'))) return 'Tukang';
  if(lower.some(c => c.includes('modal') || c.includes('hargatoko') || c.includes('stoprule'))) return 'Produk';
  if(lower.some(c => c.includes('kartu_produk') || c.includes('keunggulan_pesaing'))) return 'SalesKit';
  if(lower.some(c => c.includes('id_gerbang') || c.includes('kriteria_wajib'))) return 'Checklist_SOP';
  if(lower.some(c => c.includes('merek_kompetitor'))) return 'Monitor_Kompetitor';
  if(lower.some(c => c.includes('namatoko') || c.includes('whatsapp'))) return 'Prospek';
  if(lower.some(c => c.includes('omzet') || c.includes('status_kunjungan') || c.includes('respon'))) return 'Visits';
  if(lower.some(c => c.includes('skala') || c.includes('kontakwa') || c.includes('jenis'))) return 'Toko';
  return null;
}

/* ============================================================================
   2b. ANTREAN OFFLINE & DETEKSI SKEMA SHEET LAMA
   ============================================================================ */
export function getPendingSync(){
  try{ return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); }catch(e){ return []; }
}
export function savePendingSync(list){
  if(list && list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  else localStorage.removeItem(PENDING_KEY);
}

/** Simpan satu payload gagal ke antrean offline. */
export function antrePayload(table, rows){
  const p = getPendingSync();
  const i = p.findIndex(x => x.table === table);
  if(i >= 0) p[i] = { table, rows: gabungBaris(p[i].rows, rows) };
  else p.push({ table, rows });
  savePendingSync(p);
}

export function cekSkemaTab(tabName, cols){
  const wajib = SKEMA_WAJIB[tabName];
  if(!wajib || !cols || !cols.length) return;
  const low = cols.map(c => String(c).toLowerCase().trim());
  const kurang = wajib.filter(c => !low.includes(c.toLowerCase()));
  if(kurang.length) SKEMA_KURANG[tabName] = kurang;
  else delete SKEMA_KURANG[tabName];
}

export function renderSkemaWarn(){
  const el = document.getElementById('skemaWarn');
  if(!el) return;
  const keys = Object.keys(SKEMA_KURANG);
  if(!keys.length){ el.innerHTML = ''; return; }
  const detail = keys.map(k => `<code>${esc(k)}</code> kurang: ${esc(SKEMA_KURANG[k].join(', '))}`).join(' · ');
  el.innerHTML = `<div class="warnbox">⚠️ <b>Sheet memakai skema Apps Script lama.</b> ${detail}. `
    + `Kirim data baru berisiko terpotong — jalankan <code>setupAllSheets()</code> lalu <b>Deploy → New version</b> di editor Apps Script, lalu klik 🔄 Sync lagi.</div>`;
}

/* C1: daftar sales & area dibaca dari tab Config di Sheet, sehingga sales baru
   langsung muncul di Scoreboard tanpa mengubah kode. Bila tab belum ada,
   daftar bawaan di bawah tetap dipakai. */
export function terapkanDaftarConfig(rows){
  const salesBaru = [], areaBaru = [];
  (rows || []).forEach(r => {
    const tipe = String(r.Tipe || '').trim().toLowerCase();
    const nilai = String(r.Nilai || '').trim();
    if(!nilai) return;
    if(tipe === 'sales') salesBaru.push(nilai);
    else if(tipe === 'area') areaBaru.push(nilai);
  });
  if(salesBaru.length){ sales.splice(0, sales.length, ...salesBaru); }
  if(areaBaru.length){ areas.splice(0, areas.length, ...areaBaru); }
  const sop = terapkanSopProgressConfig(rows);
  return { sales: salesBaru.length, area: areaBaru.length, sopProgress: sop };
}

/** Muat SATU tab bernama (proxy di produksi, gviz saat pengembangan lokal). */
export async function muatSatuTab(tabName){
  if(IS_PROXY){
    const tables = await fetchTablesProxy(tabName);
    const rows = (tables && tables[tabName]) || [];
    if(rows.length){
      cekSkemaTab(tabName, Object.keys(rows[0] || {}));
      return mapRowsToTable(tabName, rows);
    }
    return 0;
  }
  const res = await fetchSheetTabGviz({ sheet: tabName });
  if(res) cekSkemaTab(tabName, res.cols || []);
  if(res && res.rows && res.rows.length) return mapRowsToTable(tabName, res.rows);
  return 0;
}

const TABEL_SYNC = ['Visits', 'Toko', 'Tukang', 'Produk', 'SalesKit', 'Checklist_SOP', 'Monitor_Kompetitor', 'Prospek', 'KPI_CakraHR'];

/** Bagian akhir sync yang sama untuk mode proxy maupun gviz. */
function selesaikanSync(totalImported, loadedTabs){
  renderSyncErr();
  if(totalImported > 0){
    save();
    integrateLeads();
    render();
    const infoEl = document.getElementById('tabInfo');
    if(infoEl) infoEl.textContent = `Tab aktif: ${loadedTabs.join(', ')}`;
    const gagal = Object.keys(SYNC_ERRORS).length;
    setSyncStatus(`Tersinkron (${totalImported.toLocaleString('id-ID')} baris${gagal ? `, ${gagal} tab gagal` : ''}) · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
    toast(`Berhasil menarik ${totalImported.toLocaleString('id-ID')} baris data dari Google Sheet${gagal ? ` — ${gagal} tab gagal, lihat panel error` : ''}`);
  } else {
    const gagal = Object.keys(SYNC_ERRORS).length;
    if(!DB.visits.length && !DB.produk.length){ seed(true); }
    render();
    if(gagal){
      setSyncStatus(`Semua tab gagal (${gagal}) — cek panel error di bawah`, 'wait');
    } else {
      setSyncStatus('Sheet kosong / mode pratinjau — menampilkan data lokal', 'wait');
    }
  }
  if(!SHEET_ID && !IS_PROXY){
    const el = document.getElementById('skemaWarn');
    if(el && !el.dataset.cfgWarn){
      el.dataset.cfgWarn = '1';
      el.innerHTML = '<div class="warnbox">⚠️ <b>config.js belum dimuat.</b> Salin <code>config.example.js</code> menjadi <code>config.js</code> lalu isi SHEET_ID/GID/WEBAPP_URL/TOKEN, atau isi lewat menu ⚙ Koneksi.</div>';
    }
  }
  renderSkemaWarn();
}

async function syncViaProxy(){
  let totalImported = 0;
  const loadedTabs = [];
  const mulai = Date.now();
  const ticker = setInterval(() => {
    const dtk = Math.round((Date.now() - mulai) / 1000);
    if(dtk >= 5) setSyncStatus(`Menghubungkan ke Google Sheets… (${dtk} dtk)`, 'wait');
  }, 1000);
  try{
    const tables = await fetchTablesProxy();
    clearInterval(ticker);
    TABEL_SYNC.forEach(name => {
      const rows = (tables && tables[name]) || [];
      if(!rows.length) return;
      try{
        cekSkemaTab(name, Object.keys(rows[0] || {}));
        const n = mapRowsToTable(name, rows);
        if(n > 0){ totalImported += n; loadedTabs.push(name); }
      }catch(e){ catatErrorSync(name, e); }
    });
    if(tables && tables.Config && tables.Config.length) terapkanDaftarConfig(tables.Config);
  }catch(e){
    clearInterval(ticker);
    catatErrorSync('Proxy /api/tables', e);
  }
  selesaikanSync(totalImported, loadedTabs);
}

export async function syncFromGoogleSheet(){
  setSyncStatus('Menarik data dari Google Sheets…', 'wait');
  Object.keys(SYNC_ERRORS).forEach(k => { delete SYNC_ERRORS[k]; });

  if(IS_PROXY){ await syncViaProxy(); return; }

  const cfg = getConfig();
  let totalImported = 0;
  const loadedTabs = [];

  let tabUtama = '';
  try {
    const mainRes = await fetchSheetTabGviz({ gid: cfg.gid });
    if(mainRes && mainRes.cols && mainRes.cols.length){
      const detected = detectTableType(mainRes.cols, cfg.sheetName);
      if(detected){
        const n = mapRowsToTable(detected, mainRes.rows);
        if(n > 0){
          tabUtama = detected;
          totalImported += n;
          loadedTabs.push(`${detected} (gid:${cfg.gid})`);
        }
      }
    }
  } catch(e){ catatErrorSync(`Tab utama (gid:${cfg.gid})`, e); }

  // Tab yang sudah dibaca lewat GID utama tidak dihitung dua kali.
  await Promise.all(TABEL_SYNC.filter(t => t !== tabUtama).map(async tabName => {
    try {
      const n = await muatSatuTab(tabName);
      if(n > 0){
        totalImported += n;
        if(!loadedTabs.some(x => x.startsWith(tabName))) loadedTabs.push(tabName);
      }
    } catch(e){ catatErrorSync(tabName, e); }
  }));

  // C1: tab Config (opsional — bila belum dibuat, tidak ditandai sebagai error)
  try{
    const resCfg = await fetchSheetTabGviz({ sheet: 'Config' });
    if(resCfg && resCfg.rows && resCfg.rows.length) terapkanDaftarConfig(resCfg.rows);
  }catch(e){ console.info('[sync] tab Config belum ada — memakai daftar bawaan:', pesanError(e)); }

  selesaikanSync(totalImported, loadedTabs);
}

/* ============================================================================
   B5: DELTA SYNC — hanya baris yang BERUBAH sejak kirim terakhir yang dikirim,
   bukan seluruh data (menghemat waktu eksekusi & kuota Apps Script, README #7).
   Snapshot per tabel disimpan di localStorage: { tabel: { ID: jsonBaris } }.
   ============================================================================ */
const LAST_PUSH_KEY = 'bd_last_push_v1';
const KUNCI_TABEL = {
  Visits: 'ID', Toko: 'ID', Tukang: 'ID', Produk: 'ID', Prospek: 'ID',
  SalesKit: 'ID_Produk', Checklist_SOP: 'ID_Gerbang', Monitor_Kompetitor: 'ID_Monitor'
};
function muatSnapshotPush(){
  try{ return JSON.parse(localStorage.getItem(LAST_PUSH_KEY) || '{}') || {}; }
  catch(e){ console.warn('[delta] snapshot korup — push penuh:', e); return {}; }
}
function simpanSnapshotPush(snapshot){
  try{ localStorage.setItem(LAST_PUSH_KEY, JSON.stringify(snapshot)); }
  catch(e){ console.warn('[delta] snapshot gagal disimpan:', e); }
}
function simpanSnapshotTabel(snapshot, table, rows, gabung){
  const kunci = KUNCI_TABEL[table] || 'ID';
  const isi = (gabung && snapshot[table]) ? Object.assign({}, snapshot[table]) : {};
  (rows || []).forEach(r => { const k = String(r[kunci] != null ? r[kunci] : ''); if(k) isi[k] = JSON.stringify(r); });
  snapshot[table] = isi;
}
function barisBerubah(table, rows){
  const snap = muatSnapshotPush()[table];
  if(!snap) return rows.slice();            // belum pernah push -> kirim semua
  const kunci = KUNCI_TABEL[table] || 'ID';
  return (rows || []).filter(r => {
    const k = String(r[kunci] != null ? r[kunci] : '');
    if(!k) return true;
    return snap[k] !== JSON.stringify(r);
  });
}

export async function pushToGoogleSheet(){
  const cfg = getConfig();
  if(!IS_PROXY && !cfg.webAppUrl){
    toast('Isi URL Google Apps Script Web App di menu ⚙ Koneksi untuk mengirim data ke Sheet');
    openConnModal();
    return;
  }
  setSyncStatus('Mengirim seluruh data ke Google Sheet…', 'wait');
  const salesKit = JSON.parse(localStorage.getItem('saleskit_v1') || '[]');
  const monitor = JSON.parse(localStorage.getItem('monitor_kompetitor_v1') || '[]');
  const leads = JSON.parse(localStorage.getItem('ilg_leads_v1') || '[]');

  const payloads = [
    { table: 'Visits', rows: DB.visits.filter(v => !v._seed).map(v => ({ ID: String(v.id), Tanggal: v.tgl, Sales: v.sales, Area: v.area, Toko: v.toko, Status: v.status, Produk: v.produk||'', Respon: v.respon||'', Omzet: v.omzet, Catatan: v.catatan||'', Foto: v.foto||'', Status_Kunjungan: v.statusKunjungan||'Kunjungan Awal', Sisa_Stok_Rak: v.sisaStokRak===''?'':v.sisaStokRak, ID_Tukang_Referensi: v.idTukang||'', Dibayar: v.dibayar||0, UpdatedAt: v._up||'' })) },
    { table: 'Toko', rows: DB.toko.filter(t => !t._seed).map(t => ({ ID: String(t.id), Tanggal: t.tgl, Nama: t.nama, Area: t.area, PIC: t.sales, Jenis: t.tipe, Skala: t.skala||'', KontakWA: normalizeWA(t.wa||''), UpdatedAt: t._up||'' })) },
    { table: 'Tukang', rows: DB.tukang.filter(k => !k._seed).map(k => ({ ID: String(k.id), Nama: k.nama, Area: k.area, Keahlian: k.keahlian, TokoLangganan: k.toko||'', Telepon: normalizeWA(k.telp||''), UpdatedAt: k._up||'' })) },
    { table: 'Produk', rows: DB.produk.filter(p => !p._seed).map(p => ({ ID: String(p.id), Nama: p.nama, Tanggal: p.tgl, Modal: p.modal, Margin: p.margin, HargaToko: p.hargaToko, TargetToko: p.targetToko, Stok: p.stok, StopRule: p.stop, Status: p.status, TokoOrder: p.tokoOrder, OrderUlang: p.orderUlang, Keputusan: p.keputusan, Alasan: p.alasan, Area: p.area||'', HET: p.het||0, Kas: p.kas||0, Prospek: p.prospek||0, Retur: p.retur||0, Evaluasi: p.evaluasi||0, TOP_Supplier_Hari: p.topSupplier||0, TOP_Toko_Hari: p.topToko||0, Biaya_Operasional_Uji: p.biayaUji||0, Kebutuhan_Kas_Total: p.kebutuhanKas||0, BEP_Unit_Uji: p.bepUnit||0, Selisih_TOP: p.selisihTOP||0, UpdatedAt: p._up||'' })) },
    { table: 'SalesKit', rows: salesKit.map((s,i) => ({ ID_Produk: String(s.id_p||'SK-'+(i+1)), Kartu_Produk: s.kartu||'', Keunggulan_Pesaing: s.keunggulan||'', Jawaban_Keberatan: s.jawaban||'', Poin_Briefing_Sales: s.briefing||'', UpdatedAt: s._up||'' })) },
    { table: 'Checklist_SOP', rows: checklistSOPRows() },
    { table: 'Monitor_Kompetitor', rows: monitor.map((m,i) => ({ ID_Monitor: m.id || ('MK-' + Date.now().toString(36).toUpperCase() + '-' + (i+1)), Tanggal: m.tgl||'', Area: m.area||'', Produk_ILG: m.produk||'', Merek_Kompetitor: m.merek||'', 'Harga_&_Promo_Pesaing': m.harga_promo||'', UpdatedAt: m._up||'' })) },
    { table: 'Prospek', rows: leads.map(l => ({ ID: l.id, Waktu: l.waktu, NamaToko: l.nama, PIC: l.pic, Area: l.area, WhatsApp: normalizeWA(l.wa), Produk: l.produk, Catatan: l.catatan||'', Status: l.status||'new', UpdatedAt: l._up||'' })) },
    { table: 'Config', rows: sopProgressRows() }
  ];

  // B5: buang baris yang tidak berubah (delta), lalu gabungkan antrean offline.
  const pending = getPendingSync();
  const snapshot = muatSnapshotPush();
  const antre = payloads.map(p => ({ table: p.table, rows: barisBerubah(p.table, p.rows), _full: p.rows }));
  pending.forEach(q => {
    const idx = antre.findIndex(x => x.table === q.table);
    if(idx >= 0) antre[idx] = { ...antre[idx], rows: gabungBaris(antre[idx].rows, q.rows) };
    else antre.push({ table: q.table, rows: q.rows, _full: null });
  });

  const adaKirim = antre.some(p => p.rows.length);
  if(!adaKirim){
    setSyncStatus(`Tersinkron ke Sheet (tidak ada perubahan baru) · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
    toast('Tidak ada perubahan — semua data sudah ada di Google Sheet');
    return;
  }

  let sent = 0, failed = 0;
  const gagal = [];
  for(const p of antre){
    if(!p.rows.length) continue;
    try {
      const { ok } = await postSheet({ table: p.table, rows: p.rows, driveFolder: 'BD_Workspace_Foto_Kunjungan' });
      if(ok){
        sent += p.rows.length;
        if(p._full) simpanSnapshotTabel(snapshot, p.table, p._full);   // sukses -> tandai sudah terkirim
      } else { failed++; gagal.push({ table: p.table, rows: p.rows }); }
    } catch(e){ failed++; gagal.push({ table: p.table, rows: p.rows }); }
  }
  simpanSnapshotPush(snapshot);
  savePendingSync(gagal);
  if(failed){
    setSyncStatus(`Sebagian gagal (${sent} terkirim, ${failed} tab diantrekan)`, 'err');
    toast('Gagal — masuk antrean offline, otomatis dikirim ulang saat koneksi pulih');
  } else {
    setSyncStatus(`Tersinkron ke Sheet · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
    toast(`${sent.toLocaleString('id-ID')} baris berubah dikirim ke Google Sheet`);
  }
}

/* D2: SATU tempat boilerplate POST text/plain ke Apps Script (anti preflight
   CORS). Dipakai sync penuh, pushSingleRow, kirimHapus, unggah foto, dan
   Lead Form — tidak ada lagi fetch POST yang diduplikasi antar berkas. */
export async function postSheet(payload){
  const cfg = getConfig();
  if(!cfg.webAppUrl){
    // Mode proxy: browser hanya bicara ke /api/sheet di origin yang sama.
    const res = await fetch('/api/sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let j;
    try{ j = await res.json(); }catch(e){ j = { ok: false, error: 'Respons server tidak valid' }; }
    return { ok: res.ok && j && j.ok !== false, j };
  }
  const res = await fetch(cfg.webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: cfg.token, sheetId: SHEET_ID, ...payload })
  });
  const j = await res.json();
  return { ok: res.ok && j && j.ok !== false, j };
}

/* Incremental Sync: kirim hanya 1 baris baru (< 1,5 detik) */
export async function pushSingleRow(tableName, rowObj){
  const cfg = getConfig();
  if(!IS_PROXY && !cfg.webAppUrl) return;
  try {
    setSyncStatus(`Menyinkronkan 1 baris ke ${tableName}…`, 'wait');
    const { ok } = await postSheet({ table: tableName, mode: 'upsert', rows: [rowObj] });
    if(ok){
      const snap = muatSnapshotPush();
      simpanSnapshotTabel(snap, tableName, [rowObj], true);
      simpanSnapshotPush(snap);
      setSyncStatus(`Tersinkron (${tableName}) · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
    } else {
      antrePayload(tableName, [rowObj]);
      setSyncStatus('Tersimpan lokal (cek izin Apps Script)', 'wait');
    }
  } catch(e){
    antrePayload(tableName, [rowObj]);
    setSyncStatus('Tersimpan lokal (mode offline)', 'wait');
  }
}

/* B4: hapus baris juga dikirim ke Sheet (selama ini hapus hanya lokal,
   sehingga baris muncul lagi saat sync berikutnya — README #2). */
export async function kirimHapus(table, ids){
  const cfg = getConfig();
  if((!IS_PROXY && !cfg.webAppUrl) || !ids || !ids.length) return;
  try{
    const { ok, j } = await postSheet({ table, mode: 'delete', ids: ids.map(String) });
    if(ok){
      setSyncStatus(`Baris dihapus dari Sheet (${table}) · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
    } else {
      setSyncStatus(`Hapus lokal saja — Sheet gagal: ${(j && j.error) ? j.error : 'respons tidak dikenal'} (perbarui Code.gs → Deploy New version)`, 'wait');
    }
  }catch(e){
    setSyncStatus('Hapus lokal (offline) — baris di Sheet menyusul saat online', 'wait');
  }
}

/* ============================================================================
   3. FOTO WEBP KE GOOGLE DRIVE & THUMBNAIL WEBP DI DASHBOARD
   ============================================================================ */
export function prosesFotoKunjungan(input){
  const file = input.files && input.files[0];
  if(!file){ fotoKunjunganBase64 = ''; fotoKunjunganPromise = Promise.resolve(); return fotoKunjunganPromise; }
  fotoKunjunganPromise = new Promise(resolve => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function(){
      try{
        let maxW = 480, q = 0.72, data = '';
        for(let i = 0; i < 4; i++){
          const c = document.createElement('canvas');
          const scale = Math.min(1, maxW / Math.max(img.width, img.height));
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          data = c.toDataURL('image/webp', q);
          if(!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', q);
          if(data.length <= 28000) break;
          maxW = Math.round(maxW * 0.75);
          q = Math.max(0.45, q - 0.08);
        }
        fotoKunjunganBase64 = (data && data.length <= 28000) ? data : '';
      }catch(e){ fotoKunjunganBase64 = ''; }
      URL.revokeObjectURL(objectUrl);
      resolve(fotoKunjunganBase64);
    };
    img.onerror = function(){ URL.revokeObjectURL(objectUrl); fotoKunjunganBase64 = ''; resolve(''); };
    img.src = objectUrl;
  });
  return fotoKunjunganPromise;
}

/* Sync KPI CakraHR: server BD menarik payload terbaru langsung dari
 * CakraHR (GET /api/kpi-payload) lalu menulisnya ke tab KPI_CakraHR di
 * Sheet (POST /api/kpi-refresh). Baris yang kembali menggantikan baris
 * periode yang sama di DB lokal. */
export async function syncKpiDariCakrahr(){
  setSyncStatus('Menarik KPI terbaru dari CakraHR…', 'wait');
  try{
    const res = await fetch('/api/kpi-refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const j = await res.json().catch(() => null);
    if(!res.ok || !j || !j.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
    const rows = Array.isArray(j.rows) ? j.rows : [];
    const lama = (DB.kpiCakrahr || []).filter(r => r.periode !== j.periode);
    DB.kpiCakrahr = lama.concat(rows);
    save();
    setSyncStatus(`KPI CakraHR ${j.periode} tersinkron: ${rows.length} karyawan ditulis ke Sheet.`);
    toast(`KPI CakraHR tersinkron — ${rows.length} karyawan periode ${j.periode}`);
    render();
  }catch(e){
    setSyncStatus('Sync KPI CakraHR gagal.', 'error');
    toast('Sync KPI gagal: ' + ((e && e.message) || e));
  }
}

/** Tunggu foto terakhir selesai dikompres, lalu ambil & kosongkan buffernya. */
export async function ambilFoto(){
  await fotoKunjunganPromise;
  const hasil = fotoKunjunganBase64;
  fotoKunjunganBase64 = '';
  fotoKunjunganPromise = Promise.resolve();
  return hasil;
}
