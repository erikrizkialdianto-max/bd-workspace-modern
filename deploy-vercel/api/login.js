'use strict';

const auth = require('../lib/auth');

function bacaBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > 4096) throw new Error('Body terlalu besar');
    return JSON.parse(req.body);
  }
  return {};
}

module.exports = async (req, res) => {
  auth.noStore(res);

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  if (!auth.isConfigured()) {
    res.status(503).json({
      ok: false,
      error: 'Server belum dikonfigurasi (ILG_ACCESS_PASSWORD / ILG_SESSION_SECRET).'
    });
    return;
  }

  const ip = auth.clientIp(req);
  if (!auth.rateLimit('login:' + ip, 8, 10 * 60 * 1000)) {
    res.setHeader('Retry-After', '600');
    res.status(429).json({ ok: false, error: 'Terlalu banyak percobaan. Coba lagi nanti.' });
    return;
  }

  let body;
  try {
    body = bacaBody(req);
  } catch (e) {
    res.status(400).json({ ok: false, error: 'Body tidak valid' });
    return;
  }

  const password = String((body && body.password) || '');
  if (!auth.verifyPassword(password)) {
    // Jeda kecil agar tebakan beruntun tidak cepat.
    await new Promise(resolve => setTimeout(resolve, 200));
    res.status(401).json({ ok: false, error: 'Kata sandi salah' });
    return;
  }

  res.setHeader('Set-Cookie', auth.sessionCookie(req));
  res.status(200).json({ ok: true });
};
