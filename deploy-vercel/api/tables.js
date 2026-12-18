'use strict';

/* /api/tables - proxy baca dari Apps Script (JSONP ?data=1).
 * Token Apps Script HANYA ada di server. Endpoint ini dilindungi sesi login.
 *
 * Transisi rotasi token: coba ILG_API_TOKEN dulu, lalu ILG_API_TOKEN_OLD.
 * Hapus ILG_API_TOKEN_OLD setelah Apps Script di-deploy dengan token baru.
 */

const auth = require('../lib/auth');

/* Cache in-memory per instance (30 dtk): Apps Script adalah bagian
 * terlambat, dan reload/retry beruntun tidak perlu menunggu ulang.
 * Abaikan dengan ?fresh=1 bila butuh data terbaru paksa. */
const CACHE_TTL_MS = 30 * 1000;
const cacheTabel = new Map();
function bacaCache(kunci, fresh) {
  if (fresh) return null;
  const ent = cacheTabel.get(kunci);
  return ent && (Date.now() - ent.at < CACHE_TTL_MS) ? ent.data : null;
}

const TABEL_VALID = new Set([
  'Visits', 'Toko', 'Tukang', 'Produk', 'SalesKit', 'Checklist_SOP',
  'Monitor_Kompetitor', 'Prospek', 'Config', 'KPI_CakraHR'
]);

function parseAppsScript(text) {
  const raw = String(text || '').trim();
  // Apps Script membalas halaman HTML saat script error (mis. properti belum diset).
  if (raw.charAt(0) === '<') {
    const judul = (raw.match(/<title>([^<]*)<\/title>/i) || [])[1] || 'Script error';
    const teks = raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
    throw new Error('Apps Script: ' + judul + ' - ' + teks.slice(0, 220));
  }
  const start = raw.indexOf('(');
  const end = raw.lastIndexOf(')');
  const body = (start >= 0 && end > start) ? raw.slice(start + 1, end) : raw;
  return JSON.parse(body);
}

async function ambilTabel(url, token, table) {
  const qs = new URLSearchParams({ data: '1', token: token, cb: 'ILGonData' });
  const r = await fetch(url + '?' + qs.toString(), { redirect: 'follow' });
  const text = await r.text();
  const json = parseAppsScript(text);
  if (!json || json.ok === false) {
    const err = new Error((json && json.error) || 'Akses ditolak');
    err.tokenSalah = /token/i.test(err.message);
    throw err;
  }
  let tables = json.tables || {};
  if (table) tables = { [table]: tables[table] || [] };
  return { ok: true, time: json.time || '', tables };
}

module.exports = async (req, res) => {
  auth.noStore(res);

  if (!auth.requireSession(req, res)) return;

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  if (!auth.rateLimit('tables:' + auth.clientIp(req), 120, 60 * 1000)) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({ ok: false, error: 'Terlalu banyak permintaan' });
    return;
  }

  const url = process.env.ILG_WEBAPP_URL;
  const tokens = [process.env.ILG_API_TOKEN, process.env.ILG_API_TOKEN_OLD].filter(Boolean);
  if (!url || !tokens.length) {
    res.status(500).json({ ok: false, error: 'Server belum dikonfigurasi (ILG_WEBAPP_URL / ILG_API_TOKEN).' });
    return;
  }

  const table = (req.query && req.query.table) || '';
  if (table && !TABEL_VALID.has(table)) {
    res.status(400).json({ ok: false, error: 'Nama tabel tidak dikenal' });
    return;
  }

  const kunciCache = table || 'ALL';
  const dariCache = bacaCache(kunciCache, req.query && req.query.fresh === '1');
  if (dariCache) {
    res.status(200).json(dariCache);
    return;
  }

  let lastError = 'Respons Apps Script tidak valid';
  for (const token of tokens) {
    try {
      const hasil = await ambilTabel(url, token, table);
      cacheTabel.set(kunciCache, { at: Date.now(), data: hasil });
      res.status(200).json(hasil);
      return;
    } catch (e) {
      lastError = e && e.message ? e.message : 'Gagal menghubungi Apps Script';
      // Token salah -> coba token berikutnya. Error lain -> berhenti.
      if (!(e && e.tokenSalah)) break;
    }
  }
  res.status(502).json({ ok: false, error: lastError });
};
