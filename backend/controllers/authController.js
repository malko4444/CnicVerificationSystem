'use strict';
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Organization = require('../models/Organization');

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
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

async function makeSlug(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'org';
  let slug = base;
  let i = 0;
  while (await Organization.exists({ slug })) {
    slug = `${base}-${++i}`;
  }
  return slug;
}

// POST /api/auth/signup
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
    if (existing) return res.status(409).json({ detail: 'Email already registered.' });

    const orgName = (organization_name || name).trim();
    const slug = await makeSlug(orgName);
    const org = await Organization.create({ name: orgName, slug });

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: 'organizer',
      organization_name: orgName,
      organization_id: org._id,
    });

    const token = signToken({ id: user._id, role: user.role, email: user.email, organization_id: org._id });
    setCookie(res, token);
    return res.status(201).json({ user, organization: org });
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
    if (!user || !user.is_active) return res.status(401).json({ detail: 'Invalid credentials.' });

    const ok = await user.comparePassword(password);
    if (!ok) return res.status(401).json({ detail: 'Invalid credentials.' });

    let org = null;
    if (user.organization_id) {
      org = await Organization.findById(user.organization_id).lean();
    }

    const token = signToken({ id: user._id, role: user.role, email: user.email, organization_id: user.organization_id || null });
    setCookie(res, token);
    return res.json({ user, organization: org });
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

    let organization = null;
    if (user.organization_id) {
      organization = await Organization.findById(user.organization_id).lean();
    }

    return res.json({ user, organization });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

module.exports = { signup, login, logout, me };
