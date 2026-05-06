"use client"

import { useState, useEffect, useRef } from "react"
import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  ArrowLeft, QrCode, Download, Clock, Shield, CheckCircle, AlertCircle,
  Loader2, Copy, RefreshCw, Wifi, WifiOff, User, Hash,
  Mail, Upload, FileText, X, ChevronDown, ChevronUp, Send,
  Users, CheckCircle2, XCircle,
} from "lucide-react"
import Link from "next/link"


// ─── Types ────────────────────────────────────────────────────────────────────

interface Event {
  event_id: string
  event_name: string
  event_date: string
  is_active: boolean
}

interface CNICInfo {
  name: string
  father_name: string
  cnic: string
  birth_date: string
  registered: boolean
}

interface QRConfig {
  cnic: string
  event_id: string
  validity_hours: number
  purpose: string
  offline_mode: boolean
  custom_message: string
}

interface QRResponse {
  qr_code: string
  qr_image_base64: string
  expires_at: string
  cnic: string
  purpose: string
  event_id?: string
  event_name?: string
  reused?: boolean
}

interface CsvRow {
  cnic: string
  name: string
  email: string
  _valid: boolean
  _error?: string
}

interface BulkResult {
  cnic: string
  name: string
  email: string
  status: "sent" | "failed"
  error?: string
}

// ─── CSV parser ───────────────────────────────────────────────────────────────

function parseCsv(text: string): CsvRow[] {
  const lines = text.trim().split(/\r?\n/)
  if (lines.length < 2) return []

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ""))

  const colCnic = headers.findIndex((h) => h === "cnic")
  const colName = headers.findIndex((h) => h === "name")
  const colEmail = headers.findIndex((h) => h === "email")

  if (colCnic === -1 || colName === -1 || colEmail === -1) return []

  return lines.slice(1)
    .map((line) => {
      const cols = line.split(",").map((c) => c.trim())
      const cnic = (cols[colCnic] || "").replace(/[^0-9]/g, "")
      const name = cols[colName] || ""
      const email = cols[colEmail] || ""

      let _error: string | undefined
      if (cnic.length !== 13) _error = "Invalid CNIC"
      else if (!email.includes("@")) _error = "Invalid email"
      else if (!name) _error = "Name missing"

      return { cnic, name, email, _valid: !_error, _error }
    })
    .filter((r) => r.cnic || r.name || r.email) // skip truly empty lines
}

