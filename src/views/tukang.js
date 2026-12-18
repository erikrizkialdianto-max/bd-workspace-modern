import { esc } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, areas, paginateAndFilter, renderPaginationBar } from '../store.js';

export function viewTukang(){
  const metaTukang = paginateAndFilter(DB.tukang.slice().reverse(), 'tukang', ['nama', 'area', 'keahlian', 'toko', 'telp']);
  return `<div class="panel"><h2>Database Tukang / Aplikator</h2><div class="desc">End-user bahan bangunan — strategi pull-marketing. Data ini dipakai untuk program loyalty &amp; order ulang.</div>
    <div class="form-grid">
      <div><label>${tr('nama')}</label><input id="k_nama" placeholder="Nama tukang"></div>
      <div><label>${tr('areaL')}</label><select class="field" id="k_area">${areas.map(a=>`<option>${esc(a)}</option>`).join('')}</select></div>
      <div><label>Keahlian</label><select class="field" id="k_keahlian"><option>Cat</option><option>Keramik</option><option>Struktur</option><option>Atap</option><option>Plumbing</option></select></div>
      <div><label>Toko Langganan</label><input id="k_toko" placeholder="Contoh: Toko Sejahtera"></div>
      <div><label>No. HP / WA</label><input id="k_telp" placeholder="0812-xxxx-xxxx"></div>
    </div><div class="form-actions"><button type="button" class="btn primary" data-act="addTukang">${tr('simpan')}</button></div>
  </div>
  <div class="panel"><h2>Daftar tukang</h2>
    ${renderPaginationBar('tukang', metaTukang, 'Cari nama tukang, keahlian, area, atau toko...')}
    <div class="scroll-x"><table><thead><tr><th>${tr('nama')}</th><th>${tr('areaL')}</th><th>Keahlian</th><th>Toko Langganan</th><th>No. HP</th><th>Aksi</th></tr></thead><tbody>
    ${metaTukang.rows.map(k => `<tr><td><b>${esc(k.nama)}</b></td><td>${esc(k.area)}</td><td><span class="pill hijau">${esc(k.keahlian)}</span></td><td>${esc(k.toko||'—')}</td><td>${esc(k.telp)}</td><td class="tbl-actions"><button type="button" class="btn sm del" data-act="hapusTukang" data-arg="${esc(k.id)}">Hapus</button></td></tr>`).join('') || `<tr><td colspan="6" class="empty">${tr('belum')}</td></tr>`}
    </tbody></table></div>
  </div>`;
}
