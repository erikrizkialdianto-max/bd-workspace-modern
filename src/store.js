/* ===========================================================================
   store.js (D1) — database lokal, state tabel, seed, integrasi lead,
   draft form (B3), skema wajib, pagination, dan data checklist SOP.
   =========================================================================== */
import { esc, toast, render, today, newId, normalizeDateStr, titleCase, parseNum, normalizeWA, cleanFotoUrl, hitungKas, hitungBEP, hitungSelisihTOP } from './utils.js';

export const DB_KEY = 'bdworkspace_sheet_v1';

/* Kolom wajib per tab. Bila tidak ada di Sheet, berarti Apps Script masih versi lama
   sehingga kolom baru terpotong diam-diam saat kirim. */
export const SKEMA_WAJIB = {
  Visits: ['Status_Kunjungan', 'Sisa_Stok_Rak'],
  Produk: ['Selisih_TOP', 'Kebutuhan_Kas_Total'],
  SalesKit: ['ID_Produk']
};
export const SKEMA_KURANG = {};

export const DB = { visits: [], toko: [], tukang: [], produk: [], kpiCakrahr: [] };
export const TABLE_STATE = {
  visits: { page: 1, q: '', limit: 50 },
  toko: { page: 1, q: '', limit: 50 },
  tukang: { page: 1, q: '', limit: 50 },
  monitor: { page: 1, q: '', limit: 50 }
};

export const areas = ['Surabaya', 'Malang', 'Kediri'];
export const sales = ['Andi', 'Budi', 'Siti', 'Rina', 'Dewi'];

/**
 * Baris lokal yang TIDAK ikut terkirim (belum di-Sheet) dipertahankan saat sync,
 * supaya data yang belum sempat dikirim tidak hilang. Data contoh (_seed) dibuang
 * karena versi terbaru sudah ada di Sheet.
 */
export function gabungDenganLokal(listLokal, dariSheet, ambilId){
  const peta = {};
  dariSheet.forEach((r, i) => { peta[String(ambilId(r, i) || '')] = true; });
  return (listLokal || []).filter(x => !x._seed && !peta[String(x.id)]);
}

