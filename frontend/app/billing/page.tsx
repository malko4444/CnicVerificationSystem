'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/contexts/AuthContext';
import apiFetch from '@/lib/api';
import {
  Zap, CreditCard, CheckCircle2, AlertTriangle, Clock,
  TrendingUp, Users, QrCode, CalendarDays, ExternalLink,
  RefreshCw, ArrowRight, Shield, Copy, Check, X, Lock,
  Sparkles,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface PlanDef {
  key: string; name: string; description: string;
  price_usd: number | null;
  limits: { citizens_per_month: number; qr_per_month: number; events_total: number };
  has_stripe: boolean;
}
interface BillingStatus {
  plan: string; plan_name: string; plan_status: string; trial_ends_at?: string;
  stripe_customer_id?: string;
  limits: { citizens_per_month: number; qr_per_month: number; events_total: number };
  usage: { citizens_this_month: number; qr_generated_this_month: number; events_total: number; usage_reset_at?: string };
}
interface SubscriptionIntent {
  client_secret: string; subscription_id: string;
  publishable_key: string; plan: string; plan_name: string; price_usd: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt      = (n: number) => n === -1 ? 'Unlimited' : n.toLocaleString();
const fmtShort = (n: number) => n === -1 ? '∞' : n >= 1000 ? `${n / 1000}k` : String(n);
const daysLeft = (d?: string) => !d ? 0 : Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86400000));

const PLAN_ORDER   = ['trial', 'starter', 'pro', 'enterprise'];
const PLAN_ICONS: Record<string, React.ElementType> = {
  trial: Clock, starter: Zap, pro: TrendingUp, enterprise: Shield,
};
const PLAN_ICON_COLOR: Record<string, string> = {
  trial: 'text-muted-foreground', starter: 'text-blue-400',
  pro: 'text-lime-400', enterprise: 'text-purple-400',
};
const PLAN_CARD: Record<string, string> = {
  trial:      'border-border bg-card',
  starter:    'border-blue-500/40 bg-blue-500/5',
  pro:        'border-lime-500/50 bg-lime-500/5',
  enterprise: 'border-purple-500/40 bg-purple-500/5',
};
const PLAN_BTN: Record<string, string> = {
  starter:    'bg-blue-600 hover:bg-blue-500 text-white',
  pro:        'bg-lime-400 hover:bg-lime-300 text-[#0a2e1c] font-bold',
  enterprise: 'bg-purple-600 hover:bg-purple-500 text-white',
};
const STATUS_BADGE: Record<string, string> = {
  trialing: 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/30',
  active:   'bg-lime-500/15 text-lime-400 border border-lime-500/30',
  past_due: 'bg-red-500/15 text-red-400 border border-red-500/30',
  canceled: 'bg-muted text-muted-foreground border border-border',
};

// ─── Test card constants ───────────────────────────────────────────────────────
const TEST_CARDS = [
  { label: 'Visa (success)',        number: '4242 4242 4242 4242', expiry: '12/29', cvc: '123', color: 'text-lime-400' },
  { label: 'Visa (declined)',       number: '4000 0000 0000 0002', expiry: '12/29', cvc: '123', color: 'text-red-400'  },
  { label: 'Requires auth (3DS)',   number: '4000 0025 0000 3155', expiry: '12/29', cvc: '123', color: 'text-yellow-400' },
];

