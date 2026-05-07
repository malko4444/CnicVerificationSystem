'use strict';
const Citizen = require('../models/Citizen');
const QRCodeModel = require('../models/QRCode');
const Vendor = require('../models/Vendor');
const VerificationLog = require('../models/VerificationLog');
const Organization = require('../models/Organization');
const { PLANS } = require('../config/plans');

function orgFilter(req) {
  if (req.user && req.user.role !== 'super_admin' && req.user.organization_id) {
    return { organization_id: req.user.organization_id };
  }
  return {};
}

function getOrgId(req) {
  return req.user?.organization_id || null;
}

// GET /
async function home(_req, res) {
  try {
    const now = new Date();
    const [total_citizens, active_qr_codes, used_qr_codes, total_qr_generated] = await Promise.all([
      Citizen.countDocuments({}),
      QRCodeModel.countDocuments({ is_active: true, expires_at: { $gt: now } }),
      QRCodeModel.countDocuments({ used_at: { $ne: null } }),
      QRCodeModel.countDocuments({}),
    ]);
    return res.json({ system: 'CNIC QR Verification System', version: '2.0.0', features: ['CNIC Extraction', 'QR Generation', 'One-Time Verification', 'Offline Support', 'Multi-Tenancy', 'SaaS Billing'], stats: { total_citizens, active_qr_codes, used_qr_codes, total_qr_generated } });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// GET /health
async function health(_req, res) {
  return res.json({ status: 'healthy', timestamp: new Date().toISOString(), version: '2.0.0', system: 'CNIC QR Verification System (Node)', features: ['CNIC Text Extraction', 'QR Code Generation', 'One-Time Verification', 'Offline Support', 'Vendor Management', 'Audit Logging', 'Sync Capabilities', 'QR Image Decoding', 'Multi-Tenancy', 'SaaS Billing'], dependencies: { yolo_available: false, easyocr_available: false, tesseractjs_available: true, jsqr_available: true } });
}

// GET /api/verification-logs
async function verificationLogs(req, res) {
  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
  const { vendor_id } = req.query;
  try {
    const filter = { ...orgFilter(req) };
    if (vendor_id) filter.vendor_id = vendor_id;
    const logs = await VerificationLog.find(filter).sort({ verified_at: -1 }).limit(limit).lean();

    const cnics = [...new Set(logs.map((l) => l.cnic).filter(Boolean))];
    const citizens = await Citizen.find({ cnic: { $in: cnics } }).select('cnic name father_name').lean();
    const byCnic = new Map(citizens.map((c) => [c.cnic, c]));

    const enriched = logs.map((l) => ({ ...l, name: byCnic.get(l.cnic)?.name, father_name: byCnic.get(l.cnic)?.father_name }));
    return res.json(enriched);
  } catch (err) {
    return res.status(500).json({ detail: `Error retrieving verification logs: ${err.message}` });
  }
}

// GET /api/dashboard-stats
async function dashboardStats(req, res) {
  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
    const orgId = getOrgId(req);
    const filter = orgFilter(req);

    const [
      total_citizens, active_qr_codes, total_qr_generated, used_qr_codes,
      expired_qr_codes, offline_generated, pending_sync, recent_verifications,
      active_vendors, breakdown,
    ] = await Promise.all([
      Citizen.countDocuments(filter),
      QRCodeModel.countDocuments({ ...filter, is_active: true, expires_at: { $gt: now } }),
      QRCodeModel.countDocuments(filter),
      QRCodeModel.countDocuments({ ...filter, used_at: { $ne: null } }),
      QRCodeModel.countDocuments({ ...filter, expires_at: { $lt: now } }),
      QRCodeModel.countDocuments({ ...filter, offline_generated: true }),
      QRCodeModel.countDocuments({ ...filter, sync_status: 'pending' }),
      VerificationLog.countDocuments({ ...filter, verified_at: { $gt: dayAgo } }),
      Vendor.countDocuments({ ...filter, is_active: true }),
      VerificationLog.aggregate([
        ...(orgId ? [{ $match: { organization_id: orgId } }] : []),
        { $group: { _id: '$verification_result', count: { $sum: 1 } } },
        { $sort: { count: -1 } }, { $limit: 5 },
        { $project: { _id: 0, verification_result: '$_id', count: 1 } },
      ]),
    ]);

    const success_rate = total_qr_generated > 0 ? Math.round((used_qr_codes / total_qr_generated) * 10000) / 100 : 0;

    // Include org plan/usage info
    let plan_info = null;
    if (orgId) {
      const org = await Organization.findById(orgId).lean();
      if (org) {
        const planDef = PLANS[org.plan] || PLANS.trial;
        plan_info = {
          plan: org.plan,
          plan_status: org.plan_status,
          trial_ends_at: org.trial_ends_at,
          usage: org.usage,
          limits: planDef.limits,
        };
      }
    }

    return res.json({
      citizens: { total_registered: total_citizens },
      qr_codes: { total_generated: total_qr_generated, active: active_qr_codes, used: used_qr_codes, expired: expired_qr_codes, offline_generated, pending_sync, success_rate },
      verifications: { recent_24h: recent_verifications, results_breakdown: breakdown },
      vendors: { active_count: active_vendors },
      plan_info,
      last_updated: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ detail: `Error retrieving dashboard stats: ${err.message}` });
  }
}

module.exports = { home, health, verificationLogs, dashboardStats };
