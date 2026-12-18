/* ===========================================================================
   utils.js (D1) — fungsi murni + helper ringan. Tanpa dependensi modul lain,
   sehingga bisa dipakai aplikasi utama maupun halaman Lead Form.
   =========================================================================== */

export function setSyncStatus(msg, state){
  const el = document.getElementById('syncStatus');
  if(!el) return;
  el.textContent = msg;
  el.className = 'sync-badge' + (state ? ' ' + state : '');
}
export function toast(m){
  const t = document.getElementById('toast');
  if(!t) return;
  t.textContent = m;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

/** Gabung dua daftar baris tanpa duplikat ID (ID_Produk/ID_Gerbang/ID_Monitor/ID). */
export function gabungBaris(a, b){
  const peta = {}, urut = [];
  [].concat(a || [], b || []).forEach(r => {
    const k = String(r.ID_Produk || r.ID_Gerbang || r.ID_Monitor || r.ID || '');
    if(!k){ urut.push(r); return; }
    if(peta[k]) Object.assign(peta[k], r);
    else { peta[k] = r; urut.push(r); }
  });
  return urut;
}

export function toDriveWebpThumb(url, size){
  const s = String(url || '').trim();
  if(!s) return '';
  if(s.startsWith('data:image')) return s;
  const m = s.match(/(?:\/d\/|[?&]id=)([a-zA-Z0-9_-]{20,})/);
  if(m && m[1]){
    return `https://lh3.googleusercontent.com/d/${m[1]}=w${size || 160}-rw`;
  }
  return s;
}

export const rp = n => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
// A5: esc() kini juga menangani tanda petik tunggal (README #6).
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export const today = () => new Date().toISOString().slice(0, 10);
let _idSeq = 0;
export const newId = prefix => `${prefix}-${Date.now().toString(36).toUpperCase()}-${String(++_idSeq).padStart(2,'0')}`;

export function parseNum(v){
  if(typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v ?? '').trim();
  if(!s) return 0;
  // Buang Rp, spasi, %, dan karakter non-angka lain
  s = s.replace(/[^0-9.,-]/g, '');
  if(!s || s === '-' || s === '.' || s === ',') return 0;
  if(s.includes(',')){
    // Format id-ID: titik = pemisah ribuan, koma = desimal → "24.500.000,50"
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    const dots = (s.match(/\./g) || []).length;
    if(dots > 1) s = s.replace(/\./g, '');                 // 24.500.000 → 24500000
    else if(dots === 1 && /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', ''); // 350.000 → 350000
    // selain itu titik tetap desimal (153.5)
  }
  const n = Number(s);
  return isFinite(n) ? n : 0;
}
export function normalizeDateStr(v){
  const s = String(v ?? '').trim();
  if(!s) return today();
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  const mId = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(mId) return `${mId[3]}-${mId[2].padStart(2,'0')}-${mId[1].padStart(2,'0')}`;
  return s;
}
export function formatTanggal(v){
  const s = String(v || '');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s || '—';
}
export function normalizeWA(input){
  let s = String(input || '').replace(/[\s\-().]/g, '');
  if(!s) return '';
  if(s.startsWith('+62')) s = '62' + s.slice(3);
  else if(s.startsWith('620')) s = '62' + s.slice(3);
  else if(s.startsWith('08')) s = '62' + s.slice(1);
  else if(!s.startsWith('62')) s = '62' + s;
  return s;
}
export function titleCase(s){
  return String(s || '').trim().split(/\s+/).map(w => w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : '').join(' ');
}
export function cleanFotoUrl(v){
  const s = String(v || '').trim();
  if(!s || s === '#REF!' || s === '[object Object]' || s.indexOf('valueType') >= 0) return '';
  const m = s.match(/^=IMAGE\("([^"]+)"\)$/i);
  return m ? m[1] : s;
}

export function hitungKas(modal, stok, biaya){ return Number(modal||0)*Number(stok||0) + Number(biaya||0); }
export function hitungBEP(harga, modal, biaya){
  const selisih = Number(harga||0) - Number(modal||0);
  return selisih > 0 ? Math.ceil(Number(biaya||0)/selisih) : 0;
}
export function hitungSelisihTOP(topToko, topSupplier){ return Number(topToko||0) - Number(topSupplier||0); }
export function angkaDari(id){ const el = document.getElementById(id); return el ? Number(el.value || 0) : 0; }

/* ============================================================================
   parseVoiceText — logika murni voice-note → isian form (README "Pengujian").
   Dipisah dari parseVoice() di main.js supaya bisa diuji tanpa DOM/browser.
   `daftarArea` diisi dari tab Config (C1), bukan hardcode.
   ============================================================================ */
export function parseVoiceText(teks, opts){
  const t = String(teks || '').trim();
  if(!t) return null;
  const { produk = [], daftarArea = [] } = opts || {};
  const low = ' ' + t.toLowerCase().replace(/[.,;!?]/g, ' ') + ' ';
  const hasil = { catatan: t };
  daftarArea.forEach(a => {
    const kunci = String(a || '').trim().toLowerCase();
    if(kunci && low.includes(' ' + kunci)) hasil.area = titleCase(kunci);
  });
  const mt = low.match(/\b((?:toko|ud|cv)\s+[a-z0-9&'\- ]{2,35}?)(?=\s+(?:di|area|produk|sisa|stok|minta|butuh|yang|$))/);
  if(mt) hasil.toko = titleCase(mt[1]);
  const ms = low.match(/(?:sisa(?:\s+stok)?(?:\s+rak)?|stok(?:\s+rak)?)\s*(?:tinggal|sisa|ada)?\s*(\d{1,5})/);
  if(ms) hasil.sisa = Number(ms[1]);
  (produk || []).forEach(p => { if(p && p.nama && low.includes(p.nama.toLowerCase())) hasil.produk = p.nama; });
  if(/repeat|order ulang|restock/.test(low)) hasil.status = 'Repeat Order';
  else if(/order pertama|closing|deal|ambil/.test(low)) hasil.status = 'Order Pertama';
  else hasil.status = 'Prospek';
  if(hasil.sisa !== undefined) hasil.statusKunjungan = 'Cek Stok Rak & Repeat Order';
  return hasil;
}

/* Renderer dipasang oleh main.js (composition root). Dengan begini store.js /
   api.js tidak perlu mengimpor main.js — yang punya efek samping saat load —
   sehingga halaman Lead Form bisa mengimpor api.js tanpa ikut menjalankan
   seluruh aplikasi. Bila renderer belum terpasang, render() menjadi no-op. */
let _renderer = null;
export function setRenderer(fn){ _renderer = fn; }
export function render(){ return typeof _renderer === "function" ? _renderer() : undefined; }
