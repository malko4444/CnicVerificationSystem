'use strict';
const fs = require('fs/promises');
const Citizen = require('../models/Citizen');
const QRCode = require('../models/QRCode');
const Organization = require('../models/Organization');
const { extractTextLines } = require('../services/ocrService');
const { parseCnicInformation } = require('../services/cnicParser');
const { isValidCnic, normalizeCnic } = require('../utils/validators');

/** Returns { organization_id } filter for the current user, or {} for super_admin. */
function orgFilter(req) {
  if (req.user && req.user.role !== 'super_admin' && req.user.organization_id) {
    return { organization_id: req.user.organization_id };
  }
  return {};
}

function getOrgId(req) {
  return req.user?.organization_id || null;
}

// POST /upload-cnic
async function uploadCnic(req, res) {
  if (!req.file) {
    return res.status(400).json({ detail: 'No image file uploaded.' });
  }
  const filePath = req.file.path;
  const orgId = getOrgId(req);

  try {
    const lines = await extractTextLines(filePath);
    console.log('[OCR] Extracted lines:', lines);
    const parsed = parseCnicInformation(lines);
    console.log('[OCR] Parsed result:', { name: parsed.name, cnic: parsed.cnic });

    if (parsed.cnic && !isValidCnic(parsed.cnic)) {
      parsed.cnic = '';
      parsed.warning = 'Invalid CNIC format detected';
    }

    if (parsed.cnic && isValidCnic(parsed.cnic)) {
      try {
        const cleanCnic = normalizeCnic(parsed.cnic);
        const existing = await Citizen.findOne({ cnic: cleanCnic, organization_id: orgId }).lean();

        await Citizen.findOneAndUpdate(
          { cnic: cleanCnic, organization_id: orgId },
          {
            $set: {
              name: parsed.name || '',
              father_name: parsed.father_name || '',
              cnic: cleanCnic,
              birth_date: parsed.birth_date || '',
              organization_id: orgId,
              owner_id: req.user?.id || null,
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        if (!existing && orgId) {
          await Organization.findByIdAndUpdate(orgId, {
            $inc: { 'usage.citizens_this_month': 1 },
          });
        }

        parsed.stored = true;
      } catch (err) {
        parsed.stored = false;
        parsed.storage_error = err.message;
      }
    }

    return res.json(parsed);
  } catch (err) {
    console.error('upload-cnic error:', err);
    return res.status(500).json({ detail: `Error processing image: ${err.message}` });
  } finally {
    fs.unlink(filePath).catch(() => {});
  }
}

// GET /api/citizen-status/:cnic
async function citizenStatus(req, res) {
  const cnic = normalizeCnic(req.params.cnic);
  if (!isValidCnic(cnic)) {
    return res.status(400).json({
      error: 'Invalid CNIC format',
      message: 'CNIC must be exactly 13 digits.',
      registered: false,
    });
  }

  try {
    const filter = { cnic, ...orgFilter(req) };
    const citizen = await Citizen.findOne(filter).lean();
    if (!citizen) {
      return res.json({ registered: false, message: `No citizen found with CNIC: ${cnic}` });
    }

    const now = new Date();
    const qrFilter = { cnic, ...orgFilter(req) };
    const [active_qr_codes, total_qr_codes] = await Promise.all([
      QRCode.countDocuments({ ...qrFilter, is_active: true, expires_at: { $gt: now } }),
      QRCode.countDocuments(qrFilter),
    ]);

    return res.json({
      registered: true,
      citizen_info: citizen,
      active_qr_codes,
      total_qr_codes,
      message: 'Citizen status retrieved successfully',
    });
  } catch (err) {
    console.error('citizen-status error:', err);
    return res.status(500).json({ error: 'Internal server error', message: err.message, registered: false });
  }
}

// POST /api/citizens
async function createCitizen(req, res) {
  const { name, father_name, cnic, birth_date } = req.body || {};
  const orgId = getOrgId(req);

  if (!name || !name.trim()) return res.status(400).json({ detail: 'name is required.' });
  if (!cnic) return res.status(400).json({ detail: 'cnic is required.' });

  const cleanCnic = normalizeCnic(cnic);
  if (!isValidCnic(cleanCnic)) {
    return res.status(400).json({ detail: 'Invalid CNIC format. Must be 13 digits.' });
  }

  try {
    const existing = await Citizen.findOne({ cnic: cleanCnic, organization_id: orgId }).lean();
    if (existing) return res.status(409).json({ detail: 'A citizen with this CNIC already exists.' });

    const citizen = await Citizen.create({
      name: name.trim(),
      father_name: (father_name || '').trim(),
      cnic: cleanCnic,
      birth_date: birth_date || '',
      organization_id: orgId,
      owner_id: req.user?.id || null,
    });

    if (orgId) {
      await Organization.findByIdAndUpdate(orgId, {
        $inc: { 'usage.citizens_this_month': 1 },
      });
    }

    return res.status(201).json({ message: 'Citizen created successfully.', citizen_info: citizen });
  } catch (storErr) {
    if (storErr.code === 11000) {
      return res.status(409).json({ detail: 'A citizen with this CNIC already exists.' });
    }
    console.error('createCitizen error:', storErr);
    return res.status(500).json({ detail: storErr.message });
  }
}

// PUT /api/citizens/:cnic
async function updateCitizenProfile(req, res) {
  const cnic = normalizeCnic(req.params.cnic);
  if (!isValidCnic(cnic)) return res.status(400).json({ detail: 'Invalid CNIC format.' });

  const update = {};
  for (const field of ['name', 'father_name', 'birth_date', 'phone', 'email', 'address']) {
    if (typeof req.body[field] === 'string') update[field] = req.body[field];
  }

  try {
    const filter = { cnic, ...orgFilter(req) };
    const citizen = await Citizen.findOneAndUpdate(filter, { $set: update }, { new: true }).lean();
    if (!citizen) return res.status(404).json({ detail: 'Citizen not found.' });
    return res.json({ message: 'Profile updated.', citizen_info: citizen });
  } catch (updErr) {
    console.error('updateCitizenProfile error:', updErr);
    return res.status(500).json({ detail: updErr.message });
  }
}

// GET /api/citizens
async function listCitizens(req, res) {
  try {
    const filter = orgFilter(req);
    const citizens = await Citizen.find(filter)
      .select('cnic name father_name birth_date email phone')
      .sort({ name: 1 })
      .lean();
    return res.json(citizens);
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/citizens/bulk
async function bulkCreateCitizens(req, res) {
  const { citizens } = req.body || {};
  const orgId = getOrgId(req);

  if (!Array.isArray(citizens) || citizens.length === 0) {
    return res.status(400).json({ detail: 'citizens array is required.' });
  }
  if (citizens.length > 500) {
    return res.status(400).json({ detail: 'Maximum 500 citizens per batch.' });
  }

  const results = { saved: 0, updated: 0, skipped: 0, errors: [] };

  for (let i = 0; i < citizens.length; i++) {
    const row = citizens[i];
    const rowNum = i + 1;

    if (!row.name || !row.name.trim()) {
      results.errors.push({ row: rowNum, cnic: row.cnic || '', reason: 'Name is required' });
      results.skipped++;
      continue;
    }

    const cleanCnic = normalizeCnic(row.cnic || '');
    if (!isValidCnic(cleanCnic)) {
      results.errors.push({ row: rowNum, cnic: row.cnic || '', reason: 'Invalid CNIC (must be 13 digits)' });
      results.skipped++;
      continue;
    }

    try {
      const existing = await Citizen.findOne({ cnic: cleanCnic, organization_id: orgId }).lean();
      if (existing) {
        await Citizen.updateOne(
          { cnic: cleanCnic, organization_id: orgId },
          { $set: {
            name: row.name.trim(),
            ...(row.father_name && { father_name: row.father_name.trim() }),
            ...(row.birth_date && { birth_date: row.birth_date }),
            ...(row.email && { email: row.email.trim() }),
            ...(row.phone && { phone: row.phone.trim() }),
          }}
        );
        results.updated++;
      } else {
        await Citizen.create({
          name: row.name.trim(),
          father_name: (row.father_name || '').trim(),
          cnic: cleanCnic,
          birth_date: row.birth_date || '',
          email: (row.email || '').trim(),
          phone: (row.phone || '').trim(),
          organization_id: orgId,
          owner_id: req.user?.id || null,
        });
        results.saved++;
      }
    } catch (err) {
      if (err.code === 11000) {
        results.updated++;
      } else {
        results.errors.push({ row: rowNum, cnic: row.cnic || '', reason: err.message });
        results.skipped++;
      }
    }
  }

  if (orgId && results.saved > 0) {
    await Organization.findByIdAndUpdate(orgId, {
      $inc: { 'usage.citizens_this_month': results.saved },
    });
  }

  return res.json({
    message: `Import complete. ${results.saved} added, ${results.updated} updated, ${results.skipped} skipped.`,
    ...results,
  });
}

module.exports = { uploadCnic, citizenStatus, createCitizen, updateCitizenProfile, listCitizens, bulkCreateCitizens };
