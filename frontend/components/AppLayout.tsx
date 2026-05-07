'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useAuth } from '@/contexts/AuthContext';
import PlanLimitModal from '@/components/PlanLimitModal';
import { PlanLimitError } from '@/lib/api';
import {
  Shield, LayoutDashboard, CalendarDays, QrCode,
  ScanLine, CreditCard, LogOut, Moon, Sun, Menu, X, User, Mail,
  Zap, AlertTriangle,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/',            label: 'Dashboard',  icon: LayoutDashboard },
  { href: '/events',      label: 'Events',     icon: CalendarDays },
  { href: '/generate-qr', label: 'Generate QR',icon: QrCode },
  { href: '/gate-scan',   label: 'Gate Scan',  icon: ScanLine },
  { href: '/scan-cnic',   label: 'Citizens',   icon: CreditCard },
];
const SETTINGS_NAV = [
  { href: '/settings/email', label: 'Email Config', icon: Mail },
];
const ALL_NAV = [...NAV_ITEMS, ...SETTINGS_NAV, { href: '/billing', label: 'Billing', icon: Zap }];

const PLAN_COLORS: Record<string, string> = {
  trial:      'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  starter:    'bg-blue-500/20 text-blue-300 border-blue-500/30',
  pro:        'bg-lime-500/20 text-lime-300 border-lime-500/30',
  enterprise: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
};

function daysLeft(dateStr?: string) {
  if (!dateStr) return 0;
  return Math.max(0, Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000));
}

