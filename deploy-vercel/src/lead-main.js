/* ===========================================================================
   lead-main.js (D1/D2) — bootstrap halaman Lead Form.
   Util murni (esc / titleCase / normalizeWA) dan pembacaan tab Sheet (gviz)
   diimpor dari modul bersama sehingga tidak lagi diduplikasi dari
   index.html. Halaman ini TIDAK mengimpor main.js (yang punya efek samping
   saat load) — hanya utils.js + api.js.
   =========================================================================== */
import { esc, titleCase, normalizeWA } from './utils.js';
import { fetchSheetTabGviz, fetchTablesProxy, postSheet, IS_PROXY } from './api.js';

const KEY = 'ilg_leads_v1';

const PRODUK = [
  {nama:'Cat Tembok Eksterior',kategori:'Cat',harga:125000,icon:'🎨',desc:'Cat exterior tahan cuaca untuk tembok & fasad.'},
  {nama:'Cat Pelapis Anti Bocor',kategori:'Cat',harga:138000,icon:'💧',desc:'Elastomeric waterproof coating untuk atap & teras.'},
  {nama:'Kawat Bendrat',kategori:'Kawat',harga:58000,icon:'🪢',desc:'Kawat pengikat untuk rangka & bambu.'},
  {nama:'Paku Kayu Assorted',kategori:'Paku',harga:51000,icon:'📌',desc:'Berbagai ukuran untuk kebutuhan kayu.'},
  {nama:'PVC Board',kategori:'Panel',harga:225000,icon:'▦',desc:'Lembaran PVC untuk display & partisi.'},
  {nama:'Selang Air Trilliun',kategori:'Selang',harga:95000,icon:'🚿',desc:'Selang irigasi & kebutuhan air proyek.'}
];

let leads = [];
let leadPage = 1;
const LEAD_LIMIT = 50;
try{ leads = JSON.parse(localStorage.getItem(KEY) || '[]'); }catch(e){ leads = []; console.warn('[leads] cache lokal korup, mulai dari kosong:', e); }

