'use strict';

/* Sesi login sederhana untuk deployment statis + Vercel Functions.
 *
 * - Password disimpan di Environment Variable ILG_ACCESS_PASSWORD.
 * - Cookie sesi ditandatangani HMAC-SHA256 dengan ILG_SESSION_SECRET.
 * - Tidak ada token/secret yang dikirim ke browser.
 * - Bila salah satu Environment Variable belum diisi, API menolak semua
 *   permintaan (fail closed) agar tidak pernah terbuka tanpa sengaja.
 */

const crypto = require('crypto');

const COOKIE_NAME = 'bd_session';
const SESSION_TTL = 8 * 60 * 60; // 8 jam

function getSecret() {
  const nilai = String(process.env.ILG_SESSION_SECRET || '').trim();
  return nilai.length >= 32 ? nilai : '';
}

function getPassword() {
  return String(process.env.ILG_ACCESS_PASSWORD || '');
}

function isConfigured() {
  return Boolean(getSecret() && getPassword().length >= 16);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function verifyPassword(input) {
  const password = getPassword();
  return password.length >= 16 && safeEqual(input, password);
}

function sign(payload) {
  return crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

function newSession() {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL;
  const payload = 'v1.' + exp;
  return { value: payload + '.' + sign(payload), exp };
}

function parseCookies(header) {
  const hasil = {};
  String(header || '').split(';').forEach(bagian => {
    const idx = bagian.indexOf('=');
    if (idx < 0) return;
    const nama = bagian.slice(0, idx).trim();
    if (!nama) return;
    hasil[nama] = bagian.slice(idx + 1).trim();
  });
  return hasil;
}

function verifySession(req) {
  if (!getSecret()) return null;
  const raw = parseCookies(req.headers && req.headers.cookie)[COOKIE_NAME];
  if (!raw) return null;
  const bagian = String(raw).split('.');
  if (bagian.length !== 3 || bagian[0] !== 'v1') return null;
  const exp = Number(bagian[1]);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return null;
  const payload = bagian[0] + '.' + bagian[1];
  if (!safeEqual(bagian[2], sign(payload))) return null;
  return { exp };
}

function cookieSuffix(req) {
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || '')
    .split(',')[0].trim();
  const secure = proto === 'https' || process.env.VERCEL === '1';
  return '; Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
}

function sessionCookie(req) {
  const sesi = newSession();
  return COOKIE_NAME + '=' + sesi.value + '; Max-Age=' + SESSION_TTL + cookieSuffix(req);
}

function clearCookie(req) {
  return COOKIE_NAME + '=; Max-Age=0' + cookieSuffix(req);
}

function noStore(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function requireSession(req, res) {
  if (!isConfigured()) {
    noStore(res);
    res.status(503).json({
      ok: false,
      error: 'Server belum dikonfigurasi (ILG_ACCESS_PASSWORD / ILG_SESSION_SECRET).'
    });
    return false;
  }
  if (!verifySession(req)) {
    noStore(res);
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return false;
  }
  return true;
}

function clientIp(req) {
  const forwarded = String((req.headers && req.headers['x-forwarded-for']) || '')
    .split(',')[0].trim();
  return forwarded || (req.socket && req.socket.remoteAddress) || 'unknown';
}

/* Rate limit in-memory. Di serverless batas ini per instance, tetapi tetap
 * mencegah pengiriman ribuan permintaan beruntun dari satu sumber. */
const buckets = new Map();

function rateLimit(key, maks, jendelaMs) {
  const sekarang = Date.now();
  const lama = (buckets.get(key) || []).filter(t => sekarang - t < jendelaMs);
  if (lama.length >= maks) {
    buckets.set(key, lama);
    return false;
  }
  lama.push(sekarang);
  buckets.set(key, lama);
  if (buckets.size > 5000) {
    buckets.forEach((v, k) => {
      if (!v.length || sekarang - v[v.length - 1] > jendelaMs) buckets.delete(k);
    });
  }
  return true;
}

module.exports = {
  safeEqual,
  COOKIE_NAME,
  SESSION_TTL,
  isConfigured,
  verifyPassword,
  verifySession,
  sessionCookie,
  clearCookie,
  noStore,
  requireSession,
  clientIp,
  rateLimit
};
