/* ===========================================================================
   main.js — bootstrap aplikasi BD Workspace (D1).
   Memuat i18n, merender halaman awal, memasang nav, sync, delegasi event
   data-act / data-act-change / data-act-input, dan seluruh window.* yang
   dibutuhkan oleh test & console.
   =========================================================================== */
import { esc, rp, today, newId, formatTanggal, normalizeWA, titleCase, hitungKas, hitungBEP, hitungSelisihTOP, angkaDari, toast, setSyncStatus, setRenderer, toDriveWebpThumb, parseVoiceText } from './utils.js';
import { tr, setLang, getLang, captureOriginals, applyStaticI18n, applyViewI18n } from './i18n.js';
import { DB, TABLE_STATE, save, loadLocal, seed, confirmResetLocal, integrateLeads, tangkapDraft, pulihkanDraft, bersihkanDraft, setPageRendered, getPageRendered, getSopProdukId, setSopProdukId, setTablePage, setTableSearch, checklistSOPRows, kriteriaList, areas, catatSopProgressUp } from './store.js';
import { getConfig, openConnModal, closeConnModal, saveConnConfig, syncFromGoogleSheet, pushToGoogleSheet, pushSingleRow, kirimHapus, retryTab, retrySyncSemua, prosesFotoKunjungan, ambilFoto, getPendingSync, postSheet, syncKpiDariCakrahr } from './api.js';
import { viewDashboard } from './views/dashboard.js';
import { viewKunjungan } from './views/kunjungan.js';
import { viewToko } from './views/toko.js';
import { viewTukang } from './views/tukang.js';
import { viewScoreboard } from './views/scoreboard.js';
import { viewKpiCakrahr } from './views/kpi.js';
import { viewProduk } from './views/produk.js';
import { viewSalesKit } from './views/saleskit.js';
import { viewChecklist } from './views/checklist.js';
import { viewMonitor } from './views/monitor.js';
import { viewPanduan } from './views/panduan.js';
import { cekSesi, keLogin, pasangAuthUI, AUTH_REQUIRED } from './auth-client.js';

let page = 'dashboard';
let voiceRec = null;

function lihatFotoModal(src){
  if(!src) return;
  let modal = document.getElementById('modalPreviewFoto');
  if(!modal){
    modal = document.createElement('div');
    modal.id = 'modalPreviewFoto';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:9999;padding:16px;';
    modal.innerHTML = '<img id="imgPreviewIsi" style="max-width:100%;max-height:80vh;border-radius:10px;border:2px solid #fff"><button type="button" data-act="tutupFotoModal" style="margin-top:14px;padding:10px 24px;background:#1F7A55;color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">Tutup Foto</button>';
    document.body.appendChild(modal);
  }
  document.getElementById('imgPreviewIsi').src = src;
  modal.style.display = 'flex';
}

/* ============================================================================
   7. AKSI FORM, VOICE-TO-CRM, AI PROMPT & EXPORT CSV
   ============================================================================ */
function hargaProduk(nama){
  const p = DB.produk.find(x => x.nama === nama);
  return p ? Number(p.hargaToko || 0) : 0;
}
function hitungNominal(){
  const nama = document.getElementById('f_produk')?.value || '';
  const qty = Math.max(1, Number(document.getElementById('f_qty')?.value || 1));
  const harga = hargaProduk(nama);
  const elH = document.getElementById('f_harga');
  const elN = document.getElementById('f_omzet');
  if(elH) elH.textContent = harga ? `Harga satuan: ${rp(harga)} × ${qty}` : 'Pilih produk untuk melihat harga';
  if(elN && harga) elN.value = harga * qty;
}
function hitungBusinessCase(){
  const el = document.getElementById('p_kalkulasi');
  if(!el) return;
  const modal = angkaDari('p_modal'), harga = angkaDari('p_harga'), stok = angkaDari('p_stok');
  const biaya = angkaDari('p_biaya_uji'), topSup = angkaDari('p_top_supplier'), topToko = angkaDari('p_top_toko');
  const mEl = document.getElementById('p_margin');
  if(mEl && !mEl.value && modal > 0 && harga > 0){
    mEl.value = (((harga - modal) / harga) * 100).toFixed(1);
  }
  const kas = hitungKas(modal, stok, biaya);
  const bep = hitungBEP(harga, modal, biaya);
  const selisih = hitungSelisihTOP(topToko, topSup);
  el.innerHTML = `<b>Kebutuhan Kas:</b> ${rp(kas)} &nbsp;·&nbsp; <b>BEP Unit Uji:</b> ${bep.toLocaleString('id-ID')} unit &nbsp;·&nbsp; <b>Selisih TOP:</b> ${selisih} hari`;
}

