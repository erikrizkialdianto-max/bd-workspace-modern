import { esc, rp } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, areas, sales, sopProgress, produkUntukSalesKit } from '../store.js';
import { gerbangPill } from './checklist.js';

export function viewScoreboard(){
  const semua = DB.produk.length;
  const lewatAlur = DB.produk.filter(p => p.nama && p.status && p.modal > 0 && p.hargaToko > 0 && p.stop).length;
  const pctAlur = semua ? Math.round(lewatAlur/semua*100) : 0;
  let kitData = [];
  try{ kitData = JSON.parse(localStorage.getItem('saleskit_v1') || '[]'); }catch(e){}
  const kitProdukIds = {};
  kitData.forEach(s => { const sp = produkUntukSalesKit(s); if(sp) kitProdukIds[String(sp.id)] = true; });
  const adaPaket = DB.produk.filter(p => p.modal > 0 && p.hargaToko > 0 && p.stop && kitProdukIds[String(p.id)]).length;
  const keputusan = DB.produk.filter(p => p.keputusan).length;
  const gerbangLulus = DB.produk.filter(p => sopProgress(p.id).done === 4).length;

  const kpis = [
    {label:'100% produk lewat alur sama',val:pctAlur+'%',sub:lewatAlur+' dari '+semua+' produk',good:pctAlur===100},
    {label:'Paket uji coba tepat waktu',val:adaPaket+' / '+semua,sub:'business case + Sales Kit siap',good:semua>0&&adaPaket===semua},
    {label:'Keputusan tertulis hari ke-90',val:keputusan+' / '+semua,sub:'Lanjut / Perbaiki / Hentikan',good:semua>0&&keputusan===semua},
    {label:'Checklist 4 Gerbang',val:gerbangLulus+' / '+semua,sub:'produk lulus semua gerbang SOP',good:semua>0&&gerbangLulus===semua},
    {label:'Update data mingguan',val:DB.visits.length?'AKTIF':'BELUM',sub:DB.visits.length.toLocaleString('id-ID')+' laporan masuk',good:DB.visits.length>0}
  ];

  const rows = sales.map(s => {
    const v = DB.visits.filter(x => x.sales === s);
    const omzet = v.reduce((a,b) => a + Number(b.omzet||0), 0);
    const repeat = v.filter(x => x.status === 'Repeat Order').length;
    return { s, n: v.length, omzet, repeat };
  }).sort((a,b) => b.omzet - a.omzet);
  const max = Math.max(1, ...rows.map(r => r.omzet));

  return `<div class="panel"><h2>Scoreboard BD — 5 KPI Utama</h2>
    <div class="desc">Ukuran keberhasilan sesuai lowongan: sistem berjalan, bukan sekadar aplikasi jadi.</div>
    <div class="grid">${kpis.map(k => `<div class="kpi ${k.good?'good':'warn'}"><div class="label">${k.label}</div><div class="val" style="font-size:19px">${k.val}</div><div class="sub">${k.sub}</div></div>`).join('')}</div>
  </div>
  <div class="panel"><h2>Kinerja Tim Lapangan</h2><div class="desc">Omzet &amp; repeat order per sales — dari laporan kunjungan.</div>
    <div class="scroll-x"><table><thead><tr><th>#</th><th>Sales</th><th>Kunjungan</th><th>Repeat Order</th><th>Omzet</th><th style="width:30%">Visual</th></tr></thead><tbody>
    ${rows.map((r,i) => `<tr><td>${i+1}</td><td><b>${esc(r.s)}</b></td><td>${r.n}</td><td>${r.repeat}</td><td>${rp(r.omzet)}</td><td><div class="bar-track"><div class="bar-fill" style="width:${r.omzet/max*100}%"></div></div></td></tr>`).join('')}
    </tbody></table></div></div>
  <div class="panel"><h2>Ringkasan per area</h2>
    <table><thead><tr><th>Area</th><th>Kunjungan</th><th>Omzet</th></tr></thead><tbody>
    ${areas.map(a => { const v = DB.visits.filter(x => x.area === a); return `<tr><td>${esc(a)}</td><td>${v.length}</td><td>${rp(v.reduce((s,x) => s + Number(x.omzet||0), 0))}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
