'use strict';

/**
 * SaaS plan definitions.
 *
 * limits:
 *   citizens_per_month  – max new citizens registrable per billing month (-1 = unlimited)
 *   qr_per_month        – max QR codes generatable per billing month     (-1 = unlimited)
 *   events_total        – max concurrent/total events                     (-1 = unlimited)
 *
 * Set STRIPE_STARTER_PRICE_ID, STRIPE_PRO_PRICE_ID in .env after creating
 * the products in the Stripe dashboard.
 */
const PLANS = {
  trial: {
    name: 'Free Trial',
    description: '14-day trial — no credit card required.',
    limits: {
      citizens_per_month: 100,
      qr_per_month: 200,
      events_total: 2,
    },
    stripe_price_id: null,
    price_usd: 0,
  },

  starter: {
    name: 'Starter',
    description: 'For small organisers running occasional events.',
    limits: {
      citizens_per_month: 500,
      qr_per_month: 1000,
      events_total: 5,
    },
    stripe_price_id: process.env.STRIPE_STARTER_PRICE_ID || null,
    price_usd: 29,
  },

  pro: {
    name: 'Pro',
    description: 'For growing organisations with high verification volumes.',
    limits: {
      citizens_per_month: 5000,
      qr_per_month: 15000,
      events_total: -1, // unlimited
    },
    stripe_price_id: process.env.STRIPE_PRO_PRICE_ID || null,
    price_usd: 99,
  },

  enterprise: {
    name: 'Enterprise',
    description: 'Custom limits, SLA, and dedicated support.',
    limits: {
      citizens_per_month: -1,
      qr_per_month: -1,
      events_total: -1,
    },
    stripe_price_id: null, // handled via sales
    price_usd: null,
  },
};

/**
 * Returns the limit value for a plan + resource.
 * Returns -1 (unlimited) for unknown plans or unknown resources.
 */
function getLimit(plan, resource) {
  return PLANS[plan]?.limits?.[resource] ?? -1;
}

/**
 * Returns true when usage >= plan limit (and limit is not -1).
 */
function isOverLimit(plan, resource, currentUsage) {
  const limit = getLimit(plan, resource);
  if (limit === -1) return false;
  return currentUsage >= limit;
}

module.exports = { PLANS, getLimit, isOverLimit };
