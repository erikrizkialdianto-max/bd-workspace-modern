import { esc, formatTanggal, today } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, paginateAndFilter, renderPaginationBar } from '../store.js';

export function viewMonitor(){
  let kompetitor = [];
  try{ kompetitor = JSON.parse(localStorage.getItem('monitor_kompetitor_v1')||'[]'); }catch(e){}
  const metaMon = paginateAndFilter(kompetitor.slice().reverse(), 'monitor', ['area', 'produk', 'merek', 'harga_promo']);
  const tbody = metaMon.rows.map((k, i) => `<tr>
    <td>${esc(formatTanggal(k.tgl))}</td><td>${esc(k.area||'-')}</td><td>${esc(k.produk||'-')}</td>
    <td><b>${esc(k.merek||'-')}</b></td><td>${esc(k.harga_promo||'-')}</td>
    <td class="tbl-actions"><button type="button" class="btn sm del" data-act="hapusMonitor" data-arg="${kompetitor.length - 1 - ((metaMon.page - 1) * metaMon.limit + i)}">Hapus</button></td>
  </tr>`).join('');
  const produkOpts = DB.produk.map(p => `<option value="${esc(p.nama)}">`).join('');
  return `
  <div class="panel"><h2>Monitor Kompetitor — Harga &amp; Promo Pesaing</h2>
    <div class="desc">Mencatat reaksi harga &amp; promo merek pesaing saat uji lapangan 90 hari.</div>
    ${renderPaginationBar('monitor', metaMon, 'Cari produk, merek pesaing, atau area...')}
    <div class="scroll-x"><table><thead><tr><th>Tanggal</th><th>Area</th><th>Produk</th><th>Merek Kompetitor</th><th>Harga &amp; Promo</th><th>Aksi</th></tr></thead><tbody>
    ${tbody || '<tr><td colspan="6" class="empty">Belum ada data monitoring. Catat melalui form di bawah.</td></tr>'}
    </tbody></table></div>
    <div style="margin-top:24px;border-top:1px solid var(--line);padding-top:18px">
      <h3 style="margin:0 0 12px;font-size:15px">Catat Intelijen Kompetitor</h3>
      <div class="form-grid">
        <div><label>Tanggal</label><input class="field" type="date" id="m_tgl" value="${today()}"></div>
        <div><label>Area</label><select class="field" id="m_area"><option>Surabaya</option><option>Malang</option><option>Kediri</option></select></div>
        <div><label>Produk ILG</label><input class="field" id="m_produk" list="m_produk_list" placeholder="Nama produk"><datalist id="m_produk_list">${produkOpts}</datalist></div>
        <div><label>Merek Kompetitor</label><input class="field" id="m_merek" placeholder="Contoh: Merek X"></div>
        <div class="full"><label>Harga &amp; Promo</label><input class="field" id="m_harga" placeholder="Contoh: Harga toko Rp145.000, tempo bayar 60 hari"></div>
      </div>
      <div class="form-actions"><button type="button" class="btn primary" data-act="tambahMonitor">Simpan Catatan</button></div>
    </div>
  </div>`;
}