function toggleVoice(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ toast('Browser tidak mendukung voice recognition. Ketik/tempel teks di kotak bawah.'); return; }
  const btn = document.getElementById('btnVoice');
  if(voiceRec){ try{ voiceRec.stop(); }catch(e){} return; }
  const rec = new SR();
  rec.lang = 'id-ID'; rec.interimResults = false; rec.continuous = false;
  rec.onstart = () => { if(btn){ btn.classList.add('rec'); btn.textContent = '⏹ Stop Rekam'; } };
  rec.onresult = e => {
    const teks = e.results[0][0].transcript;
    const ta = document.getElementById('voice_teks');
    if(ta) ta.value = (ta.value + ' ' + teks).trim();
  };
  rec.onend = () => { voiceRec = null; if(btn){ btn.classList.remove('rec'); btn.textContent = '🎙️ Mulai Rekam Suara'; } parseVoice(); };
  voiceRec = rec;
  try{ rec.start(); }catch(e){ voiceRec = null; }
}

function parseVoice(){
  const ta = document.getElementById('voice_teks');
  const teks = ta ? ta.value.trim() : '';
  if(!teks){ toast('Belum ada teks catatan suara'); return; }
  /* Logika pemetaan ada di utils.parseVoiceText (murni, teruji unit test). */
  const hasil = parseVoiceText(teks, { produk: DB.produk, daftarArea: areas });

  const setVal = (id, val) => { const el = document.getElementById(id); if(el && val !== undefined && val !== '') el.value = val; };
  setVal('f_toko', hasil.toko);
  setVal('f_area', hasil.area);
  setVal('f_sisa_stok', hasil.sisa);
  setVal('f_status', hasil.status);
  setVal('f_status_kunjungan', hasil.statusKunjungan);
  setVal('f_catatan', hasil.catatan);
  if(hasil.produk){ setVal('f_produk', hasil.produk); hitungNominal(); }

  const box = document.getElementById('voice_hasil');
  if(box){
    const chips = [['Toko',hasil.toko],['Area',hasil.area],['Produk',hasil.produk],['Sisa stok',hasil.sisa],['Status',hasil.status]];
    box.innerHTML = chips.filter(c => c[1] !== undefined).map(c => `<span class="chip">${esc(c[0])}: <b>${esc(c[1])}</b></span>`).join('');
  }
  toast('Form kunjungan terisi otomatis dari voice note');
}

async function addVisit(){
  if(typeof hitungNominal === 'function') hitungNominal();
  const toko = document.getElementById('f_toko').value.trim();
  if(!toko){ toast('Nama toko wajib diisi'); return; }
  const rawFoto = await ambilFoto();   // tunggu kompresi foto, ambil & kosongkan buffer
  const rec = {
    id: newId('VIS'), _up: new Date().toISOString(), tgl: document.getElementById('f_tgl').value,
    sales: document.getElementById('f_sales').value, area: document.getElementById('f_area').value,
    toko, status: document.getElementById('f_status').value,
    produk: document.getElementById('f_produk').value, respon: document.getElementById('f_respon').value.trim(),
    statusKunjungan: document.getElementById('f_status_kunjungan')?.value || 'Kunjungan Awal',
    sisaStokRak: document.getElementById('f_sisa_stok')?.value !== '' ? Number(document.getElementById('f_sisa_stok').value) : '',
    dibayar: Number(document.getElementById('f_dibayar')?.value || 0),
    idTukang: document.getElementById('f_tukang')?.value || '',
    catatan: document.getElementById('f_catatan')?.value.trim() || '',
    omzet: Number(document.getElementById('f_omzet').value || 0), foto: rawFoto
  };
  DB.visits.push(rec);
  bersihkanDraft();
  try{ save(); toast('Laporan kunjungan tersimpan' + (rawFoto ? ' · mengunggah foto WebP ke Drive…' : '')); }
  catch(e){ rec.foto = ''; try{ save(); }catch(e2){} }
  TABLE_STATE.visits.page = 1;
  render();

  const rowPayload = {
    ID: String(rec.id), Tanggal: rec.tgl, Sales: rec.sales, Area: rec.area, Toko: rec.toko,
    Status: rec.status, Produk: rec.produk||'', Respon: rec.respon||'', Omzet: rec.omzet,
    Catatan: rec.catatan||'', Foto: rawFoto||'', Status_Kunjungan: rec.statusKunjungan,
    Sisa_Stok_Rak: rec.sisaStokRak, ID_Tukang_Referensi: rec.idTukang||'',
    Dibayar: rec.dibayar || 0, UpdatedAt: rec._up || ''
  };
  const cfg = getConfig();
  if(cfg.webAppUrl){
    try{
      setSyncStatus('Mengunggah foto WebP ke Google Drive…', 'wait');
      const { ok, j } = await postSheet({ table: 'Visits', mode: 'upsert', driveFolder: 'BD_Workspace_Foto_Kunjungan', rows: [rowPayload] });
      if(ok){
        if(j.driveUrls && j.driveUrls[rec.id]){
          rec.foto = j.driveUrls[rec.id];
          save();
          render();
        }
        setSyncStatus('Tersimpan di Google Drive (WebP) & Sheet · ' + new Date().toLocaleTimeString('id-ID'), 'ok');
      } else {
        setSyncStatus('Tersimpan lokal (cek URL Apps Script)', 'wait');
      }
    }catch(e){
      setSyncStatus('Tersimpan lokal (mode offline)', 'wait');
    }
  }
}

