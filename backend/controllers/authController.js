const jwt = require('jsonwebtoken');
const User = require('../models/User');

function getSecret() {
  return process.env.JWT_SECRET || 'supersecret';
}

function signToken(payload) {
  return jwt.sign(payload, getSecret(), { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

function setCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  });
}

// POST /api/auth/signup  (organizers only — super_admin is seeded)
async function signup(req, res) {
  const { name, email, password, organization_name } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ detail: 'name, email, and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ detail: 'Password must be at least 6 characters.' });
  }

  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ detail: 'Email already registered.' });
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: 'organizer',
      organization_name: (organization_name || '').trim(),
    });

    const token = signToken({ id: user._id, role: user.role, email: user.email });
    setCookie(res, token);
    return res.status(201).json({ user });
  } catch (err) {
    console.error('signup error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ detail: 'email and password are required.' });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || !user.is_active) {
      return res.status(401).json({ detail: 'Invalid credentials.' });
    }

    const ok = await user.comparePassword(password);
    if (!ok) {
      return res.status(401).json({ detail: 'Invalid credentials.' });
    }

    const token = signToken({ id: user._id, role: user.role, email: user.email });
    setCookie(res, token);
    return res.json({ user });
  } catch (err) {
    console.error('login error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/auth/logout
function logout(req, res) {
  res.clearCookie('token', { path: '/' });
  return res.json({ message: 'Logged out.' });
}

// GET /api/auth/me
async function me(req, res) {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) return res.status(404).json({ detail: 'User not found.' });
    delete user.password;
    return res.json({ user });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

module.exports = { signup, login, logout, me };
