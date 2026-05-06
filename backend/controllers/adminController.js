const bcrypt = require('bcryptjs');
const { signAdminToken } = require('../middleware/auth');

// POST /api/admin/login
//
// The frontend currently uses a hardcoded prompt() password ("admin"). This
// endpoint provides a real auth path: post { password }, get back a JWT.
// Configure the password via ADMIN_PASSWORD in .env (or
// ADMIN_PASSWORD_HASH for a bcrypt hash, recommended in production).
async function login(req, res) {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ detail: 'Password required.' });

  const hash = process.env.ADMIN_PASSWORD_HASH;
  const plain = process.env.ADMIN_PASSWORD || 'admin';

  let ok = false;
  if (hash) {
    try {
      ok = await bcrypt.compare(password, hash);
    } catch {
      ok = false;
    }
  } else {
    ok = password === plain;
  }

  if (!ok) return res.status(401).json({ detail: 'Invalid password.' });

  const token = signAdminToken({ role: 'admin' });
  return res.json({ token, expires_in: '12h' });
}

module.exports = { login };
