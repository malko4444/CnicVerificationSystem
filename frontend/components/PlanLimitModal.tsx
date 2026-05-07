'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Zap, X, TrendingUp, CreditCard, AlertTriangle } from 'lucide-react';
import { PlanLimitError } from '@/lib/api';

interface Props {
  error: PlanLimitError | null;
  onClose: () => void;
}

const CODE_META: Record<string, { icon: React.ElementType; title: string; color: string }> = {
  PLAN_LIMIT_REACHED: { icon: TrendingUp, title: 'Plan Limit Reached', color: 'text-yellow-400' },
  TRIAL_EXPIRED:      { icon: Zap,        title: 'Trial Expired',       color: 'text-orange-400' },
  SUBSCRIPTION_CANCELED: { icon: CreditCard, title: 'Subscription Canceled', color: 'text-red-400' },
  PAYMENT_PAST_DUE:   { icon: AlertTriangle, title: 'Payment Past Due', color: 'text-red-400' },
};

export default function PlanLimitModal({ error, onClose }: Props) {
  const router = useRouter();

  useEffect(() => {
    if (!error) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [error, onClose]);

  if (!error) return null;

  const meta = CODE_META[error.code] || CODE_META.PLAN_LIMIT_REACHED;
  const Icon = meta.icon;

  function handleUpgrade() {
    onClose();
    router.push(error!.upgrade_url || '/billing');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-5">

        {/* Close */}
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-white transition">
          <X className="w-5 h-5" />
        </button>

        {/* Icon + title */}
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-gray-800 flex items-center justify-center flex-shrink-0">
            <Icon className={`w-6 h-6 ${meta.color}`} />
          </div>
          <div>
            <h2 className="text-white font-bold text-lg leading-tight">{meta.title}</h2>
            <p className="text-gray-400 text-sm mt-0.5">{error.message}</p>
          </div>
        </div>

        {/* Usage detail */}
        {error.limit !== undefined && error.current_usage !== undefined && (
          <div className="bg-gray-800 rounded-xl p-4">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-400">Current usage</span>
              <span className="text-white font-semibold">{error.current_usage} / {error.limit}</span>
            </div>
            <div className="h-2 rounded-full bg-gray-700">
              <div className="h-2 rounded-full bg-red-500 w-full" />
            </div>
            <p className="text-gray-500 text-xs mt-2">Upgrade to get higher limits and continue working.</p>
          </div>
        )}

        {/* CTA */}
        <div className="flex gap-3">
          <button
            onClick={handleUpgrade}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-lime-500 hover:bg-lime-400 text-black font-semibold text-sm transition"
          >
            <Zap className="w-4 h-4" />
            Upgrade Plan
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm transition"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
