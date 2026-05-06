const mongoose = require('mongoose');

const EventSchema = new mongoose.Schema(
  {
    event_id: { type: String, required: true, unique: true, index: true },
    event_name: { type: String, required: true, trim: true },
    event_date: { type: Date, required: true },
    location: { type: String, default: '', trim: true },
    description: { type: String, default: '' },
    max_capacity: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true, index: true },
    // Multi-tenant: which user/organizer owns this event
    owner_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

module.exports = mongoose.model('Event', EventSchema);
