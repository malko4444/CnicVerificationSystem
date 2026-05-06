"use client"

import { useState, useEffect } from "react"
import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import {
  Mail, Eye, EyeOff, Loader2, CheckCircle, AlertCircle,
  Send, Save, Info, ChevronDown, ChevronUp, ExternalLink,
  Shield, Smartphone, Key, Copy, Check, BookOpen, X,
} from "lucide-react"

/* ─── Types ─────────────────────────────────────────────────────────────────── */
interface EmailConfig {
  host: string; port: number; user: string; pass: string; from_name: string; configured: boolean
}

/* ─── Guide steps data ───────────────────────────────────────────────────────── */
const GUIDE_STEPS = [
  {
    step: 1,
    icon: Shield,
    title: "Enable 2-Step Verification on your Google Account",
    color: "bg-blue-500",
    substeps: [
      { text: "Go to your Google Account", url: "https://myaccount.google.com", linkText: "myaccount.google.com" },
      { text: 'Click "Security" in the left sidebar' },
      { text: 'Under "How you sign in to Google", click "2-Step Verification"' },
      { text: 'Click "Get started" and follow the on-screen steps' },
      { text: "Choose your second factor — Authenticator app, SMS, or hardware key" },
      { text: "Complete setup. 2-Step Verification is now active ✓" },
    ],
    note: "This step is required before you can generate App Passwords. Without 2FA, the App Password option won't appear.",
  },
  {
    step: 2,
    icon: Key,
    title: "Generate a 16-digit App Password",
    color: "bg-[#0a2e1c]",
    substeps: [
      { text: "Go to your Google Account → Security", url: "https://myaccount.google.com/security", linkText: "myaccount.google.com/security" },
      { text: 'Scroll to "How you sign in to Google" → click "2-Step Verification"' },
      { text: 'Scroll to the very bottom → click "App passwords"' },
      { text: 'In the "App name" field, type something like "CNIC VerificationPro"' },
      { text: 'Click "Create"' },
      { text: "A yellow box will appear showing your 16-character password (e.g. abcd efgh ijkl mnop)" },
      { text: "Copy it immediately — Google only shows it once" },
    ],
    note: 'The password appears as 4 groups of 4 letters separated by spaces (e.g. "abcd efgh ijkl mnop"). Paste it as-is — spaces are stripped automatically.',
    badge: "16-digit password",
  },
  {
    step: 3,
    icon: Smartphone,
    title: "Paste the App Password into CNIC VerificationPro",
    color: "bg-lime-500",
    substeps: [
      { text: 'In the form below, enter your Gmail address in the "Gmail Address" field' },
      { text: 'Paste the 16-digit App Password in the "App Password" field' },
      { text: 'Set a "From Name" — this shows as the sender name in emails (e.g. "Pak Events")' },
      { text: 'Click "Save Configuration"' },
      { text: 'Click "Send Test Email" to verify everything works' },
    ],
    note: "Your App Password gives CNIC VerificationPro permission to send emails on your behalf — without sharing your actual Gmail password.",
  },
]

