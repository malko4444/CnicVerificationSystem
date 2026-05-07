const mongoose = require('mongoose');

const QRCodeSchema = new mongoose.Schema(
  {
    qr_code: { type: String, required: true, unique: true, index: true },
    cnic: { type: String, required: true, index: true },
    event_id: { type: String, default: null },
    purpose: { type: String, default: 'general' },
    expires_at: { type: Date, required: true, index: true },
    used_at: { type: Date, default: null },
    used_by_vendor: { type: String, default: null },
    is_active: { type: Boolean, default: true, index: true },
    sync_status: {
      type: String,
      enum: ['pending', 'synced', 'invalid', 'expired'],
      default: 'pending',
    },
    offline_generated: { type: Boolean, default: false },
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

QRCodeSchema.virtual('is_expired').get(function () {
  return this.expires_at && this.expires_at.getTime() < Date.now();
});
QRCodeSchema.virtual('is_used').get(function () {
  return Boolean(this.used_at);
});

module.exports = mongoose.model('QRCode', QRCodeSchema);
