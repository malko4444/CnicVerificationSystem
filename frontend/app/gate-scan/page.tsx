"use client"

import type React from "react"
import { useState, useRef, useCallback, useEffect } from "react"
import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  ArrowLeft,
  Camera,
  Upload,
  CheckCircle,
  XCircle,
  Loader2,
  ScanLine,
  Shield,
  Clock,
  User,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  CalendarDays,
} from "lucide-react"
import Link from "next/link"


type VerifyResult = {
  valid: boolean
  already_entered?: boolean
  message: string
  cnic?: string
  name?: string
  father_name?: string
  birth_date?: string
  purpose?: string
  event_id?: string
  event_name?: string
  used_at?: string
  expires_at?: string
}

type ScanState = "idle" | "scanning" | "success" | "failure"

interface Vendor {
  vendor_id: string
  vendor_name: string
  is_active: boolean
}

interface Event {
  event_id: string
  event_name: string
  event_date: string
  is_active: boolean
}

/** Masks CNIC digits: 42101-XXXXXXX-8 */
function maskCnic(cnic?: string): string {
  if (!cnic) return ""
  const d = cnic.replace(/\D/g, "")
  if (d.length !== 13) return cnic
  return d.slice(0, 5) + "-XXXXXXX-" + d.slice(12)
}

