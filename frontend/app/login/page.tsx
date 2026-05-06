'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Shield, Eye, EyeOff, Loader2, QrCode, ScanLine, Users } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try { await login(email.trim(), password); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : 'Login failed.'); }
    finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen flex">
      {/* ── Left hero panel ── */}
      <div className="hidden lg:flex flex-col justify-between w-[52%] bg-[#0a2e1c] p-12 relative overflow-hidden">
        {/* Background decorative circles */}
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-lime-400/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-72 h-72 rounded-full bg-green-700/20 blur-2xl pointer-events-none" />

        {/* Logo */}
        <div className="flex items-center gap-3 relative z-10">
          <div className="w-10 h-10 rounded-xl bg-lime-400 flex items-center justify-center">
            <Shield className="w-5 h-5 text-[#0a2e1c]" />
          </div>
          <span className="text-white font-bold text-lg">CNIC VerificationPro</span>
        </div>

        {/* Hero text */}
        <div className="relative z-10 space-y-8">
          <div>
            <div className="inline-flex items-center gap-2 bg-lime-400/15 border border-lime-400/30 rounded-full px-4 py-1.5 text-lime-400 text-xs font-semibold mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-lime-400 animate-pulse" />
              Trusted by 200+ Organizers
            </div>
            <h1 className="text-5xl font-black text-white leading-[1.1]">
              Verify Smarter.<br />
              <span className="text-lime-400">Scale Faster.</span>
            </h1>
            <p className="text-white/50 text-base mt-4 leading-relaxed max-w-sm">
              Pakistan&apos;s most advanced CNIC verification and event ticketing platform.
            </p>
          </div>

          {/* Feature pills */}
          <div className="space-y-3">
            {[
              { icon: QrCode, text: 'Instant QR ticket generation' },
              { icon: ScanLine, text: 'Real-time gate scanning' },
              { icon: Users, text: 'Multi-event attendee management' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-4 h-4 text-lime-400" />
                </div>
                <span className="text-white/70 text-sm">{text}</span>
              </div>
            ))}
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
            {[['3k+', 'Events Managed'], ['200+', 'Organizers'], ['50k+', 'Attendees']].map(([n, l]) => (
              <div key={l}>
                <p className="text-2xl font-black text-lime-400">{n}</p>
                <p className="text-white/40 text-xs">{l}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-white/20 text-xs relative z-10">© 2026 CNIC VerificationPro</p>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex-1 flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-9 h-9 rounded-xl bg-[#0a2e1c] flex items-center justify-center">
              <Shield className="w-5 h-5 text-lime-400" />
            </div>
            <span className="text-foreground font-bold">CNIC VerificationPro</span>
          </div>

          <h2 className="text-3xl font-black text-foreground mb-1">Welcome back</h2>
          <p className="text-muted-foreground text-sm mb-8">Sign in to your organizer account</p>

          {error && (
            <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-300 rounded-xl px-4 py-3 text-sm mb-5">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Email address</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                required autoFocus placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'} value={password}
                  onChange={e => setPassword(e.target.value)} required placeholder="••••••••"
                  className="w-full px-4 py-3 pr-11 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm"
                />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full py-3 bg-[#0a2e1c] hover:bg-green-900 disabled:opacity-60 text-lime-400 font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm mt-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Signing in…' : 'Sign in →'}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            New organizer?{' '}
            <Link href="/signup" className="text-green-700 dark:text-green-400 font-semibold hover:underline">
              Create account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
