import { esc, rp, today, hitungBEP, hitungSelisihTOP } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, areas } from '../store.js';
import { gerbangPill } from './checklist.js';

export function viewProduk(){
  const statuses = ['Formulir','Penilaian','Business case','Uji lapangan','Keputusan'];
  const badge = s => `<span class="pill ${s==='Keputusan'||s==='Lanjut'?'hijau':s==='Uji lapangan'||s==='Perbaiki'?'kuning':s==='Penilaian'||s==='Hentikan'?'merah':''}">${esc(s)}</span>`;
  return `
  <div class="panel"><h2>Alur Produk — 5 Tahap Wajib</h2>
    <div class="desc">Setiap calon produk melewati tahapan yang sama. Tidak ada yang dilewati (100%).</div>
    <div class="grid" style="margin-bottom:0">
      <div class="kpi"><div class="label">1 · Formulir</div><div class="val" style="font-size:15px">Daftar calon</div><div class="sub">Nama, area, PIC</div></div>
      <div class="kpi"><div class="label">2 · Penilaian</div><div class="val" style="font-size:15px">Gerbang SOP</div><div class="sub">Lulus / perbaiki</div></div>
      <div class="kpi warn"><div class="label">3 · Business Case</div><div class="val" style="font-size:15px">Modal → margin</div><div class="sub">+ aturan berhenti</div></div>
      <div class="kpi"><div class="label">4 · Uji Lapangan</div><div class="val" style="font-size:15px">90 hari</div><div class="sub">Tracking mingguan</div></div>
      <div class="kpi good"><div class="label">5 · Keputusan</div><div class="val" style="font-size:15px">Tertulis</div><div class="sub">Lanjut / perbaiki / henti</div></div>
    </div>
  </div>
  <div class="panel"><h2>${tr('tambahProduk')}</h2><div class="desc">Calon produk melewati alur yang sama — 100% konsisten.</div>
    <div class="form-grid">
      <div><label>${tr('namaProduk')}</label><input id="p_nama" placeholder="Contoh: Cat Tembok 5L"></div>
      <div><label>${tr('modal')} (Rp)</label><input id="p_modal" type="number" placeholder="0" data-act-input="hitungBusinessCase"></div>
      <div><label>${tr('margin')}</label><input id="p_margin" type="number" placeholder="30"></div>
      <div><label>${tr('hargaToko')} (Rp)</label><input id="p_harga" type="number" placeholder="0" data-act-input="hitungBusinessCase"></div>
      <div><label>${tr('targetToko')}</label><input id="p_target" type="number" placeholder="40"></div>
      <div><label>${tr('stok')}</label><input id="p_stok" type="number" placeholder="600" data-act-input="hitungBusinessCase"></div>
      <div><label>${tr('topSup')}</label><input id="p_top_supplier" type="number" min="0" placeholder="14" data-act-input="hitungBusinessCase"></div>
      <div><label>${tr('topToko')}</label><input id="p_top_toko" type="number" min="0" placeholder="45" data-act-input="hitungBusinessCase"></div>
      <div><label>${tr('biayaUji')} (Rp)</label><input id="p_biaya_uji" type="number" min="0" placeholder="3500000" data-act-input="hitungBusinessCase"></div>
      <div><label>HET eceran (Rp)</label><input id="p_het" type="number" min="0" placeholder="0"></div>
      <div><label>Area uji</label><select class="field" id="p_area">${areas.map(a=>`<option>${esc(a)}</option>`).join('')}</select></div>
      <div><label>${tr('stop')}</label><input id="p_stop" placeholder="Henti jika ..."></div>
      <div><label>Tahap</label><select class="field" id="p_status">${statuses.map(s=>`<option>${esc(s)}</option>`).join('')}</select></div>
      <div class="full"><div id="p_kalkulasi" class="hint">Isi modal, harga toko, stok, TOP, &amp; biaya uji untuk melihat Kebutuhan Kas, BEP Unit, dan Selisih TOP otomatis.</div></div>
    </div>
    <div class="form-actions"><button type="button" class="btn primary" data-act="addProduk">${tr('simpan')}</button></div>
  </div>
  <div class="panel"><h2>${tr('daftarProduk')}</h2>
    <div class="scroll-x"><table><thead><tr><th>Produk</th><th>Tahap</th><th>SOP</th><th>${tr('modal')}</th><th>${tr('margin')}</th><th>${tr('hargaToko')}</th><th>${tr('targetToko')}</th><th>${tr('tokoOrder')}</th><th>${tr('orderUlang')}</th><th>${tr('keputusan')}</th><th>Aksi</th></tr></thead><tbody>
    ${DB.produk.slice().reverse().map(p => `
      <tr>
        <td><b>${esc(p.nama)}</b><br><span style="font-size:11px;color:var(--muted)">${esc(p.stop||'')}</span></td>
        <td>${badge(p.status)}</td>
        <td>${gerbangPill(p.id)}</td>
        <td>${rp(p.modal)}</td><td>${esc(p.margin)}%</td><td>${rp(p.hargaToko)}</td><td>${esc(p.targetToko)}</td>
        <td>${esc(p.tokoOrder)}</td><td>${esc(p.orderUlang)}</td>
        <td>${p.keputusan ? badge(p.keputusan) : '<span style="color:var(--muted)">—</span>'}</td>
        <td class="tbl-actions">
          <button type="button" class="btn sm" data-act="salinPromptEvaluasi" data-arg="${esc(p.id)}">🤖 AI</button>
          <button type="button" class="btn sm del" data-act="hapusProduk" data-arg="${esc(p.id)}">Hapus</button>
        </td>
      </tr>`).join('') || `<tr><td colspan="11" class="empty">${tr('belum')}</td></tr>`}
    </tbody></table></div>
  </div>
  <div class="panel"><h2>Detail Business Case &amp; Rekomendasi Uji</h2>
    <div class="desc">Hitungan modal, margin, kebutuhan kas, dan evaluasi akhir — siap dipresentasikan ke Direktur.</div>
    ${DB.produk.filter(p => p.nama).map(p => {
      const konversi = p.prospek ? Math.round((p.tokoOrder/p.prospek)*100) : 0;
      const repeat = p.tokoOrder ? Math.round((p.orderUlang/p.tokoOrder)*100) : 0;
      return `<div style="border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px">
        <h3 style="margin:0 0 10px">${esc(p.nama)} ${gerbangPill(p.id)}</h3>
        <div class="grid" style="margin-bottom:12px">
          <div class="kpi"><div class="label">Area uji</div><div class="val" style="font-size:13px">${esc(p.area||'—')}</div></div>
          <div class="kpi"><div class="label">Modal / pail</div><div class="val" style="font-size:18px">${rp(p.modal)}</div></div>
          <div class="kpi"><div class="label">Harga ke toko</div><div class="val" style="font-size:18px">${rp(p.hargaToko)}</div><div class="sub">Margin ${esc(p.margin)}%</div></div>
          <div class="kpi"><div class="label">HET eceran</div><div class="val" style="font-size:18px">${rp(p.het)}</div></div>
          <div class="kpi warn"><div class="label">${tr('kasTotal')} (${esc(p.stok)} unit)</div><div class="val" style="font-size:18px">${rp(p.kebutuhanKas||p.kas||0)}</div><div class="sub">Modal × stok + biaya uji ${rp(p.biayaUji||0)}</div></div>
          <div class="kpi"><div class="label">${tr('bep')}</div><div class="val" style="font-size:18px">${Number(p.bepUnit||hitungBEP(p.hargaToko,p.modal,p.biayaUji||0)).toLocaleString('id-ID')} unit</div></div>
          <div class="kpi"><div class="label">${tr('selisihTOP')}</div><div class="val" style="font-size:18px">${esc(p.selisihTOP!==undefined&&p.selisihTOP!==''?p.selisihTOP:hitungSelisihTOP(p.topToko,p.topSupplier))} hari</div><div class="sub">Toko ${esc(p.topToko||0)}h − supplier ${esc(p.topSupplier||0)}h</div></div>
          <div class="kpi"><div class="label">Siklus evaluasi</div><div class="val" style="font-size:18px">Hari ke-${esc(p.evaluasi||'-')} / 90</div></div>
        </div>
        <table style="font-size:12.5px"><tbody>
          <tr><td><b>Prospek dikunjungi</b></td><td>${esc(p.prospek)} toko</td><td><b>Order pertama</b></td><td>${esc(p.tokoOrder)} toko (${konversi}% konversi)</td></tr>
          <tr><td><b>Repeat order</b></td><td>${esc(p.orderUlang)} toko (${repeat}% dari yang order)</td><td><b>Retur</b></td><td>${esc(p.retur||0)} pail</td></tr>
        </tbody></table>
        <p style="margin:12px 0 6px"><b>Stop-loss:</b> <span style="color:var(--muted)">${esc(p.stop)}</span></p>
        <div class="form-actions"><button type="button" class="btn sm" data-act="salinPromptEvaluasi" data-arg="${esc(p.id)}">🤖 Salin Prompt Evaluasi AI</button></div>
        ${p.keputusan ? `<p style="margin:8px 0 0"><span class="pill hijau">REKOMENDASI: ${esc(p.keputusan)}</span> ${esc(p.alasan)}</p>` : ''}
      </div>`;
    }).join('') || `<div class="empty">${tr('belum')}</div>`}
  </div>
  <div class="row2">
    <div class="panel"><h2>Tracking Mingguan — Toko Baru → Order → Repeat</h2>
      <div class="desc">Diperbarui tiap minggu selama uji lapangan 90 hari.</div>
      <div class="scroll-x"><table id="trackingTable"><thead><tr><th>Produk</th><th>Hari ke-</th><th>Order</th><th>Repeat</th><th>Progress</th></tr></thead><tbody>
      ${DB.produk.map(p => {
        const langkah = p.targetToko ? Math.min(100, Math.round((p.tokoOrder/p.targetToko)*100)) : 0;
        return `<tr data-pid="${esc(p.id)}"><td><b>${esc(p.nama)}</b></td>
        <td><input class="field tr-hari" type="number" min="0" max="90" value="${Number(p.evaluasi||0)}" style="width:68px"></td>
        <td><input class="field tr-order" type="number" min="0" value="${Number(p.tokoOrder||0)}" style="width:68px"></td>
        <td><input class="field tr-repeat" type="number" min="0" value="${Number(p.orderUlang||0)}" style="width:68px"></td>
        <td><div class="bar-track" style="min-width:80px"><div class="bar-fill" style="width:${langkah}%"></div></div></td></tr>`;
      }).join('') || `<tr><td colspan="5" class="empty">${tr('belum')}</td></tr>`}
      </tbody></table></div>
      <div class="form-actions"><button type="button" class="btn primary" data-act="simpanTracking">Simpan Tracking Mingguan</button></div>
    </div>
    <div class="panel"><h2>${tr('keputusan')}</h2>
      <div class="desc">Catat keputusan tertulis di hari ke-90.</div>
      <div class="form-grid">
        <div><label>Produk</label><select class="field" id="d_produk">${DB.produk.map(p=>`<option value="${esc(p.id)}">${esc(p.nama)}</option>`).join('')||'<option>—</option>'}</select></div>
        <div><label>Keputusan</label><select class="field" id="d_keputusan"><option>Lanjut</option><option>Perbaiki</option><option>Hentikan</option></select></div>
      </div>
      <div style="margin-top:12px"><label>Alasan / tindak lanjut</label><input id="d_alasan" placeholder="Contoh: 24 toko order, 14 order ulang → lanjut ekspansi"></div>
      <div class="form-actions"><button type="button" class="btn primary" data-act="catatKeputusan">Catat keputusan</button></div>
    </div>
  </div>`;
}
