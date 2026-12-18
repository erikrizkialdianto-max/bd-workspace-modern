'use strict';

/* /api/kpi-sync - penerima KPI bulanan dari aplikasi HR lain (mis. CakraHR).
 * POST JSON { source_system, periode: "YYYY-MM", batch, data: [...] }.
 * Auth: Bearer / X-KPI-Token dari env KPI_SYNC_TOKEN (server-to-server,
 * BUKAN cookie sesi). Fail-closed bila env belum diisi (>= 32 karakter).
 * Baris ditulis (upsert by ID = idempotency_key) ke tab KPI_CakraHR di
 * Google Sheet lewat Apps Script, sama seperti /api/sheet.
 */

const auth = require('../lib/auth');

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

function bacaJson(text) {
  try { return JSON.parse(text); } catch (e) { return null; }
}

function pesanHtml(text) {
  const raw = String(text || '');
  const judul = (raw.match(/<title>([^<]*)<\/title>/i) || [])[1] || 'Script error';
  const teks = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return 'Apps Script: ' + judul + ' - ' + teks.slice(0, 220);
}

async function kirim(url, token, sheetId, body) {
  const payload = JSON.stringify(Object.assign({}, body, { token: token, sheetId: sheetId }));
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: payload,
    redirect: 'follow'
  });
  const text = await r.text();
  const j = bacaJson(text);
  if (!j && /^\s*</.test(text)) throw new Error(pesanHtml(text));
  const pesan = (j && j.error) || (!r.ok ? 'HTTP ' + r.status : '');
  const tokenSalah = !!pesan && /token/i.test(String(pesan));
  if (!r.ok || tokenSalah) {
    const err = new Error(pesan || 'Gagal menulis ke Apps Script');
    err.tokenSalah = tokenSalah;
    throw err;
  }
  return { text: text || '{"ok":false,"error":"respons kosong"}', json: j };
}

/* Tanggal-jam lokal WIB yang terbaca, mis. "2026-12-17 09:41:00" (bukan ISO UTC). */
function formatWib(d) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false
  }).format(d);
}

function petakanBaris(periode, item, sumber) {
  const nik = String(item.nik || '').trim();
  return {
    ID: String(item.idempotency_key || (nik + '|' + periode)).trim(),
    Periode: periode,
    NIK: nik,
    Nama: String(item.nama || '').trim(),
    Hari_Kerja_Hadir: Number(item.hari_kerja_hadir || 0),
    Hari_Dinas_Luar: Number(item.hari_dinas_luar || 0),
    Total_Menit_Terlambat: Number(item.total_menit_terlambat || 0),
    Rata_Rata_KPI_Harian: Number(item.rata_rata_kpi_harian || 0),
    Skor_KPI_Final: Number(item.skor_kpi_final || 0),
    Status_Approval: String(item.status_approval || 'verified').trim(),
    Sumber: sumber,
    UpdatedAt: formatWib(new Date())
  };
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
  const rows = body.data
    .filter(item => item && typeof item === 'object' && String(item.nik || '').trim() !== '')
    .map(item => petakanBaris(periode, item, sumber));
  if (!rows.length) {
    res.status(400).json({ ok: false, error: 'Tidak ada baris berisi NIK' });
    return;
  }

  const url = process.env.ILG_WEBAPP_URL;
  const sheetId = process.env.ILG_SHEET_ID || '';
  const tokens = [process.env.ILG_API_TOKEN, process.env.ILG_API_TOKEN_OLD].filter(Boolean);
  if (!url || !tokens.length) {
    res.status(500).json({ ok: false, error: 'Server belum dikonfigurasi (ILG_WEBAPP_URL / ILG_API_TOKEN).' });
    return;
  }

  let lastError = 'Gagal menghubungi Apps Script';
  for (const token of tokens) {
    try {
      const { text, json } = await kirim(url, token, sheetId, { table: 'KPI_CakraHR', rows: rows });
      if (json && json.ok === false) {
        const err = new Error(String(json.error || 'Apps Script menolak penulisan'));
        err.tokenSalah = /token/i.test(err.message);
        throw err;
      }
      res.status(200).json({
        ok: true,
        periode: periode,
        batch: String(body.batch || ''),
        diterima: rows.length,
        written: json.written,
        added: json.added,
        updated: json.updated
      });
      return;
    } catch (e) {
      lastError = e && e.message ? e.message : lastError;
      if (!(e && e.tokenSalah)) break;
    }
  }
  res.status(502).json({ ok: false, error: lastError });
};
