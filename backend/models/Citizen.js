const mongoose = require('mongoose');

const CitizenSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    father_name: { type: String, default: '', trim: true },
    cnic: {
      type: String,
      required: true,
      index: true,
      validate: {
        validator: (v) => /^\d{13}$/.test(v),
        message: 'CNIC must be exactly 13 digits.',
      },
    },
    birth_date: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    address: { type: String, default: '' },
    owner_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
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

CitizenSchema.index({ cnic: 1, organization_id: 1 }, { unique: true });

module.exports = mongoose.model('Citizen', CitizenSchema);
