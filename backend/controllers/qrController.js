const Citizen = require('../models/Citizen');
const QRCode = require('../models/QRCode');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const VerificationLog = require('../models/VerificationLog');
const {
  generateUniqueCode,
  createQrPayload,
  generateQrImageBase64,
  decodeQrFromImage,
} = require('../services/qrService');
const { isValidCnic, normalizeCnic, pickClientIp } = require('../utils/validators');

async function cleanupExpiredQrCodes() {
  const now = new Date();
  await QRCode.updateMany(
    { expires_at: { $lt: now }, is_active: true },
    { $set: { is_active: false } }
  );
}

// Shared logic for both /generate-qr and /generate-offline-qr.
async function generateQrCommon(req, res, { offline }) {
  const {
    cnic: rawCnic,
    event_id = null,
    validity_hours = 24,
    purpose = 'general',
  } = req.body || {};

  const cnic = normalizeCnic(rawCnic);
  if (!isValidCnic(cnic)) {
    return res.status(400).json({ detail: 'Invalid CNIC format. Must be 13 digits.' });
  }
  const validityHours = Number(validity_hours) || 24;
  // Normalise event_id: treat empty string as null
  const eventId = event_id || null;

  await cleanupExpiredQrCodes();

  try {
    if (!offline) {
      const citizen = await Citizen.findOne({ cnic }).lean();
      if (!citizen) {
        return res.status(404).json({ detail: 'CNIC not found. Please save the citizen first.' });
      }
    }

    if (!offline) {
      // Reuse an active QR for the SAME citizen AND same event.
      // This means each (cnic, event_id) pair gets its own unique QR code.
      const existing = await QRCode.findOne({
        cnic,
        event_id: eventId,
        is_active: true,
        expires_at: { $gt: new Date() },
        used_at: null,
      }).lean();

      if (existing) {
        const payload = createQrPayload({
          qrCode: existing.qr_code,
          cnic,
          expiresAt: existing.expires_at,
          eventId: eventId,
        });
        const qr_image_base64 = await generateQrImageBase64(payload);

        // Fetch event name for the response
        let event_name = null;
        if (eventId) {
          const ev = await Event.findOne({ event_id: eventId }).lean();
          event_name = ev ? ev.event_name : null;
        }

        return res.json({
          qr_code: existing.qr_code,
          qr_image_base64,
          expires_at: existing.expires_at.toISOString(),
          cnic,
          purpose: existing.purpose,
          event_id: eventId,
          event_name,
          reused: true,
        });
      }
    }

    const unique = generateUniqueCode();
    const expiresAt = new Date(Date.now() + validityHours * 3600 * 1000);

    await QRCode.create({
      qr_code: unique,
      cnic,
      event_id: eventId,
      purpose,
      expires_at: expiresAt,
      sync_status: offline ? 'pending' : 'synced',
      offline_generated: Boolean(offline),
      is_active: true,
    });

    const payload = createQrPayload({ qrCode: unique, cnic, expiresAt, eventId });
    const qr_image_base64 = await generateQrImageBase64(payload);

    // Fetch event name for the response
    let event_name = null;
    if (eventId) {
      const ev = await Event.findOne({ event_id: eventId }).lean();
      event_name = ev ? ev.event_name : null;
    }

    return res.json({
      qr_code: unique,
      qr_image_base64,
      expires_at: expiresAt.toISOString(),
      cnic,
      purpose,
      event_id: eventId,
      event_name,
      reused: false,
    });
  } catch (err) {
    console.error('generate-qr error:', err);
    return res.status(500).json({
      detail: `Error generating QR code: ${err.message}`,
    });
  }
}

// POST /generate-qr
async function generateQr(req, res) {
  return generateQrCommon(req, res, { offline: false });
}

// POST /generate-offline-qr
async function generateOfflineQr(req, res) {
  return generateQrCommon(req, res, { offline: true });
}

