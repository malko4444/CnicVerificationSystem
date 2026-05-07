'use strict';
const Organization = require('../models/Organization');
const { isOverLimit, PLANS } = require('../config/plans');

/**
 * Factory: returns middleware that checks whether the org has hit the given
 * plan limit before allowing the request through.
 *
 * Usage:
 *   router.post('/upload-cnic', requireAuth, enforcePlanLimit('citizens_per_month', 'usage.citizens_this_month'), ...)
 */
function enforcePlanLimit(limitKey, usageField) {
  return async function planLimitMiddleware(req, res, next) {
    const orgId = req.user?.organization_id;
    if (!orgId) return next(); // super_admin or unauthenticated — skip

    try {
      const org = await Organization.findById(orgId).lean();
      if (!org) return next();

      // Check trial expiry
      if (org.plan === 'trial' && org.plan_status === 'trialing') {
        if (org.trial_ends_at && new Date() > org.trial_ends_at) {
          return res.status(402).json({
            detail: 'Your free trial has expired. Please upgrade to continue.',
            code: 'TRIAL_EXPIRED',
            upgrade_url: '/billing',
          });
        }
      }

      // Check canceled subscriptions
      if (org.plan_status === 'canceled') {
        return res.status(402).json({
          detail: 'Your subscription has been canceled. Please reactivate to continue.',
          code: 'SUBSCRIPTION_CANCELED',
          upgrade_url: '/billing',
        });
      }

      // Check past-due
      if (org.plan_status === 'past_due') {
        return res.status(402).json({
          detail: 'Your payment is past due. Please update your billing information.',
          code: 'PAYMENT_PAST_DUE',
          upgrade_url: '/billing',
        });
      }

      // Reset monthly counters if needed
      const now = new Date();
      const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const resetAt = org.usage?.usage_reset_at ? new Date(org.usage.usage_reset_at) : new Date(0);
      let currentUsage = org.usage?.[usageField.replace('usage.', '')] || 0;

      if (resetAt < thisMonth) {
        // Counter is stale — reset it in DB and treat current usage as 0
        await Organization.findByIdAndUpdate(orgId, {
          $set: {
            'usage.citizens_this_month': 0,
            'usage.qr_generated_this_month': 0,
            'usage.usage_reset_at': thisMonth,
          },
        });
        currentUsage = 0;
      }

      if (isOverLimit(org.plan, limitKey, currentUsage)) {
        const planDef = PLANS[org.plan];
        const limit = planDef?.limits?.[limitKey];
        return res.status(402).json({
          detail: `You have reached your ${planDef?.name || org.plan} plan limit of ${limit} ${limitKey.replace(/_/g, ' ')} this month. Please upgrade to continue.`,
          code: 'PLAN_LIMIT_REACHED',
          limit,
          current_usage: currentUsage,
          upgrade_url: '/billing',
        });
      }

      next();
    } catch (err) {
      console.error('[planEnforcement] error:', err.message);
      next(); // fail open — don't block the user if the check itself errors
    }
  };
}

/**
 * Enforce event creation limits (events_total is a lifetime count, not monthly).
 */
async function enforceEventLimit(req, res, next) {
  const orgId = req.user?.organization_id;
  if (!orgId) return next();

  try {
    const org = await Organization.findById(orgId).lean();
    if (!org) return next();

    if (isOverLimit(org.plan, 'events_total', org.usage?.events_total || 0)) {
      const planDef = PLANS[org.plan];
      return res.status(402).json({
        detail: `You have reached your ${planDef?.name || org.plan} plan limit of ${planDef?.limits?.events_total} events. Please upgrade to continue.`,
        code: 'PLAN_LIMIT_REACHED',
        upgrade_url: '/billing',
      });
    }
    next();
  } catch (err) {
    console.error('[enforceEventLimit] error:', err.message);
    next();
  }
}

module.exports = { enforcePlanLimit, enforceEventLimit };
