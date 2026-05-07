'use strict';
const Organization = require('../models/Organization');
const User = require('../models/User');
const { PLANS } = require('../config/plans');

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set in environment variables.');
  return require('stripe')(key);
}

// GET /api/billing/plans  — public
async function listPlans(_req, res) {
  const plans = Object.entries(PLANS).map(([key, def]) => ({
    key,
    name: def.name,
    description: def.description,
    price_usd: def.price_usd,
    limits: def.limits,
    has_stripe: Boolean(def.stripe_price_id),
  }));
  return res.json({ plans });
}

// GET /api/billing/status
async function billingStatus(req, res) {
  const orgId = req.user?.organization_id;
  if (!orgId) return res.json({ plan: 'none', message: 'No organisation linked to your account.' });

  try {
    const org = await Organization.findById(orgId).lean();
    if (!org) return res.status(404).json({ detail: 'Organisation not found.' });

    const planDef = PLANS[org.plan] || PLANS.trial;
    return res.json({
      organization: { id: org._id, name: org.name, slug: org.slug },
      plan: org.plan,
      plan_name: planDef.name,
      plan_status: org.plan_status,
      trial_ends_at: org.trial_ends_at,
      stripe_customer_id: org.stripe_customer_id ? '••• present •••' : null,
      stripe_subscription_id: org.stripe_subscription_id ? '••• present •••' : null,
      limits: planDef.limits,
      usage: org.usage,
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// ── Helper: create or retrieve Stripe customer for an org ─────────────────────
async function ensureCustomer(stripe, org, user) {
  if (org.stripe_customer_id) return org.stripe_customer_id;
  const customer = await stripe.customers.create({
    email: user.email,
    name: org.name,
    metadata: { organization_id: String(org._id) },
  });
  await Organization.findByIdAndUpdate(org._id, { stripe_customer_id: customer.id });
  return customer.id;
}

// POST /api/billing/subscribe-intent
// Creates a Stripe subscription with default_incomplete and returns the
// PaymentIntent client_secret so the frontend can confirm with Card Element.
async function createSubscriptionIntent(req, res) {
  const { plan } = req.body || {};
  const orgId = req.user?.organization_id;

  if (!orgId) return res.status(400).json({ detail: 'No organisation linked to your account.' });

  const planDef = PLANS[plan];
  if (!planDef || !planDef.stripe_price_id) {
    return res.status(400).json({
      detail: `Plan "${plan}" has no Stripe price configured. Add STRIPE_${plan.toUpperCase()}_PRICE_ID to your .env.`,
    });
  }

  try {
    const stripe = getStripe();
    const org  = await Organization.findById(orgId).lean();
    const user = await User.findById(req.user.id).lean();

    const customerId = await ensureCustomer(stripe, org, user);

    // Cancel any existing incomplete/canceled subscription for this org
    if (org.stripe_subscription_id) {
      try {
        const existing = await stripe.subscriptions.retrieve(org.stripe_subscription_id);
        if (['incomplete', 'canceled', 'incomplete_expired'].includes(existing.status)) {
          await stripe.subscriptions.cancel(org.stripe_subscription_id);
        }
      } catch {}
    }

    // Create subscription in default_incomplete mode
    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: planDef.stripe_price_id }],
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      expand: ['latest_invoice.payment_intent'],
      metadata: { organization_id: String(org._id), plan },
    });

    const paymentIntent = subscription.latest_invoice?.payment_intent;
    if (!paymentIntent?.client_secret) {
      return res.status(500).json({ detail: 'Stripe did not return a payment intent. Check your price configuration.' });
    }

    // Store the pending subscription id so we can confirm later
    await Organization.findByIdAndUpdate(orgId, { stripe_subscription_id: subscription.id });

    return res.json({
      client_secret: paymentIntent.client_secret,
      subscription_id: subscription.id,
      publishable_key: process.env.STRIPE_PUBLISHABLE_KEY || '',
      plan,
      plan_name: planDef.name,
      price_usd: planDef.price_usd,
    });
  } catch (err) {
    console.error('[billing] createSubscriptionIntent error:', err.message);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/billing/activate-plan
// Called by the frontend after stripe.confirmCardPayment succeeds.
// Verifies the subscription is active via Stripe and updates the org.
async function activatePlan(req, res) {
  const { subscription_id, plan } = req.body || {};
  const orgId = req.user?.organization_id;

  if (!orgId) return res.status(400).json({ detail: 'No organisation linked to your account.' });
  if (!subscription_id) return res.status(400).json({ detail: 'subscription_id is required.' });

  try {
    const stripe = getStripe();
    const org = await Organization.findById(orgId).lean();

    // Verify this subscription belongs to the org's customer
    const sub = await stripe.subscriptions.retrieve(subscription_id);
    if (sub.customer !== org.stripe_customer_id) {
      return res.status(403).json({ detail: 'Subscription does not belong to your organisation.' });
    }

    const resolvedPlan = plan || sub.metadata?.plan || 'starter';
    const validStatuses = ['active', 'trialing'];

    if (validStatuses.includes(sub.status)) {
      await Organization.findByIdAndUpdate(orgId, {
        plan: resolvedPlan,
        plan_status: 'active',
        stripe_subscription_id: subscription_id,
      });
      return res.json({
        plan: resolvedPlan,
        plan_status: 'active',
        message: `Plan upgraded to ${resolvedPlan}.`,
      });
    }

    // Payment may still be processing — return the current status
    return res.status(202).json({
      detail: `Subscription status is "${sub.status}". Your plan will be activated once payment clears.`,
      subscription_status: sub.status,
    });
  } catch (err) {
    console.error('[billing] activatePlan error:', err.message);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/billing/checkout  — Stripe Checkout Session (fallback / alternative)
async function createCheckout(req, res) {
  const { plan } = req.body || {};
  const orgId = req.user?.organization_id;

  if (!orgId) return res.status(400).json({ detail: 'No organisation linked to your account.' });

  const planDef = PLANS[plan];
  if (!planDef || !planDef.stripe_price_id) {
    return res.status(400).json({ detail: `Plan "${plan}" is not available for self-service checkout. Please contact sales.` });
  }

  try {
    const stripe = getStripe();
    const org  = await Organization.findById(orgId).lean();
    const user = await User.findById(req.user.id).lean();

    const customerId = await ensureCustomer(stripe, org, user);

    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: planDef.stripe_price_id, quantity: 1 }],
      success_url: `${appUrl}/billing?success=1`,
      cancel_url: `${appUrl}/billing?canceled=1`,
      metadata: { organization_id: String(org._id), plan },
      subscription_data: { metadata: { organization_id: String(org._id), plan } },
    });

    return res.json({ checkout_url: session.url, session_id: session.id });
  } catch (err) {
    console.error('[billing] createCheckout error:', err.message);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/billing/portal
async function createPortal(req, res) {
  const orgId = req.user?.organization_id;
  if (!orgId) return res.status(400).json({ detail: 'No organisation linked to your account.' });

  try {
    const stripe = getStripe();
    const org = await Organization.findById(orgId).lean();
    if (!org.stripe_customer_id) {
      return res.status(400).json({ detail: 'No active subscription found. Please subscribe first.' });
    }

    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    const session = await stripe.billingPortal.sessions.create({
      customer: org.stripe_customer_id,
      return_url: `${appUrl}/billing`,
    });

    return res.json({ portal_url: session.url });
  } catch (err) {
    console.error('[billing] createPortal error:', err.message);
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/billing/webhook  — raw body required (registered before express.json in server.js)
async function handleWebhook(req, res) {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    const stripe = getStripe();
    event = webhookSecret
      ? stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret)
      : req.body;
  } catch (err) {
    console.error('[webhook] signature error:', err.message);
    return res.status(400).json({ detail: `Webhook error: ${err.message}` });
  }

  try {
    switch (event.type) {

      case 'checkout.session.completed': {
        const session = event.data.object;
        const orgId = session.metadata?.organization_id;
        const plan  = session.metadata?.plan;
        if (orgId && plan) {
          await Organization.findByIdAndUpdate(orgId, {
            plan,
            plan_status: 'active',
            stripe_subscription_id: session.subscription,
          });
          console.log(`[webhook] checkout.session.completed → org ${orgId} → plan ${plan}`);
        }
        break;
      }

      case 'payment_intent.succeeded': {
        // Covers inline subscription payment confirmation
        const pi = event.data.object;
        if (pi.metadata?.organization_id && pi.metadata?.plan) {
          await Organization.findByIdAndUpdate(pi.metadata.organization_id, {
            plan: pi.metadata.plan,
            plan_status: 'active',
          });
          console.log(`[webhook] payment_intent.succeeded → org ${pi.metadata.organization_id} → plan ${pi.metadata.plan}`);
        }
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object;
        const orgId = sub.metadata?.organization_id;
        const plan  = sub.metadata?.plan;
        if (orgId) {
          const statusMap = { active: 'active', past_due: 'past_due', canceled: 'canceled', trialing: 'trialing' };
          const plan_status = statusMap[sub.status] || sub.status;
          const update = { plan_status, stripe_subscription_id: sub.id };
          if (plan) update.plan = plan;
          await Organization.findByIdAndUpdate(orgId, update);
          console.log(`[webhook] subscription.updated → org ${orgId} → ${plan_status}`);
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        const orgId = sub.metadata?.organization_id;
        if (orgId) {
          await Organization.findByIdAndUpdate(orgId, {
            plan: 'trial',
            plan_status: 'canceled',
            stripe_subscription_id: null,
          });
          console.log(`[webhook] subscription.deleted → org ${orgId} → downgraded to trial`);
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        if (invoice.customer) {
          await Organization.findOneAndUpdate({ stripe_customer_id: invoice.customer }, { plan_status: 'past_due' });
          console.log(`[webhook] invoice.payment_failed → customer ${invoice.customer} → past_due`);
        }
        break;
      }

      case 'invoice.paid': {
        const invoice = event.data.object;
        if (invoice.customer) {
          await Organization.findOneAndUpdate(
            { stripe_customer_id: invoice.customer, plan_status: 'past_due' },
            { plan_status: 'active' }
          );
        }
        break;
      }

      default:
        break;
    }

    return res.json({ received: true });
  } catch (err) {
    console.error('[webhook] handler error:', err.message);
    return res.status(500).json({ detail: err.message });
  }
}

module.exports = {
  listPlans,
  billingStatus,
  createSubscriptionIntent,
  activatePlan,
  createCheckout,
  createPortal,
  handleWebhook,
};