export default function GateScanPage() {
  const [scanState, setScanState] = useState<ScanState>("idle")
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>("")
  const [error, setError] = useState("")
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [selectedVendor, setSelectedVendor] = useState("")
  const [selectedEvent, setSelectedEvent] = useState("")
  const [scanCount, setScanCount] = useState(0)
  const [successCount, setSuccessCount] = useState(0)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const autoResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    Promise.all([
      apiFetch<any[]>("/api/vendors").catch(() => []),
      apiFetch<any[]>("/api/events").catch(() => []),
    ]).then(([v, e]) => {
      setVendors((v || []).filter((x: Vendor) => x.is_active))
      setEvents((e || []).filter((x: Event) => x.is_active))
    })
  }, [])

  /** Auto-reset to idle after 6 s so the guard can scan next person */
  const scheduleReset = useCallback((delay = 6000) => {
    if (autoResetTimer.current) clearTimeout(autoResetTimer.current)
    autoResetTimer.current = setTimeout(() => {
      setScanState("idle")
      setResult(null)
      setPreviewUrl("")
      setError("")
    }, delay)
  }, [])

  useEffect(() => {
    return () => {
      if (autoResetTimer.current) clearTimeout(autoResetTimer.current)
    }
  }, [])

  const processVerification = useCallback(
    async (qrPayload: string) => {
      setScanState("scanning")
      setError("")

      try {
        const data: VerifyResult = await apiFetch("/verify-qr", {
          method: "POST",
          body: {
            qr_code: qrPayload,
            vendor_id: selectedVendor || null,
          },
        })

        setScanCount((c) => c + 1)
        setResult(data)

        if (data.valid) {
          setScanState("success")
          setSuccessCount((c) => c + 1)
          scheduleReset(6000)
        } else if (data.already_entered) {
          setScanState("failure")
          scheduleReset(8000) // slightly longer for "already entered" so guard can read it
        } else {
          setScanState("failure")
          scheduleReset(6000)
        }
      } catch {
        setScanState("failure")
        setResult({ valid: false, message: "Network error. Could not verify QR code." })
        scheduleReset(6000)
      }
    },
    [selectedVendor, scheduleReset]
  )

  const handleImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setError("Please select an image file.")
        return
      }

      setPreviewUrl(URL.createObjectURL(file))
      setScanState("scanning")
      setError("")

      try {
        const formData = new FormData()
        formData.append("file", file)

        const decodeRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/decode-qr-image`, {
          credentials: "include",
          method: "POST",
          body: formData,
        })
        const decoded = await decodeRes.json()

        if (!decodeRes.ok || !decoded.decoded) {
          setScanState("failure")
          setResult({ valid: false, message: "No QR code detected in the image. Try a clearer photo." })
          scheduleReset(6000)
          return
        }

        await processVerification(decoded.raw)
      } catch {
        setScanState("failure")
        setResult({ valid: false, message: "Failed to process image. Please try again." })
        scheduleReset(6000)
      }
    },
    [processVerification, scheduleReset]
  )

  const handleReset = () => {
    if (autoResetTimer.current) clearTimeout(autoResetTimer.current)
    setScanState("idle")
    setResult(null)
    setPreviewUrl("")
    setError("")
  }

  function formatTime(iso?: string) {
    if (!iso) return ""
    try {
      return new Date(iso).toLocaleString("en-PK", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "numeric",
        month: "short",
      })
    } catch {
      return iso
    }
  }

  const selectedEventName = events.find((e) => e.event_id === selectedEvent)?.event_name

  return (
    <AppLayout>
      {/* AppLayout provides header */}
      <div style={{display:"none"}}>
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Dashboard
                </Button>
              </Link>
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 bg-emerald-600 rounded-lg flex items-center justify-center">
                  <ScanLine className="h-4 w-4 text-white" />
                </div>
                <div>
                  <h1 className="text-lg font-bold">Gate Scanner</h1>
                  {selectedEventName ? (
                    <p className="text-sm text-emerald-700 font-medium">{selectedEventName}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">One-time QR verification at entry</p>
                  )}
                </div>
              </div>
            </div>
            {/* Session stats */}
            <div className="hidden sm:flex items-center gap-4 text-sm">
              <span className="text-muted-foreground">
                Scanned: <span className="font-bold text-foreground">{scanCount}</span>
              </span>
              <span className="text-muted-foreground">
                Admitted: <span className="font-bold text-green-600">{successCount}</span>
              </span>
              <span className="text-muted-foreground">
                Denied: <span className="font-bold text-red-500">{scanCount - successCount}</span>
              </span>
            </div>
          </div>
        </div>
      </header>
      </div>

      <main className="container mx-auto px-4 py-6 max-w-2xl">
        {/* Gate Setup: Vendor + Event selection */}
        <Card className="mb-6">
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Gate / Vendor</Label>
                <Select value={selectedVendor} onValueChange={setSelectedVendor}>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Select gate (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {vendors.map((v) => (
                      <SelectItem key={v.vendor_id} value={v.vendor_id}>
                        {v.vendor_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Event</Label>
                <Select value={selectedEvent} onValueChange={setSelectedEvent}>
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Select event (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {events.map((e) => (
                      <SelectItem key={e.event_id} value={e.event_id}>
                        {e.event_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ── SCANNING STATE ──────────────────────────────────────────────── */}
        {scanState === "scanning" && (
          <div className="rounded-2xl border-2 border-dashed border-primary/30 p-12 text-center mb-6">
            <Loader2 className="h-16 w-16 animate-spin text-primary mx-auto mb-4" />
            <p className="text-lg font-semibold">Verifying QR Code...</p>
            <p className="text-sm text-muted-foreground mt-1">Please wait</p>
          </div>
        )}

        {/* ── ALREADY ENTERED (special high-visibility red) ────────────────── */}
        {scanState === "failure" && result?.already_entered && (
          <div className="rounded-2xl p-8 text-center mb-6 bg-red-600 border-4 border-red-800 shadow-lg">
            <AlertTriangle className="h-24 w-24 text-white mx-auto mb-3" />
            <h2 className="text-4xl font-black mb-2 text-white tracking-tight">
              ⚠️ ALREADY ENTERED
            </h2>
            <p className="text-lg font-semibold mb-5 text-red-100">
              This QR code was already scanned. Do NOT let this person in again.
            </p>

            {(result.name || result.cnic) && (
              <div className="rounded-xl p-4 mb-5 text-left space-y-2 bg-red-700/60 text-white">
                {result.name && (
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-red-200" />
                    <span className="font-bold text-lg">{result.name}</span>
                  </div>
                )}
                {result.cnic && (
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-red-200" />
                    <span className="font-mono text-sm text-red-100">{maskCnic(result.cnic)}</span>
                  </div>
                )}
                {(result.event_name || result.event_id) && (
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-red-200" />
                    <span className="text-sm text-red-100">
                      {result.event_name || result.event_id}
                    </span>
                  </div>
                )}
                {result.used_at && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-red-200" />
                    <span className="text-sm text-red-100">
                      First entry: {formatTime(result.used_at)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3">
              <Button onClick={handleReset} size="sm" className="bg-white text-red-700 hover:bg-red-50">
                <RefreshCw className="h-4 w-4 mr-2" /> Scan Next
              </Button>
              <p className="text-xs text-red-200">Auto-resets in 8s</p>
            </div>
          </div>
        )}

        {/* ── ADMITTED (green) ─────────────────────────────────────────────── */}
        {scanState === "success" && result?.valid && (
          <div className="rounded-2xl p-8 text-center mb-6 bg-green-50 border-2 border-green-400">
            <CheckCircle className="h-20 w-20 text-green-500 mx-auto mb-4" />
            <h2 className="text-3xl font-extrabold mb-2 text-green-700">✅ ADMITTED</h2>
            <p className="text-base font-medium mb-4 text-green-700">{result.message}</p>

            {(result.name || result.cnic) && (
              <div className="rounded-xl p-4 mb-4 text-left space-y-2 bg-green-100">
                {result.name && (
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="font-semibold text-lg">{result.name}</span>
                  </div>
                )}
                {result.cnic && (
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-muted-foreground" />
                    <span className="font-mono text-sm text-muted-foreground">{maskCnic(result.cnic)}</span>
                  </div>
                )}
                {(result.event_name || result.event_id) && (
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">{result.event_name || result.event_id}</span>
                  </div>
                )}
                {result.used_at && (
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Checked in: {formatTime(result.used_at)}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3">
              <Button onClick={handleReset} size="sm" variant="outline">
                <RefreshCw className="h-4 w-4 mr-2" /> Scan Next
              </Button>
              <p className="text-xs text-muted-foreground">Auto-resets in 6s</p>
            </div>
          </div>
        )}

        {/* ── OTHER FAILURE (invalid / expired / not found) ────────────────── */}
        {scanState === "failure" && result && !result.already_entered && (
          <div className="rounded-2xl p-8 text-center mb-6 bg-red-50 border-2 border-red-400">
            <XCircle className="h-20 w-20 text-red-500 mx-auto mb-4" />
            <h2 className="text-3xl font-extrabold mb-2 text-red-700">🚫 DENIED</h2>
            <p className="text-base font-medium mb-4 text-red-600">{result.message}</p>

            <div className="flex items-center justify-center gap-3">
              <Button onClick={handleReset} size="sm" variant="outline">
                <RefreshCw className="h-4 w-4 mr-2" /> Scan Next
              </Button>
              <p className="text-xs text-muted-foreground">Auto-resets in 6s</p>
            </div>
          </div>
        )}

        {/* ── IDLE: Photo scan input ────────────────────────────────────────── */}
        {scanState === "idle" && (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Camera className="h-4 w-4" /> Scan Attendee QR Code
                </CardTitle>
              </CardHeader>
              <CardContent>
                {error && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg mb-4 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4 flex-shrink-0" />
                    {error}
                  </div>
                )}

                {previewUrl && (
                  <div className="mb-4">
                    <img
                      src={previewUrl}
                      alt="QR preview"
                      className="w-full max-h-48 object-contain rounded-lg border"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-emerald-400 rounded-xl hover:border-emerald-600 hover:bg-emerald-50 transition-all cursor-pointer"
                  >
                    <Camera className="h-8 w-8 text-emerald-600" />
                    <span className="text-sm font-medium">Take Photo</span>
                    <span className="text-xs text-muted-foreground">Open camera</span>
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-emerald-400 rounded-xl hover:border-emerald-600 hover:bg-emerald-50 transition-all cursor-pointer"
                  >
                    <Upload className="h-8 w-8 text-emerald-600" />
                    <span className="text-sm font-medium">Upload Image</span>
                    <span className="text-xs text-muted-foreground">From gallery</span>
                  </button>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleImageFile(e.target.files[0])}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleImageFile(e.target.files[0])}
                />

                <p className="text-xs text-center text-muted-foreground mt-4">
                  Take or upload a photo of the attendee's QR code. The system decodes and verifies it instantly.
                </p>
              </CardContent>
            </Card>

            {/* Status legend */}
            <Card className="bg-muted/30">
              <CardContent className="pt-4">
                <p className="text-xs font-medium text-muted-foreground mb-3">Result Guide</p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="h-4 w-4 text-green-500 flex-shrink-0" />
                    <span><strong className="text-green-700">ADMITTED</strong> — Valid first-time scan. Let the person in.</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-4 w-4 text-red-500 flex-shrink-0" />
                    <span><strong className="text-red-700">ALREADY ENTERED</strong> — QR was already scanned. Do NOT let in.</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <XCircle className="h-4 w-4 text-red-400 flex-shrink-0" />
                    <span><strong className="text-red-700">DENIED — Expired</strong> — QR code has expired.</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <XCircle className="h-4 w-4 text-gray-400 flex-shrink-0" />
                    <span><strong>DENIED — Not Found</strong> — Invalid or unrecognised QR code.</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Mobile session stats */}
            <div className="flex justify-center gap-6 text-sm sm:hidden">
              <div className="text-center">
                <p className="text-2xl font-bold">{scanCount}</p>
                <p className="text-xs text-muted-foreground">Scanned</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-green-600">{successCount}</p>
                <p className="text-xs text-muted-foreground">Admitted</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-red-500">{scanCount - successCount}</p>
                <p className="text-xs text-muted-foreground">Denied</p>
              </div>
            </div>
          </div>
        )}

        {/* Quick links */}
        <div className="mt-8 flex flex-wrap gap-2 justify-center">
          <Link href="/events">
            <Button variant="outline" size="sm">Manage Events</Button>
          </Link>
          <Link href="/scan-cnic">
            <Button variant="outline" size="sm">Add Citizen</Button>
          </Link>
          <Link href="/generate-qr">
            <Button variant="outline" size="sm">Generate QR</Button>
          </Link>
        </div>
      </main>
    </AppLayout>
  )
}
