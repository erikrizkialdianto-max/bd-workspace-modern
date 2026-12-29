import { esc } from '../utils.js';
import { DB } from '../store.js';

/* KPI karyawan dari aplikasi HR lain (CakraHR) — tab KPI_CakraHR di Sheet,
   diisi lewat POST /api/kpi-sync. Periode terbaru ditampilkan lebih dulu. */
/* Periode dari Sheet bisa datang sebagai string ISO (Sheets mengubah
   "2026-12" menjadi tanggal) — tampilkan selalu sebagai YYYY-MM lokal. */
function fmtPeriode(p){
  const s = String(p || '');
  if (s.includes('T')) {
    const d = new Date(s);
    if (!isNaN(d)) return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  return s;
}

export function viewKpiCakrahr(){
  const rows = [...(DB.kpiCakrahr || [])]
    .map(r => ({ ...r, periode: fmtPeriode(r.periode) }))
    .sort((a, b) => String(b.periode).localeCompare(String(a.periode)) || (b.skorFinal - a.skorFinal));

  if(!rows.length){
    return `<div class="panel"><h2>KPI CakraHR</h2>
      <div class="desc">Belum ada data KPI dari aplikasi HR. Tarik data terbaru langsung dari CakraHR dengan tombol di bawah — server BD menulisnya ke tab <code>KPI_CakraHR</code> di Google Sheet, lalu halaman ini ter-update.</div>
      <button type="button" class="btn primary" data-act="syncKpiDariCakrahr">Sync KPI dari CakraHR</button>
      <div class="empty">Belum ada data KPI.</div></div>`;
  }

  const periodeTerbaru = rows[0].periode;
  const rowsPeriode = rows.filter(r => r.periode === periodeTerbaru);
  const avgKpi = rowsPeriode.length ? Math.round(rowsPeriode.reduce((a, r) => a + (Number(r.rataRataKpi) || 0), 0) / rowsPeriode.length * 10) / 10 : 0;
  const avgSkor = rowsPeriode.length ? Math.round(rowsPeriode.reduce((a, r) => a + (Number(r.skorFinal) || 0), 0) / rowsPeriode.length * 10) / 10 : 0;
  const maxSkor = Math.max(1, ...rowsPeriode.map(r => Number(r.skorFinal) || 0));
  const sumber = [...new Set(rows.map(r => r.sumber).filter(Boolean))].join(', ');

  return `<div class="panel"><h2>KPI CakraHR - Periode ${esc(periodeTerbaru)}</h2>
    <div class="desc">KPI bulanan karyawan dari aplikasi HR lain${sumber ? ' (sumber: ' + esc(sumber) + ')' : ''} - ${rows.length} baris di semua periode.</div>
    <button type="button" class="btn primary" data-act="syncKpiDariCakrahr">Sync KPI dari CakraHR</button>
    <div class="grid">
      <div class="kpi good"><div class="label">Karyawan periode ini</div><div class="val">${rowsPeriode.length}</div><div class="sub">${esc(periodeTerbaru)}</div></div>
      <div class="kpi good"><div class="label">Rata-rata KPI harian</div><div class="val">${avgKpi}</div><div class="sub">skala 0–100</div></div>
      <div class="kpi"><div class="label">Rata-rata skor final</div><div class="val">${avgSkor}</div><div class="sub">penilaian atasan</div></div>
      <div class="kpi"><div class="label">Total hari dinas luar</div><div class="val">${rowsPeriode.reduce((a, r) => a + (Number(r.hariDinasLuar) || 0), 0)}</div><div class="sub">hanya yang sudah disetujui</div></div>
      <div class="kpi warn"><div class="label">Status Pending</div><div class="val">${rowsPeriode.filter(r => r.statusApproval === 'pending').length}</div><div class="sub">karyawan menunggu approval</div></div>
    </div>
  </div>
  <div class="panel"><h2>Ranking Karyawan — ${esc(periodeTerbaru)}</h2>
    <div class="scroll-x"><table><thead><tr><th>#</th><th>NIK</th><th>Nama</th><th>Hadir</th><th>Dinas Luar</th><th>Telat (mnt)</th><th>Rata-rata KPI</th><th>Skor Final</th><th>Status</th><th style="width:22%">Visual</th></tr></thead><tbody>
    ${rowsPeriode.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.nik)}</td><td><b>${esc(r.nama || r.nik)}</b></td><td>${r.hariKerjaHadir}</td><td>${r.hariDinasLuar}</td><td>${r.totalMenitTerlambat}</td><td>${r.rataRataKpi}</td><td><b>${r.skorFinal}</b></td><td><span class="pill ${r.statusApproval === 'verified' ? 'hijau' : 'kuning'}">${esc(r.statusApproval)}</span></td><td><div class="bar-track"><div class="bar-fill" style="width:${Math.round(((Number(r.skorFinal) || 0) / maxSkor) * 100)}%"></div></div></td></tr>`).join('')}
    </tbody></table></div></div>
  <div class="panel"><h2>Semua Periode</h2>
    <div class="scroll-x"><table><thead><tr><th>Periode</th><th>Karyawan</th><th>Rata-rata KPI</th><th>Rata-rata Skor</th></tr></thead><tbody>
    ${[...new Set(rows.map(r => r.periode))].sort().reverse().map(p => {
      const rp = rows.filter(r => r.periode === p);
      const avg = f => rp.length ? Math.round(rp.reduce((a, r) => a + (Number(r[f]) || 0), 0) / rp.length * 10) / 10 : 0;
      return `<tr><td><b>${esc(p)}</b></td><td>${rp.length}</td><td>${avg('rataRataKpi')}</td><td>${avg('skorFinal')}</td></tr>`;
    }).join('')}
    </tbody></table></div></div>`;
}
