'use strict';

/* /api/kpi-sync - penerima KPI bulanan dari aplikasi HR lain (mis. CakraHR).
 * POST JSON { source_system, periode: "YYYY-MM", batch, data: [...] }.
 * Auth: Bearer / X-KPI-Token dari env KPI_SYNC_TOKEN (server-to-server,
 * BUKAN cookie sesi). Fail-closed bila env belum diisi (>= 32 karakter).
 * Baris ditulis (upsert by ID = idempotency_key) ke tab KPI_CakraHR di
 * Google Sheet lewat Apps Script, sama seperti /api/sheet.
 * Logika tulisnya dipakai bersama /api/kpi-refresh di lib/kpi-sheet.js. */

const auth = require('../lib/auth');
const { tulisKpiKeSheet } = require('../lib/kpi-sheet');

const MAX_BODY = 1024 * 1024;
const MAX_BATCH = 100;

function getSyncToken() {
  const nilai = String(process.env.KPI_SYNC_TOKEN || '').trim();
  return nilai.length >= 32 ? nilai : '';
}

function tokenValid(req) {
  const bearer = String((req.headers && req.headers.authorization) || '').replace(/^Bearer\s+/i, '');
  const header = String((req.headers && req.headers['x-kpi-token']) || '');
  const token = bearer || header;
  return Boolean(getSyncToken() && token && auth.safeEqual(token, getSyncToken()));
}

module.exports = async (req, res) => {
  auth.noStore(res);

  if (!getSyncToken()) {
    res.status(503).json({ ok: false, error: 'Endpoint sync KPI belum dikonfigurasi (KPI_SYNC_TOKEN).' });
    return;
  }
  if (!tokenValid(req)) {
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  if (!auth.rateLimit('kpisync:' + auth.clientIp(req), 30, 60 * 1000)) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > MAX_BODY) {
      res.status(413).json({ ok: false, error: 'Body terlalu besar' });
      return;
    }
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ ok: false, error: 'Body JSON tidak valid' });
    return;
  }
  const periode = String(body.periode || '').trim();
  if (!/^\d{4}-\d{2}$/.test(periode)) {
    res.status(400).json({ ok: false, error: 'periode harus format YYYY-MM' });
    return;
  }
  if (!Array.isArray(body.data) || !body.data.length || body.data.length > MAX_BATCH) {
    res.status(400).json({ ok: false, error: 'data harus array 1-' + MAX_BATCH + ' baris' });
    return;
  }

  const sumber = String(body.source_system || 'HR_APP').slice(0, 60);
  try {
    const hasil = await tulisKpiKeSheet(periode, body.data, sumber);
    res.status(200).json({
      ok: true,
      periode: periode,
      batch: String(body.batch || ''),
      diterima: hasil.rows.length,
      written: hasil.written,
      added: hasil.added,
      updated: hasil.updated
    });
  } catch (e) {
    res.status(e.status || 502).json({ ok: false, error: e.message || 'Gagal menulis ke Sheet' });
  }
};
