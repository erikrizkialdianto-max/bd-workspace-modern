import { esc, formatTanggal } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, areas, sales, paginateAndFilter, renderPaginationBar } from '../store.js';

export function viewToko(){
  const metaToko = paginateAndFilter(DB.toko.slice().reverse(), 'toko', ['nama', 'area', 'sales', 'skala', 'tipe', 'wa']);
  return `<div class="panel"><h2>Registrasi toko baru</h2><div class="desc">Menggantikan form kertas di lapangan.</div>
    <div class="form-grid">
      <div><label>Nama toko</label><input id="t_nama" placeholder="Nama toko"></div>
      <div><label>${tr('areaL')}</label><select class="field" id="t_area">${areas.map(a=>`<option>${esc(a)}</option>`).join('')}</select></div>
      <div><label>PIC / Sales</label><select class="field" id="t_sales">${sales.map(s=>`<option>${esc(s)}</option>`).join('')}</select></div>
      <div><label>Jenis</label><select class="field" id="t_tipe"><option>Baru</option><option>Upgrade</option></select></div>
      <div><label>Skala Toko</label><select class="field" id="t_skala"><option>Grosir / Agen</option><option>Retail Besar</option><option>Retail Kecil</option></select></div>
      <div><label>Kontak / WA PIC Toko</label><input id="t_wa" placeholder="0812-xxxx-xxxx"></div>
    </div><div class="form-actions"><button type="button" class="btn primary" data-act="addToko">${tr('simpan')}</button></div>
  </div>
  <div class="panel"><h2>Daftar toko</h2>
    ${renderPaginationBar('toko', metaToko, 'Cari nama toko, area, sales, atau WA...')}
    <div class="scroll-x"><table><thead><tr><th>${tr('tanggal')}</th><th>Nama</th><th>${tr('areaL')}</th><th>Skala</th><th>PIC</th><th>Kontak</th><th>Jenis</th><th>Aksi</th></tr></thead><tbody>
    ${metaToko.rows.map(t => `<tr><td>${esc(formatTanggal(t.tgl))}</td><td><b>${esc(t.nama)}</b></td><td>${esc(t.area)}</td><td>${esc(t.skala||'—')}</td><td>${esc(t.sales)}</td><td>${esc(t.wa||'—')}</td><td>${esc(t.tipe)}</td><td class="tbl-actions"><button type="button" class="btn sm del" data-act="hapusToko" data-arg="${esc(t.id)}">Hapus</button></td></tr>`).join('') || `<tr><td colspan="8" class="empty">${tr('belum')}</td></tr>`}
    </tbody></table></div>
  </div>`;
}
