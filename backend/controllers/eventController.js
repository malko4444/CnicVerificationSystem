const { v4: uuidv4 } = require('uuid');
const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const Citizen = require('../models/Citizen');
const QRCode = require('../models/QRCode');
const { generateUniqueCode, createQrPayload, generateQrImageBase64 } = require('../services/qrService');
const { isValidCnic, normalizeCnic } = require('../utils/validators');

// Generate a short unique event ID
function makeEventId() {
  return 'EVT' + uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase();
}

// Build ownership filter based on user role
function ownerFilter(req) {
  if (req.user && req.user.role === 'organizer') {
    return { owner_id: req.user.id };
  }
  return {}; // super_admin sees all
}

// POST /api/events
async function createEvent(req, res) {
  const { event_name, event_date, location, description, max_capacity } = req.body || {};

  if (!event_name || !event_date) {
    return res.status(400).json({ detail: 'event_name and event_date are required.' });
  }

  const parsedDate = new Date(event_date);
  if (isNaN(parsedDate.getTime())) {
    return res.status(400).json({ detail: 'Invalid event_date format.' });
  }

  try {
    const event = await Event.create({
      event_id: makeEventId(),
      event_name: event_name.trim(),
      event_date: parsedDate,
      location: (location || '').trim(),
      description: description || '',
      max_capacity: Number(max_capacity) || 0,
      owner_id: req.user ? req.user.id : null,
    });
    return res.status(201).json(event);
  } catch (err) {
    console.error('createEvent error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// GET /api/events
async function listEvents(req, res) {
  try {
    const filter = ownerFilter(req);
    const events = await Event.find(filter).sort({ event_date: -1 }).lean();

    const enriched = await Promise.all(
      events.map(async (ev) => {
        const [total_registrations, checked_in_count] = await Promise.all([
          EventRegistration.countDocuments({ event_id: ev.event_id }),
          EventRegistration.countDocuments({ event_id: ev.event_id, status: 'checked_in' }),
        ]);
        return { ...ev, total_registrations, checked_in_count };
      })
    );

    return res.json(enriched);
  } catch (err) {
    console.error('listEvents error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// GET /api/events/:event_id
async function getEvent(req, res) {
  try {
    const filter = { event_id: req.params.event_id, ...ownerFilter(req) };
    const event = await Event.findOne(filter).lean();
    if (!event) return res.status(404).json({ detail: 'Event not found.' });

    const [total_registrations, checked_in_count] = await Promise.all([
      EventRegistration.countDocuments({ event_id: event.event_id }),
      EventRegistration.countDocuments({ event_id: event.event_id, status: 'checked_in' }),
    ]);

    return res.json({ ...event, total_registrations, checked_in_count });
  } catch (err) {
    console.error('getEvent error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// PUT /api/events/:event_id
async function updateEvent(req, res) {
  const update = {};
  for (const field of ['event_name', 'event_date', 'location', 'description', 'max_capacity', 'is_active']) {
    if (req.body[field] !== undefined) {
      update[field] = field === 'event_date' ? new Date(req.body[field]) : req.body[field];
    }
  }

  try {
    const filter = { event_id: req.params.event_id, ...ownerFilter(req) };
    const event = await Event.findOneAndUpdate(filter, { $set: update }, { new: true }).lean();
    if (!event) return res.status(404).json({ detail: 'Event not found.' });
    return res.json(event);
  } catch (err) {
    console.error('updateEvent error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// DELETE /api/events/:event_id
async function deleteEvent(req, res) {
  try {
    const filter = { event_id: req.params.event_id, ...ownerFilter(req) };
    const event = await Event.findOneAndDelete(filter);
    if (!event) return res.status(404).json({ detail: 'Event not found.' });
    await EventRegistration.deleteMany({ event_id: req.params.event_id });
    return res.json({ message: 'Event and all its registrations deleted.' });
  } catch (err) {
    console.error('deleteEvent error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/events/:event_id/register
async function registerCnicForEvent(req, res) {
  const { cnic } = req.body || {};
  if (!cnic) return res.status(400).json({ detail: 'cnic is required.' });

  try {
    const citizenFilter = { cnic, ...ownerFilter(req) };
    const eventFilter = { event_id: req.params.event_id, ...ownerFilter(req) };

    const [citizen, event] = await Promise.all([
      Citizen.findOne(citizenFilter).lean(),
      Event.findOne(eventFilter).lean(),
    ]);

    if (!citizen) {
      return res.status(404).json({ detail: 'Citizen not found. Please scan the CNIC image first.' });
    }
    if (!event) {
      return res.status(404).json({ detail: 'Event not found.' });
    }
    if (!event.is_active) {
      return res.status(400).json({ detail: 'Event is not active.' });
    }

    if (event.max_capacity > 0) {
      const count = await EventRegistration.countDocuments({ event_id: event.event_id });
      if (count >= event.max_capacity) {
        return res.status(400).json({ detail: 'Event is at full capacity.' });
      }
    }

    const reg = await EventRegistration.findOneAndUpdate(
      { event_id: req.params.event_id, cnic },
      { $setOnInsert: { event_id: req.params.event_id, cnic, status: 'registered' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(201).json({
      message: 'CNIC registered for event successfully.',
      registration: reg,
      citizen_name: citizen.name,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ detail: 'This CNIC is already registered for this event.' });
    }
    console.error('registerCnicForEvent error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// DELETE /api/events/:event_id/register/:attendee_cnic
async function unregisterCnicFromEvent(req, res) {
  try {
    const cnic = req.params.attendee_cnic || req.params.cnic;
    const result = await EventRegistration.findOneAndDelete({
      event_id: req.params.event_id,
      cnic,
    });
    if (!result) return res.status(404).json({ detail: 'Registration not found.' });
    return res.json({ message: 'Registration removed.' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// GET /api/events/:event_id/registrations
async function getEventRegistrations(req, res) {
  try {
    const regs = await EventRegistration.find({ event_id: req.params.event_id })
      .sort({ created_at: -1 })
      .lean();

    const cnics = regs.map((r) => r.cnic);
    const citizens = await Citizen.find({ cnic: { $in: cnics } }).lean();
    const byCnic = new Map(citizens.map((c) => [c.cnic, c]));

    const now = new Date();
    const qrDocs = await QRCode.find({
      cnic: { $in: cnics },
      event_id: req.params.event_id,
    }).lean();
    const qrByCnic = new Map(qrDocs.map((q) => [q.cnic, q]));

    const enriched = regs.map((r) => {
      const citizen = byCnic.get(r.cnic) || {};
      const qr = qrByCnic.get(r.cnic);
      const qr_status = !qr
        ? 'no_qr'
        : qr.used_at
        ? 'used'
        : now > qr.expires_at
        ? 'expired'
        : qr.is_active
        ? 'active'
        : 'inactive';

      return {
        ...r,
        name: citizen.name || '',
        father_name: citizen.father_name || '',
        birth_date: citizen.birth_date || '',
        qr_status,
        qr_code: qr ? qr.qr_code : null,
      };
    });

    return res.json({ registrations: enriched, total: enriched.length });
  } catch (err) {
    console.error('getEventRegistrations error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/events/:event_id/issue-ticket
async function issueTicket(req, res) {
  const { cnic: rawCnic, name, father_name, birth_date, validity_hours = 720 } = req.body || {};
  const cnic = normalizeCnic(rawCnic);

  if (!isValidCnic(cnic)) {
    return res.status(400).json({ detail: 'Invalid CNIC. Must be exactly 13 digits.' });
  }

  const eventId = req.params.event_id;
  const ownerId = req.user ? req.user.id : null;

  try {
    const eventFilter = { event_id: eventId, ...ownerFilter(req) };
    const event = await Event.findOne(eventFilter).lean();
    if (!event) return res.status(404).json({ detail: 'Event not found.' });
    if (!event.is_active) return res.status(400).json({ detail: 'Event is not active.' });

    // Find or create citizen (scoped to owner)
    const citizenFilter = { cnic, owner_id: ownerId };
    let citizen = await Citizen.findOne(citizenFilter).lean();

    if (!citizen) {
      if (!name || !name.trim()) {
        return res.status(404).json({
          detail: 'Citizen not found in the system.',
          citizen_not_found: true,
        });
      }
      const created = await Citizen.create({
        cnic,
        name: name.trim(),
        father_name: (father_name || '').trim(),
        birth_date: birth_date || '',
        owner_id: ownerId,
      });
      citizen = created.toObject();
    }

    // Check capacity for new registrations only
    const existingReg = await EventRegistration.findOne({ event_id: eventId, cnic }).lean();
    if (!existingReg && event.max_capacity > 0) {
      const count = await EventRegistration.countDocuments({ event_id: eventId });
      if (count >= event.max_capacity) {
        return res.status(400).json({ detail: 'Event is at full capacity.' });
      }
    }

    // Register (upsert — idempotent)
    const reg = await EventRegistration.findOneAndUpdate(
      { event_id: eventId, cnic },
      { $setOnInsert: { event_id: eventId, cnic, status: 'registered', registered_by: 'admin' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Reuse an active, unexpired, unused QR if one already exists
    const now = new Date();
    let qrDoc = await QRCode.findOne({
      cnic,
      event_id: eventId,
      is_active: true,
      expires_at: { $gt: now },
      used_at: null,
    }).lean();

    if (!qrDoc) {
      const validityHours = Number(validity_hours) || 720;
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

    const payload = createQrPayload({
      qrCode: qrDoc.qr_code,
      cnic,
      expiresAt: qrDoc.expires_at,
      eventId,
    });
    const qr_image_base64 = await generateQrImageBase64(payload);

    return res.status(201).json({
      citizen: {
        name: citizen.name,
        father_name: citizen.father_name || '',
        cnic: citizen.cnic,
        birth_date: citizen.birth_date || '',
      },
      event: {
        event_id: event.event_id,
        event_name: event.event_name,
        event_date: event.event_date,
        location: event.location || '',
      },
      qr_code: qrDoc.qr_code,
      qr_image_base64,
      expires_at: qrDoc.expires_at,
      scanned: reg.status === 'checked_in',
      registration_status: reg.status,
    });
  } catch (err) {
    console.error('issueTicket error:', err);
    return res.status(500).json({ detail: err.message });
  }
}

module.exports = {
  createEvent,
  listEvents,
  getEvent,
  updateEvent,
  deleteEvent,
  registerCnicForEvent,
  unregisterCnicFromEvent,
  getEventRegistrations,
  issueTicket,
};