function isValidWA(input){ return /^62\d{8,13}$/.test(normalizeWA(input)); }
function uidLead(){ return 'LEAD-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2,6).toUpperCase(); }

/* Badge status halaman ini memakai kelas .sync-status (bukan .sync-badge
   seperti aplikasi utama), jadi tetap didefinisikan sendiri di sini. */
function setSyncStatus(msg, state){
  const el = document.getElementById('syncStatus');
  if(!el) return;
  el.textContent = msg;
  el.className = 'sync-status' + (state ? ' ' + state : '');
}

function deduplicateLeads(notify){
  const seen = new Set();
  const clean = [];
  let removed = 0;
  leads.forEach(l => {
    if(!l.id) l.id = uidLead();
    const wa = normalizeWA(l.wa || '');
    if(wa) l.wa = wa;
    l.nama = titleCase(l.nama || '');
    l.pic = titleCase(l.pic || '');
    const sig = `${l.nama.toLowerCase()}|${wa}|${String(l.produk||'').toLowerCase()}`;
    if(seen.has(sig)){
      removed++;
      return;
    }
    seen.add(sig);
    clean.push(l);
  });
  leads = clean;
  localStorage.setItem(KEY, JSON.stringify(leads));
  renderLeads();
  if(notify){
    setSyncStatus(removed ? `Membersihkan ${removed} data duplikat` : 'Tidak ada data duplikat', 'ok');
  }
}

function hapusLead(id){
  leads = leads.filter(l => String(l.id) !== String(id));
  localStorage.setItem(KEY, JSON.stringify(leads));
  renderLeads();
  setSyncStatus('Prospek dihapus dari daftar lokal', 'wait');
}

function renderKatalog(){
  document.getElementById('katalog').innerHTML = PRODUK.map((p,i) => `
    <div class="card">
      <div class="thumb">${esc(p.icon)}</div>
      <div class="body">
        <div class="cat">${esc(p.kategori)}</div>
        <h3>${esc(p.nama)}</h3>
        <p>${esc(p.desc)}</p>
        <div class="harga">Rp ${p.harga.toLocaleString('id-ID')} <span class="badge">Ready</span></div>
        <p style="margin-top:14px"><button type="button" data-act="pilih" data-arg="${i}">Minta Penawaran</button></p>
      </div>
    </div>`).join('');
  document.getElementById('l_produk').innerHTML = PRODUK.map(p => `<option>${esc(p.nama)}</option>`).join('');
}

function pilih(i){
  document.getElementById('l_produk').value = PRODUK[i].nama;
  document.getElementById('form').scrollIntoView({ behavior: 'smooth' });
}
function leadPrev(){ leadPage--; renderLeads(); }
function leadNext(){ leadPage++; renderLeads(); }
/* Kotak pencarian: semula inline oninput="leadPage=1;renderLeads()". */
function leadSearchInput(){ leadPage = 1; renderLeads(); }

function waLink(l){
  const wa = normalizeWA(l.wa || '');
  const pesan = `Halo ${l.pic || 'Bapak/Ibu'}, saya dari tim ILG. Terima kasih atas minat Anda pada ${l.produk || 'produk kami'}. Boleh kami bantu penawaran & pengiriman ke ${l.area || 'area Anda'}?`;
  return `<a class="wa-link" href="https://wa.me/${wa}?text=${encodeURIComponent(pesan)}" target="_blank" rel="noopener">${esc(l.wa)} ↗</a>`;
}

function renderLeads(){
  const q = String((document.getElementById('leadSearch')||{}).value || '').toLowerCase().trim();
  const rev = leads.slice().reverse();
  const filtered = q
    ? rev.filter(l => [l.nama, l.pic, l.area, l.produk, l.wa].some(v => String(v||'').toLowerCase().includes(q)))
    : rev;
  const totalPages = Math.max(1, Math.ceil(filtered.length / LEAD_LIMIT));
  if(leadPage > totalPages) leadPage = totalPages;
  if(leadPage < 1) leadPage = 1;
  const slice = filtered.slice((leadPage - 1) * LEAD_LIMIT, leadPage * LEAD_LIMIT);

  const pager = document.getElementById('leadPager');
  if(pager){
    pager.innerHTML = `<span>Menampilkan <b>${slice.length}</b> dari <b>${filtered.length.toLocaleString('id-ID')}</b> (Hal. ${leadPage}/${totalPages})</span>
      <button type="button" data-act="leadPrev" ${leadPage<=1?'disabled style="opacity:.45;padding:5px 9px;border-radius:6px;border:1px solid var(--line);background:#fff"':'style="padding:5px 9px;border-radius:6px;border:1px solid var(--line);background:#fff;cursor:pointer"'}>← Prev</button>
      <button type="button" data-act="leadNext" ${leadPage>=totalPages?'disabled style="opacity:.45;padding:5px 9px;border-radius:6px;border:1px solid var(--line);background:#fff"':'style="padding:5px 9px;border-radius:6px;border:1px solid var(--line);background:#fff;cursor:pointer"'}>Next →</button>`;
  }

  document.getElementById('leadTable').innerHTML = slice.map(l => `
    <tr>
      <td>${esc(l.waktu)}</td>
      <td><b>${esc(l.nama)}</b></td>
      <td>${esc(l.pic||'-')}</td>
      <td>${esc(l.area)}</td>
      <td>${esc(l.produk)}</td>
      <td>${waLink(l)}</td>
      <td><button type="button" data-act="hapusLead" data-arg="${esc(l.id)}" style="background:#FBE9E9;color:#B23B3B;border:1px solid #EDC9C9;padding:5px 10px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600">Hapus</button></td>
    </tr>`
  ).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted)">Belum ada prospek. Isi form di atas untuk mencoba.</td></tr>';
}

function exportLeads(){
  const rows = [['Waktu','Toko','PIC','Area','WA','Produk','Catatan'], ...leads.map(l => [l.waktu, l.nama, l.pic, l.area, l.wa, l.produk, l.catatan])];
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'prospek-ilg.csv';
  a.click();
}

/* D2: parsing gviz tab Prospek memakai pembacaan Sheet yang sama dengan
   aplikasi utama (fetchSheetTabGviz) — tidak lagi mengulang parse manual. */
