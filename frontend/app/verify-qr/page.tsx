"use client"

import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Textarea } from "@/components/ui/textarea"
import {
  ArrowLeft,
  Smartphone,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  Camera,
  Shield,
  MapPin,
  Activity,
  Scan,
  RefreshCw,
  Upload,
} from "lucide-react"
import Link from "next/link"

interface VerificationResult {
  valid: boolean
  cnic?: string
  name?: string
  father_name?: string
  birth_date?: string
  purpose?: string
  event_id?: string
  expires_at?: string
  used_at?: string
  message: string
}

interface VendorInfo {
  vendor_id: string
  vendor_name: string
  location: string
  event_id?: string
}

interface VerificationLog {
  id: number
  qr_code: string
  vendor_id: string
  cnic: string
  verification_result: string
  verified_at: string
  name?: string
  father_name?: string
}


export default function VerifyQR() {
  const [qrInput, setQrInput] = useState("")
  const [vendorInfo, setVendorInfo] = useState<VendorInfo>({
    vendor_id: "VENDOR001",
    vendor_name: "Main Security Gate",
    location: "Conference Hall A - Entrance",
    event_id: "EVENT001",
  })
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const [verificationHistory, setVerificationHistory] = useState<VerificationLog[]>([])
  const [isScanning, setIsScanning] = useState(false)
  const [scanError, setScanError] = useState("")
  const [todayStats, setTodayStats] = useState({ successful: 0, failed: 0 })
  const [isDecodingImage, setIsDecodingImage] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const qrImageInputRef = useRef<HTMLInputElement>(null)

  // Load verification logs and stats
  useEffect(() => {
    const loadData = async () => {
      try {
        // Load verification logs
        const logs = await apiFetch<VerificationLog[]>(`/api/verification-logs?limit=10&vendor_id=${vendorInfo.vendor_id}`)
        if (logs) {
          setVerificationHistory(logs)
          const today = new Date().toDateString()
          const todayLogs = logs.filter((log: VerificationLog) =>
            new Date(log.verified_at).toDateString() === today
          )
          const successful = todayLogs.filter((log: VerificationLog) => log.verification_result === 'SUCCESS').length
          const failed = todayLogs.length - successful
          setTodayStats({ successful, failed })
        }
      } catch (err) {
        console.error('Error loading verification data:', err)
      }
    }

    loadData()
  }, [vendorInfo.vendor_id])

  const startCamera = async () => {
    try {
      setIsScanning(true)
      setScanError("")

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      })

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
    } catch (err) {
      setScanError("Unable to access camera. Please check permissions.")
      setIsScanning(false)
    }
  }

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      stream.getTracks().forEach((track) => track.stop())
      videoRef.current.srcObject = null
    }
    setIsScanning(false)
  }

  const simulateQRScan = () => {
    // Simulate QR code detection with realistic data
    const mockQRData = JSON.stringify({
      code: "QR_ABC123",
      cnic: "4210112345678",
      exp: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      event: "EVENT001",
      v: "1.0"
    })

    setQrInput(mockQRData)
    stopCamera()
    verifyQRCode(mockQRData)
  }

  // Upload an image of a QR code, decode it server-side, then verify the
  // decoded payload. This is the practical alternative to live camera scanning.
  const handleQrImageUpload = async (file: File) => {
    if (!file) return
    if (!file.type.startsWith("image/")) {
      setScanError("Please select an image file (PNG/JPG).")
      return
    }

    setIsDecodingImage(true)
    setScanError("")
    setVerificationResult(null)

    try {
      const formData = new FormData()
      formData.append("file", file)

      const decodeResp = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/decode-qr-image`, {
        credentials: "include",
        method: "POST",
        body: formData,
      })
      const decoded = await decodeResp.json()

      if (!decodeResp.ok || !decoded.decoded) {
        setScanError(decoded.message || decoded.detail || "No QR code found in image.")
        return
      }

      // The QR's text contents — usually the JSON payload our backend writes.
      setQrInput(decoded.raw)
      await verifyQRCode(decoded.raw)
    } catch (err) {
      setScanError("Failed to decode QR image. Please try a clearer photo.")
    } finally {
      setIsDecodingImage(false)
    }
  }

  const verifyQRCode = async (qrData?: string) => {
    const dataToVerify = qrData || qrInput
    if (!dataToVerify.trim()) {
      setVerificationResult({
        valid: false,
        message: "Please enter or scan a QR code",
      })
      return
    }

    setIsVerifying(true)
    setVerificationResult(null)

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/verify-qr`, {
        credentials: "include",
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          qr_code: dataToVerify,
          vendor_id: vendorInfo.vendor_id,
        }),
      })

      const result = await response.json()

      if (response.ok) {
        setVerificationResult(result)
        
        // Refresh verification history
        const logsRefresh = await apiFetch<VerificationLog[]>(`/api/verification-logs?limit=10&vendor_id=${vendorInfo.vendor_id}`)
        if (logsRefresh) {
          setVerificationHistory(logsRefresh)
          const today = new Date().toDateString()
          const todayLogs = logsRefresh.filter((log: VerificationLog) =>
            new Date(log.verified_at).toDateString() === today
          )
          const successful = todayLogs.filter((log: VerificationLog) => log.verification_result === 'SUCCESS').length
          const failed = todayLogs.length - successful
          setTodayStats({ successful, failed })
        }
      } else {
        setVerificationResult({
          valid: false,
          message: result.detail || "Verification failed",
        })
      }

    } catch (err) {
      setVerificationResult({
        valid: false,
        message: "Network error. Please try again.",
      })
    } finally {
      setIsVerifying(false)
    }
  }

  const resetVerification = () => {
    setQrInput("")
    setVerificationResult(null)
    setScanError("")
  }

  const formatTime = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString()
    } catch {
      return "Unknown"
    }
  }

  const getVerificationBadge = (result: string, isValid?: boolean) => {
    if (result === 'SUCCESS' || isValid) {
      return (
        <Badge variant="secondary" className="bg-green-100 text-green-800">
          <CheckCircle className="h-3 w-3 mr-1" />
          Success
        </Badge>
      )
    } else {
      return (
        <Badge variant="secondary" className="bg-red-100 text-red-800">
          <XCircle className="h-3 w-3 mr-1" />
          Failed
        </Badge>
      )
    }
  }

  return (
    <AppLayout>
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Dashboard
              </Button>
            </Link>
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <Smartphone className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-balance">QR Verification</h1>
                <p className="text-sm text-muted-foreground">Vendor verification interface</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Vendor Information */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-5 w-5" />
                  Vendor Information
                </CardTitle>
                <CardDescription>Current verification point details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-3">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-blue-600" />
                    <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                      Active Vendor
                    </Badge>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div>
                      <span className="font-medium">Vendor ID:</span>
                      <p className="text-muted-foreground font-mono">{vendorInfo.vendor_id}</p>
                    </div>
                    <div>
                      <span className="font-medium">Name:</span>
                      <p className="text-muted-foreground">{vendorInfo.vendor_name}</p>
                    </div>
                    <div>
                      <span className="font-medium">Location:</span>
                      <p className="text-muted-foreground">{vendorInfo.location}</p>
                    </div>
                    {vendorInfo.event_id && (
                      <div>
                        <span className="font-medium">Event ID:</span>
                        <p className="text-muted-foreground font-mono">{vendorInfo.event_id}</p>
                      </div>
                    )}
                  </div>
                </div>

                <Link href="/vendors">
                  <Button variant="outline" className="w-full bg-transparent">
                    Manage Vendor Settings
                  </Button>
                </Link>
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Today's Activity</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div className="p-3 bg-green-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">{todayStats.successful}</div>
                    <div className="text-xs text-green-700">Successful</div>
                  </div>
                  <div className="p-3 bg-red-50 rounded-lg">
                    <div className="text-2xl font-bold text-red-600">{todayStats.failed}</div>
                    <div className="text-xs text-red-700">Failed</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* QR Scanner */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Scan className="h-5 w-5" />
                  QR Code Scanner
                </CardTitle>
                <CardDescription>Scan or manually enter QR code for verification</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Camera Scanner */}
                {isScanning ? (
                  <div className="space-y-4">
                    <div className="relative bg-black rounded-lg overflow-hidden">
                      <video ref={videoRef} className="w-full h-64 object-cover" autoPlay playsInline muted />
                      <div className="absolute inset-0 border-2 border-primary/50 rounded-lg">
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-48 h-48 border-2 border-primary rounded-lg">
                          <div className="scanning-line absolute top-0 left-0 right-0 h-1" />
                        </div>
                      </div>
                      <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
                        <Button onClick={simulateQRScan} className="bg-primary/90 hover:bg-primary">
                          Simulate Scan
                        </Button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button onClick={stopCamera} variant="outline" className="flex-1 bg-transparent">
                        Stop Camera
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Button onClick={startCamera} className="w-full h-16 text-left justify-start gap-3 group">
                      <Camera className="h-6 w-6 group-hover:scale-110 transition-transform" />
                      <div>
                        <div className="font-medium">Start Camera Scanner</div>
                        <div className="text-xs opacity-80">Point camera at QR code</div>
                      </div>
                    </Button>

                    <Button
                      onClick={() => qrImageInputRef.current?.click()}
                      disabled={isDecodingImage}
                      variant="outline"
                      className="w-full h-16 text-left justify-start gap-3 group bg-transparent"
                    >
                      {isDecodingImage ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Upload className="h-6 w-6 group-hover:scale-110 transition-transform" />
                      )}
                      <div>
                        <div className="font-medium">Upload QR Image</div>
                        <div className="text-xs opacity-80">Decode a photo of a student's QR code</div>
                      </div>
                    </Button>

                    <input
                      ref={qrImageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleQrImageUpload(file)
                        // Reset so re-uploading the same file fires onChange again.
                        if (e.target) e.target.value = ""
                      }}
                    />

                    {scanError && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{scanError}</AlertDescription>
                      </Alert>
                    )}
                  </div>
                )}

                {/* Manual Input */}
                <div className="space-y-2">
                  <Label htmlFor="qr_input">Or Enter QR Code Manually</Label>
                  <Textarea
                    id="qr_input"
                    placeholder="Paste QR code data here..."
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    rows={4}
                    className="font-mono text-sm"
                  />
                </div>

                <div className="flex gap-2">
                  <Button onClick={() => verifyQRCode()} disabled={!qrInput.trim() || isVerifying} className="flex-1">
                    {isVerifying ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      <>
                        <Shield className="h-4 w-4 mr-2" />
                        Verify QR Code
                      </>
                    )}
                  </Button>
                  <Button variant="outline" onClick={resetVerification}>
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Verification Result */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Verification Result
                </CardTitle>
                <CardDescription>Identity verification status and details</CardDescription>
              </CardHeader>
              <CardContent>
                {verificationResult ? (
                  <div className="space-y-4">
                    {/* Status Badge */}
                    <div className="text-center">
                      <div
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-lg font-medium ${
                          verificationResult.valid
                            ? "bg-green-100 text-green-800 border border-green-200"
                            : "bg-red-100 text-red-800 border border-red-200"
                        }`}
                      >
                        {verificationResult.valid ? (
                          <CheckCircle className="h-6 w-6" />
                        ) : (
                          <XCircle className="h-6 w-6" />
                        )}
                        {verificationResult.valid ? "VERIFIED" : "FAILED"}
                      </div>
                    </div>

                    {/* Result Details */}
                    <div className="space-y-3 p-4 bg-muted/50 rounded-lg">
                      <div className="text-center">
                        <p className="text-sm font-medium text-muted-foreground">{verificationResult.message}</p>
                      </div>

                      {verificationResult.valid && verificationResult.name && (
                        <>
                          <div className="border-t pt-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">Name:</span>
                              <span className="text-sm text-muted-foreground font-mono">{verificationResult.name}</span>
                            </div>

                            {verificationResult.father_name && (
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Father's Name:</span>
                                <span className="text-sm text-muted-foreground font-mono">
                                  {verificationResult.father_name}
                                </span>
                              </div>
                            )}

                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">CNIC:</span>
                              <span className="text-sm text-muted-foreground font-mono">{verificationResult.cnic}</span>
                            </div>

                            {verificationResult.birth_date && (
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Date of Birth:</span>
                                <span className="text-sm text-muted-foreground font-mono">
                                  {verificationResult.birth_date}
                                </span>
                              </div>
                            )}

                            {verificationResult.purpose && (
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Purpose:</span>
                                <span className="text-sm text-muted-foreground capitalize">
                                  {verificationResult.purpose}
                                </span>
                              </div>
                            )}

                            {verificationResult.event_id && (
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Event ID:</span>
                                <span className="text-sm text-muted-foreground font-mono">
                                  {verificationResult.event_id}
                                </span>
                              </div>
                            )}

                            {verificationResult.used_at && (
                              <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Verified At:</span>
                                <span className="text-sm text-muted-foreground">
                                  {formatTime(verificationResult.used_at)}
                                </span>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {verificationResult.valid && (
                      <Alert className="border-green-200 bg-green-50 text-green-800">
                        <CheckCircle className="h-4 w-4" />
                        <AlertDescription>
                          Identity successfully verified. This QR code has been marked as used.
                        </AlertDescription>
                      </Alert>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <div className="h-16 w-16 bg-muted rounded-full flex items-center justify-center mx-auto mb-4">
                      <Shield className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <p className="text-muted-foreground">Scan or enter a QR code to verify identity</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Verifications */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Verifications</CardTitle>
                <CardDescription>Latest verification attempts</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {verificationHistory.slice(0, 5).map((verification) => (
                    <div key={verification.id} className="flex items-center justify-between py-2 border-b last:border-b-0">
                      <div className="flex items-center gap-3">
                        <div className={`h-2 w-2 rounded-full ${
                          verification.verification_result === 'SUCCESS' ? "bg-green-500" : "bg-red-500"
                        }`} />
                        <div>
                          <p className="text-sm font-medium">
                            {verification.verification_result === 'SUCCESS' ? "Verified" : "Failed"}
                            {verification.name && ` - ${verification.name.split(" ")[0]}`}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {verification.cnic || "Unknown"} • {verification.verification_result}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatTime(verification.verified_at)}
                      </span>
                    </div>
                  ))}
                  
                  {verificationHistory.length === 0 && (
                    <div className="text-center py-8">
                      <p className="text-muted-foreground text-sm">No recent verifications</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </AppLayout>
  )
}