export function mapRowsToTable(type, rows){
  if(!rows || !rows.length) return 0;
  let count = 0;
  if(type === 'Visits'){
    const valid = rows.filter(r => r.Toko || r.Sales || r.ID);
    if(valid.length){
      const lokalSisa = gabungDenganLokal(DB.visits, valid, r => r.ID);
      DB.visits = valid.map((r, i) => ({
        id: r.ID || ('VIS-SH-' + (i+1)),
        tgl: normalizeDateStr(r.Tanggal),
        sales: titleCase(r.Sales || 'Andi'),
        area: titleCase(r.Area || 'Surabaya'),
        toko: titleCase(r.Toko || 'Toko'),
        status: r.Status || 'Prospek',
        produk: r.Produk || '',
        respon: r.Respon || '',
        omzet: parseNum(r.Omzet),
        catatan: r.Catatan || '',
        foto: cleanFotoUrl(r.Foto),
        statusKunjungan: r.Status_Kunjungan || 'Kunjungan Awal',
        sisaStokRak: r.Sisa_Stok_Rak !== '' && r.Sisa_Stok_Rak !== null ? parseNum(r.Sisa_Stok_Rak) : '',
        dibayar: parseNum(r.Dibayar),          // C3: piutang = omzet - dibayar
        idTukang: r.ID_Tukang_Referensi || '',
        _up: r.UpdatedAt || ''
      }));
      DB.visits = lokalSisa.concat(DB.visits);
      count = valid.length;
    }
  } else if(type === 'Toko'){
    const valid = rows.filter(r => r.Nama || r.ID);
    if(valid.length){
      const lokalSisa = gabungDenganLokal(DB.toko, valid, r => r.ID);
      DB.toko = valid.map((r, i) => ({
        id: r.ID || ('TOK-SH-' + (i+1)),
        tgl: normalizeDateStr(r.Tanggal),
        nama: titleCase(r.Nama || ''),
        area: titleCase(r.Area || 'Surabaya'),
        sales: titleCase(r.PIC || r.Sales || 'Andi'),
        tipe: r.Jenis || 'Baru',
        skala: r.Skala || 'Retail Kecil',
        wa: normalizeWA(r.KontakWA || ''),
        _up: r.UpdatedAt || ''
      }));
      DB.toko = lokalSisa.concat(DB.toko);
      count = valid.length;
    }
  } else if(type === 'Tukang'){
    const valid = rows.filter(r => r.Nama || r.ID);
    if(valid.length){
      const lokalSisa = gabungDenganLokal(DB.tukang, valid, r => r.ID);
      DB.tukang = valid.map((r, i) => ({
        id: r.ID || ('TUK-SH-' + (i+1)),
        nama: titleCase(r.Nama || ''),
        area: titleCase(r.Area || 'Surabaya'),
        keahlian: r.Keahlian || 'Cat',
        toko: titleCase(r.TokoLangganan || ''),
        telp: normalizeWA(r.Telepon || ''),
        _up: r.UpdatedAt || ''
      }));
      DB.tukang = lokalSisa.concat(DB.tukang);
      count = valid.length;
    }
  } else if(type === 'Produk'){
    const valid = rows.filter(r => r.Nama || r.ID);
    if(valid.length){
      const lokalSisa = gabungDenganLokal(DB.produk, valid, r => r.ID);
      DB.produk = valid.map((r, i) => {
        const modal = parseNum(r.Modal);
        const hargaToko = parseNum(r.HargaToko);
        const stok = parseNum(r.Stok);
        const biayaUji = parseNum(r.Biaya_Operasional_Uji);
        const topSup = parseNum(r.TOP_Supplier_Hari);
        const topToko = parseNum(r.TOP_Toko_Hari);
        return {
          id: r.ID || ('PRD-SH-' + (i+1)),
          nama: r.Nama || '',
          tgl: normalizeDateStr(r.Tanggal),
          modal,
          margin: parseNum(r.Margin) || (hargaToko > 0 ? Number((((hargaToko - modal)/hargaToko)*100).toFixed(1)) : 0),
          hargaToko,
          targetToko: parseNum(r.TargetToko),
          stok,
          stop: r.StopRule || '',
          status: r.Status || 'Formulir',
          tokoOrder: parseNum(r.TokoOrder),
          orderUlang: parseNum(r.OrderUlang),
          keputusan: r.Keputusan || '',
          alasan: r.Alasan || '',
          area: r.Area || 'Surabaya',
          het: parseNum(r.HET),
          kas: parseNum(r.Kas) || hitungKas(modal, stok, biayaUji),
          prospek: parseNum(r.Prospek),
          retur: parseNum(r.Retur),
          evaluasi: parseNum(r.Evaluasi),
          topSupplier: topSup,
          topToko: topToko,
          biayaUji,
          kebutuhanKas: parseNum(r.Kebutuhan_Kas_Total) || hitungKas(modal, stok, biayaUji),
          bepUnit: parseNum(r.BEP_Unit_Uji) || hitungBEP(hargaToko, modal, biayaUji),
          selisihTOP: r.Selisih_TOP !== '' && r.Selisih_TOP !== null ? parseNum(r.Selisih_TOP) : hitungSelisihTOP(topToko, topSup),
          _up: r.UpdatedAt || ''
        };
      });
      DB.produk = lokalSisa.concat(DB.produk);
      count = valid.length;
    }
  } else if(type === 'KPI_CakraHR'){
    const valid = rows.filter(r => r.NIK || r.ID);
    if(valid.length){
      DB.kpiCakrahr = valid.map((r, i) => ({
        id: r.ID || ('KPI-SH-' + (i+1)),
        periode: String(r.Periode || ''),
        nik: String(r.NIK || ''),
        nama: r.Nama || '',
        hariKerjaHadir: parseNum(r.Hari_Kerja_Hadir),
        hariDinasLuar: parseNum(r.Hari_Dinas_Luar),
        totalMenitTerlambat: parseNum(r.Total_Menit_Terlambat),
        rataRataKpi: parseNum(r.Rata_Rata_KPI_Harian),
        skorFinal: parseNum(r.Skor_KPI_Final),
        statusApproval: r.Status_Approval || 'verified',
        sumber: r.Sumber || '',
        _up: r.UpdatedAt || ''
      }));
      count = valid.length;
    }
  } else if(type === 'SalesKit'){
    const valid = rows.filter(r => r.Kartu_Produk || r.ID_Produk);
    if(valid.length){
      const baru = valid.map(r => ({
        id_p: r.ID_Produk || '',
        kartu: r.Kartu_Produk || '',
        keunggulan: r.Keunggulan_Pesaing || '',
        jawaban: r.Jawaban_Keberatan || '',
        briefing: r.Poin_Briefing_Sales || '',
        _up: r.UpdatedAt || ''
      }));
      let lama = [];
      try{ lama = JSON.parse(localStorage.getItem('saleskit_v1') || '[]'); }catch(e){}
      const peta = {};
      valid.forEach(r => { peta[String(r.ID_Produk || '')] = true; });
      const sisa = (Array.isArray(lama) ? lama : []).filter(s => !s._seed && !peta[String(s.id_p || '')]);
      localStorage.setItem('saleskit_v1', JSON.stringify(sisa.concat(baru)));
      count = valid.length;
    }
  } else if(type === 'Checklist_SOP'){
    const valid = rows.filter(r => r.Gerbang || r.ID_Gerbang);
    if(valid.length){
      localStorage.setItem('checklist_sop_v1', JSON.stringify(valid.map(r => ({
        id: r.ID_Gerbang || '',
        gerbang: r.Gerbang || '',
        kriteria: r.Kriteria_Wajib_Lulus || '',
        output: r.Output_Dokumen || '',
        pic: r.PIC || '',
        _up: r.UpdatedAt || ''
      }))));
      count = valid.length;
    }
  } else if(type === 'Monitor_Kompetitor'){
    const valid = rows.filter(r => r.Merek_Kompetitor || r.Produk_ILG);
    if(valid.length){
      localStorage.setItem('monitor_kompetitor_v1', JSON.stringify(valid.map(r => ({
        id: r.ID_Monitor || '',
        tgl: normalizeDateStr(r.Tanggal),
        area: r.Area || '',
        produk: r.Produk_ILG || '',
        merek: r.Merek_Kompetitor || '',
        harga_promo: r['Harga_&_Promo_Pesaing'] || r.Harga_Promo || '',
        _up: r.UpdatedAt || ''
      }))));
      count = valid.length;
    }
  } else if(type === 'Prospek'){
    const valid = rows.filter(r => r.NamaToko || r.ID);
    if(valid.length){
      const existing = JSON.parse(localStorage.getItem('ilg_leads_v1') || '[]');
      const map = {};
      existing.forEach(l => { map[String(l.id)] = l; });
      valid.forEach((r, i) => {
        const id = r.ID || ('LEAD-SH-' + (i+1));
        map[String(id)] = {
          id, waktu: r.Waktu || today(), nama: titleCase(r.NamaToko || ''),
          pic: titleCase(r.PIC || ''), area: r.Area || 'Surabaya',
          wa: normalizeWA(r.WhatsApp || ''), produk: r.Produk || '',
          catatan: r.Catatan || '', status: r.Status || 'new',
          // B6: bawa UpdatedAt dari Sheet agar deteksi konflik Prospek ikut jalan
          _up: r.UpdatedAt || ''
        };
      });
      localStorage.setItem('ilg_leads_v1', JSON.stringify(Object.values(map)));
      count = valid.length;
    }
  }
  return count;
}

