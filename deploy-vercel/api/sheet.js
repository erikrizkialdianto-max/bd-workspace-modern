'use strict';

/* /api/sheet - proxy tulis ke Apps Script. Dilindungi sesi login.
 * Token & URL Apps Script HANYA ada di Environment Variable server:
 *   ILG_WEBAPP_URL, ILG_API_TOKEN, ILG_API_TOKEN_OLD (transisi), ILG_SHEET_ID
 * Browser tidak pernah menerima nilai-nilai ini.
 */

const auth = require('../lib/auth');

const MAX_BODY = 4 * 1024 * 1024; // batas aman di bawah limit body Vercel
const MAX_ROWS = 2000;
const TABEL_VALID = new Set([
  'Visits', 'Toko', 'Tukang', 'Produk', 'SalesKit', 'Checklist_SOP',
  'Monitor_Kompetitor', 'Prospek', 'Config', 'KPI_CakraHR'
]);

function bacaJson(text) {
  try { return JSON.parse(text); } catch (e) { return null; }
}

/* Ambil pesan dari halaman error HTML Apps Script agar tidak jadi error kabur. */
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
  // Apps Script membalas HTTP 200 walau token salah, jadi cek isi JSON juga.
  if (!r.ok || tokenSalah) {
    const err = new Error(pesan || 'Gagal menulis ke Apps Script');
    err.tokenSalah = tokenSalah;
    throw err;
  }
  return { text: text || '{"ok":false,"error":"respons kosong"}', json: j };
}

module.exports = async (req, res) => {
  auth.noStore(res);

  if (!auth.requireSession(req, res)) return;

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  if (!auth.rateLimit('sheet:' + auth.clientIp(req), 30, 60 * 1000)) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan' });
    return;
  }

  const panjangKlaim = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(panjangKlaim) && panjangKlaim > MAX_BODY) {
    res.status(413).json({ ok: false, error: 'Body terlalu besar' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > MAX_BODY) {
      res.status(413).json({ ok: false, error: 'Body terlalu besar' });
      return;
    }
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};

  if (Buffer.byteLength(JSON.stringify(body)) > MAX_BODY) {
    res.status(413).json({ ok: false, error: 'Body terlalu besar' });
    return;
  }
  if (body.table && !TABEL_VALID.has(String(body.table))) {
    res.status(400).json({ ok: false, error: 'Nama tabel tidak dikenal' });
    return;
  }
  if (body.rows !== undefined && !Array.isArray(body.rows)) {
    res.status(400).json({ ok: false, error: 'rows harus berupa array' });
    return;
  }
  if (Array.isArray(body.rows) && body.rows.length > MAX_ROWS) {
    res.status(413).json({ ok: false, error: 'Terlalu banyak baris dalam satu permintaan' });
    return;
  }
  if (Array.isArray(body.ids) && body.ids.length > MAX_ROWS) {
    res.status(413).json({ ok: false, error: 'Terlalu banyak ID dalam satu permintaan' });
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
      const { text } = await kirim(url, token, sheetId, body);
      res.status(200).setHeader('Content-Type', 'application/json').send(text);
      return;
    } catch (e) {
      lastError = e && e.message ? e.message : lastError;
      if (!(e && e.tokenSalah)) break;
    }
  }
  res.status(502).json({ ok: false, error: lastError });
};