// ─── Usage bar ────────────────────────────────────────────────────────────────
function UsageBar({ icon: Icon, label, current, limit, barColor = 'bg-lime-400' }:
  { icon: React.ElementType; label: string; current: number; limit: number; barColor?: string }) {
  const unlimited = limit === -1;
  const pct  = unlimited ? 15 : Math.min(100, (current / limit) * 100);
  const over = !unlimited && current >= limit;
  const warn = !unlimited && pct >= 80 && !over;
  const bar  = over ? 'bg-red-500' : warn ? 'bg-yellow-400' : barColor;

  return (
    <div className="flex items-center gap-4 py-3.5 border-b border-border last:border-0">
      <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-baseline mb-1.5">
          <span className="text-sm text-foreground">{label}</span>
          <span className={`text-xs font-semibold tabular-nums ${over ? 'text-red-500' : warn ? 'text-yellow-500' : 'text-muted-foreground'}`}>
            {current.toLocaleString()} / {fmt(limit)}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
          <div className={`h-1.5 rounded-full transition-all duration-500 ${bar} ${unlimited ? 'opacity-30' : ''}`}
            style={{ width: `${pct}%` }} />
        </div>
      </div>
      {over && (
        <span className="text-[11px] bg-red-500/15 text-red-400 border border-red-500/30 rounded-full px-2 py-0.5 flex-shrink-0">
          Limit hit
        </span>
      )}
    </div>
  );
}