export function paginateAndFilter(list, stateKey, searchFields){
  const st = TABLE_STATE[stateKey] || { page: 1, q: '', limit: 50 };
  const q = String(st.q || '').toLowerCase().trim();
  const filtered = q
    ? list.filter(item => searchFields.some(f => String(item[f] ?? '').toLowerCase().includes(q)))
    : list;
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / st.limit));
  if(st.page > totalPages) st.page = totalPages;
  if(st.page < 1) st.page = 1;
  const start = (st.page - 1) * st.limit;
  return {
    rows: filtered.slice(start, start + st.limit),
    total,
    page: st.page,
    totalPages,
    q: st.q
  };
}

export function setTableSearch(key, val){
  if(!TABLE_STATE[key]) return;
  TABLE_STATE[key].q = val;
  TABLE_STATE[key].page = 1;
  render();
  const inp = document.getElementById('search_' + key);
  if(inp){ inp.focus(); inp.setSelectionRange(val.length, val.length); }
}

export function setTablePage(key, delta){
  if(!TABLE_STATE[key]) return;
  TABLE_STATE[key].page += Number(delta) || 0;   // delta datang sebagai string dari dataset
  render();
}

export function renderPaginationBar(key, meta, placeholder){
  return `<div class="pager-bar">
    <input type="search" id="search_${key}" value="${esc(meta.q)}" placeholder="${esc(placeholder)}" data-act-input="setTableSearch" data-arg="${key}">
    <div class="pager-ctrl">
      <span>Menampilkan <b>${meta.rows.length}</b> dari <b>${meta.total.toLocaleString('id-ID')}</b> data (Hal. ${meta.page}/${meta.totalPages})</span>
      <button type="button" class="btn sm" data-act="setTablePage" data-arg="${key}" data-arg2="-1" ${meta.page <= 1 ? 'disabled style="opacity:.45"' : ''}>← Sebelumnya</button>
      <button type="button" class="btn sm" data-act="setTablePage" data-arg="${key}" data-arg2="1" ${meta.page >= meta.totalPages ? 'disabled style="opacity:.45"' : ''}>Berikutnya →</button>
    </div>
  </div>`;
}