function addToko(){
  const nama = document.getElementById('t_nama').value.trim();
  if(!nama){ toast('Nama toko wajib diisi'); return; }
  const rec = {
    id: newId('TOK'), _up: new Date().toISOString(), tgl: today(), nama, area: document.getElementById('t_area').value,
    sales: document.getElementById('t_sales').value, tipe: document.getElementById('t_tipe').value,
    skala: document.getElementById('t_skala').value, wa: normalizeWA(document.getElementById('t_wa').value.trim())
  };
  DB.toko.push(rec);
  bersihkanDraft();
  save(); TABLE_STATE.toko.page = 1; render(); toast('Toko baru terdaftar');
  pushSingleRow('Toko', {
    ID: String(rec.id), Tanggal: rec.tgl, Nama: rec.nama, Area: rec.area,
    PIC: rec.sales, Jenis: rec.tipe, Skala: rec.skala, KontakWA: rec.wa
  });
}

function addTukang(){
  const nama = document.getElementById('k_nama').value.trim();
  if(!nama){ toast('Nama wajib diisi'); return; }
  const rec = {
    id: newId('TUK'), _up: new Date().toISOString(), nama, area: document.getElementById('k_area').value,
    keahlian: document.getElementById('k_keahlian').value,
    toko: document.getElementById('k_toko').value.trim(),
    telp: normalizeWA(document.getElementById('k_telp').value)
  };
  DB.tukang.push(rec);
  bersihkanDraft();
  save(); TABLE_STATE.tukang.page = 1; render(); toast('Data tukang tersimpan');
  pushSingleRow('Tukang', {
    ID: String(rec.id), Nama: rec.nama, Area: rec.area, Keahlian: rec.keahlian,
    TokoLangganan: rec.toko, Telepon: rec.telp
  });
}

function addProduk(){
  const nama = document.getElementById('p_nama').value.trim();
  if(!nama){ toast('Nama produk wajib diisi'); return; }
  const modal = Number(document.getElementById('p_modal').value || 0);
  const harga = Number(document.getElementById('p_harga').value || 0);
  if(modal <= 0 || harga <= 0){ toast('Modal dan harga ke toko wajib diisi'); return; }
  const margin = Number(document.getElementById('p_margin').value || 0);
  const marginFinal = margin > 0 ? margin : Number((((harga - modal) / harga) * 100).toFixed(1));
  const stok = Number(document.getElementById('p_stok').value || 0);
  const topSupplier = angkaDari('p_top_supplier'), topToko = angkaDari('p_top_toko'), biayaUji = angkaDari('p_biaya_uji');
  const kebutuhanKas = hitungKas(modal, stok, biayaUji);
  const bepUnit = hitungBEP(harga, modal, biayaUji);
  const selisihTOP = hitungSelisihTOP(topToko, topSupplier);
  const rec = {
    id: newId('PRD'), _up: new Date().toISOString(), nama, tgl: today(), modal, margin: marginFinal, hargaToko: harga,
    targetToko: Number(document.getElementById('p_target').value || 0), stok,
    het: angkaDari('p_het'), area: (document.getElementById('p_area')||{}).value || '',
    stop: document.getElementById('p_stop').value.trim(),
    status: document.getElementById('p_status').value,
    tokoOrder: 0, orderUlang: 0, keputusan: '', alasan: '',
    topSupplier, topToko, biayaUji, kebutuhanKas, bepUnit, selisihTOP, kas: kebutuhanKas
  };
  DB.produk.push(rec);
  bersihkanDraft();
  save(); render(); toast('Calon produk terdaftar · margin ' + marginFinal + '%');
  pushSingleRow('Produk', {
    ID: String(rec.id), Nama: rec.nama, Tanggal: rec.tgl, Modal: rec.modal, Margin: rec.margin,
    HargaToko: rec.hargaToko, TargetToko: rec.targetToko, Stok: rec.stok, StopRule: rec.stop,
    Status: rec.status, TokoOrder: 0, OrderUlang: 0, Keputusan: '', Alasan: '',
    Area: rec.area, HET: rec.het, Kas: rec.kas, Prospek: 0, Retur: 0, Evaluasi: 0,
    TOP_Supplier_Hari: rec.topSupplier, TOP_Toko_Hari: rec.topToko, Biaya_Operasional_Uji: rec.biayaUji,
    Kebutuhan_Kas_Total: rec.kebutuhanKas, BEP_Unit_Uji: rec.bepUnit, Selisih_TOP: rec.selisihTOP
  });
}

