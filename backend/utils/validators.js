function normalizeCnic(input) {
  if (!input) return '';
  return String(input).replace(/[^0-9]/g, '');
}

function isValidCnic(input) {
  return /^\d{13}$/.test(normalizeCnic(input));
}

function pickClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

module.exports = { normalizeCnic, isValidCnic, pickClientIp };
