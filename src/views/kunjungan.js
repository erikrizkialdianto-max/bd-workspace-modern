import { esc, rp, today, formatTanggal, toDriveWebpThumb } from '../utils.js';
import { tr } from '../i18n.js';
import { DB, areas, sales, namaTukang, paginateAndFilter, renderPaginationBar } from '../store.js';

export function fotoThumb(src){
  const raw = String(src || '');
  if(!raw || (raw.indexOf('data:image') !== 0 && raw.indexOf('http') !== 0)) return '<span style="color:var(--muted)">—</span>';
  const thumbUrl = toDriveWebpThumb(raw, 120);
  const fullUrl = toDriveWebpThumb(raw, 1000);
  return `<img class="thumb-foto" src="${esc(thumbUrl)}" data-full="${esc(fullUrl)}" alt="Foto toko (WebP)" loading="lazy" title="Klik untuk melihat foto" data-act="lihatFotoModal" data-arg="${esc(fullUrl)}">`;
}

export function voicePanel(){
  const dukungan = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  return `<div class="panel"><h2>🎙️ Voice-to-CRM Lapangan</h2>
    <div class="desc">Rekam catatan suara setelah keluar dari toko atau tempel transkrip untuk mengisi form kunjungan secara otomatis.</div>
    <div class="voicebox">
      <div class="form-actions" style="margin:0 0 10px">
        <button type="button" class="btn ${dukungan?'':'rec'}" id="btnVoice" data-act="toggleVoice">${dukungan ? '🎙️ Mulai Rekam Suara' : '🎙️ Rekam Suara'}</button>
        <button type="button" class="btn" data-act="parseVoice">⚡ Ekstrak ke Form</button>
      </div>
      <textarea id="voice_teks" placeholder="Contoh: Kunjungan ke Toko Sejahtera di Surabaya, produk cat pelapis anti bocor, sisa stok rak 8, toko minta kirim pricelist minggu depan."></textarea>
      <div id="voice_hasil" class="chips"></div>
    </div>
  </div>`;
}