function simpanTracking(){
  let n = 0;
  document.querySelectorAll('#trackingTable tr[data-pid]').forEach(trEl => {
    const p = DB.produk.find(x => String(x.id) === trEl.dataset.pid);
    if(!p) return;
    const hari = Math.max(0, Math.min(90, Number(trEl.querySelector('.tr-hari')?.value || 0)));
    const order = Math.max(0, Number(trEl.querySelector('.tr-order')?.value || 0));
    const repeat = Math.max(0, Number(trEl.querySelector('.tr-repeat')?.value || 0));
    if(hari !== Number(p.evaluasi||0) || order !== Number(p.tokoOrder||0) || repeat !== Number(p.orderUlang||0)){
      p.evaluasi = hari; p.tokoOrder = order; p.orderUlang = repeat; p._up = new Date().toISOString(); n++;
    }
  });
  if(!n){ toast('Tidak ada perubahan tracking'); return; }
  bersihkanDraft();
  save(); render(); toast(`Tracking mingguan diperbarui (${n} produk)`);
}

function catatKeputusan(){
  const id = String(document.getElementById('d_produk')?.value || '');
  const p = DB.produk.find(x => String(x.id) === id);
  if(!p){ toast('Pilih produk dulu'); return; }
  p.keputusan = document.getElementById('d_keputusan').value;
  p.alasan = document.getElementById('d_alasan').value.trim();
  p.status = 'Keputusan';
  p._up = new Date().toISOString();
  bersihkanDraft();
  save(); render(); toast('Keputusan hari ke-90 tercatat');
}

function isiSalesKitDariProduk(){
  const id = document.getElementById('s_kartu_id').value;
  const p = DB.produk.find(x => String(x.id) === String(id));
  if(!p) return;
  document.getElementById('s_kartu_nama').value = `${p.nama} — kemasan & spesifikasi utama`;
  document.getElementById('s_keunggulan').value = `Harga toko ${rp(p.hargaToko)}, margin ${p.margin||0}% vs kompetitor`;
  document.getElementById('s_jawaban').value = 'Tersedia paket uji coba 1 dus + garansi tukar barang jika tidak bergerak dalam 60 hari.';
  document.getElementById('s_briefing').value = `Fokus area ${p.area||'Surabaya/Malang/Kediri'}; target ${p.targetToko||0} toko.`;
}

function simpanSalesKit(){
  const idp = document.getElementById('s_kartu_id').value;
  if(!idp){ toast('Pilih produk dulu'); return; }
  const data = {
    id_p: idp,
    kartu: document.getElementById('s_kartu_nama').value.trim(),
    keunggulan: document.getElementById('s_keunggulan').value.trim(),
    jawaban: document.getElementById('s_jawaban').value.trim(),
    briefing: document.getElementById('s_briefing').value.trim()
  };
  let sek = [];
  try{ sek = JSON.parse(localStorage.getItem('saleskit_v1') || '[]'); }catch(e){}
  const idx = sek.findIndex(s => String(s.id_p) === String(idp));
  if(idx >= 0) sek[idx] = data; else sek.push(data);
  localStorage.setItem('saleskit_v1', JSON.stringify(sek));
  render(); toast('Sales Kit tersimpan');
  pushSingleRow('SalesKit', {
    ID_Produk: data.id_p, Kartu_Produk: data.kartu, Keunggulan_Pesaing: data.keunggulan,
    Jawaban_Keberatan: data.jawaban, Poin_Briefing_Sales: data.briefing
  });
}

function hapusSalesKit(idx){
  let sek = [];
  try{ sek = JSON.parse(localStorage.getItem('saleskit_v1') || '[]'); }catch(e){}
  const id = sek[idx] ? sek[idx].id_p : '';
  sek.splice(idx, 1);
  if(id) kirimHapus('SalesKit', [id]);
  localStorage.setItem('saleskit_v1', JSON.stringify(sek));
  render(); toast('Kartu Sales Kit dihapus');
}

