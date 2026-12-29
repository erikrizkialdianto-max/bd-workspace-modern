'use strict';

/* Penulisan KPI ke tab KPI_CakraHR di Google Sheet lewat Apps Script.
 * Dipakai bersama oleh /api/kpi-sync (push dari CakraHR) dan
 * /api/kpi-refresh (tarik dari CakraHR oleh server BD). */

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

/* Tulis baris KPI (format payload CakraHR) ke tab KPI_CakraHR via Apps Script.
 * Mencoba token aktif lalu token lama bila ditolak. Mengembalikan ringkasan
 * {written, added, updated} dari Apps Script. */
async function tulisKpiKeSheet(periode, dataRows, sumber) {
  const url = process.env.ILG_WEBAPP_URL;
  const sheetId = process.env.ILG_SHEET_ID || '';
  const tokens = [process.env.ILG_API_TOKEN, process.env.ILG_API_TOKEN_OLD].filter(Boolean);
  if (!url || !tokens.length) {
    const err = new Error('Server belum dikonfigurasi (ILG_WEBAPP_URL / ILG_API_TOKEN).');
    err.status = 500;
    throw err;
  }
  const rows = dataRows
    .filter(item => item && typeof item === 'object' && String(item.nik || '').trim() !== '')
    .map(item => petakanBaris(periode, item, sumber));
  if (!rows.length) {
    const err = new Error('Tidak ada baris berisi NIK');
    err.status = 400;
    throw err;
  }
  let lastError = 'Gagal menghubungi Apps Script';
  for (const token of tokens) {
    try {
      const { json } = await kirim(url, token, sheetId, { table: 'KPI_CakraHR', rows: rows });
      if (json && json.ok === false) {
        const err = new Error(String(json.error || 'Apps Script menolak penulisan'));
        err.tokenSalah = /token/i.test(err.message);
        throw err;
      }
      return { rows: rows, written: json.written, added: json.added, updated: json.updated };
    } catch (e) {
      lastError = e && e.message ? e.message : lastError;
      if (!(e && e.tokenSalah)) break;
    }
  }
  const err = new Error(lastError);
  err.status = 502;
  throw err;
}

module.exports = { petakanBaris, tulisKpiKeSheet, formatWib };
