'use strict';

const User = require('../models/User');

const Citizen = require('../models/Citizen');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const QRCode = require('../models/QRCode');
const { generateUniqueCode, createQrPayload, generateQrImageBase64 } = require('../services/qrService');
const { isValidCnic, normalizeCnic } = require('../utils/validators');
const { sendTicketEmail } = require('../services/emailService');

// ─── Load per-organiser SMTP config ─────────────────────────────────────────
async function getSmtpConfig(userId) {
  if (!userId) return null;
  try {
    const u = await User.findById(userId).lean();
    const cfg = u && u.smtp_config;
    if (!cfg || !cfg.configured || !cfg.user || !cfg.pass) return null;
    return { host: cfg.host, port: cfg.port, user: cfg.user, pass: cfg.pass, fromName: cfg.from_name || u.organization_name || 'CNIC VerificationPro' };
  } catch { return null; }
}



// ─── Helpers ─────────────────────────────────────────────────────────────────

async function findOrCreateCitizen(cnic, name, fatherName) {
  let citizen = await Citizen.findOne({ cnic }).lean();
  if (!citizen && name && name.trim()) {
    const created = await Citizen.create({
      cnic,
      name: name.trim(),
      father_name: (fatherName || '').trim(),
    });
    citizen = created.toObject();
  }
  return citizen;
}

async function getOrGenerateQr(cnic, eventId, validityHours) {
  const now = new Date();
  let qrDoc = await QRCode.findOne({
    cnic,
    event_id: eventId,
    is_active: true,
    expires_at: { $gt: now },
    used_at: null,
  }).lean();

  if (!qrDoc) {
    const expiresAt = new Date(Date.now() + validityHours * 3600 * 1000);
    qrDoc = await QRCode.create({
      qr_code: generateUniqueCode(),
      cnic,
      event_id: eventId,
      purpose: 'event',
      expires_at: expiresAt,
      sync_status: 'synced',
      is_active: true,
    });
  }
  return qrDoc;
}

// ─── POST /api/events/:event_id/bulk-issue-tickets ────────────────────────────
// Body: { tickets: [{cnic, name, email}], validity_hours? }
// Registers each CNIC, generates a QR, and emails the ticket.

async function bulkIssueTickets(req, res) {
  const { tickets, validity_hours = 720 } = req.body || {};
  const eventId = req.params.event_id;

  if (!Array.isArray(tickets) || tickets.length === 0) {
    return res.status(400).json({ detail: 'tickets array is required and must not be empty.' });
  }
  if (tickets.length > 500) {
    return res.status(400).json({ detail: 'Maximum 500 tickets per batch.' });
  }

  const event = await Event.findOne({ event_id: eventId }).lean();
  if (!event) return res.status(404).json({ detail: 'Event not found.' });
  if (!event.is_active) return res.status(400).json({ detail: 'Event is not active.' });

  const results = [];
  const validityHours = Number(validity_hours) || 720;

  for (const ticket of tickets) {
    const rawCnic = (ticket.cnic || '').toString().trim();
    const cnic = normalizeCnic(rawCnic);
    const name = (ticket.name || '').trim();
    const email = (ticket.email || '').trim();

    // Validate
    if (!isValidCnic(cnic)) {
      results.push({ cnic: rawCnic, name, email, status: 'failed', error: 'Invalid CNIC (must be 13 digits)' });
      continue;
    }
    if (!email || !email.includes('@')) {
      results.push({ cnic, name, email, status: 'failed', error: 'Invalid email address' });
      continue;
    }

    try {
      // 1. Find or create citizen
      const citizen = await findOrCreateCitizen(cnic, name, ticket.father_name || '');
      if (!citizen) {
        results.push({ cnic, name, email, status: 'failed', error: 'Citizen not found and no name supplied' });
        continue;
      }

      // 2. Register for event (upsert — idempotent)
      await EventRegistration.findOneAndUpdate(
        { event_id: eventId, cnic },
        { $setOnInsert: { event_id: eventId, cnic, status: 'registered', registered_by: 'admin' } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      // 3. Get or generate QR code
      const qrDoc = await getOrGenerateQr(cnic, eventId, validityHours);
      const payload = createQrPayload({ qrCode: qrDoc.qr_code, cnic, expiresAt: qrDoc.expires_at, eventId });
      const qr_image_base64 = await generateQrImageBase64(payload);

      // 4. Send email
      await sendTicketEmail({
        to: email,
        toName: citizen.name,
        citizen,
        event,
        qrCode: qrDoc.qr_code,
        qrImageBase64: qr_image_base64,
        expiresAt: qrDoc.expires_at,
        scanned: false,
        smtpConfig: await getSmtpConfig(req.user && req.user.id),
      });

      results.push({ cnic, name: citizen.name, email, status: 'sent' });
    } catch (err) {
      console.error(`bulkIssueTickets error for ${cnic}:`, err.message);
      results.push({ cnic, name, email, status: 'failed', error: err.message });
    }
  }

  const sent = results.filter((r) => r.status === 'sent').length;
  const failed = results.filter((r) => r.status === 'failed').length;

  return res.json({
    summary: { total: results.length, sent, failed },
    results,
  });
}

// ─── POST /api/send-ticket-email ─────────────────────────────────────────────
// Body: { cnic, event_id, email }
// Sends an existing ticket's QR to the given email.

async function sendSingleTicketEmail(req, res) {
  const { cnic: rawCnic, event_id, email } = req.body || {};
  const cnic = normalizeCnic(rawCnic || '');

  if (!isValidCnic(cnic)) {
    return res.status(400).json({ detail: 'Invalid CNIC. Must be 13 digits.' });
  }
  if (!email || !email.includes('@')) {
    return res.status(400).json({ detail: 'Invalid email address.' });
  }

  try {
    const [citizen, event] = await Promise.all([
      Citizen.findOne({ cnic }).lean(),
      event_id ? Event.findOne({ event_id }).lean() : Promise.resolve(null),
    ]);

    if (!citizen) return res.status(404).json({ detail: 'Citizen not found.' });

    const now = new Date();
    const qrDoc = await QRCode.findOne({
      cnic,
      event_id: event_id || null,
      is_active: true,
      expires_at: { $gt: now },
      used_at: null,
    }).lean();

    if (!qrDoc) {
      return res.status(404).json({
        detail: 'No active QR code found for this CNIC. Generate one first.',
      });
    }

    const payload = createQrPayload({
      qrCode: qrDoc.qr_code,
      cnic,
      expiresAt: qrDoc.expires_at,
      eventId: event_id || null,
    });
    const qr_image_base64 = await generateQrImageBase64(payload);

    const eventData = event || {
      event_name: 'General Verification',
      event_date: new Date().toISOString(),
      location: '',
    };

    const smtpCfg = await getSmtpConfig(req.user && req.user.id);
    await sendTicketEmail({
      to: email,
      toName: citizen.name,
      citizen,
      event: eventData,
      qrCode: qrDoc.qr_code,
      qrImageBase64: qr_image_base64,
      expiresAt: qrDoc.expires_at,
      scanned: Boolean(qrDoc.used_at),
      smtpConfig: smtpCfg,
    });

    return res.json({ sent: true, message: `Ticket emailed to ${email}` });
  } catch (err) {
    console.error('sendSingleTicketEmail error:', err.message);
    return res.status(500).json({ detail: err.message });
  }
}

module.exports = { bulkIssueTickets, sendSingleTicketEmail };
