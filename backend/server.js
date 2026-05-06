require('dotenv').config();

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const { connectDB } = require('./config/db');
const routes = require('./routes');
const { shutdownOcr } = require('./services/ocrService');

const app = express();

// ─── Rate limiters (no external package) ────────────────────────────────────
function createRateLimiter(opts) {
  const windowMs = opts.windowMs || 60000;
  const max = opts.max || 30;
  const message = opts.message || 'Too many requests.';
  const store = new Map();
  return function rateLimiter(req, res, next) {
    const fwd = req.headers['x-forwarded-for'] || '';
    const ip = fwd.split(',')[0].trim() || req.ip || 'unknown';
    const now = Date.now();
    let record = store.get(ip);
    if (!record || now > record.resetAt) {
      record = { count: 0, resetAt: now + windowMs };
      store.set(ip, record);
    }
    record.count += 1;
    if (record.count > max) return res.status(429).json({ detail: message });
    next();
  };
}

const loginLimiter = createRateLimiter({ windowMs: 15 * 60000, max: 10, message: 'Too many login attempts. Try again in 15 minutes.' });
const verifyLimiter = createRateLimiter({ windowMs: 60000, max: 60, message: 'Too many verification requests.' });
const uploadLimiter = createRateLimiter({ windowMs: 60000, max: 20, message: 'Too many upload requests.' });

// ─── Middleware ───────────────────────────────────────────────────────────────
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3000';
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // non-browser / curl
    const allowed = corsOrigin === '*' ? true : corsOrigin.split(',').map(s => s.trim()).includes(origin);
    cb(null, allowed ? origin : new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('tiny'));

// Apply rate limiters
app.use('/api/auth/login', loginLimiter);
app.use('/verify-qr', verifyLimiter);
app.use('/upload-cnic', uploadLimiter);
app.use('/decode-qr-image', uploadLimiter);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use(routes);

// ─── Global error handler ────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  const status = err.status || 500;
  const detail = process.env.NODE_ENV === 'production' ? 'Internal server error.' : err.message || 'Internal server error.';
  res.status(status).json({ detail });
});

// ─── Scheduled QR cleanup ────────────────────────────────────────────────────
function scheduleQrCleanup() {
  const HOUR_MS = 60 * 60 * 1000;
  async function runCleanup() {
    try {
      const QRCode = require('./models/QRCode');
      const now = new Date();
      const result = await QRCode.updateMany(
        { expires_at: { $lt: now }, is_active: true },
        { $set: { is_active: false, sync_status: 'expired' } }
      );
      if (result.modifiedCount > 0) console.log('[Cron] Deactivated ' + result.modifiedCount + ' expired QR codes.');
    } catch (err) {
      console.error('[Cron] QR cleanup error:', err.message);
    }
  }
  setTimeout(runCleanup, 5000);
  return setInterval(runCleanup, HOUR_MS);
}

// ─── Seed super admin ────────────────────────────────────────────────────────
async function seedSuperAdmin() {
  const User = require('./models/User');
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const name = process.env.SUPER_ADMIN_NAME || 'Super Admin';

  if (!email || !password) {
    console.log('[Seed] SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD not set — skipping super admin seed.');
    return;
  }

  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      // Ensure it has the right role
      if (existing.role !== 'super_admin') {
        existing.role = 'super_admin';
        await existing.save();
        console.log('[Seed] Updated existing user to super_admin:', email);
      } else {
        console.log('[Seed] Super admin already exists:', email);
      }
      return;
    }
    await User.create({ name, email: email.toLowerCase(), password, role: 'super_admin', organization_name: 'System' });
    console.log('[Seed] Super admin created:', email);
  } catch (err) {
    console.error('[Seed] Super admin seed error:', err.message);
  }
}

const PORT = Number(process.env.PORT) || 8000;

async function start() {
  try {
    await connectDB();
    await seedSuperAdmin();

    const server = app.listen(PORT, () => {
      console.log('');
      console.log('CNIC VerificationPro started');
      console.log('Listening on http://0.0.0.0:' + PORT);
      console.log('CORS origin: ' + corsOrigin);
      console.log('');
    });

    const cleanupTimer = scheduleQrCleanup();

    const shutdown = async (signal) => {
      console.log('\nReceived ' + signal + ', shutting down...');
      clearInterval(cleanupTimer);
      server.close(() => console.log('HTTP server closed.'));
      await shutdownOcr();
      const mongoose = require('mongoose');
      await mongoose.connection.close();
      process.exit(0);
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