export function viewKunjungan(){
  const produkOptions = DB.produk.map(p => p.nama);
  const tukangOptions = (DB.tukang||[]).map(k => `<option value="${esc(k.id)}">${esc(k.nama)} — ${esc(k.area)}</option>`).join('');
  const cekStok = DB.visits.filter(v => v.sisaStokRak !== undefined && v.sisaStokRak !== '');
  const avgSisa = cekStok.length ? Math.round(cekStok.reduce((a,v) => a + Number(v.sisaStokRak||0), 0) / cekStok.length) : 0;
  const repeatCount = DB.visits.filter(v => v.status === 'Repeat Order').length;
  const tStat = {};
  DB.visits.forEach(v => {
    if(!v.idTukang) return;
    const k = String(v.idTukang);
    if(!tStat[k]) tStat[k] = { nama: namaTukang(k), kunjungan: 0, repeat: 0, stok: 0 };
    tStat[k].kunjungan++;
    if(v.status === 'Repeat Order') tStat[k].repeat++;
    if(v.sisaStokRak !== undefined && v.sisaStokRak !== '') tStat[k].stok += Number(v.sisaStokRak||0);
  });
  const tukangRows = Object.keys(tStat).map(k => {
    const s = tStat[k];
    return `<tr><td>${esc(s.nama)}</td><td>${s.kunjungan}</td><td>${s.repeat}</td><td>${s.stok} unit</td></tr>`;
  }).join('');
  const perluDorongan = DB.visits.filter(v => v.sisaStokRak !== undefined && v.sisaStokRak !== '' && Number(v.sisaStokRak) >= 10).slice(0, 30);
  const doronganRows = perluDorongan.map(v => {
    const sisa = Number(v.sisaStokRak||0);
    const lvl = sisa >= 20 ? ['merah','Stok menumpuk'] : ['kuning','Perlu dorongan tukang'];
    return `<tr><td>${esc(v.toko)}</td><td>${esc(v.area)}</td><td>${esc(v.produk||'—')}</td><td>${sisa} unit</td><td><span class="pill ${lvl[0]}">${lvl[1]}</span></td><td class="mini">${esc(v.idTukang ? namaTukang(v.idTukang) : 'Belum ada tukang referensi')}</td></tr>`;
  }).join('');

  const metaVisits = paginateAndFilter(DB.visits.slice().reverse(), 'visits', ['toko', 'sales', 'area', 'produk', 'status', 'catatan']);

  return `${voicePanel()}
  <div class="panel"><h2>Tambah laporan kunjungan</h2><div class="desc">Form ringkas untuk diisi dari HP saat dinas ke Surabaya, Malang, atau Kediri.</div>
    <div class="form-grid">
      <div><label>${tr('tanggal')}</label><input type="date" id="f_tgl" value="${today()}"></div>
      <div><label>${tr('sales')}</label><select class="field" id="f_sales">${sales.map(s=>`<option>${esc(s)}</option>`).join('')}</select></div>
      <div><label>${tr('areaL')}</label><select class="field" id="f_area">${areas.map(a=>`<option>${esc(a)}</option>`).join('')}</select></div>
      <div><label>Nama Toko</label><input id="f_toko" placeholder="Nama toko"></div>
      <div><label>Produk yang Ditawarkan</label><select class="field" id="f_produk" data-act-change="hitungNominal"><option>—</option>${produkOptions.map(n=>`<option>${esc(n)}</option>`).join('')}</select></div>
      <div><label>Respon / Keberatan Toko</label><input id="f_respon" placeholder="Contoh: minta harga lebih rendah"></div>
      <div><label>Status</label><select class="field" id="f_status"><option>Prospek</option><option>Order Pertama</option><option>Repeat Order</option></select></div>
      <div><label>Status Kunjungan</label><select class="field" id="f_status_kunjungan"><option>Kunjungan Awal</option><option>Cek Stok Rak &amp; Repeat Order</option><option>Penagihan</option></select></div>
      <div><label>Sisa Stok Rak (unit)</label><input id="f_sisa_stok" type="number" min="0" placeholder="0"></div>
      <div><label>Sudah Dibayar (Rp) — untuk kolom Penagihan</label><input id="f_dibayar" type="number" min="0" placeholder="0"></div>
      <div><label>Tukang Referensi</label><select class="field" id="f_tukang"><option value="">—</option>${tukangOptions}</select></div>
      <div><label>Jumlah (qty)</label><input id="f_qty" type="number" min="1" value="1" data-act-input="hitungNominal"></div>
      <div class="full"><label>Harga satuan → Nominal Order (Rp)</label><span id="f_harga" style="font-size:12px;color:var(--muted)">Pilih produk untuk melihat harga</span><input id="f_omzet" type="number" min="0" placeholder="0"></div>
      <div class="full"><label>Catatan Kunjungan</label><input id="f_catatan" placeholder="Contoh: minta kirim pricelist minggu depan"></div>
      <div class="full"><label>📷 Foto Toko / Lokasi (otomatis dikonversi ke WebP &amp; disimpan ke Google Drive)</label><input type="file" id="f_foto" accept="image/*" data-act-change="prosesFotoKunjungan"></div>
    </div>
    <div class="form-actions"><button type="button" class="btn primary" data-act="addVisit">${tr('simpan')}</button></div>
  </div>
  <div class="panel"><h2>Sell-Out &amp; Kunjungan Ulang</h2>
    <div class="desc">Diukur dari kunjungan ke-2/ke-3: sisa stok rak menandakan produk bergerak, dan tukang referensi menjelaskan siapa yang menarik penjualan.</div>
    <div class="grid">
      <div class="kpi"><div class="label">Kunjungan cek stok</div><div class="val">${cekStok.length}</div><div class="sub">dari ${DB.visits.length.toLocaleString('id-ID')} kunjungan</div></div>
      <div class="kpi warn"><div class="label">Rata-rata sisa stok rak</div><div class="val">${avgSisa} unit</div><div class="sub">makin kecil = makin cepat sell-out</div></div>
      <div class="kpi good"><div class="label">Toko repeat order</div><div class="val">${repeatCount}</div><div class="sub">${DB.visits.length ? Math.round(repeatCount/DB.visits.length*100) : 0}% dari total kunjungan</div></div>
    </div>
    <table style="margin-top:14px"><thead><tr><th>Tukang Referensi</th><th>Kunjungan</th><th>Repeat Order</th><th>Total Sisa Stok</th></tr></thead><tbody>
    ${tukangRows || `<tr><td colspan="4" class="empty">Belum ada kunjungan yang menyebut tukang referensi.</td></tr>`}
    </tbody></table>
    <h3 style="margin:20px 0 6px;font-size:14px">Perlu dorongan sell-out</h3>
    <table><thead><tr><th>Toko</th><th>Area</th><th>Produk</th><th>Sisa Rak</th><th>Status</th><th>Tukang Referensi</th></tr></thead><tbody>
    ${doronganRows || `<tr><td colspan="6" class="empty">Belum ada kunjungan ulang dengan sisa stok rak ≥ 10 unit.</td></tr>`}
    </tbody></table>
  </div>
  <div class="panel"><h2>Riwayat kunjungan</h2>
    ${renderPaginationBar('visits', metaVisits, 'Cari toko, sales, area, atau produk...')}
    <div class="scroll-x"><table><thead><tr><th>${tr('tanggal')}</th><th>${tr('sales')}</th><th>${tr('areaL')}</th><th>${tr('tokoL')}</th><th>Produk</th><th>Status</th><th>Sell-Out / Kunjungan</th><th>${tr('respon')}</th><th>${tr('catatan')}</th><th>Foto (WebP)</th><th>${tr('nominal')}</th><th>Aksi</th></tr></thead><tbody>
    ${metaVisits.rows.map(v => `<tr><td>${esc(formatTanggal(v.tgl))}</td><td>${esc(v.sales)}</td><td>${esc(v.area)}</td><td>${esc(v.toko)}</td><td>${esc(v.produk||'—')}</td><td><span class="pill ${v.status==='Repeat Order'?'hijau':v.status==='Order Pertama'?'kuning':'merah'}">${esc(v.status)}</span></td><td>${esc(v.statusKunjungan||'Kunjungan Awal')}${v.sisaStokRak!==undefined&&v.sisaStokRak!==''?' · sisa '+esc(v.sisaStokRak)+' unit':''}${v.idTukang?' · '+esc(namaTukang(v.idTukang)):''}</td><td>${esc(v.respon||'—')}</td><td class="catatan-cell">${esc(v.catatan||'—')}</td><td>${fotoThumb(v.foto)}</td><td>${rp(v.omzet)}</td><td class="tbl-actions"><button type="button" class="btn sm del" data-act="hapusVisit" data-arg="${esc(v.id)}">Hapus</button></td></tr>`).join('') || `<tr><td colspan="12" class="empty">${tr('belum')}</td></tr>`}
    </tbody></table></div>
  </div>`;
}
