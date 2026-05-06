'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppLayout from '@/components/AppLayout';
import apiFetch from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  CalendarDays, QrCode, ScanLine, CreditCard,
  TrendingUp, CheckCircle2, Clock, ArrowRight, Users, Ticket,
} from 'lucide-react';

interface DashboardStats {
  total_events?: number; active_events?: number; total_citizens?: number;
  total_qr_codes?: number; active_qr_codes?: number; used_qr_codes?: number;
  total_verifications?: number; successful_verifications?: number;
}
interface RecentEvent {
  event_id: string; event_name: string; event_date: string; location?: string;
  total_registrations?: number; is_active: boolean;
}

const QUICK_ACTIONS = [
  { href: '/events', icon: CalendarDays, label: 'Manage Events', desc: 'Create events, add attendees & issue tickets', accent: 'bg-lime-400', text: 'text-[#0a2e1c]' },
  { href: '/generate-qr', icon: QrCode, label: 'Generate QR', desc: 'Generate QR tickets for attendees', accent: 'bg-green-700', text: 'text-white' },
  { href: '/gate-scan', icon: ScanLine, label: 'Gate Scan', desc: 'Scan QR codes at event entrance', accent: 'bg-[#0a2e1c]', text: 'text-lime-400' },
  { href: '/scan-cnic', icon: CreditCard, label: 'Add Citizens', desc: 'Register citizens or bulk import CSV', accent: 'bg-emerald-600', text: 'text-white' },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [events, setEvents] = useState<RecentEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<DashboardStats>('/api/dashboard-stats'),
      apiFetch<RecentEvent[]>('/api/events'),
    ]).then(([s, e]) => { setStats(s); setEvents(e.slice(0, 6)); })
      .catch(() => {}).finally(() => setLoading(false));
  }, [user]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const statCards = [
    { icon: CalendarDays, label: 'Total Events', value: stats?.total_events ?? 0, sub: `${stats?.active_events ?? 0} active`, bg: 'bg-[#0a2e1c]', fg: 'text-lime-400', subFg: 'text-lime-400/60' },
    { icon: Users, label: 'Citizens', value: stats?.total_citizens ?? 0, sub: 'Registered', bg: 'bg-green-700', fg: 'text-white', subFg: 'text-white/60' },
    { icon: Ticket, label: 'QR Codes', value: stats?.total_qr_codes ?? 0, sub: `${stats?.active_qr_codes ?? 0} active`, bg: 'bg-lime-400', fg: 'text-[#0a2e1c]', subFg: 'text-[#0a2e1c]/60' },
    { icon: CheckCircle2, label: 'Verifications', value: stats?.total_verifications ?? 0, sub: `${stats?.successful_verifications ?? 0} passed`, bg: 'bg-emerald-600', fg: 'text-white', subFg: 'text-white/60' },
  ];

  return (
    <AppLayout>
      <div className="p-6 max-w-6xl mx-auto space-y-7">

        {/* ── Hero header ── */}
        <div className="bg-[#0a2e1c] rounded-2xl p-6 flex items-center justify-between overflow-hidden relative">
          <div className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-lime-400/10 blur-2xl pointer-events-none" />
          <div className="relative z-10">
            <p className="text-lime-400/70 text-sm font-medium mb-1">{greeting} 👋</p>
            <h1 className="text-2xl font-black text-white leading-tight">
              {user?.name?.split(' ')[0]},&nbsp;
              {user?.role === 'super_admin' ? 'System Overview' : user?.organization_name ?? 'Your Dashboard'}
            </h1>
            <p className="text-white/40 text-sm mt-1">
              {user?.role === 'super_admin' ? 'Full access to all system data.' : 'Manage your events and attendees.'}
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-2 relative z-10">
            <Link href="/events" className="bg-lime-400 hover:bg-lime-300 text-[#0a2e1c] font-bold text-sm px-4 py-2 rounded-xl transition">
              + New Event
            </Link>
          </div>
        </div>

        {/* ── Stat cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="rounded-2xl h-28 animate-pulse bg-card border border-border" />)
            : statCards.map(({ icon: Icon, label, value, sub, bg, fg, subFg }) => (
              <div key={label} className={`${bg} rounded-2xl p-5 flex flex-col gap-2`}>
                <div className={`w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center`}>
                  <Icon className={`w-4.5 h-4.5 ${fg}`} />
                </div>
                <div>
                  <p className={`text-2xl font-black ${fg}`}>{value}</p>
                  <p className={`text-xs font-semibold ${fg} opacity-90`}>{label}</p>
                  <p className={`text-xs ${subFg} mt-0.5`}>{sub}</p>
                </div>
              </div>
            ))
          }
        </div>

        {/* ── Quick actions ── */}
        <div>
          <h2 className="font-black text-foreground text-lg mb-4">Quick Actions</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {QUICK_ACTIONS.map(({ href, icon: Icon, label, desc, accent, text }) => (
              <Link key={href} href={href}
                className="group bg-card border border-border rounded-2xl p-5 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col gap-4">
                <div className={`w-10 h-10 rounded-xl ${accent} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${text}`} />
                </div>
                <div>
                  <p className="font-bold text-foreground text-sm">{label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-green-700 group-hover:translate-x-1 transition-all mt-auto" />
              </Link>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-5 gap-6">
          {/* ── Recent events ── */}
          <div className="lg:col-span-3 bg-card border border-border rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h2 className="font-black text-foreground">Recent Events</h2>
              <Link href="/events" className="text-green-700 dark:text-green-400 text-xs font-semibold hover:underline flex items-center gap-1">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="divide-y divide-border">
              {events.length === 0 && !loading && (
                <div className="py-12 text-center">
                  <CalendarDays className="w-10 h-10 mx-auto mb-3 text-muted-foreground/30" />
                  <p className="text-sm text-muted-foreground">No events yet.</p>
                  <Link href="/events" className="text-green-700 dark:text-green-400 text-sm font-semibold hover:underline">Create your first event →</Link>
                </div>
              )}
              {events.map(ev => (
                <div key={ev.event_id} className="px-5 py-3.5 flex items-center gap-3 hover:bg-muted/30 transition">
                  <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${ev.is_active ? 'bg-lime-400' : 'bg-muted-foreground/30'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-foreground truncate">{ev.event_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(ev.event_date).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {ev.location && ` · ${ev.location}`}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-black text-foreground">{ev.total_registrations ?? 0}</p>
                    <p className="text-xs text-muted-foreground">registered</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── QR breakdown ── */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-black text-foreground">QR Breakdown</h2>
            {[
              { icon: CheckCircle2, label: 'Active', value: stats?.active_qr_codes ?? 0, color: 'text-lime-600 dark:text-lime-400', bg: 'bg-lime-50 dark:bg-lime-900/20' },
              { icon: TrendingUp, label: 'Used', value: stats?.used_qr_codes ?? 0, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/20' },
              { icon: Clock, label: 'Expired', value: (stats?.total_qr_codes ?? 0) - (stats?.active_qr_codes ?? 0) - (stats?.used_qr_codes ?? 0), color: 'text-red-500 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20' },
            ].map(({ icon: Icon, label, value, color, bg }) => (
              <div key={label} className={`${bg} rounded-2xl p-4 flex items-center gap-4`}>
                <div className="w-10 h-10 rounded-xl bg-white/60 dark:bg-white/10 flex items-center justify-center flex-shrink-0">
                  <Icon className={`w-5 h-5 ${color}`} />
                </div>
                <div>
                  <p className={`text-2xl font-black ${color}`}>{value}</p>
                  <p className="text-xs text-muted-foreground font-medium">{label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </AppLayout>
  );
}