export function namaTukang(id){
  const k = (DB.tukang||[]).find(x => String(x.id) === String(id));
  return k ? k.nama : '—';
}

export function save(){ localStorage.setItem(DB_KEY, JSON.stringify(DB)); }
export function loadLocal(){
  try{
    const s = JSON.parse(localStorage.getItem(DB_KEY));
    if(s){
      DB.visits = s.visits || [];
      DB.toko = s.toko || [];
      DB.tukang = s.tukang || [];
      DB.produk = s.produk || [];
      DB.kpiCakrahr = s.kpiCakrahr || [];
    }
  }catch(e){}
}

export function integrateLeads(){
  try{
    const leads = JSON.parse(localStorage.getItem('ilg_leads_v1') || '[]');
    let added = 0;
    const norm = v => String(v ?? '').trim().toLowerCase();
    leads.forEach(l => {
      const nama = String(l.nama || '').trim();
      if(!nama) return;
      // C5: cocokkan nama + area + WhatsApp, bukan nama saja (toko sama nama beda area tidak disatukan)
      const waL = normalizeWA(l.wa || '');
      const sudah = DB.toko.some(t => norm(t.nama) === norm(nama)
        && norm(t.area) === norm(l.area)
        && normalizeWA(t.wa || '') === waL);
      if(!sudah){
        DB.toko.push({
          id: newId('TOK'), tgl: today(), nama: titleCase(nama),
          area: l.area || 'Surabaya', sales: titleCase(l.pic) || '—',
          tipe: 'Prospek (Lead)', skala: l.produk || '—', wa: waL
        });
        added++;
      }
    });
    if(added) save();
  }catch(e){ console.warn('[integrateLeads] gagal:', e); }
}

let resetArmed = false;
export function confirmResetLocal(){
  if(!resetArmed){
    resetArmed = true;
    toast('Klik "Reset Lokal" sekali lagi dalam 4 detik untuk mengosongkan cache browser');
    setTimeout(() => { resetArmed = false; }, 4000);
    return;
  }
  resetArmed = false;
  DB.visits = []; DB.toko = []; DB.tukang = []; DB.produk = [];
  localStorage.removeItem(DB_KEY);
  ['saleskit_v1','checklist_sop_v1','monitor_kompetitor_v1','sop_progress_v1','sop_progress_up_v1'].forEach(k => localStorage.removeItem(k));
  render();
  toast('Cache lokal dikosongkan. Klik "Sync dari Google Sheet" untuk memuat ulang dari Sheet.');
}