/** Tambahkan kartu untuk setiap produk yang belum punya (idempoten, tanpa duplikat). */
function seedSalesKitSemua(){
  let sek = [];
  try{ sek = JSON.parse(localStorage.getItem('saleskit_v1') || '[]'); }catch(e){}
  const ada = {};
  sek.forEach(s => { if(s.id_p) ada[String(s.id_p)] = true; });
  let tambah = 0;
  (DB.produk || []).forEach(p => {
    if(ada[String(p.id)]) return;
    sek.push({
      id_p: p.id,
      kartu: `${p.nama} — kemasan & spesifikasi utama`,
      keunggulan: `Harga toko ${rp(p.hargaToko)}, margin ${p.margin||0}% vs kompetitor`,
      jawaban: 'Tersedia paket uji coba 1 dus + garansi tukar barang jika tidak bergerak dalam 60 hari.',
      briefing: `Fokus area ${p.area||'Surabaya/Malang/Kediri'}; target ${p.targetToko||0} toko.`
    });
    ada[String(p.id)] = true;
    tambah++;
  });
  if(!tambah){ toast('Semua produk sudah punya kartu Sales Kit'); return; }
  localStorage.setItem('saleskit_v1', JSON.stringify(sek));
  render();
  toast(`${tambah} kartu Sales Kit dibuat — klik "☁ Kirim ke Sheet" untuk menyimpan ke Sheet`);
}

function tandaiGerbang(gid, on){
  const sopProdukId = getSopProdukId();
  if(!sopProdukId) return;
  const rows = checklistSOPRows();
  const row = rows.find(r => String(r.ID_Gerbang) === String(gid));
  const n = kriteriaList(row ? row.Kriteria_Wajib_Lulus : '').length || 1;
  let all = {};
  try{ all = JSON.parse(localStorage.getItem('sop_progress_v1') || '{}'); }catch(e){}
  const map = all[String(sopProdukId)] || {};
  map[gid] = on ? Array.from({length: n}, (_, i) => i) : [];
  all[String(sopProdukId)] = map;
  localStorage.setItem('sop_progress_v1', JSON.stringify(all));
  catatSopProgressUp(sopProdukId);
  render();
  toast(on ? 'Gerbang ditandai LULUS' : 'Status gerbang dibatalkan');
}

function simpanSOPKeSheet(){
  const cfg = getConfig();
  if(!cfg.webAppUrl){
    toast('Isi URL Google Apps Script Web App di menu ⚙ Koneksi untuk menyinkronkan SOP ke Sheet');
    openConnModal();
    return;
  }
  pushToGoogleSheet();
}

function hitungLikuidasi(){
  const el = document.getElementById('lq_hasil');
  if(!el) return;
  const stok = Number((document.getElementById('lq_stok')||{}).value || 0);
  const modal = Number((document.getElementById('lq_modal')||{}).value || 0);
  if(stok <= 0){ el.innerHTML = '<p class="warnbox">Sisa stok harus lebih dari 0 unit.</p>'; return; }
  const nilai = stok * modal;
  const opsi = [
    {nama:'Retur ke supplier', pct:70, ket:'Sesuai klausul kontrak awal Sourcing'},
    {nama:'Bundling cuci gudang', pct:85, ket:'Digabung dengan produk laris'},
    {nama:'Diskon tunai kontraktor', pct:75, ket:'Pembelian tunai / proyek'}
  ];
  el.innerHTML = `<div class="scroll-x"><table><thead><tr><th>Opsi Likuidasi</th><th>Recovery</th><th>Kas Masuk</th><th>Selisih Rugi</th></tr></thead><tbody>
    ${opsi.map(o => {
      const masuk = nilai * o.pct / 100;
      return `<tr><td><b>${o.nama}</b><br><span class="mini">${o.ket}</span></td><td>${o.pct}%</td><td><b>${rp(masuk)}</b></td><td style="color:var(--red)">${rp(nilai - masuk)}</td></tr>`;
    }).join('')}
  </tbody></table></div>`;
}

function tambahMonitor(){
  const produk = document.getElementById('m_produk').value.trim();
  const merek = document.getElementById('m_merek').value.trim();
  if(!produk || !merek){ toast('Nama produk dan merek kompetitor wajib diisi'); return; }
  let sek = [];
  try{ sek = JSON.parse(localStorage.getItem('monitor_kompetitor_v1')||'[]'); }catch(e){}
  const id = 'MK-' + Date.now().toString(36).toUpperCase();
  const item = {
    id,
    tgl: document.getElementById('m_tgl').value || today(),
    area: document.getElementById('m_area').value,
    produk, merek,
    harga_promo: document.getElementById('m_harga').value.trim()
  };
  sek.push(item);
  localStorage.setItem('monitor_kompetitor_v1', JSON.stringify(sek));
  render(); toast('Data kompetitor tersimpan');
  pushSingleRow('Monitor_Kompetitor', {
    ID_Monitor: id,
    Tanggal: item.tgl, Area: item.area, Produk_ILG: item.produk,
    Merek_Kompetitor: item.merek, 'Harga_&_Promo_Pesaing': item.harga_promo
  });
}

