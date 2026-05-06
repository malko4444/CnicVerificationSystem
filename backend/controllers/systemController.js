const Citizen = require('../models/Citizen');
const QRCodeModel = require('../models/QRCode');
const Vendor = require('../models/Vendor');
const VerificationLog = require('../models/VerificationLog');

// GET /  (system info + headline stats, matching the Python "home" endpoint)
async function home(_req, res) {
  try {
    const now = new Date();
    const [total_citizens, active_qr_codes, used_qr_codes, total_qr_generated] = await Promise.all([
      Citizen.countDocuments({}),
      QRCodeModel.countDocuments({ is_active: true, expires_at: { $gt: now } }),
      QRCodeModel.countDocuments({ used_at: { $ne: null } }),
      QRCodeModel.countDocuments({}),
    ]);

    return res.json({
      system: 'CNIC QR Verification System',
      version: '1.0.0',
      features: ['CNIC Extraction', 'QR Generation', 'One-Time Verification', 'Offline Support'],
      stats: { total_citizens, active_qr_codes, used_qr_codes, total_qr_generated },
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// GET /health
async function health(_req, res) {
  return res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    system: 'CNIC QR Verification System (Node)',
    features: [
      'CNIC Text Extraction',
      'QR Code Generation',
      'One-Time Verification',
      'Offline Support',
      'Vendor Management',
      'Audit Logging',
      'Sync Capabilities',
      'QR Image Decoding',
    ],
    dependencies: {
      // Python YOLO/EasyOCR are not used in this Node implementation. We
      // expose these flags for frontend compatibility.
      yolo_available: false,
      easyocr_available: false,
      tesseractjs_available: true,
      jsqr_available: true,
    },
  });
}

// GET /api/verification-logs
async function verificationLogs(req, res) {
  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
  const { vendor_id } = req.query;

  try {
    const filter = vendor_id ? { vendor_id } : {};
    const logs = await VerificationLog.find(filter)
      .sort({ verified_at: -1 })
      .limit(limit)
      .lean();

    // Join citizen names so the frontend can show "Verified - Ali" style entries.
    const cnics = [...new Set(logs.map((l) => l.cnic).filter(Boolean))];
    const citizens = await Citizen.find({ cnic: { $in: cnics } })
      .select('cnic name father_name')
      .lean();
    const byCnic = new Map(citizens.map((c) => [c.cnic, c]));

    const enriched = logs.map((l) => ({
      ...l,
      name: byCnic.get(l.cnic)?.name,
      father_name: byCnic.get(l.cnic)?.father_name,
    }));

    return res.json(enriched);
  } catch (err) {
    return res.status(500).json({ detail: `Error retrieving verification logs: ${err.message}` });
  }
}

// GET /api/dashboard-stats
async function dashboardStats(_req, res) {
  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);

    const [
      total_citizens,
      active_qr_codes,
      total_qr_generated,
      used_qr_codes,
      expired_qr_codes,
      offline_generated,
      pending_sync,
      recent_verifications,
      active_vendors,
      breakdown,
    ] = await Promise.all([
      Citizen.countDocuments({}),
      QRCodeModel.countDocuments({ is_active: true, expires_at: { $gt: now } }),
      QRCodeModel.countDocuments({}),
      QRCodeModel.countDocuments({ used_at: { $ne: null } }),
      QRCodeModel.countDocuments({ expires_at: { $lt: now } }),
      QRCodeModel.countDocuments({ offline_generated: true }),
      QRCodeModel.countDocuments({ sync_status: 'pending' }),
      VerificationLog.countDocuments({ verified_at: { $gt: dayAgo } }),
      Vendor.countDocuments({ is_active: true }),
      VerificationLog.aggregate([
        { $group: { _id: '$verification_result', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        { $project: { _id: 0, verification_result: '$_id', count: 1 } },
      ]),
    ]);

    const success_rate =
      total_qr_generated > 0
        ? Math.round((used_qr_codes / total_qr_generated) * 10000) / 100
        : 0;

    return res.json({
      citizens: { total_registered: total_citizens },
      qr_codes: {
        total_generated: total_qr_generated,
        active: active_qr_codes,
        used: used_qr_codes,
        expired: expired_qr_codes,
        offline_generated,
        pending_sync,
        success_rate,
      },
      verifications: {
        recent_24h: recent_verifications,
        results_breakdown: breakdown,
      },
      vendors: { active_count: active_vendors },
      last_updated: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ detail: `Error retrieving dashboard stats: ${err.message}` });
  }
}

module.exports = { home, health, verificationLogs, dashboardStats };
