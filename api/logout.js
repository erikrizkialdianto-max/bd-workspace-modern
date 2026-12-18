'use strict';

const auth = require('../lib/auth');

module.exports = async (req, res) => {
  auth.noStore(res);

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  res.setHeader('Set-Cookie', auth.clearCookie(req));
  res.status(200).json({ ok: true });
};
