import { esc } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, checklistSOPRows, kriteriaList, sopProgress, sopProdukAktif } from '../store.js';

export function gerbangPill(id){
  const s = sopProgress(id);
  const cls = (s.total && s.done === s.total) ? 'hijau' : (s.done > 0 ? 'kuning' : 'merah');
  return `<span class="pill ${cls}">SOP ${s.done}/${s.total}</span>`;
}

export function viewChecklist(){
  const rows = checklistSOPRows();
  const sopProdukId = sopProdukAktif();   // produk aktif disimpan di store.js
  const p = DB.produk.find(x => String(x.id) === String(sopProdukId)) || null;
  const prog = sopProgress(sopProdukId);
  const opsi = DB.produk.map(x => `<option value="${esc(x.id)}" ${String(x.id)===String(sopProdukId)?'selected':''}>${esc(x.nama)}</option>`).join('');
  const gateCards = rows.map(r => {
    const krit = kriteriaList(r.Kriteria_Wajib_Lulus);
    const cek = prog.map[r.ID_Gerbang] || [];
    const done = krit.length > 0 && cek.length >= krit.length;
    return `<div class="gate ${done?'done':''}">
      <h4><span>${esc(r.Gerbang)}</span><span class="pill ${done?'hijau':'kuning'}">${done?'LULUS':'BELUM'}</span></h4>
      <ul>${krit.map(x => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul>
      <label class="chk"><input type="checkbox" ${done?'checked':''} data-act-change="tandaiGerbang" data-arg="${esc(r.ID_Gerbang)}"> Semua kriteria gerbang ini terpenuhi</label>
      <p class="mini" style="margin:8px 0 0">Output: ${esc(r.Output_Dokumen||'—')} · PIC: ${esc(r.PIC||'—')}</p>
    </div>`;
  }).join('');
  const stokAwal = p ? Number(p.stok||0) : 0;
  const modalAwal = p ? Number(p.modal||0) : 0;
  const hargaAwal = p ? Number(p.hargaToko||0) : 0;
  return `
  <div class="panel"><h2>Checklist SOP — 4 Gerbang Keputusan Produk</h2>
    <div class="desc">Memastikan 100% calon produk melewati gerbang penilaian yang seragam.</div>
    <div class="form-grid" style="margin-bottom:16px">
      <div><label>Produk yang dinilai</label><select class="field" data-act-change="pilihSopProduk">${opsi || '<option value="">— belum ada produk —</option>'}</select></div>
      <div><label>Progres gerbang</label><div style="padding:10px 0"><div class="bar-track"><div class="bar-fill" style="width:${prog.total?prog.done/prog.total*100:0}%"></div></div><p class="mini" style="margin:6px 0 0">${prog.done} / ${prog.total} gerbang lulus</p></div></div>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(250px,1fr));margin-bottom:0">${gateCards}</div>
    <div class="form-actions">
      <button type="button" class="btn primary" data-act="toast" data-arg="Progres SOP tersimpan (${prog.done}/${prog.total} gerbang lulus)">Simpan Progres SOP</button>
      <button type="button" class="btn" data-act="simpanSOPKeSheet">Sinkronkan SOP ke Sheet</button>
    </div>
  </div>
  <div class="panel"><h2>Gerbang 4 — Kalkulator Likuidasi Stok (Stop-Loss)</h2>
    <div class="desc">Hitung opsi pencairan dana dari sisa stok gudang bila produk terkena keputusan HENTIKAN.</div>
    <div class="form-grid">
      <div><label>Sisa stok gudang (unit)</label><input class="field" id="lq_stok" type="number" min="0" value="${stokAwal}"></div>
      <div><label>Modal per unit (Rp)</label><input class="field" id="lq_modal" type="number" min="0" value="${modalAwal}"></div>
      <div><label>Harga toko normal (Rp)</label><input class="field" id="lq_harga" type="number" min="0" value="${hargaAwal}"></div>
    </div>
    <div class="form-actions"><button type="button" class="btn primary" data-act="hitungLikuidasi">Hitung Opsi Likuidasi</button></div>
    <div id="lq_hasil" style="margin-top:14px"><p class="mini">Asumsi recovery: Retur ke supplier 70%, Bundling cuci gudang 85%, Diskon tunai kontraktor 75% dari nilai modal stok.</p></div>
  </div>`;
}
