const mongoose = require('mongoose');

const VendorSchema = new mongoose.Schema(
  {
    vendor_id: { type: String, required: true, unique: true, index: true },
    vendor_name: { type: String, required: true },
    location: { type: String, default: '' },
    event_id: { type: String, default: null },
    contact_person: { type: String, default: '' },
    phone: { type: String, default: '' },
    description: { type: String, default: '' },
    is_active: { type: Boolean, default: true, index: true },
    organization_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

module.exports = mongoose.model('Vendor', VendorSchema);
