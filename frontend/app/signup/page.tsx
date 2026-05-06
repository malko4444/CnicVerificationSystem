'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Shield, Eye, EyeOff, Loader2, Building2 } from 'lucide-react';

export default function SignupPage() {
  const { signup } = useAuth();
  const [form, setForm] = useState({ name: '', organization_name: '', email: '', password: '', confirm: '' });
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function setField(k: keyof typeof form, v: string) { setForm(p => ({ ...p, [k]: v })); setError(''); }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return; }
    if (form.password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setLoading(true);
    try { await signup({ name: form.name.trim(), organization_name: form.organization_name.trim(), email: form.email.trim(), password: form.password }); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : 'Signup failed.'); }
    finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen flex">
      {/* ── Left hero panel ── */}
      <div className="hidden lg:flex flex-col justify-between w-[52%] bg-[#0a2e1c] p-12 relative overflow-hidden">
        <div className="absolute -top-24 -right-16 w-96 h-96 rounded-full bg-lime-400/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 -left-10 w-64 h-64 rounded-full bg-green-700/20 blur-2xl pointer-events-none" />

        <div className="flex items-center gap-3 relative z-10">
          <div className="w-10 h-10 rounded-xl bg-lime-400 flex items-center justify-center">
            <Shield className="w-5 h-5 text-[#0a2e1c]" />
          </div>
          <span className="text-white font-bold text-lg">CNIC VerificationPro</span>
        </div>

        <div className="relative z-10 space-y-6">
          <div className="inline-flex items-center gap-2 bg-lime-400/15 border border-lime-400/30 rounded-full px-4 py-1.5 text-lime-400 text-xs font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-lime-400" />
            Free to get started
          </div>
          <h1 className="text-5xl font-black text-white leading-[1.1]">
            Run Events<br />
            <span className="text-lime-400">Like a Pro.</span>
          </h1>
          <p className="text-white/50 text-base leading-relaxed max-w-sm">
            Create your organizer account and start managing events, issuing QR tickets, and verifying CNICs in minutes.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-6 border-t border-white/10">
            {[['2 min', 'Setup time'], ['Free', 'To start'], ['Unlimited', 'Events'], ['Real-time', 'Scanning']].map(([n, l]) => (
              <div key={l} className="bg-white/5 rounded-xl p-3">
                <p className="text-xl font-black text-lime-400">{n}</p>
                <p className="text-white/40 text-xs">{l}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-white/20 text-xs relative z-10">© 2026 CNIC VerificationPro</p>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex-1 flex items-center justify-center p-6 bg-background overflow-y-auto">
        <div className="w-full max-w-md py-8">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-9 h-9 rounded-xl bg-[#0a2e1c] flex items-center justify-center">
              <Shield className="w-5 h-5 text-lime-400" />
            </div>
            <span className="text-foreground font-bold">CNIC VerificationPro</span>
          </div>

          <h2 className="text-3xl font-black text-foreground mb-1">Create account</h2>
          <p className="text-muted-foreground text-sm mb-8">Register as an event organizer</p>

          {error && (
            <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-300 rounded-xl px-4 py-3 text-sm mb-5">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Full Name</label>
              <input value={form.name} onChange={e => setField('name', e.target.value)} required autoFocus
                placeholder="Muhammad Ali" className="w-full px-4 py-3 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Organization Name</label>
              <div className="relative">
                <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input value={form.organization_name} onChange={e => setField('organization_name', e.target.value)} required
                  placeholder="Acme Events Co." className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Email address</label>
              <input type="email" value={form.email} onChange={e => setField('email', e.target.value)} required
                placeholder="you@example.com" className="w-full px-4 py-3 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Password</label>
              <div className="relative">
                <input type={showPass ? 'text' : 'password'} value={form.password}
                  onChange={e => setField('password', e.target.value)} required placeholder="Min 8 characters"
                  className="w-full px-4 py-3 pr-11 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm" />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">Confirm Password</label>
              <input type="password" value={form.confirm} onChange={e => setField('confirm', e.target.value)} required
                placeholder="••••••••" className="w-full px-4 py-3 rounded-xl border-2 border-border bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm" />
            </div>

            <button type="submit" disabled={loading}
              className="w-full py-3 bg-[#0a2e1c] hover:bg-green-900 disabled:opacity-60 text-lime-400 font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm mt-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Creating account…' : 'Create account →'}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account?{' '}
            <Link href="/login" className="text-green-700 dark:text-green-400 font-semibold hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