/* ─── Copyable example ────────────────────────────────────────────────────────── */
function CopySnippet({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
      className="inline-flex items-center gap-1.5 bg-muted border border-border rounded-lg px-3 py-1.5 text-xs font-mono text-foreground hover:bg-muted/80 transition"
    >
      <code>{text}</code>
      {copied ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3 text-muted-foreground" />}
    </button>
  )
}

/* ─── Main ───────────────────────────────────────────────────────────────────── */
export default function EmailSettingsPage() {
  const [config, setConfig] = useState<EmailConfig>({ host: "smtp.gmail.com", port: 587, user: "", pass: "", from_name: "", configured: false })
  const [showPass, setShowPass] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testEmail, setTestEmail] = useState("")
  const [showTestInput, setShowTestInput] = useState(false)
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [openStep, setOpenStep] = useState<number | null>(1)
  const [showAdvanced, setShowAdvanced] = useState(false)

  useEffect(() => {
    apiFetch<EmailConfig>("/api/settings/email")
      .then(d => { setConfig(d); if (d.configured) setOpenStep(null) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true); setSaveMsg(null)
    try {
      await apiFetch("/api/settings/email", { method: "PUT", body: { host: config.host, port: config.port, user: config.user, pass: config.pass, from_name: config.from_name } })
      setSaveMsg({ ok: true, text: "Configuration saved successfully!" })
      setConfig(prev => ({ ...prev, configured: true }))
    } catch (err: unknown) {
      setSaveMsg({ ok: false, text: err instanceof Error ? err.message : "Save failed." })
    } finally { setSaving(false) }
  }

  async function handleTest() {
    if (!testEmail.includes("@")) { setTestMsg({ ok: false, text: "Enter a valid recipient email first." }); return }
    setTesting(true); setTestMsg(null)
    try {
      await apiFetch("/api/settings/email/test", { method: "POST", body: { to: testEmail } })
      setTestMsg({ ok: true, text: `Test email sent to ${testEmail} ✓` })
    } catch (err: unknown) {
      setTestMsg({ ok: false, text: err instanceof Error ? err.message : "Test failed." })
    } finally { setTesting(false) }
  }

  if (loading) return (
    <AppLayout>
      <div className="p-6 flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    </AppLayout>
  )

  return (
    <AppLayout>
      <div className="p-6 max-w-3xl mx-auto space-y-6">

        {/* ── Page header ── */}
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#0a2e1c] flex items-center justify-center flex-shrink-0">
            <Mail className="w-5 h-5 text-lime-400" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-foreground">Email Configuration</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Connect your Gmail to send QR tickets to attendees</p>
          </div>
          {config.configured && (
            <div className="ml-auto flex items-center gap-1.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-3 py-1.5 rounded-full text-xs font-semibold">
              <CheckCircle className="w-3.5 h-3.5" /> Connected
            </div>
          )}
        </div>

        {/* ── Step-by-step guide ── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <button
            onClick={() => setOpenStep(openStep === 0 ? null : 0)}
            className="w-full flex items-center justify-between px-5 py-4 text-left"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="w-4 h-4 text-[#0a2e1c] dark:text-lime-400" />
              <span className="font-bold text-foreground">Setup Guide — How to get your Gmail App Password</span>
            </div>
            {openStep === 0 ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {openStep === 0 && (
            <div className="border-t border-border">
              {GUIDE_STEPS.map(({ step, icon: Icon, title, color, substeps, note, badge }) => (
                <div key={step} className="border-b border-border last:border-0">
                  <button
                    onClick={() => setOpenStep(openStep === step ? null : step)}
                    className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-muted/30 transition"
                  >
                    <div className={`w-8 h-8 rounded-xl ${color} flex items-center justify-center flex-shrink-0`}>
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground font-medium">Step {step}</span>
                        {badge && <span className="bg-lime-100 dark:bg-lime-900/30 text-lime-700 dark:text-lime-400 text-xs font-bold px-2 py-0.5 rounded-full">{badge}</span>}
                      </div>
                      <p className="font-semibold text-foreground text-sm mt-0.5">{title}</p>
                    </div>
                    {openStep === step ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                  </button>

                  {openStep === step && (
                    <div className="px-5 pb-5 space-y-3">
                      <ol className="space-y-2.5">
                        {substeps.map((sub, i) => (
                          <li key={i} className="flex items-start gap-3 text-sm">
                            <span className="w-5 h-5 rounded-full bg-muted flex items-center justify-center flex-shrink-0 text-xs font-bold text-muted-foreground mt-0.5">{i + 1}</span>
                            <span className="text-foreground leading-relaxed">
                              {sub.text}
                              {sub.url && (
                                <a href={sub.url} target="_blank" rel="noreferrer"
                                  className="inline-flex items-center gap-1 ml-1.5 text-green-700 dark:text-green-400 font-medium hover:underline">
                                  {sub.linkText} <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </span>
                          </li>
                        ))}
                      </ol>

                      {(step as number) === 2 && (
                        <div className="bg-[#0a2e1c] rounded-xl p-4 space-y-2">
                          <p className="text-lime-400 text-xs font-bold uppercase tracking-wide">Example App Password</p>
                          <div className="flex items-center gap-3">
                            <CopySnippet text="abcd efgh ijkl mnop" />
                            <span className="text-white/50 text-xs">← 16 chars, 4 groups</span>
                          </div>
                          <p className="text-white/60 text-xs">Spaces are stripped automatically when saved</p>
                        </div>
                      )}

                      <div className="flex items-start gap-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
                        <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                        <p className="text-amber-800 dark:text-amber-300 text-xs leading-relaxed">{note}</p>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Quick links */}
              <div className="px-5 py-4 bg-muted/30 flex flex-wrap gap-3">
                <a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400 hover:underline">
                  <ExternalLink className="w-3 h-3" /> Google Security Settings
                </a>
                <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400 hover:underline">
                  <ExternalLink className="w-3 h-3" /> App Passwords (direct link)
                </a>
                <a href="https://support.google.com/accounts/answer/185833" target="_blank" rel="noreferrer"
                  className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline">
                  <ExternalLink className="w-3 h-3" /> Google's official guide
                </a>
              </div>
            </div>
          )}
        </div>

        {/* ── Config form ── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center gap-3">
            <Mail className="w-4 h-4 text-[#0a2e1c] dark:text-lime-400" />
            <h2 className="font-bold text-foreground">Your Gmail Settings</h2>
          </div>

          <form onSubmit={handleSave} className="p-5 space-y-4">
            {/* Gmail address */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">
                Gmail Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email" value={config.user}
                onChange={e => setConfig(p => ({ ...p, user: e.target.value }))}
                placeholder="yourname@gmail.com" required
                className="w-full px-4 py-2.5 rounded-xl border-2 border-border bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm"
              />
              <p className="text-xs text-muted-foreground mt-1">The Gmail account you generated the App Password for</p>
            </div>

            {/* App password */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">
                App Password (16 digits) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPass ? "text" : "password"} value={config.pass}
                  onChange={e => setConfig(p => ({ ...p, pass: e.target.value }))}
                  placeholder={config.configured ? "•••••••••••••••• (saved)" : "abcd efgh ijkl mnop"}
                  className="w-full px-4 py-2.5 pr-11 rounded-xl border-2 border-border bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm font-mono"
                />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Generated from Google Account → Security → 2-Step Verification → App passwords
              </p>
            </div>

            {/* From name */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1.5">From Name</label>
              <input
                type="text" value={config.from_name}
                onChange={e => setConfig(p => ({ ...p, from_name: e.target.value }))}
                placeholder="Pakistan Events Co."
                className="w-full px-4 py-2.5 rounded-xl border-2 border-border bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:border-green-700 transition text-sm"
              />
              <p className="text-xs text-muted-foreground mt-1">Displayed as the sender name in attendees' inboxes</p>
            </div>

            {/* Advanced toggle */}
            <div>
              <button type="button" onClick={() => setShowAdvanced(v => !v)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition font-medium">
                {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                Advanced SMTP settings (non-Gmail)
              </button>
              {showAdvanced && (
                <div className="mt-3 grid grid-cols-2 gap-3 p-4 bg-muted/40 rounded-xl">
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">SMTP Host</label>
                    <input value={config.host} onChange={e => setConfig(p => ({ ...p, host: e.target.value }))}
                      placeholder="smtp.gmail.com"
                      className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-green-700 transition" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">SMTP Port</label>
                    <input type="number" value={config.port} onChange={e => setConfig(p => ({ ...p, port: Number(e.target.value) }))}
                      placeholder="587"
                      className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-green-700 transition" />
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Default is Gmail STARTTLS (smtp.gmail.com:587). Only change if using a different provider like Outlook or a custom domain.</p>
                  </div>
                </div>
              )}
            </div>

            {/* Save feedback */}
            {saveMsg && (
              <div className={`flex items-start gap-2.5 p-3 rounded-xl text-sm ${saveMsg.ok ? "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400" : "bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"}`}>
                {saveMsg.ok ? <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                <span>{saveMsg.text}</span>
                <button type="button" onClick={() => setSaveMsg(null)} className="ml-auto"><X className="w-3.5 h-3.5" /></button>
              </div>
            )}

            <button type="submit" disabled={saving}
              className="w-full py-2.5 bg-[#0a2e1c] hover:bg-green-900 disabled:opacity-60 text-lime-400 font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? "Saving…" : "Save Configuration"}
            </button>
          </form>
        </div>

        {/* ── Test email ── */}
        {config.configured && (
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <Send className="w-4 h-4 text-[#0a2e1c] dark:text-lime-400" />
              <h2 className="font-bold text-foreground">Send Test Email</h2>
            </div>
            <p className="text-sm text-muted-foreground">Verify your configuration by sending a test email to any address.</p>

            {!showTestInput ? (
              <button onClick={() => setShowTestInput(true)}
                className="flex items-center gap-2 px-4 py-2.5 border-2 border-dashed border-border rounded-xl text-sm text-muted-foreground hover:border-green-700 hover:text-green-700 dark:hover:text-green-400 transition font-medium w-full justify-center">
                <Send className="w-4 h-4" /> Send a test email
              </button>
            ) : (
              <div className="space-y-3">
                <input
                  type="email" value={testEmail} onChange={e => setTestEmail(e.target.value)}
                  placeholder="recipient@example.com" autoFocus
                  className="w-full px-4 py-2.5 rounded-xl border-2 border-border bg-background text-foreground focus:outline-none focus:border-green-700 transition text-sm"
                />
                {testMsg && (
                  <div className={`flex items-start gap-2.5 p-3 rounded-xl text-sm ${testMsg.ok ? "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400" : "bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"}`}>
                    {testMsg.ok ? <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                    <span className="flex-1">{testMsg.text}</span>
                    <button onClick={() => setTestMsg(null)}><X className="w-3.5 h-3.5" /></button>
                  </div>
                )}
                <div className="flex gap-2">
                  <button onClick={handleTest} disabled={testing}
                    className="flex-1 py-2.5 bg-[#0a2e1c] hover:bg-green-900 disabled:opacity-60 text-lime-400 font-bold rounded-xl transition flex items-center justify-center gap-2 text-sm">
                    {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {testing ? "Sending…" : "Send Test"}
                  </button>
                  <button onClick={() => { setShowTestInput(false); setTestMsg(null); setTestEmail("") }}
                    className="px-4 py-2.5 border border-border rounded-xl text-sm text-muted-foreground hover:bg-muted transition">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Info callout ── */}
        <div className="bg-[#0a2e1c] rounded-2xl p-5 flex items-start gap-4">
          <div className="w-9 h-9 rounded-xl bg-lime-400/20 flex items-center justify-center flex-shrink-0">
            <Shield className="w-4 h-4 text-lime-400" />
          </div>
          <div>
            <p className="text-white font-bold text-sm mb-1">Your credentials stay private</p>
            <p className="text-white/60 text-xs leading-relaxed">
              Your App Password is stored securely on your account and is never shared with other organizers or admins.
              App Passwords can be revoked from Google at any time without affecting your real Gmail password.
            </p>
          </div>
        </div>

      </div>
    </AppLayout>
  )
}