export function seed(silent){
  DB.visits = [
    {id:'VIS-01',tgl:today(),sales:'Andi',area:'Surabaya',toko:'Toko Sejahtera',status:'Prospek',produk:'Cat Pelapis Anti Bocor 4kg',respon:'Minta pricelist',omzet:450000,catatan:'Owner tertarik paket uji coba',statusKunjungan:'Kunjungan Awal',sisaStokRak:'',idTukang:''},
    {id:'VIS-02',tgl:today(),sales:'Budi',area:'Surabaya',toko:'Bangunan Jaya',status:'Order Pertama',produk:'Cat Pelapis Anti Bocor 4kg',respon:'Setuju ambil 1 dus',omzet:1380000,catatan:'Closing order pertama 10 pail',statusKunjungan:'Kunjungan Awal',sisaStokRak:'',idTukang:'TUK-01'},
    {id:'VIS-03',tgl:today(),sales:'Siti',area:'Malang',toko:'UD Sejahtera Makmur',status:'Repeat Order',produk:'PVC Board 12mm',respon:'Laku keras di proyek',omzet:2250000,catatan:'Restock ke-2 bulan ini',statusKunjungan:'Cek Stok Rak & Repeat Order',sisaStokRak:4,idTukang:'TUK-02'},
    {id:'VIS-04',tgl:today(),sales:'Rina',area:'Kediri',toko:'CV Maju Bersama',status:'Order Pertama',produk:'Kawat Bendrat & Paku',respon:'Tempo 30 hari',omzet:1160000,catatan:'Order perdana 20 roll',statusKunjungan:'Cek Stok Rak & Repeat Order',sisaStokRak:14,idTukang:''}
  ];
  DB.toko = [
    {id:'TOK-01',tgl:today(),nama:'Toko Sejahtera',area:'Surabaya',sales:'Andi',tipe:'Baru',skala:'Retail Besar',wa:'6281234567890'},
    {id:'TOK-02',tgl:today(),nama:'Bangunan Jaya',area:'Surabaya',sales:'Budi',tipe:'Baru',skala:'Grosir / Agen',wa:'6281312345678'},
    {id:'TOK-03',tgl:today(),nama:'UD Sejahtera Makmur',area:'Malang',sales:'Siti',tipe:'Baru',skala:'Retail Kecil',wa:'6285623456789'},
    {id:'TOK-04',tgl:today(),nama:'CV Maju Bersama',area:'Kediri',sales:'Rina',tipe:'Baru',skala:'Retail Besar',wa:'6285734567890'}
  ];
  DB.tukang = [
    {id:'TUK-01',nama:'Pak Slamet',area:'Surabaya',keahlian:'Cat',toko:'Bangunan Jaya',telp:'6281234567890'},
    {id:'TUK-02',nama:'Pak Rudi',area:'Malang',keahlian:'Struktur',toko:'UD Sejahtera Makmur',telp:'6285722223333'}
  ];
  DB.produk = [
    {id:'PRD-01',nama:'Cat Pelapis Anti Bocor 4kg',tgl:today(),modal:115000,margin:16.7,hargaToko:138000,targetToko:30,stok:300,stop:'Stop-loss: repeat order < 25% atau retur > 5% s/d Hari ke-60 → HENTIKAN',status:'Uji lapangan',tokoOrder:24,orderUlang:14,keputusan:'Lanjut',alasan:'Hari ke-72: 24/30 toko order, 14 repeat (58,3%). LANJUT ekspansi Jatim.',area:'Surabaya & Malang',het:165000,kas:38000000,prospek:35,retur:2,evaluasi:72,topSupplier:14,topToko:45,biayaUji:3500000,kebutuhanKas:38000000,bepUnit:153,selisihTOP:31},
    {id:'PRD-02',nama:'PVC Board 12mm',tgl:today(),modal:180000,margin:20.0,hargaToko:225000,targetToko:20,stok:200,stop:'Stop-loss: repeat order < 25% s/d Hari ke-60 → HENTIKAN',status:'Business case',tokoOrder:6,orderUlang:2,keputusan:'',alasan:'',area:'Malang',het:280000,kas:39000000,prospek:10,retur:0,evaluasi:30,topSupplier:14,topToko:30,biayaUji:3000000,kebutuhanKas:39000000,bepUnit:67,selisihTOP:16}
  ];
  // Tandai sebagai data contoh: saat Sheet sudah berisi data, baris contoh tidak
  // ikut menumpuk di browser (baris pengguna tetap dipertahankan).
  [DB.visits, DB.toko, DB.tukang, DB.produk].forEach(a => a.forEach(x => { x._seed = true; }));
  save();
  if(!silent){ render(); toast('Contoh data berhasil dimuat'); }
}