function bacaProspekRows(){
  // Mode proxy (produksi): baca lewat /api/tables agar token tidak di browser.
  if(IS_PROXY) return fetchTablesProxy('Prospek').then(t => (t && t.Prospek) || []);
  return fetchSheetTabGviz({ sheet: 'Prospek' }).then(res => (res && Array.isArray(res.rows)) ? res.rows : null);
}
function pullProspekFromSheet(){
  setSyncStatus('Menarik data prospek dari Google Sheets…', 'wait');
  bacaProspekRows()
    .then(rows => {
      if(!Array.isArray(rows)){
        setSyncStatus('Respons Sheet kosong / tab Prospek belum ada', 'err');
        return;
      }
      const valid = rows.filter(r => r.NamaToko || r.ID);
      if(valid.length){
        const map = {};
        leads.forEach(l => { map[String(l.id)] = l; });
        valid.forEach((r, i) => {
          const id = r.ID || ('LEAD-SH-' + (i+1));
          map[String(id)] = {
            id, waktu: r.Waktu || new Date().toLocaleString('id-ID'),
            nama: titleCase(r.NamaToko || ''), pic: titleCase(r.PIC || ''),
            area: r.Area || 'Surabaya', wa: normalizeWA(r.WhatsApp || ''),
            produk: r.Produk || '', catatan: r.Catatan || '', status: r.Status || 'new',
            _up: r.UpdatedAt || ''   // B6: jangan buang stempel waktu Sheet
          };
        });
        leads = Object.values(map);
        deduplicateLeads(false);
        setSyncStatus(`Tersinkron (${leads.length} prospek) · ${new Date().toLocaleTimeString('id-ID')}`, 'ok');
      } else {
        setSyncStatus('Sheet Prospek siap menerima data', 'ok');
      }
    })
    .catch(err => {
      // B1: kegagalan sync tampil sebagai error, bukan "siap mengirim" (yang menyesatkan)
      setSyncStatus('Gagal menarik data dari Sheet: ' + (err && err.message ? err.message : err), 'err');
    });
}

async function kirimProspek(lead){
  setSyncStatus('Mengirim prospek ke Google Sheet…', 'wait');
  try {
    const { ok } = await postSheet({
      table: 'Prospek', mode: 'upsert',
      rows: [{ ID: lead.id, Waktu: lead.waktu, NamaToko: lead.nama, PIC: lead.pic, Area: lead.area, WhatsApp: lead.wa, Produk: lead.produk, Catatan: lead.catatan||'', Status: 'new', UpdatedAt: lead._up || '' }]
    });
    if(ok){
      setSyncStatus('Tersinkron ke Google Sheet · ' + new Date().toLocaleTimeString('id-ID'), 'ok');
    } else {
      setSyncStatus('Tersimpan di browser (cek izin Apps Script)', 'wait');
    }
  } catch(e){
    setSyncStatus('Tersimpan di browser (mode offline)', 'wait');
  }
}

document.getElementById('leadForm').addEventListener('submit', function(e){
  e.preventDefault();
  const nama = titleCase(document.getElementById('l_nama').value.trim());
  const pic = titleCase(document.getElementById('l_pic').value.trim());
  const waRaw = document.getElementById('l_wa').value.trim();
  if(!nama || !pic){ setSyncStatus('Nama toko & PIC wajib diisi', 'err'); return; }
  if(!isValidWA(waRaw)){ setSyncStatus('Nomor WhatsApp tidak valid (contoh: 0812-xxxx-xxxx)', 'err'); return; }
  const wa = normalizeWA(waRaw);
  const produk = document.getElementById('l_produk').value;
  if(leads.some(l => normalizeWA(l.wa) === wa && String(l.nama).toLowerCase() === nama.toLowerCase() && String(l.produk).toLowerCase() === produk.toLowerCase())){
    setSyncStatus('Prospek duplikat terdeteksi — data dengan toko, WA, dan produk yang sama sudah ada', 'err');
    return;
  }
  const lead = {
    id: uidLead(), waktu: new Date().toLocaleString('id-ID'), nama, pic,
    area: document.getElementById('l_area').value, wa, produk,
    catatan: document.getElementById('l_catatan').value.trim(), status: 'new',
    _up: new Date().toISOString()   // B6: stempel waktu untuk deteksi konflik di Sheet
  };
  leads.push(lead);
  localStorage.setItem(KEY, JSON.stringify(leads));
  leadPage = 1;
  renderLeads();
  document.getElementById('successMsg').style.display = 'block';
  this.reset();
  setTimeout(() => { document.getElementById('successMsg').style.display = 'none'; }, 4000);
  kirimProspek(lead);
});

/* A5 + D3: semua handler inline di lead-form.html sudah berupa data-act /
   data-act-input, didispatch lewat delegasi event di bawah ini. */
const ACT = { hapusLead, pilih, exportLeads, pullProspekFromSheet, deduplicateLeads, leadPrev, leadNext };
const ACT_INPUT = { leadSearchInput };

document.addEventListener('click', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
  if(!el) return;
  const fn = ACT[el.dataset.act];
  if(typeof fn === 'function') fn.apply(null, [el.dataset.arg].filter(a => a !== undefined));
});
document.addEventListener('input', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-act-input]') : null;
  if(!el) return;
  const fn = ACT_INPUT[el.dataset.actInput];
  if(typeof fn === 'function') fn(el.dataset.arg, el.value, el);
});

deduplicateLeads(false);
renderKatalog();
renderLeads();
pullProspekFromSheet();