// POST /verify-qr
async function verifyQr(req, res) {
  const { qr_code: input, vendor_id = null } = req.body || {};
  if (!input) return res.status(400).json({ detail: 'qr_code is required.' });

  // Either a JSON payload (preferred) or the bare code itself.
  let qrCode = null;
  try {
    const parsed = JSON.parse(input);
    if (parsed && typeof parsed === 'object' && parsed.code) qrCode = parsed.code;
  } catch {
    /* not JSON, fall through */
  }
  if (!qrCode) qrCode = String(input).trim();
  if (!qrCode) return res.status(400).json({ detail: 'Invalid QR code format' });

  const ip_address = pickClientIp(req);

  try {
    const record = await QRCode.findOne({ qr_code: qrCode });

    if (!record) {
      await VerificationLog.create({
        qr_code: qrCode,
        vendor_id,
        cnic: 'unknown',
        verification_result: 'QR_NOT_FOUND',
        ip_address,
      });
      return res.json({ valid: false, message: 'QR code not found or invalid' });
    }

    const now = new Date();

    if (now > record.expires_at) {
      record.is_active = false;
      await record.save();
      await VerificationLog.create({
        qr_code: qrCode,
        vendor_id,
        cnic: record.cnic,
        verification_result: 'EXPIRED',
        ip_address,
      });
      return res.json({ valid: false, message: 'QR code has expired' });
    }

    if (!record.is_active) {
      await VerificationLog.create({
        qr_code: qrCode,
        vendor_id,
        cnic: record.cnic,
        verification_result: 'INACTIVE',
        ip_address,
      });
      return res.json({ valid: false, message: 'QR code is no longer active' });
    }

    // Fetch citizen info (needed for both already-used and success paths)
    const citizen = await Citizen.findOne({ cnic: record.cnic }).lean();

    // Fetch event name if QR is linked to an event
    let event_name = null;
    if (record.event_id) {
      const ev = await Event.findOne({ event_id: record.event_id }).lean();
      event_name = ev ? ev.event_name : null;
    }

    if (record.used_at) {
      // QR was already scanned -- return a clear "already entered" response
      await VerificationLog.create({
        qr_code: qrCode,
        vendor_id,
        cnic: record.cnic,
        verification_result: 'ALREADY_USED',
        ip_address,
      });
      return res.json({
        valid: false,
        already_entered: true,
        cnic: record.cnic,
        name: citizen ? citizen.name : null,
        father_name: citizen ? citizen.father_name : null,
        birth_date: citizen ? citizen.birth_date : null,
        purpose: record.purpose,
        event_id: record.event_id,
        event_name,
        expires_at: record.expires_at.toISOString(),
        used_at: record.used_at.toISOString(),
        message: 'This QR code was already scanned. Entry denied.',
      });
    }

    // Mark QR as used
    record.used_at = now;
    record.used_by_vendor = vendor_id;
    record.is_active = false;
    await record.save();

    // Update the EventRegistration to checked_in if this QR is tied to an event
    if (record.event_id) {
      try {
        await EventRegistration.findOneAndUpdate(
          { event_id: record.event_id, cnic: record.cnic },
          { $set: { status: 'checked_in', checked_in_at: now } }
        );
      } catch (regErr) {
        // Non-fatal: log but don't fail the response
        console.error('Failed to update EventRegistration on gate scan:', regErr.message);
      }
    }

    await VerificationLog.create({
      qr_code: qrCode,
      vendor_id,
      cnic: record.cnic,
      verification_result: 'SUCCESS',
      ip_address,
    });

    return res.json({
      valid: true,
      already_entered: false,
      cnic: record.cnic,
      name: citizen ? citizen.name : null,
      father_name: citizen ? citizen.father_name : null,
      birth_date: citizen ? citizen.birth_date : null,
      purpose: record.purpose,
      event_id: record.event_id,
      event_name,
      expires_at: record.expires_at.toISOString(),
      used_at: now.toISOString(),
      message: 'QR code verified successfully',
    });
  } catch (err) {
    console.error('verify-qr error:', err);
    return res.status(500).json({ detail: `Error verifying QR code: ${err.message}` });
  }
}

// GET /api/qr-status/:qr_code
async function qrStatus(req, res) {
  const qrCode = req.params.qr_code;
  try {
    const record = await QRCode.findOne({ qr_code: qrCode }).lean();
    if (!record) return res.json({ exists: false, message: 'QR code not found' });

    const citizen = await Citizen.findOne({ cnic: record.cnic }).lean();

    const now = new Date();
    const is_expired = now > record.expires_at;
    const is_used = Boolean(record.used_at);
    const is_active = record.is_active && !is_expired && !is_used;

    return res.json({
      exists: true,
      qr_code: record.qr_code,
      cnic: record.cnic,
      name: citizen ? citizen.name : null,
      father_name: citizen ? citizen.father_name : null,
      birth_date: citizen ? citizen.birth_date : null,
      purpose: record.purpose,
      event_id: record.event_id,
      created_at: record.created_at,
      expires_at: record.expires_at,
      used_at: record.used_at,
      used_by_vendor: record.used_by_vendor,
      is_active,
      is_expired,
      is_used,
      offline_generated: record.offline_generated,
      sync_status: record.sync_status,
      message: is_active ? 'Active' : is_expired ? 'Expired' : is_used ? 'Used' : 'Inactive',
    });
  } catch (err) {
    return res.status(500).json({ detail: `Error checking QR status: ${err.message}` });
  }
}

