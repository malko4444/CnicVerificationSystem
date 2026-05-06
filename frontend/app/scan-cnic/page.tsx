"use client"

import type React from "react"
import { useState, useEffect, useRef, useCallback } from "react"
import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import { useRouter } from "next/navigation"
import {
  CheckCircle, AlertCircle, Loader2, UserPlus, QrCode,
  User, Hash, Calendar, Users, X, Upload, Download,
  FileText, AlertTriangle, RefreshCw, ChevronDown, ChevronUp,
  Search, SortAsc, SortDesc, Mail, Phone, Eye,
} from "lucide-react"

/* ─── Types ─────────────────────────────────────────────────────────────────── */
interface Event { event_id: string; event_name: string; is_active: boolean }
interface CitizenForm { name: string; father_name: string; cnic: string; birth_date: string }
interface Citizen {
  cnic: string; name: string; father_name?: string
  birth_date?: string; email?: string; phone?: string
}
interface CsvRow {
  name: string; father_name: string; cnic: string; birth_date: string; email: string; phone: string
}
interface ImportResult {
  saved: number; updated: number; skipped: number
  errors: { row: number; cnic: string; reason: string }[]
  message: string
}
type Tab = "single" | "bulk"
type SortField = "name" | "cnic"
type SortDir = "asc" | "desc"

/* ─── CSV helpers ────────────────────────────────────────────────────────────── */
function parseCsv(text: string): CsvRow[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  if (lines.length < 2) return []
  const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/\s+/g, "_"))
  return lines.slice(1).map(line => {
    const cols = line.split(",").map(c => c.trim().replace(/^"|"$/g, ""))
    const row: Record<string, string> = {}
    headers.forEach((h, i) => { row[h] = cols[i] || "" })
    return {
      name: row["name"] || row["full_name"] || "",
      father_name: row["father_name"] || row["father"] || "",
      cnic: row["cnic"] || row["cnic_number"] || "",
      birth_date: row["birth_date"] || row["date_of_birth"] || row["dob"] || "",
      email: row["email"] || "",
      phone: row["phone"] || row["phone_number"] || "",
    }
  }).filter(r => r.name || r.cnic)
}