// ─── Copy button ──────────────────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text.replace(/\s/g, ''));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={copy}
      className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition flex-shrink-0">
      {copied ? <Check className="w-3.5 h-3.5 text-lime-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

// ─── Payment Modal ─────────────────────────────────────────────────────────────
interface PaymentModalProps {
  intent: SubscriptionIntent | null;
  onClose: () => void;
  onSuccess: (plan: string) => void;
}

function PaymentModal({ intent, onClose, onSuccess }: PaymentModalProps) {
  const cardRef      = useRef<any>(null);
  const stripeRef    = useRef<any>(null);
  const mountedRef   = useRef(false);
  const [cardReady,  setCardReady]  = useState(false);
  const [paying,     setPaying]     = useState(false);
  const [error,      setError]      = useState<string | null>(null);
  const [succeeded,  setSucceeded]  = useState(false);
  const [activeCard, setActiveCard] = useState(0);

  const open = Boolean(intent);

  // Load Stripe.js from CDN and mount Card Element
  useEffect(() => {
    if (!open || !intent || mountedRef.current) return;

    const init = async () => {
      // Load Stripe.js if not already loaded
      if (!(window as any).Stripe) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://js.stripe.com/v3/';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Stripe.js'));
          document.head.appendChild(s);
        });
      }

      const publishableKey = intent.publishable_key;
      if (!publishableKey) {
        setError('STRIPE_PUBLISHABLE_KEY is not configured. Add it to your backend .env.');
        return;
      }

      const stripe = (window as any).Stripe(publishableKey);
      stripeRef.current = stripe;

      const elements = stripe.elements();
      const card = elements.create('card', {
        style: {
          base: {
            color: 'var(--foreground, #f9fafb)',
            fontFamily: 'ui-sans-serif, system-ui, sans-serif',
            fontSize: '15px',
            fontSmoothing: 'antialiased',
            '::placeholder': { color: 'var(--muted-foreground, #6b7280)' },
          },
          invalid: { color: '#ef4444', iconColor: '#ef4444' },
        },
      });

      // Small delay to ensure the DOM element is painted
      setTimeout(() => {
        const el = document.getElementById('stripe-card-element');
        if (el) {
          card.mount(el);
          card.on('ready', () => setCardReady(true));
          card.on('change', (e: any) => {
            if (e.error) setError(e.error.message);
            else setError(null);
          });
          cardRef.current = { elements, card };
          mountedRef.current = true;
        }
      }, 80);
    };

    init().catch(err => setError(err.message));
  }, [open, intent]);

  // Cleanup on close
  useEffect(() => {
    if (!open) {
      cardRef.current?.card?.destroy?.();
      cardRef.current = null;
      mountedRef.current = false;
      setCardReady(false);
      setError(null);
      setPaying(false);
      setSucceeded(false);
    }
  }, [open]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && !paying) onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [paying, onClose]);

  async function handlePay() {
    if (!stripeRef.current || !cardRef.current || !intent) return;
    setPaying(true);
    setError(null);

    const { stripe } = { stripe: stripeRef.current };
    const { card }   = cardRef.current;

    try {
      const result = await stripe.confirmCardPayment(intent.client_secret, {
        payment_method: { card },
      });

      if (result.error) {
        setError(result.error.message || 'Payment failed. Please try again.');
        setPaying(false);
        return;
      }

      if (result.paymentIntent?.status === 'succeeded') {
        // Confirm plan activation on backend
        await apiFetch('/api/billing/activate-plan', {
          method: 'POST',
          body: { subscription_id: intent.subscription_id, plan: intent.plan },
        });
        setSucceeded(true);
        setTimeout(() => onSuccess(intent.plan), 2500);
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
      setPaying(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !paying && onClose()} />
      <div className="relative w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">

        {/* Success overlay */}
        {succeeded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0a2e1c] rounded-2xl">
            <div className="w-16 h-16 rounded-full bg-lime-400/20 border-2 border-lime-400 flex items-center justify-center mb-4 animate-bounce">
              <CheckCircle2 className="w-8 h-8 text-lime-400" />
            </div>
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="w-5 h-5 text-lime-400" />
              <p className="text-xl font-black text-white">Plan Upgraded!</p>
              <Sparkles className="w-5 h-5 text-lime-400" />
            </div>
            <p className="text-white/50 text-sm">
              You are now on the <span className="text-lime-400 font-semibold">{intent?.plan_name}</span> plan.
            </p>
            <p className="text-white/30 text-xs mt-3">Redirecting…</p>
          </div>
        )}

        {/* Header */}
        <div className="bg-[#0a2e1c] px-6 py-5 flex items-center justify-between">
          <div>
            <p className="text-lime-400/70 text-xs font-medium mb-0.5">Upgrading to</p>
            <h2 className="text-white font-black text-lg leading-tight">
              {intent?.plan_name} · ${intent?.price_usd}<span className="text-white/40 font-normal text-sm">/mo</span>
            </h2>
          </div>
          <button onClick={onClose} disabled={paying}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/60 hover:text-white transition disabled:opacity-40">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">

          {/* Test cards panel */}
          <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 overflow-hidden">
            <p className="text-[11px] font-bold text-yellow-400 uppercase tracking-wider px-4 pt-3 pb-1.5 border-b border-yellow-500/15">
              🧪 Stripe Test Mode — use a test card below
            </p>
            <div className="divide-y divide-yellow-500/10">
              {TEST_CARDS.map((card, i) => (
                <button key={i} onClick={() => setActiveCard(i)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition hover:bg-yellow-500/5 ${activeCard === i ? 'bg-yellow-500/10' : ''}`}>
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeCard === i ? 'bg-lime-400' : 'bg-white/20'}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold ${card.color}`}>{card.label}</p>
                    <p className="text-white/60 font-mono text-xs">{card.number} · {card.expiry} · {card.cvc}</p>
                  </div>
                  <CopyBtn text={card.number} />
                </button>
              ))}
            </div>
          </div>

          {/* Stripe card element */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-foreground flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-muted-foreground" /> Card details
            </label>
            <div className={`relative rounded-xl border transition ${error ? 'border-red-500/60' : 'border-border'} bg-muted px-4 py-3.5 min-h-[48px]`}>
              {!cardReady && (
                <div className="absolute inset-0 flex items-center px-4">
                  <RefreshCw className="w-4 h-4 text-muted-foreground animate-spin mr-2" />
                  <span className="text-sm text-muted-foreground">Loading card input…</span>
                </div>
              )}
              <div id="stripe-card-element" className={cardReady ? 'opacity-100' : 'opacity-0'} />
            </div>
            {error && (
              <p className="text-xs text-red-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> {error}
              </p>
            )}
          </div>

          {/* Pay button */}
          <button
            onClick={handlePay}
            disabled={!cardReady || paying}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-lime-400 hover:bg-lime-300 text-[#0a2e1c] font-black text-base transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {paying ? (
              <><RefreshCw className="w-4 h-4 animate-spin" /> Processing payment…</>
            ) : (
              <><Lock className="w-4 h-4" /> Pay ${intent?.price_usd}/mo</>
            )}
          </button>

          <p className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
            <Lock className="w-3 h-3" />
            Secured by Stripe · Cancel anytime
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function BillingPage() {
  const { organization, refreshOrg } = useAuth();
  const [plans,   setPlans]   = useState<PlanDef[]>([]);
  const [status,  setStatus]  = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast,   setToast]   = useState<{ msg: string; ok: boolean } | null>(null);
  const [payIntent, setPayIntent] = useState<SubscriptionIntent | null>(null);

  const showToast = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 5500);
  }, []);

  // Handle Stripe redirect params (from Checkout Session fallback)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('success') === '1') {
      showToast('Payment successful! Your plan has been activated.');
      refreshOrg();
      window.history.replaceState({}, '', '/billing');
    } else if (p.get('canceled') === '1') {
      showToast('Checkout was canceled. No changes were made.', false);
      window.history.replaceState({}, '', '/billing');
    }
  }, [refreshOrg, showToast]);

  const loadData = useCallback(async () => {
    try {
      const [pr, sr] = await Promise.all([
        apiFetch<{ plans: PlanDef[] }>('/api/billing/plans'),
        apiFetch<BillingStatus>('/api/billing/status'),
      ]);
      setPlans(pr.plans.sort((a, b) => PLAN_ORDER.indexOf(a.key) - PLAN_ORDER.indexOf(b.key)));
      setStatus(sr);
    } catch (e: any) {
      showToast(e.message || 'Failed to load billing info.', false);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { loadData(); }, [loadData]);

  // Open inline payment modal
  async function handleUpgrade(planKey: string) {
    setActionLoading(planKey);
    try {
      const intent = await apiFetch<SubscriptionIntent>('/api/billing/subscribe-intent', {
        method: 'POST', body: { plan: planKey },
      });
      setPayIntent(intent);
    } catch (e: any) {
      showToast(e.message || 'Could not initiate checkout.', false);
    } finally {
      setActionLoading(null);
    }
  }

  // Called when payment modal reports success
  async function handlePaymentSuccess(plan: string) {
    setPayIntent(null);
    showToast(`🎉 You are now on the ${plan.charAt(0).toUpperCase() + plan.slice(1)} plan!`);
    await refreshOrg();
    await loadData();
  }

  async function handleManage() {
    setActionLoading('portal');
    try {
      const d = await apiFetch<{ portal_url: string }>('/api/billing/portal', { method: 'POST' });
      window.location.href = d.portal_url;
    } catch (e: any) {
      showToast(e.message || 'Could not open billing portal.', false);
      setActionLoading(null);
    }
  }

  const curPlan   = status?.plan   || organization?.plan        || 'trial';
  const curStatus = status?.plan_status || organization?.plan_status || 'trialing';
  const trialDays = daysLeft(status?.trial_ends_at || organization?.trial_ends_at);
  const isActive  = curStatus === 'active';
  const resetDate = status?.usage?.usage_reset_at
    ? new Date(new Date(status.usage.usage_reset_at).getFullYear(),
               new Date(status.usage.usage_reset_at).getMonth() + 1, 1)
        .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null;

  return (
    <AppLayout>
      {/* Payment Modal */}
      <PaymentModal
        intent={payIntent}
        onClose={() => setPayIntent(null)}
        onSuccess={handlePaymentSuccess}
      />

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-5 py-3 rounded-xl shadow-2xl text-sm font-semibold
          flex items-center gap-2 max-w-sm transition-all
          ${toast.ok ? 'bg-lime-400 text-[#0a2e1c]' : 'bg-destructive text-destructive-foreground'}`}>
          {toast.ok
            ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            : <AlertTriangle className="w-4 h-4 flex-shrink-0" />}
          {toast.msg}
        </div>
      )}

      <div className="p-6 max-w-5xl mx-auto space-y-7">

        {/* ── Hero ── */}
        <div className="bg-[#0a2e1c] rounded-2xl p-6 flex items-center justify-between gap-4 overflow-hidden relative">
          <div className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-lime-400/10 blur-2xl pointer-events-none" />
          <div className="relative z-10">
            <p className="text-lime-400/70 text-sm font-medium mb-1 flex items-center gap-2">
              <Zap className="w-3.5 h-3.5" /> Billing &amp; Subscription
            </p>
            <h1 className="text-2xl font-black text-white">Manage your plan</h1>
            <p className="text-white/40 text-sm mt-1">
              Track usage, upgrade your organisation, and control your subscription.
            </p>
          </div>
          <div className="relative z-10 hidden sm:flex items-center gap-3 flex-shrink-0">
            {isActive && (
              <button onClick={handleManage} disabled={actionLoading === 'portal'}
                className="flex items-center gap-2 px-4 py-2 text-sm rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 transition disabled:opacity-50">
                <ExternalLink className="w-4 h-4" />
                {actionLoading === 'portal' ? 'Opening…' : 'Manage Subscription'}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24 text-muted-foreground">
            <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading billing info…
          </div>
        ) : (
          <>
            {/* ── Current plan card ── */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 px-6 py-4 border-b border-border">
                <h2 className="font-black text-foreground">Current Plan</h2>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${STATUS_BADGE[curStatus] || STATUS_BADGE.trialing}`}>
                  {curStatus.replace('_', ' ')}
                </span>
                {curPlan === 'trial' && curStatus === 'trialing' && (
                  <span className={`text-xs font-semibold ${trialDays <= 3 ? 'text-red-500' : trialDays <= 7 ? 'text-yellow-500' : 'text-muted-foreground'}`}>
                    {trialDays > 0 ? `${trialDays} day${trialDays !== 1 ? 's' : ''} remaining` : 'Trial expired'}
                  </span>
                )}
                {curStatus === 'past_due' && (
                  <span className="text-xs text-red-500 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Payment failed — update your card
                  </span>
                )}
                {isActive && (
                  <button onClick={handleManage} disabled={actionLoading === 'portal'}
                    className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition sm:hidden">
                    <ExternalLink className="w-3.5 h-3.5" /> Manage
                  </button>
                )}
              </div>

              {status?.usage && (
                <div className="px-6">
                  <UsageBar icon={Users}        label="Citizens registered this month"
                    current={status.usage.citizens_this_month}       limit={status.limits.citizens_per_month} barColor="bg-blue-400" />
                  <UsageBar icon={QrCode}       label="QR codes generated this month"
                    current={status.usage.qr_generated_this_month}   limit={status.limits.qr_per_month}       barColor="bg-lime-400" />
                  <UsageBar icon={CalendarDays} label="Events (lifetime total)"
                    current={status.usage.events_total}              limit={status.limits.events_total}       barColor="bg-purple-400" />
                </div>
              )}
              {resetDate && (
                <p className="text-xs text-muted-foreground/50 px-6 pb-4 mt-1">
                  Monthly counters reset on <span className="text-muted-foreground">{resetDate}</span>.
                </p>
              )}
            </div>

            {/* ── Plan cards ── */}
            <div>
              <h2 className="font-black text-foreground text-lg mb-4">Available Plans</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {plans.map((plan) => {
                  const isCurrent = plan.key === curPlan;
                  const idx       = PLAN_ORDER.indexOf(plan.key);
                  const curIdx    = PLAN_ORDER.indexOf(curPlan);
                  const isUpgrade = idx > curIdx;
                  const PlanIcon  = PLAN_ICONS[plan.key] || Zap;
                  const iconColor = PLAN_ICON_COLOR[plan.key] || 'text-muted-foreground';

                  return (
                    <div key={plan.key}
                      className={`relative flex flex-col rounded-2xl border p-5 gap-4 transition-all
                        ${isCurrent
                          ? 'border-lime-500/60 bg-[#0a2e1c] ring-1 ring-lime-500/20'
                          : PLAN_CARD[plan.key] || 'border-border bg-card'
                        }`}
                    >
                      {isCurrent && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-lime-400 text-[#0a2e1c] text-[10px] font-black px-3 py-0.5 rounded-full whitespace-nowrap">
                          CURRENT PLAN
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isCurrent ? 'bg-lime-400/20' : 'bg-muted'}`}>
                          <PlanIcon className={`w-4 h-4 ${isCurrent ? 'text-lime-400' : iconColor}`} />
                        </div>
                        <h3 className={`font-bold text-sm ${isCurrent ? 'text-white' : 'text-foreground'}`}>{plan.name}</h3>
                      </div>

                      <div className={`text-2xl font-black ${isCurrent ? 'text-white' : 'text-foreground'}`}>
                        {plan.price_usd === 0 ? 'Free'
                          : plan.price_usd != null ? (
                            <>${plan.price_usd}<span className={`text-sm font-normal ${isCurrent ? 'text-white/50' : 'text-muted-foreground'}`}>/mo</span></>
                          ) : 'Custom'}
                      </div>

                      <p className={`text-xs leading-relaxed ${isCurrent ? 'text-white/50' : 'text-muted-foreground'}`}>{plan.description}</p>

                      <ul className={`space-y-1.5 text-xs flex-1 ${isCurrent ? 'text-white/70' : 'text-muted-foreground'}`}>
                        <li className="flex items-center gap-2">
                          <Users className="w-3 h-3 flex-shrink-0 opacity-60" />
                          <span>{fmtShort(plan.limits.citizens_per_month)} citizens/mo</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <QrCode className="w-3 h-3 flex-shrink-0 opacity-60" />
                          <span>{fmtShort(plan.limits.qr_per_month)} QR codes/mo</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CalendarDays className="w-3 h-3 flex-shrink-0 opacity-60" />
                          <span>{fmtShort(plan.limits.events_total)} events</span>
                        </li>
                      </ul>

                      {/* CTA */}
                      {isCurrent ? (
                        <div className="mt-auto py-2 text-center text-xs text-lime-400/60 border border-lime-400/20 rounded-xl">
                          Your current plan
                        </div>
                      ) : plan.key === 'enterprise' ? (
                        <a href="mailto:sales@yourcompany.com?subject=Enterprise%20Plan%20Inquiry"
                          className="mt-auto text-center text-sm py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white transition flex items-center justify-center gap-1.5">
                          Contact Sales <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                      ) : isUpgrade && plan.has_stripe ? (
                        <button onClick={() => handleUpgrade(plan.key)} disabled={actionLoading === plan.key}
                          className={`mt-auto text-sm py-2.5 rounded-xl transition disabled:opacity-50 flex items-center justify-center gap-1.5 ${PLAN_BTN[plan.key] || 'bg-muted text-foreground'}`}>
                          {actionLoading === plan.key
                            ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Loading…</>
                            : <>Upgrade to {plan.name} <ArrowRight className="w-3.5 h-3.5" /></>}
                        </button>
                      ) : isUpgrade && !plan.has_stripe ? (
                        <div className="mt-auto py-2 text-center text-xs text-muted-foreground/50 border border-border rounded-xl">
                          Price not configured
                        </div>
                      ) : (
                        <button onClick={handleManage} disabled={actionLoading === 'portal'}
                          className="mt-auto text-sm py-2.5 rounded-xl bg-muted hover:bg-muted/80 text-muted-foreground transition disabled:opacity-50">
                          Manage via portal
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Billing notes ── */}
            <div className="bg-card border border-border rounded-2xl p-6 text-sm text-muted-foreground space-y-3">
              <h3 className="text-foreground font-black flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-muted-foreground" /> Billing notes
              </h3>
              <p>All plans are billed monthly. Cancel anytime — you keep access until the end of the billing period.</p>
              <p>Monthly usage counters (citizens and QR codes) reset on the 1st of each calendar month. Events count toward a lifetime total.</p>
              <p>Need a custom volume deal, annual pricing, or an enterprise SLA?{' '}
                <a href="mailto:sales@yourcompany.com" className="text-lime-400 hover:underline font-medium">Contact our team.</a>
              </p>
              {isActive && (
                <p>To cancel, change your card, or view invoices, use the{' '}
                  <button onClick={handleManage} className="text-lime-400 hover:underline font-medium">
                    Stripe billing portal
                  </button>.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