function hapusMonitor(idx){
  let sek = [];
  try{ sek = JSON.parse(localStorage.getItem('monitor_kompetitor_v1')||'[]'); }catch(e){}
  const id = sek[idx] ? sek[idx].id : '';
  sek.splice(idx, 1);
  if(id) kirimHapus('Monitor_Kompetitor', [id]);
  localStorage.setItem('monitor_kompetitor_v1', JSON.stringify(sek));
  render(); toast('Catatan kompetitor dihapus');
}

function copyText(teks){
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(teks).then(() => toast('Prompt AI disalin — tempel ke ChatGPT / Gemini'));
  } else {
    const ta = document.createElement('textarea');
    ta.value = teks; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); toast('Prompt AI disalin'); }catch(e){}
    document.body.removeChild(ta);
  }
}
function salinPromptEvaluasi(id){
  const p = DB.produk.find(x => String(x.id) === String(id));
  if(!p) return;
  const kas = p.kebutuhanKas || p.kas || 0;
  const bep = p.bepUnit || hitungBEP(p.hargaToko, p.modal, p.biayaUji||0);
  const prompt = `Kamu adalah analis Business Development distribusi bahan bangunan. Evaluasi data produk berikut:\n- Nama Produk: ${p.nama} | Area: ${p.area||'-'} | Hari Evaluasi: ${p.evaluasi||0}\n- Toko Order: ${p.tokoOrder||0} dari target ${p.targetToko||0} | Order Ulang: ${p.orderUlang||0} | Retur: ${p.retur||0}\n- Kebutuhan Kas: ${rp(kas)} | BEP Unit: ${bep} | Aturan Stop-Loss: ${p.stop||'-'}\n\nTugas:\n1. Hitung persentase repeat order (OrderUlang/TokoOrder) dan rasio retur.\n2. Tentukan status "Lanjut", "Perbaiki", atau "Hentikan" sesuai aturan Stop-Loss.\n3. Tulis ringkasan maksimal 2 kalimat tegas untuk Direktur beserta rekomendasi aksi.`;
  copyText(prompt);
}
function salinPromptSalesKit(){
  const id = document.getElementById('ai_produk')?.value;
  const p = DB.produk.find(x => String(x.id) === String(id));
  if(!p){ toast('Pilih produk dulu'); return; }
  const prompt = `Buatkan materi penjualan ringkas untuk tim sales bahan bangunan di Jawa Timur:\n- Produk: ${p.nama} | Harga Toko: ${rp(p.hargaToko)} | HET: ${rp(p.het||0)} | Target Area: ${p.area||'Surabaya/Malang/Kediri'}\nHasilkan dalam format poin singkat:\n1. 3 Keunggulan utama dibanding merek pesaing di toko bangunan.\n2. 3 Jawaban taktis jika pemilik toko bilang "harga terlalu mahal" atau "merek belum dikenal".\n3. 1 Kalimat pembuka penawaran saat sales masuk ke toko bangunan.`;
  copyText(prompt);
}

function hapusVisit(id){ DB.visits = DB.visits.filter(x => String(x.id) !== String(id)); save(); render(); toast('Laporan kunjungan dihapus'); kirimHapus('Visits', [id]); }
function hapusToko(id){ DB.toko = DB.toko.filter(x => String(x.id) !== String(id)); save(); render(); toast('Data toko dihapus'); kirimHapus('Toko', [id]); }
function hapusTukang(id){ DB.tukang = DB.tukang.filter(x => String(x.id) !== String(id)); save(); render(); toast('Data tukang dihapus'); kirimHapus('Tukang', [id]); }
function hapusProduk(id){ DB.produk = DB.produk.filter(x => String(x.id) !== String(id)); save(); render(); toast('Produk dihapus'); kirimHapus('Produk', [id]); }

