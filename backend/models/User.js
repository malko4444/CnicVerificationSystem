const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'organizer'],
      default: 'organizer',
      index: true,
    },
    organization_name: { type: String, default: '', trim: true },

    // Multi-tenancy
    organization_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true,
    },

    is_active: { type: Boolean, default: true },
    smtp_config: {
      host:       { type: String, default: 'smtp.gmail.com' },
      port:       { type: Number, default: 587 },
      user:       { type: String, default: '' },
      pass:       { type: String, default: '' },
      from_name:  { type: String, default: '' },
      configured: { type: Boolean, default: false },
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

UserSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.password);
};

UserSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  if (obj.smtp_config && obj.smtp_config.pass) {
    obj.smtp_config.pass = obj.smtp_config.pass ? '****************' : '';
  }
  return obj;
};

module.exports = mongoose.model('User', UserSchema);
