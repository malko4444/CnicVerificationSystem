const Vendor = require('../models/Vendor');

// GET /api/vendors
async function listVendors(_req, res) {
  try {
    const vendors = await Vendor.find({ is_active: true })
      .sort({ vendor_name: 1 })
      .lean();
    return res.json(vendors);
  } catch (err) {
    return res.status(500).json({ detail: `Error retrieving vendors: ${err.message}` });
  }
}

// POST /api/register-vendor — accepts JSON or form fields, matching the
// frontend's existing call.
async function registerVendor(req, res) {
  const body = { ...(req.body || {}) };
  const { vendor_id, vendor_name, location, event_id } = body;

  if (!vendor_id || !vendor_name) {
    return res.status(400).json({ detail: 'vendor_id and vendor_name are required.' });
  }

  try {
    const exists = await Vendor.exists({ vendor_id });
    if (exists) return res.status(400).json({ detail: 'Vendor ID already exists' });

    await Vendor.create({
      vendor_id,
      vendor_name,
      location: location || '',
      event_id: event_id || null,
      contact_person: body.contact_person || '',
      phone: body.phone || '',
      description: body.description || '',
      is_active: true,
    });

    return res.json({ message: 'Vendor registered successfully', vendor_id });
  } catch (err) {
    return res.status(500).json({ detail: `Error registering vendor: ${err.message}` });
  }
}

// PUT /api/vendors/:vendor_id — update fields. NEW.
async function updateVendor(req, res) {
  const { vendor_id } = req.params;
  const update = {};
  for (const f of ['vendor_name', 'location', 'event_id', 'contact_person', 'phone', 'description', 'is_active']) {
    if (req.body[f] !== undefined) update[f] = req.body[f];
  }
  try {
    const vendor = await Vendor.findOneAndUpdate(
      { vendor_id },
      { $set: update },
      { new: true }
    ).lean();
    if (!vendor) return res.status(404).json({ detail: 'Vendor not found.' });
    return res.json({ message: 'Vendor updated.', vendor });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// DELETE /api/vendors/:vendor_id — soft delete (sets is_active=false). NEW.
async function deleteVendor(req, res) {
  const { vendor_id } = req.params;
  const hard = String(req.query.hard || '').toLowerCase() === 'true';
  try {
    if (hard) {
      const r = await Vendor.deleteOne({ vendor_id });
      if (!r.deletedCount) return res.status(404).json({ detail: 'Vendor not found.' });
      return res.json({ message: 'Vendor permanently deleted.' });
    }
    const vendor = await Vendor.findOneAndUpdate(
      { vendor_id },
      { $set: { is_active: false } },
      { new: true }
    ).lean();
    if (!vendor) return res.status(404).json({ detail: 'Vendor not found.' });
    return res.json({ message: 'Vendor deactivated.', vendor });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

module.exports = { listVendors, registerVendor, updateVendor, deleteVendor };
