const jwt = require('jsonwebtoken');

function getSecret() {
  return process.env.JWT_SECRET || 'supersecret';
}

function parseCookieToken(req) {
  const cookieHeader = req.headers.cookie || '';
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const [key, ...rest] = pair.trim().split('=');
    if (key.trim() === 'token') return rest.join('=').trim();
  }
  return null;
}

// Main auth middleware — reads JWT from httpOnly cookie
// decoded payload: { id, role, email, organization_id }
function requireAuth(req, res, next) {
  const token = parseCookieToken(req);
  if (!token) return res.status(401).json({ detail: 'Not authenticated.' });
  try {
    const decoded = jwt.verify(token, getSecret());
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ detail: 'Invalid or expired session.' });
  }
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'super_admin') {
    return res.status(403).json({ detail: 'Super admin access required.' });
  }
  next();
}

function signAdminToken(payload = {}, expiresIn = '12h') {
  return jwt.sign(payload, getSecret(), { expiresIn });
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, next);
}

module.exports = { requireAuth, requireSuperAdmin, signAdminToken, requireAdmin };