// Global event bus for plan limit errors
export const planLimitEvents = {
  _listeners: [] as Array<(err: PlanLimitError) => void>,
  emit(err: PlanLimitError) { this._listeners.forEach(fn => fn(err)); },
  on(fn: (err: PlanLimitError) => void) {
    this._listeners.push(fn);
    return () => { this._listeners = this._listeners.filter(l => l !== fn); };
  },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, organization, loading, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [planError, setPlanError] = useState<PlanLimitError | null>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => { if (!loading && !user) router.push('/login'); }, [loading, user, router]);

  // Listen for plan limit errors emitted from anywhere in the app
  useEffect(() => {
    return planLimitEvents.on((err) => setPlanError(err));
  }, []);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a2e1c]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-lime-400 flex items-center justify-center">
            <Shield className="w-7 h-7 text-[#0a2e1c]" />
          </div>
          <p className="text-white/60 text-sm font-medium">Loading…</p>
        </div>
      </div>
    );
  }

  const isDark = mounted ? theme === 'dark' : false;
  const currentLabel = ALL_NAV.find(n => pathname === n.href || pathname.startsWith(n.href + '/'))?.label ?? 'CNIC VerificationPro';

  // Trial / billing status banner
  const plan = organization?.plan || 'trial';
  const planStatus = organization?.plan_status || 'trialing';
  const trialDays = daysLeft(organization?.trial_ends_at);
  const showTrialBanner = plan === 'trial' && planStatus === 'trialing' && trialDays <= 7;
  const showExpiredBanner = plan === 'trial' && planStatus === 'trialing' && trialDays === 0;
  const showPastDueBanner = planStatus === 'past_due';

  function NavLink({ href, label, icon: Icon }: { href: string; label: string; icon: React.ElementType }) {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href));
    const isBilling = href === '/billing';
    return (
      <Link
        href={href}
        onClick={() => setSidebarOpen(false)}
        className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all group
          ${active
            ? 'bg-lime-400 text-[#0a2e1c]'
            : isBilling
              ? 'text-lime-300/80 hover:bg-lime-400/10 hover:text-lime-300 border border-lime-400/20'
              : 'text-white/70 hover:bg-white/10 hover:text-white'
          }`}
      >
        <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-[#0a2e1c]' : isBilling ? 'text-lime-400' : 'text-white/50 group-hover:text-white'}`} />
        {label}
        {isBilling && plan && !active && (
          <span className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${PLAN_COLORS[plan] || PLAN_COLORS.trial}`}>
            {plan.toUpperCase()}
          </span>
        )}
      </Link>
    );
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Plan limit modal */}
      <PlanLimitModal error={planError} onClose={() => setPlanError(null)} />

      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-20 bg-black/60 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 flex flex-col bg-[#0a2e1c] transition-transform duration-300 ease-in-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:translate-x-0 lg:flex`}>

        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10 flex-shrink-0">
          <div className="w-9 h-9 rounded-xl bg-lime-400 flex items-center justify-center flex-shrink-0">
            <Shield className="w-5 h-5 text-[#0a2e1c]" />
          </div>
          <div className="min-w-0">
            <p className="text-white font-bold text-sm leading-tight truncate">CNIC VerificationPro</p>
            <p className="text-lime-400/70 text-[11px] truncate">
              {user.role === 'super_admin' ? 'Super Admin' : user.organization_name || 'Organizer'}
            </p>
          </div>
          <button className="ml-auto lg:hidden text-white/50 hover:text-white" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(item => <NavLink key={item.href} {...item} />)}
        </nav>

        {/* Settings section */}
        <div className="px-3 pb-2 border-t border-white/10 pt-3">
          <p className="text-white/25 text-[10px] font-semibold uppercase tracking-widest px-4 mb-1.5">Settings</p>
          {SETTINGS_NAV.map(item => <NavLink key={item.href} {...item} />)}
        </div>

        {/* Billing nav item */}
        <div className="px-3 pb-2">
          <NavLink href="/billing" label="Billing" icon={Zap} />
        </div>

        {/* Trial warning in sidebar */}
        {showTrialBanner && !showExpiredBanner && (
          <div className="mx-3 mb-2 px-4 py-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
            <p className="text-yellow-300 text-xs font-semibold">{trialDays} day{trialDays !== 1 ? 's' : ''} left in trial</p>
            <Link href="/billing" className="text-yellow-400/70 text-[11px] hover:text-yellow-300 transition">Upgrade now →</Link>
          </div>
        )}
        {showExpiredBanner && (
          <div className="mx-3 mb-2 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20">
            <p className="text-red-300 text-xs font-semibold">Trial expired</p>
            <Link href="/billing" className="text-red-400/70 text-[11px] hover:text-red-300 transition">Upgrade to continue →</Link>
          </div>
        )}

        {/* User + logout */}
        <div className="px-3 py-3 border-t border-white/10 space-y-1 flex-shrink-0">
          <div className="flex items-center gap-3 px-4 py-2 rounded-xl">
            <div className="w-7 h-7 rounded-full bg-lime-400/20 flex items-center justify-center flex-shrink-0">
              <User className="w-3.5 h-3.5 text-lime-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white text-xs font-semibold truncate">{user.name}</p>
              <p className="text-white/40 text-[10px] truncate">{user.email}</p>
            </div>
          </div>
          <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-white/60 hover:bg-red-500/20 hover:text-red-300 transition-all">
            <LogOut className="w-4 h-4" /> Log out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Past-due top banner */}
        {showPastDueBanner && (
          <div className="flex items-center justify-center gap-3 px-4 py-2 bg-red-600 text-white text-sm font-medium">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>Payment past due — your access may be restricted soon.</span>
            <Link href="/billing" className="underline hover:no-underline font-semibold">Update billing →</Link>
          </div>
        )}

        {/* Top bar */}
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-card/80 backdrop-blur-sm flex-shrink-0">
          <button className="lg:hidden text-muted-foreground hover:text-foreground" onClick={() => setSidebarOpen(true)}>
            <Menu className="w-5 h-5" />
          </button>
          <div className="hidden lg:flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">{currentLabel}</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            {mounted && (
              <button
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                className="w-8 h-8 rounded-lg border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
            <Link href="/billing" className={`hidden sm:flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${PLAN_COLORS[plan] || PLAN_COLORS.trial}`}>
              <Zap className="w-3 h-3" />
              {plan.charAt(0).toUpperCase() + plan.slice(1)}
            </Link>
            <div className="w-8 h-8 rounded-full bg-lime-400 flex items-center justify-center">
              <span className="text-[#0a2e1c] text-xs font-bold">{user.name.charAt(0).toUpperCase()}</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