function exportCSV(){
  let rows, filename;
  if(page === 'toko'){
    rows = [['Tanggal','Nama Toko','Area','PIC','Jenis','Skala','Kontak WA'], ...DB.toko.map(t => [t.tgl, t.nama, t.area, t.sales, t.tipe, t.skala||'', t.wa||''])];
    filename = 'daftar-toko.csv';
  } else if(page === 'tukang'){
    rows = [['Nama','Area','Keahlian','Toko Langganan','Telepon'], ...DB.tukang.map(k => [k.nama, k.area, k.keahlian, k.toko||'', k.telp||''])];
    filename = 'database-tukang.csv';
  } else if(page === 'produk'){
    rows = [['ID','Nama','Modal','Margin','Harga Toko','Target Toko','Stok','Kebutuhan Kas','BEP Unit','Selisih TOP','Status','Keputusan'], ...DB.produk.map(p => [p.id, p.nama, p.modal, p.margin, p.hargaToko, p.targetToko, p.stok, p.kebutuhanKas||0, p.bepUnit||0, p.selisihTOP||0, p.status, p.keputusan||''])];
    filename = 'produk-uji-90-hari.csv';
  } else if(page === 'saleskit'){
    const sek = JSON.parse(localStorage.getItem('saleskit_v1') || '[]');
    rows = [['ID Produk','Kartu Produk','Keunggulan Pesaing','Jawaban Keberatan','Poin Briefing'], ...sek.map(s => [s.id_p, s.kartu, s.keunggulan, s.jawaban, s.briefing])];
    filename = 'sales-kit.csv';
  } else if(page === 'monitor'){
    const mon = JSON.parse(localStorage.getItem('monitor_kompetitor_v1') || '[]');
    rows = [['Tanggal','Area','Produk ILG','Merek Kompetitor','Harga & Promo'], ...mon.map(m => [m.tgl, m.area, m.produk, m.merek, m.harga_promo])];
    filename = 'monitor-kompetitor.csv';
  } else {
    rows = [['Tanggal','Sales','Area','Toko','Status','Produk','Respon','Omzet','Catatan','Status Kunjungan','Sisa Stok Rak','Foto WebP'], ...DB.visits.map(v => [v.tgl, v.sales, v.area, v.toko, v.status, v.produk||'', v.respon||'', v.omzet, v.catatan||'', v.statusKunjungan||'', v.sisaStokRak===''?'':v.sisaStokRak, v.foto||''])];
    filename = 'laporan-kunjungan.csv';
  }
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = filename;
  a.click();
  toast('CSV berhasil diunduh: ' + filename);
}

/* ============================================================================
   8. ROUTER & INISIALISASI
   ============================================================================ */
const views = {
  dashboard: viewDashboard,
  kunjungan: viewKunjungan,
  toko: viewToko,
  tukang: viewTukang,
  scoreboard: viewScoreboard,
  kpi: viewKpiCakrahr,
  produk: viewProduk,
  saleskit: viewSalesKit,
  checklist: viewChecklist,
  monitor: viewMonitor,
  panduan: viewPanduan
};

/* ============================================================================
   main.js — bagian akhir: composition root, delegasi event, window.*, init.
   Disisipkan oleh patch.js setelah ekstraksi (`const views` sudah ada di atas).
   ============================================================================ */

/* main.js adalah composition root: modul lain tidak mengimpor balik ke sini,
   melainkan memakai renderer yang dipasang lewat setRenderer() (lihat utils.js),
   sehingga lead-form.html bisa mengimpor api.js tanpa menjalankan seluruh app. */
setRenderer(render);

/** Navigasi menu — semula inline onclick, kini lewat delegasi data-act="nav". */
function nav(namaHalaman){
  page = namaHalaman;
  render();
}

/** Ganti produk yang dinilai di Checklist SOP (semula inline onchange). */
function pilihSopProduk(_arg, _checked, el){
  if(!el) return;
  setSopProdukId(el.value);
  render();
}

/** Input file foto kunjungan (semua inline onchange di input #f_foto). */
function pilihFoto(_arg, _checked, el){
  return prosesFotoKunjungan(el);
}

/** Tombol pratinjau foto (semula inline onclick di modal). */
function tutupFotoModal(){
  const m = document.getElementById('modalPreviewFoto');
  if(m) m.style.display = 'none';
}

/* ============================================================================
   RENDER HALAMAN — trHTML (replace string pada HTML mentah) diganti text-node
   walker applyViewI18n(). Atribut (placeholder dsb.) tidak disentuh, struktur
   HTML yang dihasilkan identik dengan versi monolitik.
   ============================================================================ */
function render(){
  tangkapDraft(getPageRendered());
  document.getElementById('title').textContent = tr(page);
  const sub = document.getElementById('subtitle');
  sub.textContent = page === 'dashboard' ? tr('dashSub') : 'BD Workspace — Inti Lancar Guna';
  applyViewI18n(sub);
  const view = document.getElementById('view');
  view.innerHTML = views[page]();
  applyViewI18n(view);
  setPageRendered(page);
  applyStaticI18n();
  pulihkanDraft(getPageRendered());
  document.querySelectorAll('#nav a').forEach(x => x.classList.remove('active'));
  const activeLink = document.querySelector(`#nav a[data-page="${page}"]`);
  if(activeLink) activeLink.classList.add('active');
}

