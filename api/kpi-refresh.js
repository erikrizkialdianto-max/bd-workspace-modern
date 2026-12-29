'use strict';

/* /api/kpi-refresh - tombol "Sync KPI CakraHR" di BD Workspace.
 * Server BD menarik payload KPI terbaru langsung dari CakraHR
 * (GET /api/kpi-payload, Bearer CAKRAHR_KPI_TOKEN), lalu menulisnya ke
 * tab KPI_CakraHR di Google Sheet (logika bersama lib/kpi-sheet.js).
 * Khusus sesi login BD (requireSession) — bukan endpoint publik. */

const auth = require('../lib/auth');
const { tulisKpiKeSheet } = require('../lib/kpi-sheet');

function periodeDefault() {
  // YYYY-MM bulan berjalan di WIB.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' })
    .format(new Date()).slice(0, 7);
}

async function tarikDariCakrahr(periode) {
  const base = String(process.env.CAKRAHR_API_URL || '').trim().replace(/\/$/, '');
  const token = String(process.env.CAKRAHR_KPI_TOKEN || '').trim();
  if (!base || !token) {
    const err = new Error('Server belum dikonfigurasi (CAKRAHR_API_URL / CAKRAHR_KPI_TOKEN).');
    err.status = 503;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let res;
  try {
    res = await fetch(base + '/api/kpi-payload?periode=' + encodeURIComponent(periode), {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      signal: controller.signal
    });
  } catch (e) {
    const err = new Error('Tidak bisa menghubungi CakraHR (' + base + '): ' + e.message);
    err.status = 502;
    throw err;
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.ok === false) {
    const err = new Error('CakraHR menolak: ' + ((json && json.error) || ('HTTP ' + res.status)));
    err.status = res.status === 401 ? 502 : (res.status || 502);
    throw err;
  }
  if (!Array.isArray(json.data) || !json.data.length) {
    const err = new Error('Payload KPI kosong dari CakraHR untuk periode ' + periode);
    err.status = 400;
    throw err;
  }
  return json;
}

module.exports = async (req, res) => {
  if (!auth.requireSession(req, res)) return;
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  if (!auth.rateLimit('kpirefresh:' + auth.clientIp(req), 6, 60 * 1000)) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan sync. Tunggu sebentar.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  const periode = String((body && body.periode) || '').trim() || periodeDefault();
  if (!/^\d{4}-\d{2}$/.test(periode)) {
    res.status(400).json({ ok: false, error: 'periode harus format YYYY-MM' });
    return;
  }

  try {
    const payload = await tarikDariCakrahr(periode);
    const hasil = await tulisKpiKeSheet(periode, payload.data, String(payload.source_system || 'CAKRAHR'));
    // Bentuk frontend (samakan dengan pemetaan store.js untuk KPI_CakraHR).
    const rows = hasil.rows.map(r => ({
      id: r.ID,
      periode: String(r.Periode || ''),
      nik: String(r.NIK || ''),
      nama: r.Nama || '',
      hariKerjaHadir: Number(r.Hari_Kerja_Hadir || 0),
      hariDinasLuar: Number(r.Hari_Dinas_Luar || 0),
      totalMenitTerlambat: Number(r.Total_Menit_Terlambat || 0),
      rataRataKpi: Number(r.Rata_Rata_KPI_Harian || 0),
      skorFinal: Number(r.Skor_KPI_Final || 0),
      statusApproval: r.Status_Approval || 'verified',
      sumber: r.Sumber || '',
      _up: r.UpdatedAt || ''
    }));
    res.status(200).json({
      ok: true,
      periode: periode,
      diterima: hasil.rows.length,
      written: hasil.written,
      added: hasil.added,
      updated: hasil.updated,
      rows: rows
    });
  } catch (e) {
    res.status(e.status || 502).json({ ok: false, error: e.message || 'Sync KPI gagal' });
  }
};