function downloadSampleCsv() {
  const content = "cnic,name,email\n4210100000001,Muhammad Ali,ali@example.com\n4210100000002,Ahmed Khan,ahmed@example.com\n4210100000003,Sara Malik,sara@example.com"
  const link = document.createElement("a")
  link.download = "sample_tickets.csv"
  link.href = "data:text/csv;charset=utf-8," + encodeURIComponent(content)
  link.click()
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function GenerateQR() {
  const [citizenInfo, setCitizenInfo] = useState<CNICInfo | null>(null)
  const [events, setEvents] = useState<Event[]>([])
  const [qrConfig, setQRConfig] = useState<QRConfig>({
    cnic: "", event_id: "", validity_hours: 24, purpose: "general",
    offline_mode: false, custom_message: "",
  })
  const [generatedQR, setGeneratedQR] = useState<QRResponse | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [timeRemaining, setTimeRemaining] = useState<string>("")
  const [isLoading, setIsLoading] = useState(true)

  // Email send (single ticket)
  const [showEmailPanel, setShowEmailPanel] = useState(false)
  const [sendEmail, setSendEmail] = useState("")
  const [isSendingEmail, setIsSendingEmail] = useState(false)
  const [emailSent, setEmailSent] = useState(false)

  // Bulk CSV
  const [csvRows, setCsvRows] = useState<CsvRow[]>([])
  const [csvFileName, setCsvFileName] = useState("")
  const [showBulkSection, setShowBulkSection] = useState(false)
  const [isBulkSending, setIsBulkSending] = useState(false)
  const [bulkResults, setBulkResults] = useState<BulkResult[] | null>(null)
  const [bulkProgress, setBulkProgress] = useState(0)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)

  // ── Load events + URL params ───────────────────────────────────────────────
  useEffect(() => {
    apiFetch<Event[]>("/api/events")
      .then((data) => setEvents((data || []).filter((e: Event) => e.is_active)))
      .catch(() => {})

    const urlParams = new URLSearchParams(window.location.search)
    const eventParam = urlParams.get("event_id")
    if (eventParam) setQRConfig((prev) => ({ ...prev, event_id: eventParam }))
  }, [])

  // ── Load citizen ───────────────────────────────────────────────────────────
  useEffect(() => {
    const loadCitizenInfo = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search)
        const cnicParam = urlParams.get("cnic")
        const storedCnic = localStorage.getItem("current_cnic")
        const targetCnic = cnicParam || storedCnic

        if (!targetCnic) {
          setError("No CNIC found. Please scan a CNIC first.")
          setIsLoading(false)
          return
        }

        const data = await apiFetch<{registered:boolean;citizen_info?:{name:string;father_name?:string;cnic:string;birth_date?:string}}>(`/api/citizen-status/${targetCnic}`)

        if (data && data.registered && data.citizen_info) {
          setCitizenInfo({ name: data.citizen_info.name, father_name: data.citizen_info.father_name || "", cnic: data.citizen_info.cnic, birth_date: data.citizen_info.birth_date || "", registered: true })
          setQRConfig((prev) => ({ ...prev, cnic: targetCnic }))
        } else {
          setError("Citizen not found. Please scan CNIC first to register.")
        }
      } catch {
        setError("Failed to load citizen information.")
      } finally {
        setIsLoading(false)
      }
    }
    loadCitizenInfo()
  }, [])

  // ── Countdown timer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!generatedQR?.expires_at) return
    const interval = setInterval(() => {
      const diff = new Date(generatedQR.expires_at).getTime() - Date.now()
      if (diff > 0) {
        const h = Math.floor(diff / 3600000)
        const m = Math.floor((diff % 3600000) / 60000)
        const s = Math.floor((diff % 60000) / 1000)
        setTimeRemaining(`${h}h ${m}m ${s}s`)
      } else {
        setTimeRemaining("Expired")
        clearInterval(interval)
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [generatedQR?.expires_at])

  // ── Handlers ───────────────────────────────────────────────────────────────

  const generateQRCode = async () => {
    if (!citizenInfo) { setError("Citizen information not found."); return }
    setIsGenerating(true); setError(""); setSuccess("")
    setEmailSent(false); setShowEmailPanel(false)

    try {
      const endpointPath = qrConfig.offline_mode
        ? "/generate-offline-qr"
        : "/generate-qr"

      const data = await apiFetch(endpointPath, {
        method: "POST",
        body: {
          cnic: qrConfig.cnic,
          event_id: qrConfig.event_id || null,
          validity_hours: qrConfig.validity_hours,
          purpose: qrConfig.purpose,
        },
      })
      setGeneratedQR(data as any)
      setSuccess("QR code generated successfully!")
    } catch (err: any) {
      setError(err.message || "Failed to generate QR code.")
    } finally {
      setIsGenerating(false)
    }
  }

  const downloadQR = () => {
    if (!generatedQR?.qr_image_base64) return
    const link = document.createElement("a")
    link.download = `QR_${qrConfig.cnic}_${Date.now()}.png`
    link.href = `data:image/png;base64,${generatedQR.qr_image_base64}`
    link.click()
  }

  const copyQRData = async () => {
    if (!generatedQR) return
    try {
      await navigator.clipboard.writeText(JSON.stringify({
        code: generatedQR.qr_code, cnic: generatedQR.cnic,
        exp: generatedQR.expires_at, event: generatedQR.event_id, v: "1.0",
      }))
      setSuccess("QR data copied!")
    } catch { setError("Failed to copy QR data.") }
  }

  const resetQR = () => {
    setGeneratedQR(null); setTimeRemaining(""); setSuccess(""); setError("")
    setShowEmailPanel(false); setEmailSent(false); setSendEmail("")
  }

  // ── Single ticket email ───────────────────────────────────────────────────

  const handleSendEmail = async () => {
    if (!sendEmail.includes("@")) { setError("Please enter a valid email address."); return }
    if (!generatedQR) return
    setIsSendingEmail(true); setError("")
    try {
      await apiFetch("/api/send-ticket-email", { method: "POST", body: {
          cnic: generatedQR.cnic,
          event_id: generatedQR.event_id || null,
          email: sendEmail,
        } })
      setEmailSent(true)
      setSuccess(`Ticket emailed to ${sendEmail}`)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSendingEmail(false)
    }
  }

  // ── CSV bulk import ───────────────────────────────────────────────────────

  const handleCsvFile = (file: File) => {
    if (!file.name.endsWith(".csv")) { setError("Please select a .csv file."); return }
    setCsvFileName(file.name)
    setBulkResults(null)
    setBulkProgress(0)
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const rows = parseCsv(text)
      if (rows.length === 0) {
        setError("Could not parse CSV. Make sure it has columns: cnic, name, email")
        return
      }
      setCsvRows(rows)
      setError("")
    }
    reader.readAsText(file)
  }

  const handleBulkSend = async () => {
    if (!qrConfig.event_id) { setError("Please select an event first."); return }
    const validRows = csvRows.filter((r) => r._valid)
    if (validRows.length === 0) { setError("No valid rows to send."); return }

    setIsBulkSending(true); setBulkResults(null); setBulkProgress(0); setError("")

    try {
      const res = await apiFetch(`/api/events/${qrConfig.event_id}/bulk-issue-tickets`, {
        method: "POST",
        body: {
          tickets: validRows.map((r) => ({ cnic: r.cnic, name: r.name, email: r.email })),
          validity_hours: qrConfig.validity_hours,
        },
      })
      // data already set from apiFetch
      setBulkResults((res as any).results)
      setSuccess(`Done — ${(res as any).summary.sent} sent, ${(res as any).summary.failed} failed out of ${(res as any).summary.total}.`)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsBulkSending(false)
    }
  }

  const clearCsv = () => {
    setCsvRows([]); setCsvFileName(""); setBulkResults(null); setError("")
  }

  const selectedEvent = events.find((e) => e.event_id === qrConfig.event_id)

  // ─── Loading ───────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <AppLayout>
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading citizen information...</p>
        </div>
      </div>
      </AppLayout>
    )
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <AppLayout>
      {/* AppLayout handles navigation */}

      <main className="container mx-auto px-4 py-8 max-w-6xl space-y-8">

        {/* ── 3-column single ticket area ─────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Col 1: Citizen info */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" /> Citizen Information
                </CardTitle>
                <CardDescription>Verified CNIC details for QR generation</CardDescription>
              </CardHeader>
              <CardContent>
                {citizenInfo ? (
                  <div className="space-y-4">
                    <div className="p-4 bg-muted/50 rounded-lg space-y-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-600" />
                        <Badge className="bg-green-100 text-green-800">Verified</Badge>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div><span className="font-medium">Name:</span><p className="text-muted-foreground font-mono">{citizenInfo.name}</p></div>
                        {citizenInfo.father_name && <div><span className="font-medium">Father&apos;s Name:</span><p className="text-muted-foreground font-mono">{citizenInfo.father_name}</p></div>}
                        <div><span className="font-medium">CNIC:</span><p className="text-muted-foreground font-mono">{citizenInfo.cnic}</p></div>
                        {citizenInfo.birth_date && <div><span className="font-medium">Date of Birth:</span><p className="text-muted-foreground font-mono">{citizenInfo.birth_date}</p></div>}
                      </div>
                    </div>
                    <Link href="/scan-cnic">
                      <Button variant="outline" className="w-full">Scan Different CNIC</Button>
                    </Link>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground mb-4">No citizen information found</p>
                    <Link href="/scan-cnic"><Button>Scan CNIC First</Button></Link>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Col 2: QR config */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <QrCode className="h-5 w-5" /> QR Configuration
                </CardTitle>
                <CardDescription>Customise your QR code settings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">

                {/* Event selector */}
                <div className="space-y-2">
                  <Label>Event (Optional)</Label>
                  <Select
                    value={qrConfig.event_id || "__none__"}
                    onValueChange={(v) => {
                      setQRConfig({ ...qrConfig, event_id: v === "__none__" ? "" : v })
                      setGeneratedQR(null); setSuccess("")
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select an event..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No specific event</SelectItem>
                      {events.map((ev) => (
                        <SelectItem key={ev.event_id} value={ev.event_id}>{ev.event_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Purpose */}
                <div className="space-y-2">
                  <Label>Purpose</Label>
                  <Select value={qrConfig.purpose} onValueChange={(v) => setQRConfig({ ...qrConfig, purpose: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general">General Verification</SelectItem>
                      <SelectItem value="event">Event Entry</SelectItem>
                      <SelectItem value="conference">Conference</SelectItem>
                      <SelectItem value="wedding">Wedding</SelectItem>
                      <SelectItem value="meeting">Meeting</SelectItem>
                      <SelectItem value="security">Security Check</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Validity */}
                <div className="space-y-2">
                  <Label>Validity Period</Label>
                  <Select
                    value={qrConfig.validity_hours.toString()}
                    onValueChange={(v) => setQRConfig({ ...qrConfig, validity_hours: parseInt(v) })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 Hour</SelectItem>
                      <SelectItem value="6">6 Hours</SelectItem>
                      <SelectItem value="12">12 Hours</SelectItem>
                      <SelectItem value="24">24 Hours</SelectItem>
                      <SelectItem value="48">48 Hours</SelectItem>
                      <SelectItem value="72">72 Hours</SelectItem>
                      <SelectItem value="168">1 Week</SelectItem>
                      <SelectItem value="720">30 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Custom message */}
                <div className="space-y-2">
                  <Label>Custom Message (Optional)</Label>
                  <Textarea
                    placeholder="Add a note for this QR code..."
                    value={qrConfig.custom_message}
                    onChange={(e) => setQRConfig({ ...qrConfig, custom_message: e.target.value })}
                    rows={2}
                  />
                </div>

                {/* Offline mode */}
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex items-center gap-2">
                    {qrConfig.offline_mode ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
                    <div>
                      <p className="font-medium">Offline Mode</p>
                      <p className="text-xs text-muted-foreground">Generate for offline verification</p>
                    </div>
                  </div>
                  <Switch
                    checked={qrConfig.offline_mode}
                    onCheckedChange={(c) => setQRConfig({ ...qrConfig, offline_mode: c })}
                  />
                </div>

                <Button onClick={generateQRCode} disabled={!citizenInfo || isGenerating} className="w-full">
                  {isGenerating
                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Generating...</>
                    : <><QrCode className="h-4 w-4 mr-2" />Generate QR Code</>}
                </Button>

                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                {success && (
                  <Alert className="border-green-200 bg-green-50 text-green-800">
                    <CheckCircle className="h-4 w-4" /><AlertDescription>{success}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* Bulk CSV toggle (only when event selected) */}
            {qrConfig.event_id && (
              <Button
                variant="outline"
                className="w-full gap-2 border-green-300 text-green-700 hover:bg-green-50"
                onClick={() => setShowBulkSection(!showBulkSection)}
              >
                <Users className="h-4 w-4" />
                Bulk CSV Import
                {showBulkSection ? <ChevronUp className="h-4 w-4 ml-auto" /> : <ChevronDown className="h-4 w-4 ml-auto" />}
              </Button>
            )}
          </div>

          {/* Col 3: Generated QR */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" /> Generated QR Code
                </CardTitle>
                <CardDescription>Your secure verification QR code</CardDescription>
              </CardHeader>
              <CardContent>
                {generatedQR ? (
                  <div className="space-y-4">
                    {/* QR image */}
                    <div className="relative">
                      <div className="bg-white p-6 rounded-lg border-2 border-dashed border-primary/20 text-center">
                        <img
                          src={`data:image/png;base64,${generatedQR.qr_image_base64}`}
                          alt="Generated QR Code"
                          className="mx-auto w-48 h-48"
                        />
                      </div>
                      <div className="absolute top-2 right-2">
                        <Badge className="bg-green-100 text-green-800">
                          <CheckCircle className="h-3 w-3 mr-1" />Active
                        </Badge>
                      </div>
                    </div>

                    {/* Info */}
                    <div className="space-y-2 p-3 bg-muted/50 rounded-lg text-sm">
                      <div className="flex justify-between">
                        <span className="font-medium">Code:</span>
                        <span className="font-mono text-muted-foreground">{generatedQR.qr_code}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-medium">Purpose:</span>
                        <span className="text-muted-foreground capitalize">{generatedQR.purpose}</span>
                      </div>
                      {generatedQR.event_name && (
                        <div className="flex justify-between">
                          <span className="font-medium">Event:</span>
                          <span className="text-muted-foreground text-right max-w-[160px] truncate">{generatedQR.event_name}</span>
                        </div>
                      )}
                      {generatedQR.reused && (
                        <div className="flex justify-between">
                          <span className="font-medium">Note:</span>
                          <span className="text-amber-600 text-xs">Existing QR reused</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center">
                        <span className="font-medium">Expires in:</span>
                        <span className="font-mono text-muted-foreground text-xs flex items-center gap-1">
                          <Clock className="h-3 w-3" />{timeRemaining || "Calculating..."}
                        </span>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="grid grid-cols-2 gap-2">
                      <Button onClick={downloadQR} variant="outline" size="sm">
                        <Download className="h-4 w-4 mr-2" />Download
                      </Button>
                      <Button onClick={copyQRData} variant="outline" size="sm">
                        <Copy className="h-4 w-4 mr-2" />Copy
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-green-300 text-green-700 hover:bg-green-50"
                        onClick={() => { setShowEmailPanel(!showEmailPanel); setEmailSent(false) }}
                      >
                        <Mail className="h-4 w-4 mr-2" />
                        {showEmailPanel ? "Cancel Email" : "Send via Email"}
                      </Button>
                      <Button onClick={resetQR} variant="outline" size="sm">
                        <RefreshCw className="h-4 w-4 mr-2" />Reset
                      </Button>
                    </div>

                    {/* Email panel */}
                    {showEmailPanel && (
                      <div className="space-y-2 p-3 rounded-lg bg-green-50 border border-green-200">
                        {emailSent ? (
                          <div className="flex items-center gap-2 text-green-700">
                            <CheckCircle className="h-4 w-4" />
                            <span className="text-sm font-medium">Ticket sent to {sendEmail}</span>
                          </div>
                        ) : (
                          <>
                            <Label className="text-xs font-medium text-green-800">Recipient Email</Label>
                            <div className="flex gap-2">
                              <Input
                                type="email"
                                placeholder="attendee@example.com"
                                value={sendEmail}
                                onChange={(e) => setSendEmail(e.target.value)}
                                className="text-sm h-8"
                                onKeyDown={(e) => e.key === "Enter" && handleSendEmail()}
                              />
                              <Button
                                size="sm"
                                className="h-8 bg-green-700 hover:bg-green-700 px-3"
                                onClick={handleSendEmail}
                                disabled={isSendingEmail}
                              >
                                {isSendingEmail
                                  ? <Loader2 className="h-3 w-3 animate-spin" />
                                  : <Send className="h-3 w-3" />}
                              </Button>
                            </div>
                            <p className="text-xs text-green-700">
                              The QR code will be embedded in the email body.
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    {qrConfig.custom_message && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm text-blue-800"><strong>Message:</strong> {qrConfig.custom_message}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <div className="h-16 w-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                      <QrCode className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <p className="text-muted-foreground mb-2">No QR code generated yet</p>
                    <p className="text-sm text-muted-foreground">Configure settings and click generate</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Security notice */}
            <Card className="border-orange-200 bg-orange-50">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2 text-orange-800">
                  <Shield className="h-4 w-4" />Security Notice
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm text-orange-700">
                  <li className="flex items-start gap-2"><Hash className="h-3 w-3 mt-1 flex-shrink-0" />QR codes are single-use only</li>
                  <li className="flex items-start gap-2"><Clock className="h-3 w-3 mt-1 flex-shrink-0" />Codes expire automatically</li>
                  <li className="flex items-start gap-2"><Shield className="h-3 w-3 mt-1 flex-shrink-0" />All verifications are logged</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ── Bulk CSV Section ─────────────────────────────────────────────── */}
        {qrConfig.event_id && showBulkSection && (
          <Card className="border-green-200">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="h-5 w-5 text-green-700" />
                    Bulk CSV Import
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Import a CSV file to generate &amp; email tickets for multiple attendees at once.
                    {selectedEvent && (
                      <span className="ml-1 font-medium text-green-700">Event: {selectedEvent.event_name}</span>
                    )}
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setShowBulkSection(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">

              {/* Step 1: Download sample + upload */}
              <div className="flex flex-wrap gap-3 items-center">
                <Button variant="outline" size="sm" className="gap-2" onClick={downloadSampleCsv}>
                  <FileText className="h-4 w-4" />
                  Download Sample CSV
                </Button>
                <Button
                  size="sm"
                  className="gap-2 bg-green-700 hover:bg-green-700"
                  onClick={() => csvInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  {csvRows.length > 0 ? "Replace CSV" : "Import CSV"}
                </Button>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleCsvFile(e.target.files[0])}
                />
                {csvFileName && (
                  <span className="text-sm text-muted-foreground flex items-center gap-1">
                    <FileText className="h-3 w-3" />{csvFileName}
                    <button onClick={clearCsv} className="ml-1 text-red-400 hover:text-red-600">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>

              <p className="text-xs text-muted-foreground">
                CSV must have columns: <code className="bg-muted px-1 rounded">cnic</code>,{" "}
                <code className="bg-muted px-1 rounded">name</code>,{" "}
                <code className="bg-muted px-1 rounded">email</code>
              </p>

              {/* Preview table */}
              {csvRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-medium">
                      Preview — {csvRows.filter((r) => r._valid).length} valid
                      {csvRows.filter((r) => !r._valid).length > 0 && (
                        <span className="text-red-500 ml-1">
                          / {csvRows.filter((r) => !r._valid).length} invalid
                        </span>
                      )}
                      {" "}of {csvRows.length} rows
                    </p>
                  </div>

                  <div className="rounded-lg border overflow-hidden max-h-64 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted sticky top-0">
                        <tr>
                          <th className="text-left p-2 font-medium">#</th>
                          <th className="text-left p-2 font-medium">CNIC</th>
                          <th className="text-left p-2 font-medium">Name</th>
                          <th className="text-left p-2 font-medium">Email</th>
                          <th className="text-left p-2 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {csvRows.map((row, i) => {
                          const result = bulkResults?.find((r) => r.cnic === row.cnic)
                          return (
                            <tr key={i} className={`border-t ${!row._valid ? "bg-red-50" : ""}`}>
                              <td className="p-2 text-muted-foreground">{i + 1}</td>
                              <td className="p-2 font-mono">{row.cnic || "—"}</td>
                              <td className="p-2">{row.name || "—"}</td>
                              <td className="p-2 text-muted-foreground">{row.email || "—"}</td>
                              <td className="p-2">
                                {result ? (
                                  result.status === "sent"
                                    ? <span className="flex items-center gap-1 text-green-600"><CheckCircle2 className="h-3 w-3" />Sent</span>
                                    : <span className="flex items-center gap-1 text-red-600 text-xs"><XCircle className="h-3 w-3" />{result.error}</span>
                                ) : row._valid
                                  ? <span className="text-muted-foreground">Ready</span>
                                  : <span className="text-red-500">{row._error}</span>
                                }
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary after bulk send */}
                  {bulkResults && (
                    <div className="flex gap-4 p-3 rounded-lg bg-muted/50 text-sm">
                      <span className="text-green-700 font-medium flex items-center gap-1">
                        <CheckCircle2 className="h-4 w-4" />
                        {bulkResults.filter((r) => r.status === "sent").length} sent
                      </span>
                      <span className="text-red-600 font-medium flex items-center gap-1">
                        <XCircle className="h-4 w-4" />
                        {bulkResults.filter((r) => r.status === "failed").length} failed
                      </span>
                      <span className="text-muted-foreground">
                        out of {bulkResults.length} total
                      </span>
                    </div>
                  )}

                  {/* Generate & Send button */}
                  {!bulkResults && (
                    <Button
                      className="w-full bg-green-700 hover:bg-green-700"
                      disabled={isBulkSending || csvRows.filter((r) => r._valid).length === 0}
                      onClick={handleBulkSend}
                    >
                      {isBulkSending ? (
                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Generating &amp; Sending Tickets...</>
                      ) : (
                        <><Mail className="h-4 w-4 mr-2" />Generate &amp; Email {csvRows.filter((r) => r._valid).length} Tickets</>
                      )}
                    </Button>
                  )}

                  {bulkResults && (
                    <Button variant="outline" className="w-full" onClick={clearCsv}>
                      <RefreshCw className="h-4 w-4 mr-2" />Import Another CSV
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </AppLayout>
  )
}
