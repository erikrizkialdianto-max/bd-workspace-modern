import { esc, rp } from '../utils.js';
import { tr } from '../i18n.js';
import { DB } from '../store.js';
import { gerbangPill } from './checklist.js';

/* ============================================================================
   6. RENDER HALAMAN (VIEWS)
   ============================================================================ */
export function viewDashboard(){
  const omzet = DB.visits.reduce((a,b) => a + Number(b.omzet||0), 0);
  const produkBaru = DB.produk.filter(p => p.status !== 'Keputusan').length;
  const orderPertama = DB.visits.filter(v => v.status === 'Order Pertama');
  // C3: piutang = omzet Order Pertama - yang sudah dibayar (default 0 => angka lama tetap sama)
  const penagihan = orderPertama.reduce((a,v) => a + Math.max(0, Number(v.omzet||0) - Number(v.dibayar||0)), 0);
  const tokoBaru = DB.toko.length;
  const totalKas = DB.produk.reduce((a,p) => a + Number(p.kebutuhanKas || p.kas || 0), 0);

  const byArea = {};
  DB.toko.forEach(t => { byArea[t.area] = (byArea[t.area]||0) + 1; });
  const maxA = Math.max(1, ...Object.values(byArea));
  const barsArea = Object.entries(byArea).sort((a,b) => b[1]-a[1]).map(([a,n]) =>
    `<div class="bar-row"><span>${esc(a)}</span><div class="bar-track"><div class="bar-fill" style="width:${n/maxA*100}%"></div></div><b>${n}</b></div>`).join('');

  const bySales = {};
  DB.toko.forEach(t => { bySales[t.sales] = (bySales[t.sales]||0) + 1; });
  const maxS = Math.max(1, ...Object.values(bySales));
  const barsSales = Object.entries(bySales).sort((a,b) => b[1]-a[1]).map(([s,n]) =>
    `<div class="bar-row"><span>${esc(s)}</span><div class="bar-track"><div class="bar-fill" style="width:${n/maxS*100}%"></div></div><b>${n}</b></div>`).join('');

  return `
  <div class="grid">
    <div class="kpi good"><div class="label">Omzet Penjualan</div><div class="val" style="font-size:21px">${rp(omzet)}</div><div class="sub">dari ${DB.visits.length.toLocaleString('id-ID')} laporan kunjungan</div></div>
    <div class="kpi"><div class="label">Produk Baru (Pipeline)</div><div class="val">${produkBaru}</div><div class="sub">dari ${DB.produk.length} calon produk</div></div>
    <div class="kpi warn"><div class="label">Penagihan</div><div class="val" style="font-size:20px">${rp(penagihan)}</div><div class="sub">dari ${orderPertama.length} order pertama</div></div>
    <div class="kpi good"><div class="label">Toko Baru</div><div class="val">${tokoBaru.toLocaleString('id-ID')}</div><div class="sub">terdaftar di Jawa Timur</div></div>
    <div class="kpi warn"><div class="label">Kebutuhan Kas</div><div class="val" style="font-size:20px">${rp(totalKas)}</div><div class="sub">stok awal + biaya operasional uji</div></div>
  </div>
  <div class="row2">
    <div class="panel"><h2>Toko Baru per Area</h2><div class="desc">Surabaya, Malang, Kediri — wilayah operasional ILG.</div><div class="bars">${barsArea || '<div class="empty">'+tr('belum')+'</div>'}</div></div>
    <div class="panel"><h2>Toko Baru per Orang (Sales)</h2><div class="desc">Kontribusi tiap sales dari laporan kunjungan.</div><div class="bars">${barsSales || '<div class="empty">'+tr('belum')+'</div>'}</div></div>
  </div>
  <div class="panel"><h2>Status Produk Terkini</h2>
    <div class="desc">Alur produk 90 hari tetap terpantau di menu <b>Produk &amp; Uji 90 Hari</b>.</div>
    <div class="scroll-x"><table><thead><tr><th>Produk</th><th>Tahap</th><th>SOP</th><th>Keputusan</th></tr></thead><tbody>
    ${DB.produk.slice(-6).reverse().map(p => `<tr><td><b>${esc(p.nama)}</b></td><td>${esc(p.status)}</td><td>${gerbangPill(p.id)}</td><td>${p.keputusan ? `<span class="pill hijau">${esc(p.keputusan)}</span>` : '—'}</td></tr>`).join('') || `<tr><td colspan="4" class="empty">${tr('belum')}</td></tr>`}
    </tbody></table></div>
  </div>`;
}