export function produkUntukSalesKit(s){
  const p = DB.produk.find(x => String(x.id) === String(s.id_p));
  if(p) return p;
  const kartu = String(s.kartu || '').toLowerCase().trim();
  if(!kartu) return null;
  let cocok = null, panjang = 0;
  DB.produk.forEach(x => {
    const n = String(x.nama || '').toLowerCase().trim();
    if(n && kartu.startsWith(n) && n.length > panjang){ panjang = n.length; cocok = x; }
  });
  return cocok;
}

export const CHECKLIST_SOP_DEFAULT = [
  {id:'G1',gerbang:'Gerbang 1: Penilaian Awal',kriteria:'Sampel fisik tersedia; Sertifikasi/SNI lengkap; Margin kotor minimal 20%; Validasi minimal 2 area',output:'Form Kelayakan Produk',pic:'BDO & Sourcing'},
  {id:'G2',gerbang:'Gerbang 2: Kesiapan Uji',kriteria:'Stok uji coba tiba di gudang & lolos QC; Persetujuan Direktur; Sales Kit & briefing tim selesai',output:'Paket Uji 90 Hari & Sales Kit',pic:'BDO, Sales, Digital Mkt'},
  {id:'G3',gerbang:'Gerbang 3: Serah Terima (Hari ke-90)',kriteria:'Repeat order minimal 25%; Retur maksimal 5%; Winning Playbook & proyeksi restock diserahkan',output:'Berita Acara Handover & SOP Produk',pic:'BDO → Sales Spv'},
  {id:'G4',gerbang:'Gerbang 4: SOP Likuidasi (Stop-Loss)',kriteria:'Retur ke supplier; Program bundling cuci gudang; Diskon khusus pembelian tunai kontraktor/proyek',output:'Laporan Penutupan & Rencana Likuidasi',pic:'BDO, Sourcing, Finance'}
];
export function checklistSOPRows(){
  let lokal = [];
  try{ lokal = JSON.parse(localStorage.getItem('checklist_sop_v1') || '[]'); }catch(e){}
  const src = (Array.isArray(lokal) && lokal.length) ? lokal : CHECKLIST_SOP_DEFAULT;
  return src.map((c, i) => ({
    ID_Gerbang: String(c.id || ('G' + (i+1))),
    Gerbang: c.gerbang || '',
    Kriteria_Wajib_Lulus: c.kriteria || '',
    Output_Dokumen: c.output || '',
    PIC: c.pic || ''
  }));
}
export function kriteriaList(k){ return String(k || '').split(';').map(x => x.trim()).filter(Boolean); }
/* Sinkron progres SOP lintas perangkat lewat tab Config (baris
   Tipe=SOPProgress, Nilai=JSON peta gerbang). Timestamp per produk disimpan
   di sop_progress_up_v1 agar konflik diselesaikan last-write-wins sederhana. */
const SOP_UP_KEY = 'sop_progress_up_v1';
function muatSopUp(){
  try{ return JSON.parse(localStorage.getItem(SOP_UP_KEY) || '{}') || {}; }catch(e){ return {}; }
}
export function catatSopProgressUp(produkId){
  const up = muatSopUp();
  up[String(produkId)] = new Date().toISOString();
  try{ localStorage.setItem(SOP_UP_KEY, JSON.stringify(up)); }catch(e){}
}
export function sopProgressRows(){
  let all = {};
  try{ all = JSON.parse(localStorage.getItem('sop_progress_v1') || '{}') || {}; }catch(e){}
  const up = muatSopUp();
  return Object.keys(all).map(pid => ({
    ID: 'SOPPROG-' + pid,
    Tipe: 'SOPProgress',
    Nilai: JSON.stringify(all[pid] || {}),
    Keterangan: up[pid] || ''
  }));
}
export function terapkanSopProgressConfig(rows){
  let all = {}, up = muatSopUp();
  try{ all = JSON.parse(localStorage.getItem('sop_progress_v1') || '{}') || {}; }catch(e){}
  let berubah = 0;
  (rows || []).forEach(r => {
    if(String(r.Tipe || '').trim().toLowerCase() !== 'sopprogress') return;
    const pid = String(r.ID || '').replace(/^SOPPROG-/i, '');
    if(!pid) return;
    let map = null;
    try{ map = JSON.parse(String(r.Nilai || '')); }catch(e){}
    if(!map || typeof map !== 'object' || Array.isArray(map)) return;
    const remoteUp = String(r.Keterangan || '');
    if(remoteUp && remoteUp < String(up[pid] || '')) return; // lokal lebih baru; dibiarkan, akan di-push
    all[pid] = map;
    if(remoteUp) up[pid] = remoteUp;
    berubah++;
  });
  if(berubah){
    try{ localStorage.setItem('sop_progress_v1', JSON.stringify(all)); }catch(e){}
    try{ localStorage.setItem(SOP_UP_KEY, JSON.stringify(up)); }catch(e){}
  }
  return berubah;
}

