const mongoose = require('mongoose');

const EventRegistrationSchema = new mongoose.Schema(
  {
    event_id: { type: String, required: true, index: true },
    cnic: { type: String, required: true, index: true },
    registered_by: { type: String, default: 'admin' },
    status: {
      type: String,
      enum: ['registered', 'checked_in', 'cancelled'],
      default: 'registered',
      index: true,
    },
    checked_in_at: { type: Date, default: null },
    qr_code: { type: String, default: null }, // the QR code issued to this attendee
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

// One CNIC can only register once per event
EventRegistrationSchema.index({ event_id: 1, cnic: 1 }, { unique: true });

module.exports = mongoose.model('EventRegistration', EventRegistrationSchema);
