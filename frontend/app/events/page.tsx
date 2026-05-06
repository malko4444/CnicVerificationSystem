"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import {
  CalendarDays, Plus, MapPin, Users, CheckCircle, AlertCircle,
  Loader2, Trash2, ChevronDown, ChevronUp, Ticket, Clock,
  X, Search, Download, Mail, Send, ChevronRight,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

interface Event {
  event_id: string; event_name: string; event_date: string; location: string
  description: string; max_capacity: number; is_active: boolean; created_at: string
  total_registrations: number; checked_in_count: number
}
interface Registration {
  cnic: string; name: string; father_name: string; status: string
  qr_status: string; qr_code: string | null; created_at: string
}
interface Citizen {
  cnic: string; name: string; father_name?: string; birth_date?: string; email?: string
}
interface TicketResult {
  citizen: { name: string; father_name: string; cnic: string; birth_date: string }
  event: { event_id: string; event_name: string; event_date: string; location: string }
  qr_code: string; qr_image_base64: string; expires_at: string; scanned: boolean; registration_status: string
}
interface TicketModalState {
  open: boolean; eventId: string | null; eventName: string
  step: "enter-cnic" | "enter-details" | "ticket-ready"
  cnic: string; name: string; fatherName: string; birthDate: string; email: string
  result: TicketResult | null; loading: boolean
}
interface EventFormData {
  event_name: string; event_date: string; location: string; description: string; max_capacity: string
}

