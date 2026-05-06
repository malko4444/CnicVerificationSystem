'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useAuth } from '@/contexts/AuthContext';
import {
  Shield, LayoutDashboard, CalendarDays, QrCode,
  ScanLine, CreditCard, LogOut, Moon, Sun, Menu, X, User, Mail,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/events', label: 'Events', icon: CalendarDays },
  { href: '/generate-qr', label: 'Generate QR', icon: QrCode },
  { href: '/gate-scan', label: 'Gate Scan', icon: ScanLine },
  { href: '/scan-cnic', label: 'Citizens', icon: CreditCard },
];

const SETTINGS_NAV = [
  { href: '/settings/email', label: 'Email Config', icon: Mail },
];

const ALL_NAV = [...NAV_ITEMS, ...SETTINGS_NAV];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [loading, user, router]);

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

  function NavLink({ href, label, icon: Icon }: { href: string; label: string; icon: React.ElementType }) {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href));
    return (
      <Link
        href={href}
        onClick={() => setSidebarOpen(false)}
        className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all group
          ${active ? 'bg-lime-400 text-[#0a2e1c]' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
      >
        <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-[#0a2e1c]' : 'text-white/50 group-hover:text-white'}`} />
        {label}
      </Link>
    );
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/60 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* ─── Sidebar ──────────────────────────────────────────────────────── */}
      <aside className={`
        fixed inset-y-0 left-0 z-30 w-64 flex flex-col bg-[#0a2e1c]
        transition-transform duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:relative lg:translate-x-0 lg:flex
      `}>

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
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-white/60 hover:bg-red-500/20 hover:text-red-300 transition-all"
          >
            <LogOut className="w-4 h-4" /> Log out
          </button>
        </div>

      </aside>

      {/* ─── Main content ─────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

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
                title="Toggle theme"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}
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