// GET /api/qr-codes/:cnic
async function listQrCodesForCitizen(req, res) {
  const cnic = normalizeCnic(req.params.cnic);
  if (!isValidCnic(cnic)) return res.status(400).json({ detail: 'Invalid CNIC format' });

  try {
    const list = await QRCode.find({ cnic }).sort({ created_at: -1 }).lean();
    const now = new Date();
    const result = list.map((qr) => {
      const is_expired = now > qr.expires_at;
      const is_used = Boolean(qr.used_at);
      const is_active = qr.is_active && !is_expired && !is_used;
      return {
        qr_code: qr.qr_code,
        purpose: qr.purpose,
        event_id: qr.event_id,
        created_at: qr.created_at,
        expires_at: qr.expires_at,
        used_at: qr.used_at,
        used_by_vendor: qr.used_by_vendor,
        is_active,
        is_expired,
        is_used,
        offline_generated: qr.offline_generated,
        sync_status: qr.sync_status,
        status: is_active ? 'Active' : is_expired ? 'Expired' : is_used ? 'Used' : 'Inactive',
      };
    });
    return res.json({ qr_codes: result, total_count: result.length });
  } catch (err) {
    return res.status(500).json({ detail: `Error retrieving QR codes: ${err.message}` });
  }
}

// POST /sync-offline-data
async function syncOfflineData(_req, res) {
  try {
    const pending = await QRCode.find({
      $or: [{ sync_status: 'pending' }, { offline_generated: true }],
    });

    let synced = 0;
    let invalid = 0;
    for (const qr of pending) {
      const exists = await Citizen.exists({ cnic: qr.cnic });
      if (exists) {
        qr.sync_status = 'synced';
        synced++;
      } else {
        qr.sync_status = 'invalid';
        qr.is_active = false;
        invalid++;
      }
      await qr.save();
    }

    return res.json({
      message: 'Offline data synchronization completed',
      synced_qr_codes: synced,
      invalid_qr_codes: invalid,
      total_processed: synced + invalid,
    });
  } catch (err) {
    return res.status(500).json({ detail: `Error during synchronization: ${err.message}` });
  }
}

// DELETE /api/cleanup-expired-qr
async function cleanupExpired(_req, res) {
  try {
    const now = new Date();
    const expired = await QRCode.countDocuments({
      expires_at: { $lt: now },
      is_active: true,
    });
    await QRCode.updateMany(
      { expires_at: { $lt: now }, is_active: true },
      { $set: { is_active: false, sync_status: 'expired' } }
    );
    return res.json({
      message: `Cleanup completed. ${expired} expired QR codes deactivated.`,
      expired_count: expired,
    });
  } catch (err) {
    return res.status(500).json({ detail: `Error during cleanup: ${err.message}` });
  }
}

// POST /decode-qr-image
async function decodeQrImage(req, res) {
  if (!req.file) return res.status(400).json({ detail: 'No image file uploaded.' });
  try {
    const fs = require('fs/promises');
    const buffer = await fs.readFile(req.file.path);
    const decoded = await decodeQrFromImage(buffer);

    if (!decoded) {
      return res.status(422).json({ decoded: false, message: 'No QR code detected in the image.' });
    }

    let payload = null;
    try {
      payload = JSON.parse(decoded);
    } catch {
      payload = null;
    }

    return res.json({ decoded: true, raw: decoded, payload });
  } catch (err) {
    console.error('decode-qr-image error:', err);
    return res.status(500).json({ detail: `Error decoding QR image: ${err.message}` });
  } finally {
    require('fs/promises').unlink(req.file.path).catch(() => {});
  }
}

module.exports = {
  generateQr,
  generateOfflineQr,
  verifyQr,
  qrStatus,
  listQrCodesForCitizen,
  syncOfflineData,
  cleanupExpired,
  decodeQrImage,
};