const EMPTY_TICKET_MODAL: TicketModalState = {
  open: false, eventId: null, eventName: "", step: "enter-cnic",
  cnic: "", name: "", fatherName: "", birthDate: "", email: "", result: null, loading: false,
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(d: string) {
  try { return new Date(d).toLocaleDateString("en-PK", { year: "numeric", month: "short", day: "numeric" }) } catch { return d }
}
function formatDateTime(d: string) {
  try { return new Date(d).toLocaleString("en-PK", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) } catch { return d }
}

function QrBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    used: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    expired: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
    no_qr: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
  }
  const labels: Record<string, string> = { active: "QR Active", used: "Checked In", expired: "QR Expired", no_qr: "No QR" }
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${map[status] || map.no_qr}`}>{labels[status] || "No QR"}</span>
}

// ─── Canvas ticket download ───────────────────────────────────────────────────

async function downloadTicket(result: TicketResult) {
  const W = 440, H = 640
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#f9fafb"; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = "#4f46e5"; ctx.fillRect(0, 0, W, 95)
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 16px Arial, sans-serif"; ctx.textAlign = "center"
  ctx.fillText("EVENT TICKET", W / 2, 26)
  ctx.font = "bold 14px Arial, sans-serif"
  ctx.fillText(result.event.event_name.slice(0, 46), W / 2, 50)
  ctx.font = "11px Arial, sans-serif"; ctx.fillStyle = "#c7d2fe"
  ctx.fillText(formatDateTime(result.event.event_date), W / 2, 70)
  if (result.event.location) ctx.fillText(result.event.location.slice(0, 50), W / 2, 86)
  ctx.fillStyle = "#1f2937"; ctx.font = "bold 20px Arial, sans-serif"; ctx.textAlign = "center"
  ctx.fillText(result.citizen.name.slice(0, 34), W / 2, 135)
  ctx.font = "12px Arial, sans-serif"; ctx.fillStyle = "#6b7280"
  ctx.fillText(`CNIC: ${result.citizen.cnic}`, W / 2, 158)
  if (result.citizen.father_name) ctx.fillText(`S/O: ${result.citizen.father_name}`, W / 2, 176)
  ctx.strokeStyle = "#e5e7eb"; ctx.lineWidth = 1; ctx.setLineDash([4, 4])
  ctx.beginPath(); ctx.moveTo(30, 193); ctx.lineTo(W - 30, 193); ctx.stroke(); ctx.setLineDash([])
  const qrImg = new Image(); qrImg.src = `data:image/png;base64,${result.qr_image_base64}`
  await new Promise<void>(r => { qrImg.onload = () => r(); qrImg.onerror = () => r() })
  const QR_SIZE = 210, qrX = (W - QR_SIZE) / 2, qrY = 208
  ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#e5e7eb"; ctx.lineWidth = 1
  ctx.beginPath(); (ctx as any).roundRect(qrX - 10, qrY - 10, QR_SIZE + 20, QR_SIZE + 20, 8); ctx.fill(); ctx.stroke()
  ctx.drawImage(qrImg, qrX, qrY, QR_SIZE, QR_SIZE)
  ctx.strokeStyle = "#e5e7eb"; ctx.lineWidth = 1; ctx.setLineDash([4, 4])
  ctx.beginPath(); ctx.moveTo(30, qrY + QR_SIZE + 22); ctx.lineTo(W - 30, qrY + QR_SIZE + 22); ctx.stroke(); ctx.setLineDash([])
  const statusY = qrY + QR_SIZE + 50; ctx.textAlign = "center"
  ctx.fillStyle = result.scanned ? "#dc2626" : "#16a34a"; ctx.font = "bold 13px Arial, sans-serif"
  ctx.fillText(result.scanned ? "ALREADY SCANNED" : "NOT YET SCANNED", W / 2, statusY)
  ctx.font = "10px monospace"; ctx.fillStyle = "#9ca3af"
  ctx.fillText(`Code: ${result.qr_code}`, W / 2, statusY + 22)
  ctx.font = "10px Arial, sans-serif"; ctx.fillText(`Valid until: ${formatDate(result.expires_at)}`, W / 2, statusY + 38)
  ctx.fillStyle = "#4f46e5"; ctx.fillRect(0, H - 32, W, 32)
  ctx.fillStyle = "#c7d2fe"; ctx.font = "10px Arial, sans-serif"; ctx.textAlign = "center"
  ctx.fillText("CNIC VerificationPro  •  Present QR at entry gate", W / 2, H - 12)
  const link = document.createElement("a"); link.download = `ticket-${result.citizen.cnic}-${result.event.event_id}.png`
  link.href = canvas.toDataURL("image/png"); link.click()
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function EventsPage() {
  const [events, setEvents] = useState<Event[]>([])
  const [citizens, setCitizens] = useState<Citizen[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null)
  const [registrations, setRegistrations] = useState<Record<string, Registration[]>>({})
  const [loadingRegs, setLoadingRegs] = useState<string | null>(null)
  const [deletingEvent, setDeletingEvent] = useState<string | null>(null)
  const [cnicSearch, setCnicSearch] = useState("")
  const [formData, setFormData] = useState<EventFormData>({
    event_name: "", event_date: "", location: "", description: "", max_capacity: "0",
  })
  const [ticketModal, setTicketModal] = useState<TicketModalState>(EMPTY_TICKET_MODAL)
  const [isDownloading, setIsDownloading] = useState(false)
  // Email send state
  const [isSendingEmail, setIsSendingEmail] = useState(false)
  const [emailSent, setEmailSent] = useState(false)
  const [showEmailPanel, setShowEmailPanel] = useState(false)
  // Citizen dropdown
  const [citizenSearch, setCitizenSearch] = useState("")
  const [showCitizenDropdown, setShowCitizenDropdown] = useState(false)
  const [inputMode, setInputMode] = useState<"dropdown" | "manual">("dropdown")
  const cnicInputRef = useRef<HTMLInputElement>(null)
  const citizenSearchRef = useRef<HTMLInputElement>(null)

  useEffect(() => { fetchEvents(); fetchCitizens() }, [])

  useEffect(() => {
    if (ticketModal.open && ticketModal.step === "enter-cnic") {
      setTimeout(() => citizenSearchRef.current?.focus(), 60)
    }
  }, [ticketModal.open, ticketModal.step])

  async function fetchEvents() {
    setIsLoading(true)
    try { setEvents(await apiFetch<Event[]>("/api/events")) }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "Failed to load events") }
    finally { setIsLoading(false) }
  }

  async function fetchCitizens() {
    try { setCitizens(await apiFetch<Citizen[]>("/api/citizens")) }
    catch { /* silent */ }
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!formData.event_name || !formData.event_date) { setError("Event name and date are required."); return }
    setIsSubmitting(true); setError(""); setSuccess("")
    try {
      const data = await apiFetch<Event>("/api/events", {
        method: "POST",
        body: { event_name: formData.event_name, event_date: formData.event_date, location: formData.location, description: formData.description, max_capacity: Number(formData.max_capacity) || 0 },
      })
      setSuccess(`Event "${data.event_name}" created!`)
      setFormData({ event_name: "", event_date: "", location: "", description: "", max_capacity: "0" })
      setShowForm(false); await fetchEvents()
    } catch (err: unknown) { setError(err instanceof Error ? err.message : "Failed to create event") }
    finally { setIsSubmitting(false) }
  }

  async function handleDeleteEvent(eventId: string) {
    if (!confirm("Delete this event and all its registrations?")) return
    setDeletingEvent(eventId)
    try {
      await apiFetch(`/api/events/${eventId}`, { method: "DELETE" })
      setSuccess("Event deleted.")
      setEvents(prev => prev.filter(ev => ev.event_id !== eventId))
      if (expandedEvent === eventId) setExpandedEvent(null)
    } catch (err: unknown) { setError(err instanceof Error ? err.message : "Failed to delete") }
    finally { setDeletingEvent(null) }
  }

  async function loadRegistrations(eventId: string) {
    setLoadingRegs(eventId)
    try {
      const data = await apiFetch<{ registrations: Registration[] }>(`/api/events/${eventId}/registrations`)
      setRegistrations(prev => ({ ...prev, [eventId]: data.registrations }))
    } catch (err: unknown) { setError(err instanceof Error ? err.message : "Failed to load") }
    finally { setLoadingRegs(null) }
  }

  async function toggleExpand(eventId: string) {
    if (expandedEvent === eventId) { setExpandedEvent(null); return }
    setExpandedEvent(eventId)
    if (!registrations[eventId]) await loadRegistrations(eventId)
  }

  async function handleUnregister(eventId: string, cnic: string, name: string) {
    if (!confirm(`Remove ${name || cnic} from this event?`)) return
    try {
      await apiFetch(`/api/events/${eventId}/register/${cnic}`, { method: "DELETE" })
      setSuccess("Registration removed.")
      await loadRegistrations(eventId); await fetchEvents()
    } catch (err: unknown) { setError(err instanceof Error ? err.message : "Failed to remove") }
  }

  function openTicketModal(eventId: string, eventName: string) {
    setTicketModal({ ...EMPTY_TICKET_MODAL, open: true, eventId, eventName, step: "enter-cnic" })
    setCitizenSearch(""); setShowCitizenDropdown(false)
    setEmailSent(false); setShowEmailPanel(false)
    setInputMode(citizens.length > 0 ? "dropdown" : "manual")
  }

  function closeTicketModal() {
    setTicketModal(EMPTY_TICKET_MODAL)
    setCitizenSearch(""); setShowCitizenDropdown(false)
    setEmailSent(false); setShowEmailPanel(false); setIsSendingEmail(false)
  }

  function selectCitizen(c: Citizen) {
    setTicketModal(prev => ({ ...prev, cnic: c.cnic, name: c.name, fatherName: c.father_name || "", birthDate: c.birth_date || "", email: c.email || "" }))
    setCitizenSearch(c.name); setShowCitizenDropdown(false)
  }

  async function handleIssueTicket(e?: React.FormEvent) {
    e?.preventDefault()
    const { eventId, cnic, name, fatherName, birthDate, step } = ticketModal
    const cleanCnic = cnic.replace(/[^0-9]/g, "")
    if (cleanCnic.length !== 13) { setError("Please enter a valid 13-digit CNIC."); return }
    setTicketModal(prev => ({ ...prev, loading: true })); setError("")
    try {
      const body: Record<string, unknown> = { cnic: cleanCnic }
      if (step === "enter-details") {
        if (!name.trim()) { setError("Full name is required."); setTicketModal(prev => ({ ...prev, loading: false })); return }
        body.name = name.trim(); body.father_name = fatherName.trim(); body.birth_date = birthDate
      }
      let data: unknown
      try {
        data = await apiFetch(`/api/events/${String(eventId)}/issue-ticket`, { method: "POST", body })
      } catch (fetchErr: unknown) {
        const msg = fetchErr instanceof Error ? fetchErr.message : ""
        if (msg.includes("404") || msg.toLowerCase().includes("citizen not found")) {
          setTicketModal(prev => ({ ...prev, loading: false, step: "enter-details" })); return
        }
        throw fetchErr
      }
      setTicketModal(prev => ({ ...prev, loading: false, step: "ticket-ready", result: data as TicketResult }))
      if (expandedEvent === eventId) await loadRegistrations(eventId!)
      await fetchEvents()
      // Also refresh citizens list so new citizen appears in dropdown
      await fetchCitizens()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to issue ticket")
      setTicketModal(prev => ({ ...prev, loading: false }))
    }
  }

  async function handleDownloadTicket() {
    if (!ticketModal.result) return
    setIsDownloading(true)
    try { await downloadTicket(ticketModal.result) } finally { setIsDownloading(false) }
  }

  async function handleSendEmail() {
    if (!ticketModal.result) return
    const emailAddr = ticketModal.email.trim()
    if (!emailAddr.includes("@")) { setError("Please enter a valid email address."); return }
    setIsSendingEmail(true); setError("")
    try {
      await apiFetch("/api/send-ticket-email", {
        method: "POST",
        body: { cnic: ticketModal.result.citizen.cnic, event_id: ticketModal.result.event.event_id, email: emailAddr },
      })
      setEmailSent(true); setShowEmailPanel(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to send email.")
    } finally { setIsSendingEmail(false) }
  }

  const filteredRegistrations = (eventId: string) =>
    (registrations[eventId] || []).filter(r =>
      !cnicSearch || r.cnic.includes(cnicSearch) || (r.name || "").toLowerCase().includes(cnicSearch.toLowerCase())
    )

  const filteredCitizens = citizens.filter(c =>
    !citizenSearch || c.name.toLowerCase().includes(citizenSearch.toLowerCase()) || c.cnic.includes(citizenSearch)
  ).slice(0, 8)

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <AppLayout>
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        {/* Page heading */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Events</h1>
            <p className="text-muted-foreground text-sm mt-0.5">Create events &amp; issue CNIC tickets</p>
          </div>
          <button onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-700 text-white text-sm font-medium rounded-xl transition">
            <Plus className="w-4 h-4" /> New Event
          </button>
        </div>

        {/* Alerts */}
        {error && !ticketModal.open && (
          <div className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError("")}><X className="w-4 h-4" /></button>
          </div>
        )}
        {success && (
          <div className="flex items-start gap-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm">
            <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span className="flex-1">{success}</span>
            <button onClick={() => setSuccess("")}><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Create event form */}
        {showForm && (
          <div className="bg-card border border-border rounded-2xl p-6">
            <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
              <Plus className="w-4 h-4 text-green-700" /> Create New Event
            </h2>
            <form onSubmit={handleCreateEvent} className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-muted-foreground mb-1">Event Name *</label>
                <input value={formData.event_name} onChange={e => setFormData(f => ({ ...f, event_name: e.target.value }))} required
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" placeholder="Annual Tech Summit 2025" />
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1">Date &amp; Time *</label>
                <input type="datetime-local" value={formData.event_date} onChange={e => setFormData(f => ({ ...f, event_date: e.target.value }))} required
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1">Location</label>
                <input value={formData.location} onChange={e => setFormData(f => ({ ...f, location: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" placeholder="FAST NUCES, Karachi" />
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1">Max Capacity (0 = unlimited)</label>
                <input type="number" min="0" value={formData.max_capacity} onChange={e => setFormData(f => ({ ...f, max_capacity: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-1">Description</label>
                <input value={formData.description} onChange={e => setFormData(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" placeholder="Optional" />
              </div>
              <div className="sm:col-span-2 flex gap-3 justify-end pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted transition">Cancel</button>
                <button type="submit" disabled={isSubmitting}
                  className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition">
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />} Create Event
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Events list */}
        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-green-700" /></div>
        ) : events.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <CalendarDays className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="font-medium">No events yet</p>
            <p className="text-sm mt-1">Click "New Event" to get started.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {events.map(ev => (
              <div key={ev.event_id} className="bg-card border border-border rounded-2xl overflow-hidden">
                <div className="p-5 flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-foreground">{ev.event_name}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ev.is_active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-gray-100 text-gray-500 dark:bg-gray-800"}`}>
                        {ev.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{formatDate(ev.event_date)}</span>
                      {ev.location && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{ev.location}</span>}
                      <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" />{ev.total_registrations} registered · {ev.checked_in_count} checked in</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button onClick={() => openTicketModal(ev.event_id, ev.event_name)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-green-700 hover:bg-green-700 text-white text-xs font-medium rounded-lg transition">
                      <Ticket className="w-3.5 h-3.5" /> Add Ticket
                    </button>
                    <button onClick={() => toggleExpand(ev.event_id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 border border-border text-xs font-medium rounded-lg hover:bg-muted transition text-muted-foreground">
                      <Users className="w-3.5 h-3.5" /> Attendees
                      {expandedEvent === ev.event_id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button onClick={() => handleDeleteEvent(ev.event_id)} disabled={deletingEvent === ev.event_id}
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-border hover:bg-red-50 hover:border-red-200 hover:text-red-500 dark:hover:bg-red-900/20 transition text-muted-foreground">
                      {deletingEvent === ev.event_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {expandedEvent === ev.event_id && (
                  <div className="border-t border-border">
                    <div className="px-5 py-3 bg-muted/40 flex items-center gap-3">
                      <div className="relative flex-1 max-w-xs">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input value={cnicSearch} onChange={e => setCnicSearch(e.target.value)} placeholder="Search by CNIC or name…"
                          className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-green-600" />
                      </div>
                      {loadingRegs === ev.event_id && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                    </div>
                    {filteredRegistrations(ev.event_id).length === 0 ? (
                      <div className="py-8 text-center text-muted-foreground text-sm">No attendees yet.</div>
                    ) : (
                      <div className="divide-y divide-border">
                        {filteredRegistrations(ev.event_id).map(reg => (
                          <div key={reg.cnic} className="px-5 py-3 flex items-center gap-3">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground">{reg.name || "—"}</p>
                              <p className="text-xs text-muted-foreground font-mono">{reg.cnic}</p>
                            </div>
                            <QrBadge status={reg.qr_status} />
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${reg.status === "checked_in" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30" : "bg-gray-100 text-gray-600 dark:bg-gray-800"}`}>
                              {reg.status === "checked_in" ? "Checked In ✓" : "Registered"}
                            </span>
                            <button onClick={() => handleUnregister(ev.event_id, reg.cnic, reg.name)}
                              className="text-muted-foreground hover:text-red-500 transition p-1" title="Remove">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Ticket Modal ──────────────────────────────────────────────────────── */}
      {ticketModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            {/* Modal header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border sticky top-0 bg-card z-10">
              <div>
                <h3 className="font-semibold text-foreground">Issue Ticket</h3>
                <p className="text-xs text-muted-foreground truncate max-w-xs">{ticketModal.eventName}</p>
              </div>
              <button onClick={closeTicketModal} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-muted transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5">
              {/* Error in modal */}
              {error && ticketModal.open && (
                <div className="mb-4 flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /><span className="flex-1">{error}</span>
                  <button onClick={() => setError("")}><X className="w-4 h-4" /></button>
                </div>
              )}

              {/* ── Step: select or enter CNIC ── */}
              {ticketModal.step === "enter-cnic" && (
                <form onSubmit={handleIssueTicket} className="space-y-4">

                  {/* Mode toggle */}
                  {citizens.length > 0 && (
                    <div className="flex rounded-xl overflow-hidden border border-border text-sm font-medium">
                      <button type="button" onClick={() => setInputMode("dropdown")}
                        className={`flex-1 py-2 transition ${inputMode === "dropdown" ? "bg-green-700 text-white" : "bg-background text-muted-foreground hover:bg-muted"}`}>
                        Select from List
                      </button>
                      <button type="button" onClick={() => setInputMode("manual")}
                        className={`flex-1 py-2 transition ${inputMode === "manual" ? "bg-green-700 text-white" : "bg-background text-muted-foreground hover:bg-muted"}`}>
                        Enter Manually
                      </button>
                    </div>
                  )}

                  {/* Dropdown mode — search saved citizens */}
                  {inputMode === "dropdown" && citizens.length > 0 ? (
                    <div>
                      <label className="block text-sm font-medium text-muted-foreground mb-1.5">Search by Name or CNIC</label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input
                          ref={citizenSearchRef}
                          value={citizenSearch}
                          onChange={e => { setCitizenSearch(e.target.value); setShowCitizenDropdown(true) }}
                          onFocus={() => setShowCitizenDropdown(true)}
                          placeholder="Type name or CNIC…"
                          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm"
                        />
                      </div>

                      {/* Dropdown list */}
                      {showCitizenDropdown && filteredCitizens.length > 0 && (
                        <div className="mt-1 border border-border rounded-xl bg-card shadow-lg overflow-hidden">
                          {filteredCitizens.map(c => (
                            <button key={c.cnic} type="button" onClick={() => selectCitizen(c)}
                              className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted transition text-left border-b border-border last:border-0">
                              <div>
                                <p className="text-sm font-medium text-foreground">{c.name}</p>
                                <p className="text-xs text-muted-foreground font-mono">{c.cnic}</p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-muted-foreground" />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Selected citizen preview */}
                      {ticketModal.cnic && (
                        <div className="mt-3 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl text-sm">
                          <p className="font-medium text-green-800 dark:text-green-300">{ticketModal.name}</p>
                          <p className="font-mono text-xs text-green-700 dark:text-green-400 mt-0.5">{ticketModal.cnic}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Manual CNIC entry */
                    <div>
                      <label className="block text-sm font-medium text-muted-foreground mb-1.5">CNIC Number</label>
                      <input
                        ref={cnicInputRef}
                        value={ticketModal.cnic}
                        onChange={e => setTicketModal(prev => ({ ...prev, cnic: e.target.value }))}
                        placeholder="3420000000000"
                        maxLength={13}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-green-600"
                      />
                      <p className="text-xs text-muted-foreground mt-1">Enter 13-digit CNIC without dashes</p>
                    </div>
                  )}

                  {/* Email field */}
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">
                      Email <span className="text-muted-foreground/60 font-normal">(optional — to send ticket)</span>
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type="email"
                        value={ticketModal.email}
                        onChange={e => setTicketModal(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="attendee@example.com"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button type="button" onClick={closeTicketModal} className="flex-1 py-2.5 rounded-xl border border-border text-sm hover:bg-muted transition">Cancel</button>
                    <button type="submit" disabled={ticketModal.loading || (!ticketModal.cnic && inputMode === "dropdown")}
                      className="flex-1 py-2.5 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition flex items-center justify-center gap-2">
                      {ticketModal.loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      {ticketModal.loading ? "Looking up…" : "Issue Ticket"}
                    </button>
                  </div>
                </form>
              )}

              {/* ── Step: enter citizen details (new citizen) ── */}
              {ticketModal.step === "enter-details" && (
                <form onSubmit={handleIssueTicket} className="space-y-4">
                  <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-700 dark:text-amber-300 text-sm">
                    Citizen not found for CNIC <span className="font-mono">{ticketModal.cnic}</span>. Enter their details to create the record.
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Full Name *</label>
                    <input value={ticketModal.name} onChange={e => setTicketModal(prev => ({ ...prev, name: e.target.value }))} required autoFocus
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" placeholder="Muhammad Ali" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Father&apos;s Name</label>
                    <input value={ticketModal.fatherName} onChange={e => setTicketModal(prev => ({ ...prev, fatherName: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" placeholder="Abdul Rehman" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Date of Birth</label>
                    <input type="date" value={ticketModal.birthDate} onChange={e => setTicketModal(prev => ({ ...prev, birthDate: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">
                      Email <span className="text-muted-foreground/60 font-normal">(optional)</span>
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input type="email" value={ticketModal.email} onChange={e => setTicketModal(prev => ({ ...prev, email: e.target.value }))} placeholder="attendee@example.com"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm" />
                    </div>
                  </div>
                  <div className="flex gap-3 pt-1">
                    <button type="button" onClick={() => setTicketModal(prev => ({ ...prev, step: "enter-cnic" }))}
                      className="flex-1 py-2.5 rounded-xl border border-border text-sm hover:bg-muted transition">← Back</button>
                    <button type="submit" disabled={ticketModal.loading}
                      className="flex-1 py-2.5 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition flex items-center justify-center gap-2">
                      {ticketModal.loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      {ticketModal.loading ? "Issuing…" : "Issue Ticket"}
                    </button>
                  </div>
                </form>
              )}

              {/* ── Step: ticket ready ── */}
              {ticketModal.step === "ticket-ready" && ticketModal.result && (() => {
                const r = ticketModal.result
                return (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center">
                      <img src={`data:image/png;base64,${r.qr_image_base64}`} alt="QR Code" className="w-40 h-40 rounded-xl border border-border" />
                    </div>
                    <div className="bg-muted/50 rounded-xl p-4 space-y-1.5 text-sm">
                      <div className="flex justify-between"><span className="text-muted-foreground">Name</span><span className="font-medium text-foreground">{r.citizen.name}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">CNIC</span><span className="font-mono text-foreground">{r.citizen.cnic}</span></div>
                      {r.citizen.father_name && <div className="flex justify-between"><span className="text-muted-foreground">S/O</span><span className="text-foreground">{r.citizen.father_name}</span></div>}
                      <div className="flex justify-between"><span className="text-muted-foreground">Event</span><span className="text-foreground font-medium">{r.event.event_name}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Expires</span><span className="text-foreground">{formatDate(r.expires_at)}</span></div>
                      <div className="flex justify-between items-center pt-1">
                        <span className="text-muted-foreground">Status</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.scanned ? "bg-red-100 text-red-700 dark:bg-red-900/30" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30"}`}>
                          {r.scanned ? "Already Scanned" : "Not Yet Scanned"}
                        </span>
                      </div>
                    </div>

                    {/* Email sent confirmation */}
                    {emailSent && (
                      <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm">
                        <CheckCircle className="w-4 h-4 flex-shrink-0" />
                        <span>Ticket emailed to <strong>{ticketModal.email}</strong></span>
                      </div>
                    )}

                    {/* Email send panel */}
                    {!emailSent && showEmailPanel && (
                      <div className="space-y-2">
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <input
                            type="email"
                            value={ticketModal.email}
                            onChange={e => setTicketModal(prev => ({ ...prev, email: e.target.value }))}
                            placeholder="attendee@example.com"
                            autoFocus
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-green-600 text-sm"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setShowEmailPanel(false)}
                            className="flex-1 py-2 rounded-xl border border-border text-sm hover:bg-muted transition">Cancel</button>
                          <button type="button" onClick={handleSendEmail} disabled={isSendingEmail}
                            className="flex-1 py-2 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition flex items-center justify-center gap-2">
                            {isSendingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            {isSendingEmail ? "Sending…" : "Send"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="grid grid-cols-3 gap-2">
                      <button onClick={closeTicketModal}
                        className="py-2.5 rounded-xl border border-border text-sm hover:bg-muted transition text-foreground">
                        Close
                      </button>
                      {!emailSent && (
                        <button onClick={() => setShowEmailPanel(v => !v)} disabled={isSendingEmail}
                          className="py-2.5 border border-green-300 dark:border-green-700 text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 text-sm font-medium rounded-xl transition flex items-center justify-center gap-1.5">
                          <Mail className="w-4 h-4" /> Email
                        </button>
                      )}
                      <button onClick={handleDownloadTicket} disabled={isDownloading}
                        className={`py-2.5 bg-green-700 hover:bg-green-700 disabled:opacity-60 text-white text-sm font-medium rounded-xl transition flex items-center justify-center gap-1.5 ${emailSent ? "col-span-2" : ""}`}>
                        {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        Download
                      </button>
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  )
}
