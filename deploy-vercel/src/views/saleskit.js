import { esc, rp } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, produkUntukSalesKit } from '../store.js';

export function viewSalesKit(){
  const produk = DB.produk || [];
  let salesKitData = [];
  try{ salesKitData = JSON.parse(localStorage.getItem('saleskit_v1') || '[]'); }catch(e){}
  if(!salesKitData.length && produk.length){
    salesKitData = produk.map(p => ({
      id_p: p.id,
      kartu: `${p.nama} — kemasan & spesifikasi utama`,
      keunggulan: `Harga toko ${rp(p.hargaToko)}, margin ${p.margin||0}% vs kompetitor`,
      jawaban: 'Tersedia paket uji coba 1 dus + garansi tukar barang jika tidak bergerak dalam 60 hari.',
      briefing: `Fokus area ${p.area||'Surabaya/Malang/Kediri'}; target ${p.targetToko||0} toko.`,
      _seed: true
    }));
    // Simpan hasil generate supaya ikut terkirim saat "Kirim ke Sheet"
    // (sebelumnya hanya tampilan sehingga tab SalesKit di Sheet tetap kosong).
    if(salesKitData.length){
      try{ localStorage.setItem('saleskit_v1', JSON.stringify(salesKitData)); }catch(e){}
    }
  }
  const linkedIds = {};
  const tbody = salesKitData.map((s, idx) => {
    const p = produkUntukSalesKit(s);
    if(p) linkedIds[String(p.id)] = true;
    return `<tr>
      <td>${p ? `<b>${esc(p.nama)}</b>` : '<span class="pill merah">Tidak tertaut</span>'}</td>
      <td class="mini">${esc(s.id_p||'-')}</td>
      <td>${esc(s.kartu||'-')}</td>
      <td>${esc(s.keunggulan||'-')}</td>
      <td>${esc(s.jawaban||'-')}</td>
      <td>${esc(s.briefing||'-')}</td>
      <td class="tbl-actions"><button type="button" class="btn sm del" data-act="hapusSalesKit" data-arg="${idx}">Hapus</button></td>
    </tr>`;
  }).join('');
  const linkedCount = Object.keys(linkedIds).length;
  const produkOpts = produk.map(p => `<option value="${esc(p.id)}">${esc(p.nama)}</option>`).join('');
  return `
  <div class="panel"><h2>Sales Kit — Kartu Produk &amp; Skrip Negosiasi</h2>
    <div class="desc">Materi briefing tim sales &amp; jawaban objection toko, terhubung ke tab Produk via ID_Produk.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <button type="button" class="btn" data-act="seedSalesKitSemua">＋ Isi otomatis produk yang belum punya kartu</button>
      <button type="button" class="btn" data-act="pushToGoogleSheet">☁ Kirim ke Sheet</button>
    </div>
    <div class="grid" style="margin-bottom:14px">
      <div class="kpi"><div class="label">Total Produk</div><div class="val">${produk.length}</div></div>
      <div class="kpi ${linkedCount < produk.length ? 'warn' : 'good'}"><div class="label">Produk Punya Kartu</div><div class="val">${linkedCount} / ${produk.length}</div></div>
      <div class="kpi good"><div class="label">Cakupan Sales Kit</div><div class="val">${produk.length ? Math.round(linkedCount/produk.length*100) : 0}%</div></div>
    </div>
    <div class="scroll-x"><table><thead><tr><th>Produk</th><th>ID Produk</th><th>Kartu Produk</th><th>Keunggulan vs Pesaing</th><th>Jawaban Keberatan</th><th>Poin Briefing Sales</th><th>Aksi</th></tr></thead><tbody>
    ${tbody || '<tr><td colspan="7" class="empty">Belum ada data Sales Kit.</td></tr>'}
    </tbody></table></div>
  </div>
  <div class="panel"><h2>🤖 AI Generator Sales Kit</h2>
    <div class="desc">Pilih produk → salin prompt siap pakai ke ChatGPT/Gemini untuk membuat 3 keunggulan, 3 jawaban keberatan, dan kalimat pembuka penawaran.</div>
    <div class="form-grid">
      <div><label>Produk</label><select class="field" id="ai_produk">${produkOpts || '<option value="">—</option>'}</select></div>
    </div>
    <div class="form-actions"><button type="button" class="btn primary" data-act="salinPromptSalesKit">Generate &amp; Salin Prompt AI</button></div>
  </div>
  <div class="panel"><h2>Tambah Kartu Sales Kit</h2>
    <div class="form-grid">
      <div><label>ID Produk</label><select class="field" id="s_kartu_id" data-act-change="isiSalesKitDariProduk"><option value="">— pilih produk —</option>${produkOpts}</select></div>
      <div><label>Kartu Produk</label><input id="s_kartu_nama" class="field" placeholder="Spesifikasi, ukuran, fungsi utama"></div>
      <div><label>Keunggulan vs Pesaing</label><input id="s_keunggulan" class="field" placeholder="Contoh: Harga toko lebih murah 12%"></div>
      <div><label>Jawaban Keberatan</label><input id="s_jawaban" class="field" placeholder="Contoh: Paket uji coba 1 dus + garansi tukar"></div>
      <div><label>Poin Briefing Sales</label><input id="s_briefing" class="field" placeholder="Contoh: Fokus toko bangunan area perumahan"></div>
    </div>
    <div class="form-actions"><button type="button" class="btn primary" data-act="simpanSalesKit">Simpan Sales Kit</button></div>
  </div>`;
}