function downloadTemplate() {
  const csv = `name,father_name,cnic,birth_date,email,phone\nMuhammad Ali Khan,Ahmed Khan,4210112345678,1990-05-15,ali@example.com,03001234567\nFatima Noor,Noor Ahmed,4210198765432,1995-08-20,fatima@example.com,03009876543`
  const blob = new Blob([csv], { type: "text/csv" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a"); a.href = url; a.download = "citizens_template.csv"; a.click()
  URL.revokeObjectURL(url)
}

/* ─── Main Page ──────────────────────────────────────────────────────────────── */
export default function AddCitizenPage() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>("single")

  // ── Single form state ──
  const [form, setForm] = useState<CitizenForm>({ name: "", father_name: "", cnic: "", birth_date: "" })
  const [events, setEvents] = useState<Event[]>([])
  const [selectedEventId, setSelectedEventId] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSaved, setIsSaved] = useState(false)
  const [savedCnic, setSavedCnic] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [isLinking, setIsLinking] = useState(false)
  const [linkMsg, setLinkMsg] = useState("")

  // ── Bulk CSV state ──
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [csvRows, setCsvRows] = useState<CsvRow[]>([])
  const [csvFileName, setCsvFileName] = useState("")
  const [csvError, setCsvError] = useState("")
  const [isImporting, setIsImporting] = useState(false)
  const [importProgress, setImportProgress] = useState(0)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [previewExpanded, setPreviewExpanded] = useState(false)

  // ── Citizens list state ──
  const [citizens, setCitizens] = useState<Citizen[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listSearch, setListSearch] = useState("")
  const [sortField, setSortField] = useState<SortField>("name")
  const [sortDir, setSortDir] = useState<SortDir>("asc")
  const [expandedCnic, setExpandedCnic] = useState<string | null>(null)

  const fetchCitizens = useCallback(async () => {
    setListLoading(true)
    try { setCitizens(await apiFetch<Citizen[]>("/api/citizens")) }
    catch { /* silent */ }
    finally { setListLoading(false) }
  }, [])

  useEffect(() => {
    apiFetch<Event[]>("/api/events")
      .then(data => setEvents((data || []).filter(e => e.is_active)))
      .catch(() => {})
    fetchCitizens()
  }, [fetchCitizens])

  /* ── Derived list ── */
  const filteredCitizens = citizens
    .filter(c => {
      const q = listSearch.toLowerCase()
      return !q || c.name.toLowerCase().includes(q) || c.cnic.includes(q) ||
        (c.father_name || "").toLowerCase().includes(q) || (c.email || "").toLowerCase().includes(q)
    })
    .sort((a, b) => {
      const av = sortField === "name" ? a.name : a.cnic
      const bv = sortField === "name" ? b.name : b.cnic
      return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av)
    })

  function toggleSort(field: SortField) {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc")
    else { setSortField(field); setSortDir("asc") }
  }

  /* ── Single form helpers ── */
  function setField(field: keyof CitizenForm, value: string) {
    setForm(prev => ({ ...prev, [field]: value })); setError("")
  }
  function handleCnicChange(raw: string) {
    const digits = raw.replace(/\D/g, "").slice(0, 13)
    let formatted = digits
    if (digits.length > 12) formatted = digits.slice(0, 5) + "-" + digits.slice(5, 12) + "-" + digits.slice(12)
    else if (digits.length > 5) formatted = digits.slice(0, 5) + "-" + digits.slice(5)
    setField("cnic", formatted)
  }
  function validate() {
    if (!form.name.trim()) return "Full name is required."
    if (form.cnic.replace(/\D/g, "").length !== 13) return "CNIC must be exactly 13 digits."
    return null
  }
  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const err = validate(); if (err) { setError(err); return }
    setIsSubmitting(true); setError(""); setSuccess("")
    const cleanCnic = form.cnic.replace(/\D/g, "")
    try {
      const status = await apiFetch<{ registered: boolean }>(`/api/citizen-status/${cleanCnic}`)
      if (status.registered) {
        await apiFetch(`/api/citizens/${cleanCnic}`, {
          method: "PUT",
          body: { name: form.name.trim(), father_name: form.father_name.trim(), birth_date: form.birth_date },
        })
      } else {
        await apiFetch("/api/citizens", {
          method: "POST",
          body: { name: form.name.trim(), father_name: form.father_name.trim(), cnic: cleanCnic, birth_date: form.birth_date },
        })
      }
      localStorage.setItem("current_cnic", cleanCnic)
      setSavedCnic(cleanCnic); setIsSaved(true)
      setSuccess(`${form.name.trim()} saved successfully!`)
      fetchCitizens()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save.")
    } finally { setIsSubmitting(false) }
  }
  async function handleLinkEvent() {
    if (!selectedEventId || !savedCnic) return
    setIsLinking(true); setLinkMsg("")
    try {
      await apiFetch(`/api/events/${selectedEventId}/register`, { method: "POST", body: { cnic: savedCnic } })
      setLinkMsg("✅ Registered for event successfully!")
    } catch (err: unknown) {
      setLinkMsg(`❌ ${err instanceof Error ? err.message : "Failed to register"}`)
    } finally { setIsLinking(false) }
  }
  function handleGenerateQR() {
    const params = new URLSearchParams({ cnic: savedCnic })
    if (selectedEventId) params.set("event_id", selectedEventId)
    router.push(`/generate-qr?${params.toString()}`)
  }
  function handleReset() {
    setForm({ name: "", father_name: "", cnic: "", birth_date: "" })
    setSelectedEventId(""); setIsSaved(false); setSavedCnic("")
    setError(""); setSuccess(""); setLinkMsg("")
  }

  /* ── Bulk CSV helpers ── */
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return
    if (!file.name.endsWith(".csv")) { setCsvError("Please upload a .csv file."); return }
    setCsvError(""); setCsvFileName(file.name); setImportResult(null); setShowErrors(false)
    const reader = new FileReader()
    reader.onload = ev => {
      const text = ev.target?.result as string
      const rows = parseCsv(text)
      if (rows.length === 0) { setCsvError("No valid rows found. Check the CSV format."); return }
      if (rows.length > 500) { setCsvError("Maximum 500 rows per upload. Please split the file."); return }
      setCsvRows(rows)
    }
    reader.readAsText(file)
  }
  async function handleImport() {
    if (csvRows.length === 0) return
    setIsImporting(true); setImportProgress(0); setImportResult(null)
    const interval = setInterval(() => setImportProgress(p => Math.min(p + 3, 90)), 80)
    try {
      const result = await apiFetch<ImportResult>("/api/citizens/bulk", {
        method: "POST", body: { citizens: csvRows },
      })
      clearInterval(interval); setImportProgress(100); setImportResult(result)
      setShowErrors((result.errors?.length ?? 0) > 0)
      fetchCitizens()
    } catch (err: unknown) {
      clearInterval(interval); setCsvError(err instanceof Error ? err.message : "Import failed.")
    } finally { setIsImporting(false) }
  }
  function handleClearCsv() {
    setCsvRows([]); setCsvFileName(""); setCsvError(""); setImportResult(null)
    setImportProgress(0); setShowErrors(false)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  /* ─── Render ─────────────────────────────────────────────────────────────── */
  const SortIcon = ({ field }: { field: SortField }) =>
    sortField === field
      ? (sortDir === "asc" ? <SortAsc className="w-3.5 h-3.5 text-green-600" /> : <SortDesc className="w-3.5 h-3.5 text-green-600" />)
      : <SortAsc className="w-3.5 h-3.5 text-muted-foreground/40" />

  return (
    <AppLayout>
      <div className="p-6 max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">Add Citizens</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Register citizens individually or import in bulk via CSV</p>
        </div>

        {/* Tab switcher */}
        <div className="flex rounded-xl border border-border overflow-hidden bg-muted/40 p-1 gap-1">
          {(["single", "bulk"] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${tab === t ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {t === "single" ? "Single Citizen" : "Bulk CSV Import"}
            </button>
          ))}
        </div>

        {/* ══════════════ SINGLE TAB ══════════════ */}
        {tab === "single" && (
          <>
            {error && (
              <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /><span className="flex-1">{error}</span>
                <button onClick={() => setError("")}><X className="w-4 h-4" /></button>
              </div>
            )}
            {!isSaved ? (
              <div className="bg-card border border-border rounded-2xl p-6">
                <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                  <User className="w-4 h-4 text-green-700" /> Citizen Details
                </h2>
                <form onSubmit={handleSave} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Full Name <span className="text-red-500">*</span></label>
                    <div className="relative"><User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input value={form.name} onChange={e => setField("name", e.target.value)} placeholder="Muhammad Ali Khan" autoFocus
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" /></div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Father&apos;s Name</label>
                    <div className="relative"><Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input value={form.father_name} onChange={e => setField("father_name", e.target.value)} placeholder="Ahmed Khan"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" /></div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">CNIC Number <span className="text-red-500">*</span></label>
                    <div className="relative"><Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input value={form.cnic} onChange={e => handleCnicChange(e.target.value)} placeholder="42101-1234567-8" maxLength={15} inputMode="numeric"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" /></div>
                    <p className="text-xs text-muted-foreground mt-1">{form.cnic.replace(/\D/g, "").length} / 13 digits</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Date of Birth</label>
                    <div className="relative"><Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input type="date" value={form.birth_date} onChange={e => setField("birth_date", e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" /></div>
                  </div>
                  <button type="submit" disabled={isSubmitting}
                    className="w-full py-2.5 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2 mt-2">
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                    {isSubmitting ? "Saving…" : "Save Citizen"}
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm">
                  <CheckCircle className="w-4 h-4 flex-shrink-0" /><span className="font-medium">{success}</span>
                </div>
                <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                  {[
                    { label: "Name", value: form.name },
                    form.father_name ? { label: "Father", value: form.father_name } : null,
                    { label: "CNIC", value: form.cnic, mono: true },
                    form.birth_date ? { label: "Date of Birth", value: form.birth_date } : null,
                  ].filter(Boolean).map(item => item && (
                    <div key={item.label} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className={`font-medium text-foreground ${item.mono ? "font-mono" : ""}`}>{item.value}</span>
                    </div>
                  ))}
                </div>
                {events.length > 0 && (
                  <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                    <h3 className="font-semibold text-foreground text-sm">Link to Event (Optional)</h3>
                    <select value={selectedEventId} onChange={e => setSelectedEventId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm">
                      <option value="">— Select an event —</option>
                      {events.map(ev => <option key={ev.event_id} value={ev.event_id}>{ev.event_name}</option>)}
                    </select>
                    {selectedEventId && (
                      <button onClick={handleLinkEvent} disabled={isLinking}
                        className="w-full py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted transition flex items-center justify-center gap-2">
                        {isLinking && <Loader2 className="w-4 h-4 animate-spin" />} Register for Event
                      </button>
                    )}
                    {linkMsg && <p className={`text-sm font-medium ${linkMsg.startsWith("✅") ? "text-emerald-600" : "text-red-600"}`}>{linkMsg}</p>}
                  </div>
                )}
                <div className="flex flex-col gap-3">
                  <button onClick={handleGenerateQR}
                    className="w-full py-2.5 bg-green-700 hover:bg-green-700 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2">
                    <QrCode className="w-4 h-4" /> Generate QR Code
                  </button>
                  <button onClick={handleReset} className="w-full py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted transition">
                    Add Another Citizen
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ══════════════ BULK TAB ══════════════ */}
        {tab === "bulk" && (
          <div className="space-y-4">
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-2xl p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-green-800 dark:text-green-200 text-sm mb-1">CSV Format</h3>
                  <p className="text-green-700 dark:text-green-300 text-xs leading-relaxed">
                    Required: <code className="bg-green-100 dark:bg-green-800 px-1 rounded">name</code>, <code className="bg-green-100 dark:bg-green-800 px-1 rounded">cnic</code> &nbsp;·&nbsp;
                    Optional: <code className="bg-green-100 dark:bg-green-800 px-1 rounded">father_name</code> <code className="bg-green-100 dark:bg-green-800 px-1 rounded">birth_date</code> <code className="bg-green-100 dark:bg-green-800 px-1 rounded">email</code> <code className="bg-green-100 dark:bg-green-800 px-1 rounded">phone</code>
                    <br/>Max 500 rows. Existing CNICs will be updated.
                  </p>
                </div>
                <button onClick={downloadTemplate}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-green-700 hover:bg-green-700 text-white text-xs font-medium rounded-lg transition">
                  <Download className="w-3.5 h-3.5" /> Template
                </button>
              </div>
            </div>
            {csvRows.length === 0 && !importResult && (
              <div onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-border hover:border-green-400 rounded-2xl p-10 text-center cursor-pointer transition group">
                <Upload className="w-10 h-10 mx-auto text-muted-foreground group-hover:text-green-600 transition mb-3" />
                <p className="text-sm font-medium text-foreground">Click to upload CSV</p>
                <p className="text-xs text-muted-foreground mt-1">or drag and drop your file here</p>
                <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleFileChange} />
              </div>
            )}
            {csvError && (
              <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /><span className="flex-1">{csvError}</span>
                <button onClick={() => setCsvError("")}><X className="w-4 h-4" /></button>
              </div>
            )}
            {csvRows.length > 0 && !importResult && (
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
                  <div className="flex items-center gap-2 text-sm">
                    <FileText className="w-4 h-4 text-green-600" />
                    <span className="font-medium text-foreground">{csvFileName}</span>
                    <span className="text-muted-foreground">— {csvRows.length} row{csvRows.length !== 1 ? "s" : ""}</span>
                  </div>
                  <button onClick={handleClearCsv} className="text-muted-foreground hover:text-red-500 transition"><X className="w-4 h-4" /></button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-muted/50">
                        {["#", "Name", "Father", "CNIC", "Birth Date", "Email"].map(h => (
                          <th key={h} className="px-3 py-2 text-left text-muted-foreground font-medium">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(previewExpanded ? csvRows : csvRows.slice(0, 5)).map((r, i) => (
                        <tr key={i} className="border-t border-border hover:bg-muted/30 transition">
                          <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                          <td className="px-3 py-2 font-medium text-foreground">{r.name || <span className="text-red-400">—</span>}</td>
                          <td className="px-3 py-2 text-muted-foreground">{r.father_name || "—"}</td>
                          <td className="px-3 py-2 font-mono">{r.cnic || <span className="text-red-400">—</span>}</td>
                          <td className="px-3 py-2 text-muted-foreground">{r.birth_date || "—"}</td>
                          <td className="px-3 py-2 text-muted-foreground">{r.email || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {csvRows.length > 5 && (
                  <button onClick={() => setPreviewExpanded(p => !p)}
                    className="w-full flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs text-muted-foreground hover:text-foreground border-t border-border hover:bg-muted/30 transition">
                    {previewExpanded ? <><ChevronUp className="w-3.5 h-3.5" /> Show less</> : <><ChevronDown className="w-3.5 h-3.5" /> Show all {csvRows.length} rows</>}
                  </button>
                )}
                {isImporting && (
                  <div className="px-5 py-3 border-t border-border">
                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
                      <span>Importing…</span><span>{importProgress}%</span>
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-2 bg-green-600 rounded-full transition-all duration-200" style={{ width: `${importProgress}%` }} />
                    </div>
                  </div>
                )}
                <div className="px-5 py-4 border-t border-border">
                  <button onClick={handleImport} disabled={isImporting}
                    className="w-full py-2.5 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white font-semibold rounded-xl transition flex items-center justify-center gap-2">
                    {isImporting ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing…</> : <><Upload className="w-4 h-4" /> Import {csvRows.length} Citizens</>}
                  </button>
                </div>
              </div>
            )}
            {importResult && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{importResult.saved}</p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5 font-medium">Added</p>
                  </div>
                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{importResult.updated}</p>
                    <p className="text-xs text-blue-700 dark:text-blue-300 mt-0.5 font-medium">Updated</p>
                  </div>
                  <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl p-4 text-center">
                    <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">{importResult.skipped}</p>
                    <p className="text-xs text-orange-700 dark:text-orange-300 mt-0.5 font-medium">Skipped</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm">
                  <CheckCircle className="w-4 h-4 flex-shrink-0" /><span className="font-medium">{importResult.message}</span>
                </div>
                {importResult.errors.length > 0 && (
                  <div className="border border-orange-200 dark:border-orange-800 rounded-2xl overflow-hidden">
                    <button onClick={() => setShowErrors(p => !p)}
                      className="w-full flex items-center justify-between px-5 py-3.5 bg-orange-50 dark:bg-orange-900/20 text-sm">
                      <span className="flex items-center gap-2 font-medium text-orange-700 dark:text-orange-300">
                        <AlertTriangle className="w-4 h-4" /> {importResult.errors.length} row{importResult.errors.length !== 1 ? "s" : ""} with errors
                      </span>
                      {showErrors ? <ChevronUp className="w-4 h-4 text-orange-600" /> : <ChevronDown className="w-4 h-4 text-orange-600" />}
                    </button>
                    {showErrors && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead><tr className="bg-muted/50">
                            <th className="px-3 py-2 text-left text-muted-foreground">Row</th>
                            <th className="px-3 py-2 text-left text-muted-foreground">CNIC</th>
                            <th className="px-3 py-2 text-left text-muted-foreground">Reason</th>
                          </tr></thead>
                          <tbody>
                            {importResult.errors.map((e, i) => (
                              <tr key={i} className="border-t border-border">
                                <td className="px-3 py-2 text-muted-foreground">{e.row}</td>
                                <td className="px-3 py-2 font-mono">{e.cnic || "—"}</td>
                                <td className="px-3 py-2 text-red-600 dark:text-red-400">{e.reason}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
                <button onClick={handleClearCsv}
                  className="w-full py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted transition flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4" /> Import Another File
                </button>
              </div>
            )}
          </div>
        )}

        {/* ══════════════ CITIZENS LIST (always visible) ══════════════ */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          {/* List header */}
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-green-600" />
              <h2 className="font-semibold text-foreground text-sm">Saved Citizens</h2>
              {!listLoading && (
                <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                  {filteredCitizens.length}{listSearch ? ` of ${citizens.length}` : ""}
                </span>
              )}
            </div>
            <button onClick={fetchCitizens} className="text-muted-foreground hover:text-green-600 transition" title="Refresh">
              <RefreshCw className={`w-4 h-4 ${listLoading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* Search */}
          <div className="px-5 py-3 border-b border-border">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={listSearch}
                onChange={e => setListSearch(e.target.value)}
                placeholder="Search by name, CNIC, or email…"
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm"
              />
              {listSearch && (
                <button onClick={() => setListSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          {listLoading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground text-sm">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading citizens…
            </div>
          ) : citizens.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
              <Users className="w-10 h-10 text-muted-foreground/30" />
              <p className="text-sm font-medium text-muted-foreground">No citizens yet</p>
              <p className="text-xs text-muted-foreground/70">Add a citizen above or import via CSV</p>
            </div>
          ) : filteredCitizens.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
              <Search className="w-8 h-8 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No results for &ldquo;{listSearch}&rdquo;</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    <th className="px-4 py-2.5 text-left">
                      <button onClick={() => toggleSort("name")} className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition">
                        Name <SortIcon field="name" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-left">
                      <button onClick={() => toggleSort("cnic")} className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition">
                        CNIC <SortIcon field="cnic" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground hidden sm:table-cell">Contact</th>
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCitizens.map(c => (
                    <>
                      <tr key={c.cnic}
                        className="border-t border-border hover:bg-muted/30 transition cursor-pointer"
                        onClick={() => setExpandedCnic(expandedCnic === c.cnic ? null : c.cnic)}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground leading-tight">{c.name}</div>
                          {c.father_name && <div className="text-xs text-muted-foreground mt-0.5">s/o {c.father_name}</div>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{c.cnic}</td>
                        <td className="px-4 py-3 hidden sm:table-cell">
                          <div className="flex flex-col gap-0.5">
                            {c.email && <span className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="w-3 h-3" />{c.email}</span>}
                            {c.phone && <span className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" />{c.phone}</span>}
                            {!c.email && !c.phone && <span className="text-xs text-muted-foreground/40">—</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={e => { e.stopPropagation(); router.push(`/generate-qr?cnic=${c.cnic}`) }}
                              title="Generate QR"
                              className="p-1.5 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/30 text-green-600 transition">
                              <QrCode className="w-4 h-4" />
                            </button>
                            <button
                              onClick={e => { e.stopPropagation(); setExpandedCnic(expandedCnic === c.cnic ? null : c.cnic) }}
                              title="Details"
                              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition">
                              <Eye className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {/* Expanded details row */}
                      {expandedCnic === c.cnic && (
                        <tr key={`${c.cnic}-detail`} className="border-t border-border bg-muted/20">
                          <td colSpan={4} className="px-4 py-3">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                              {[
                                { label: "Full Name", value: c.name },
                                { label: "Father's Name", value: c.father_name || "—" },
                                { label: "CNIC", value: c.cnic, mono: true },
                                { label: "Date of Birth", value: c.birth_date || "—" },
                                { label: "Email", value: c.email || "—" },
                                { label: "Phone", value: c.phone || "—" },
                              ].map(item => (
                                <div key={item.label}>
                                  <p className="text-muted-foreground mb-0.5">{item.label}</p>
                                  <p className={`font-medium text-foreground ${item.mono ? "font-mono" : ""}`}>{item.value}</p>
                                </div>
                              ))}
                            </div>
                            <div className="flex gap-2 mt-3">
                              <button
                                onClick={() => router.push(`/generate-qr?cnic=${c.cnic}`)}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-green-700 hover:bg-green-700 text-white text-xs font-medium rounded-lg transition">
                                <QrCode className="w-3.5 h-3.5" /> Generate QR
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </AppLayout>
  )
}
