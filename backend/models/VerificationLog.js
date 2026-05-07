const mongoose = require('mongoose');

const VerificationLogSchema = new mongoose.Schema(
  {
    qr_code: { type: String, required: true, index: true },
    vendor_id: { type: String, default: null },
    cnic: { type: String, default: 'unknown', index: true },
    verification_result: {
      type: String,
      required: true,
      enum: ['SUCCESS', 'EXPIRED', 'ALREADY_USED', 'QR_NOT_FOUND', 'INACTIVE'],
    },
    ip_address: { type: String, default: null },
    user_agent: { type: String, default: null },
    organization_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'verified_at', updatedAt: false },
  }
);

VerificationLogSchema.index({ verified_at: -1 });

module.exports = mongoose.model('VerificationLog', VerificationLogSchema);