/* ============================================================================
   A5 + D3: data dinamis TIDAK disuntikkan ke atribut onclick (rentan XSS &
   patah sintaks). Cukup tulis data-act="namaFungsi" data-arg="nilai" —
   didispatch lewat delegasi event global. Semua nama dipetakan ke fungsi di
   modul ini (deklarasi `function`, jadi terhoisting — tidak kena temporal dead
   zone), plus fungsi dari store.js / api.js / utils.js yang sudah terevaluasi
   sebelum badan modul ini dijalankan.
   ============================================================================ */
const ACT = {
  hapusVisit, hapusToko, hapusTukang, hapusProduk, hapusSalesKit, hapusMonitor,
  salinPromptEvaluasi, setTablePage, toast, nav, lihatFotoModal, tutupFotoModal,
  retryTab, retrySyncSemua, cobaLagiTab: retryTab,
  syncFromGoogleSheet, pushToGoogleSheet, openConnModal, closeConnModal, saveConnConfig, syncKpiDariCakrahr,
  exportCSV, seed, confirmResetLocal, toggleVoice, parseVoice, addVisit, addToko, addTukang,
  addProduk, simpanTracking, catatKeputusan, seedSalesKitSemua, salinPromptSalesKit,
  simpanSalesKit, simpanSOPKeSheet, hitungLikuidasi, tambahMonitor
};
const ACT_CHANGE = {
  tandaiGerbang, hitungNominal, prosesFotoKunjungan: pilihFoto,
  isiSalesKitDariProduk, pilihSopProduk
};
const ACT_INPUT = { setTableSearch, hitungNominal, hitungBusinessCase };

document.addEventListener('click', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if(!el) return;
  const fn = ACT[el.dataset.act];
  if(typeof fn !== 'function') return;
  const args = [el.dataset.arg, el.dataset.arg2].filter(a => a !== undefined);
  fn.apply(null, args);
});
document.addEventListener('change', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-act-change]') : null;
  if(!el) return;
  const fn = ACT_CHANGE[el.dataset.actChange];
  if(typeof fn === 'function') fn(el.dataset.arg, el.checked, el);
});
document.addEventListener('input', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-act-input]') : null;
  if(!el) return;
  const fn = ACT_INPUT[el.dataset.actInput];
  if(typeof fn === 'function') fn(el.dataset.arg, el.value, el);
});

document.getElementById('nav').addEventListener('click', e => {
  const a = e.target.closest('a[data-page]');
  if(!a) return;
  e.preventDefault();
  page = a.dataset.page;
  render();
});
document.getElementById('lang').addEventListener('change', e => {
  setLang(e.target.value);
  render();
});

/* Koneksi pulih → kirim ulang antrean offline tanpa menunggu klik manual. */
window.addEventListener('online', () => {
  if(getPendingSync().length){
    toast('Koneksi pulih — mengirim antrean offline…');
    pushToGoogleSheet();
  }
});

/* Foto gagal dimuat → ganti dengan tanda "-". Dulu memakai atribut onerror
   inline; sekarang listener capture agar CSP (script-src 'self') tetap ketat. */
document.addEventListener('error', e => {
  const img = e.target;
  if(!img || !img.classList || !img.classList.contains('thumb-foto')) return;
  const span = document.createElement('span');
  span.style.color = 'var(--muted)';
  span.textContent = '-';
  if(img.parentNode) img.parentNode.replaceChild(span, img);
}, true);

/* window.* = API publik untuk test Playwright & console. Semua handler inline
   di HTML sudah dikonversi ke data-act, jadi ini bukan mekanisme handler —
   hanya aksesibilitas fungsi dari luar modul. */
Object.assign(window, {
  DB, render, save, seed, confirmResetLocal, loadLocal, integrateLeads,
  addVisit, addToko, addTukang, addProduk, simpanTracking, catatKeputusan,
  isiSalesKitDariProduk, simpanSalesKit, hapusSalesKit, seedSalesKitSemua,
  tandaiGerbang, simpanSOPKeSheet, hitungLikuidasi, tambahMonitor, hapusMonitor,
  hapusVisit, hapusToko, hapusTukang, hapusProduk, copyText, salinPromptEvaluasi,
  salinPromptSalesKit, exportCSV, toggleVoice, parseVoice, hitungNominal,
  hitungBusinessCase, hargaProduk, lihatFotoModal, tutupFotoModal, nav,
  syncFromGoogleSheet, pushToGoogleSheet, pushSingleRow, kirimHapus, getPendingSync,
  openConnModal, closeConnModal, saveConnConfig, getConfig, retryTab, retrySyncSemua,
  setTablePage, setTableSearch, toast, getLang, setLang
});

captureOriginals();
loadLocal();
integrateLeads();
pasangAuthUI();
cekSesi().then(ok => {
  if (!ok && AUTH_REQUIRED) { keLogin(); return; }
  render();
  syncFromGoogleSheet();
});