export function sopProgress(id){
  let all = {};
  try{ all = JSON.parse(localStorage.getItem('sop_progress_v1') || '{}'); }catch(e){}
  const map = all[String(id)] || {};
  const rows = checklistSOPRows();
  let done = 0;
  rows.forEach(r => {
    const total = kriteriaList(r.Kriteria_Wajib_Lulus).length || 1;
    if((map[r.ID_Gerbang] || []).length >= total) done++;
  });
  return { done, total: rows.length, map };
}

/* ============================================================================
   B3: Isian form yang belum disimpan TIDAK hilang saat render / pindah halaman.
   Draft per halaman disimpan ke localStorage, dipulihkan setelah render,
   dan dibersihkan begitu data berhasil disimpan.
   ============================================================================ */
const FORM_DRAFT_KEY = 'bd_form_draft_v1';
let FORM_DRAFT = {};
let pageRendered = '';
let skipCaptureOnce = false;
try{ FORM_DRAFT = JSON.parse(localStorage.getItem(FORM_DRAFT_KEY) || '{}') || {}; }
catch(e){ FORM_DRAFT = {}; console.warn('[draft] cache draft korup, mulai kosong:', e); }
export function simpanDraftKeLS(){ try{ localStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(FORM_DRAFT)); }catch(e){ console.warn('[draft] gagal disimpan (penyimpanan penuh?):', e); } }
export function tangkapDraft(halaman){
  // setelah data tersimpan, draft halaman dibersihkan dan tidak boleh tertangkap lagi
  if(skipCaptureOnce){
    skipCaptureOnce = false;
    if(halaman) delete FORM_DRAFT[halaman];
    simpanDraftKeLS();
    return;
  }
  if(!halaman) return;
  const d = {};
  document.querySelectorAll('#view input[id], #view select[id], #view textarea[id]').forEach(el => {
    if(el.type === 'file') return;
    const v = (el.type === 'checkbox') ? (el.checked ? '1' : '') : el.value;
    if(v !== '' && v !== undefined && v !== null) d[el.id] = v;
  });
  FORM_DRAFT[halaman] = d;
  simpanDraftKeLS();
}
export function pulihkanDraft(halaman){
  const d = FORM_DRAFT[halaman];
  if(!d) return;
  document.querySelectorAll('#view input[id], #view select[id], #view textarea[id]').forEach(el => {
    if(el.type === 'file' || !(el.id in d)) return;
    if(el.type === 'checkbox'){ el.checked = d[el.id] === '1'; return; }
    el.value = d[el.id];
  });
}
export function bersihkanDraft(halaman){
  delete FORM_DRAFT[halaman || pageRendered];
  simpanDraftKeLS();
  skipCaptureOnce = true;   // jangan tertangkap lagi oleh render() berikutnya
}

/* Produk yang sedang dinilai di Checklist SOP (semula variabel global). */
let sopProdukId = null;
export function getSopProdukId(){ return sopProdukId; }
export function setSopProdukId(v){ sopProdukId = v; }
/** Kembalikan produk SOP aktif (default: produk pertama). */
export function sopProdukAktif(){
  if(!sopProdukId || !DB.produk.some(x => String(x.id) === String(sopProdukId))){
    sopProdukId = DB.produk.length ? DB.produk[0].id : null;
  }
  return sopProdukId;
}

/* Halaman yang sedang dirender (dipakai draft form B3). */
export function getPageRendered(){ return pageRendered; }
export function setPageRendered(p){ pageRendered = p; }
