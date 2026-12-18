'use strict';

const auth = require('../lib/auth');

module.exports = async (req, res) => {
  auth.noStore(res);

  if (req.method !== 'GET') {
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

  const sesi = auth.verifySession(req);
  if (!sesi) {
    res.status(401).json({ ok: false, error: 'Unauthorized' });
    return;
  }
  res.status(200).json({ ok: true, exp: sesi.exp });
};
