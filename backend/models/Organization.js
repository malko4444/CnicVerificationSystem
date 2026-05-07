'use strict';
const mongoose = require('mongoose');

const OrganizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    // ── Plan ──────────────────────────────────────────────────────────────────
    plan: {
      type: String,
      enum: ['trial', 'starter', 'pro', 'enterprise'],
      default: 'trial',
      index: true,
    },
    plan_status: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'canceled'],
      default: 'trialing',
    },
    trial_ends_at: {
      type: Date,
      default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
    },

    // ── Stripe ────────────────────────────────────────────────────────────────
    stripe_customer_id: { type: String, default: null, sparse: true, index: true },
    stripe_subscription_id: { type: String, default: null, sparse: true },

    // ── Monthly usage counters (reset on 1st of each month) ───────────────────
    usage: {
      citizens_this_month:   { type: Number, default: 0 },
      qr_generated_this_month: { type: Number, default: 0 },
      events_total:          { type: Number, default: 0 },
      usage_reset_at: {
        type: Date,
        default: () => {
          const d = new Date();
          d.setDate(1);
          d.setHours(0, 0, 0, 0);
          return d;
        },
      },
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

/**
 * Increment a usage counter.  Resets monthly counters if we've crossed into a new month.
 */
OrganizationSchema.methods.incrementUsage = async function (field, by = 1) {
  const now = new Date();
  const resetAt = this.usage.usage_reset_at || new Date(0);
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  if (resetAt < thisMonth) {
    // New month — reset rolling counters
    this.usage.citizens_this_month = 0;
    this.usage.qr_generated_this_month = 0;
    this.usage.usage_reset_at = thisMonth;
  }

  this.usage[field] = (this.usage[field] || 0) + by;
  await this.save();
};

module.exports = mongoose.model('Organization', OrganizationSchema);
