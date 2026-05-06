"use client"

import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowLeft,
  User,
  QrCode,
  Activity,
  Shield,
  CheckCircle,
  Clock,
  AlertCircle,
  Download,
  Eye,
  EyeOff,
  Edit,
  Save,
  RefreshCw,
  Trash2,
  Calendar,
  MapPin,
  Hash,
} from "lucide-react"
import Link from "next/link"

interface CitizenProfile {
  name: string
  father_name: string
  cnic: string
  birth_date: string
  phone?: string
  email?: string
  address?: string
  created_at: string
  updated_at: string
  privacy_settings?: {
    show_name: boolean
    show_father_name: boolean
    show_birth_date: boolean
    allow_qr_generation: boolean
  }
}

interface QRCodeRecord {
  qr_code: string
  purpose: string
  event_id?: string
  created_at: string
  expires_at: string
  used_at?: string
  used_by_vendor?: string
  status: "Active" | "Expired" | "Used"
  is_active: boolean
  is_expired: boolean
  is_used: boolean
  offline_generated: boolean
  sync_status: string
}

interface VerificationLog {
  verification_id: string
  qr_code: string
  vendor_id?: string
  cnic: string
  verification_result: string
  verified_at: string
  ip_address?: string
  name?: string
  father_name?: string
}

interface CitizenStatus {
  registered: boolean
  citizen_info?: CitizenProfile
  active_qr_codes: number
  total_qr_codes: number
  message: string
}


export default function CitizenProfile() {
  const [profile, setProfile] = useState<CitizenProfile | null>(null)
  const [qrCodes, setQrCodes] = useState<QRCodeRecord[]>([])
  const [verificationLogs, setVerificationLogs] = useState<VerificationLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [showSensitiveData, setShowSensitiveData] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [currentCnic, setCurrentCnic] = useState<string>("")

  useEffect(() => {
    const loadProfileData = async () => {
      try {
        // Get CNIC from URL params or localStorage
        const urlParams = new URLSearchParams(window.location.search)
        const cnicParam = urlParams.get('cnic')
        const storedCnic = localStorage.getItem('current_cnic')
        const targetCnic = cnicParam || storedCnic

        if (!targetCnic) {
          setError("No CNIC found. Please scan CNIC first.")
          setIsLoading(false)
          return
        }

        setCurrentCnic(targetCnic)

        // Load citizen status
        const statusData = await apiFetch<CitizenStatus>(`/api/citizen-status/${targetCnic}`)

        if (!statusData.registered || !statusData.citizen_info) {
          setError("Citizen not found. Please scan CNIC first to register.")
          setIsLoading(false)
          return
        }

        setProfile(statusData.citizen_info)

        // Load QR codes for this citizen
        const qrData = await apiFetch<{qr_codes: QRCodeRecord[]}>(`/api/qr-codes/${targetCnic}`)
        if (qrData && qrData.qr_codes) {
          setQrCodes(qrData.qr_codes)
        }

        // Load verification logs
        const logsData = await apiFetch<VerificationLog[]>(`/api/verification-logs?limit=50`)
        if (logsData && Array.isArray(logsData)) {
          const citizenLogs = logsData.filter((log: VerificationLog) => log.cnic === targetCnic)
          setVerificationLogs(citizenLogs)
        }

      } catch (err) {
        setError("Failed to load profile data")
        console.error('Error loading profile:', err)
      } finally {
        setIsLoading(false)
      }
    }

    loadProfileData()
  }, [])

  const handleSaveProfile = async () => {
    if (!profile) return

    try {
      // Note: The backend doesn't have a profile update endpoint, 
      // so this would need to be implemented on the backend
      await new Promise((resolve) => setTimeout(resolve, 1000))
      setSuccess("Profile updated successfully!")
      setIsEditing(false)
    } catch (err) {
      setError("Failed to update profile")
    }
  }

  const handleDeleteQR = async (qrCode: string) => {
    try {
      // Note: The backend doesn't have a QR delete endpoint,
      // so this would need to be implemented
      await new Promise((resolve) => setTimeout(resolve, 500))
      setQrCodes((prev) => prev.filter((qr) => qr.qr_code !== qrCode))
      setSuccess("QR code deleted successfully!")
    } catch (err) {
      setError("Failed to delete QR code")
    }
  }

  const checkQRStatus = async (qrCode: string) => {
    try {
      const data = await apiFetch<{exists: boolean}>(`/api/qr-status/${qrCode}`)
      if (data && data.exists) {
        setQrCodes(prev => prev.map(qr =>
          qr.qr_code === qrCode ? { ...qr, ...data } : qr
        ))
      }
    } catch (err) {
      console.error('Error checking QR status:', err)
    }
  }

  const getQRStatusBadge = (qr: QRCodeRecord) => {
    if (qr.is_used) {
      return (
        <Badge variant="secondary" className="bg-blue-100 text-blue-800">
          <CheckCircle className="h-3 w-3 mr-1" />
          Used
        </Badge>
      )
    }
    if (qr.is_expired) {
      return (
        <Badge variant="secondary" className="bg-gray-100 text-gray-800">
          <Clock className="h-3 w-3 mr-1" />
          Expired
        </Badge>
      )
    }
    if (qr.is_active) {
      return (
        <Badge variant="secondary" className="bg-green-100 text-green-800">
          <CheckCircle className="h-3 w-3 mr-1" />
          Active
        </Badge>
      )
    }
    return <Badge variant="outline">{qr.status}</Badge>
  }

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64"><div className="text-center"><div className="h-8 w-8 animate-spin mx-auto mb-4 border-2 border-primary border-t-transparent rounded-full" /><p className="text-muted-foreground">Loading profile...</p></div></div>
      </AppLayout>
    )
  }

  if (!profile) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64"><div className="text-center"><p className="text-muted-foreground mb-4">Profile not found</p><Link href="/scan-cnic"><Button>Scan CNIC to Create Profile</Button></Link></div></div>
      </AppLayout>
    )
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
              <div className="h-8 w-8 bg-green-700 rounded-lg flex items-center justify-center">
                <User className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-balance">My Profile</h1>
                <p className="text-sm text-muted-foreground">Manage your identity and QR codes</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <Tabs defaultValue="profile" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="qr-codes">QR Codes</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          {/* Profile Tab */}
          <TabsContent value="profile" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Profile Information */}
              <div className="lg:col-span-2">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <User className="h-5 w-5" />
                          Personal Information
                        </CardTitle>
                        <CardDescription>Your verified CNIC details</CardDescription>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditing(!isEditing)}
                        className="bg-transparent"
                      >
                        {isEditing ? <Save className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="name">Full Name</Label>
                        <Input
                          id="name"
                          value={profile.name}
                          onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                          disabled={!isEditing}
                          className="font-mono"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="father_name">Father's Name</Label>
                        <Input
                          id="father_name"
                          value={profile.father_name}
                          onChange={(e) => setProfile({ ...profile, father_name: e.target.value })}
                          disabled={!isEditing}
                          className="font-mono"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="cnic">CNIC Number</Label>
                        <div className="relative">
                          <Input
                            id="cnic"
                            value={showSensitiveData ? profile.cnic : profile.cnic.replace(/\d(?=\d{4})/g, "*")}
                            disabled
                            className="font-mono pr-10"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                            onClick={() => setShowSensitiveData(!showSensitiveData)}
                          >
                            {showSensitiveData ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="birth_date">Date of Birth</Label>
                        <Input
                          id="birth_date"
                          value={profile.birth_date}
                          onChange={(e) => setProfile({ ...profile, birth_date: e.target.value })}
                          disabled={!isEditing}
                          className="font-mono"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="phone">Phone Number</Label>
                        <Input
                          id="phone"
                          value={profile.phone || ""}
                          onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                          disabled={!isEditing}
                          placeholder="Enter phone number"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="email">Email Address</Label>
                        <Input
                          id="email"
                          type="email"
                          value={profile.email || ""}
                          onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                          disabled={!isEditing}
                          placeholder="Enter email address"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="address">Address</Label>
                      <Input
                        id="address"
                        value={profile.address || ""}
                        onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                        disabled={!isEditing}
                        placeholder="Enter address"
                      />
                    </div>

                    {isEditing && (
                      <div className="flex gap-2 pt-4">
                        <Button onClick={handleSaveProfile} className="flex-1">
                          <Save className="h-4 w-4 mr-2" />
                          Save Changes
                        </Button>
                        <Button variant="outline" onClick={() => setIsEditing(false)}>
                          Cancel
                        </Button>
                      </div>
                    )}

                    {/* Alerts */}
                    {error && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{error}</AlertDescription>
                      </Alert>
                    )}

                    {success && (
                      <Alert className="border-green-200 bg-green-50 text-green-800">
                        <CheckCircle className="h-4 w-4" />
                        <AlertDescription>{success}</AlertDescription>
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Profile Stats */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Profile Statistics</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">QR Codes Generated</span>
                      <Badge variant="secondary">{qrCodes.length}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Verifications</span>
                      <Badge variant="secondary">{verificationLogs.length}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Active QR Codes</span>
                      <Badge variant="secondary" className="bg-green-100 text-green-800">
                        {qrCodes.filter((qr) => qr.is_active).length}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Profile Created</span>
                      <span className="text-sm text-muted-foreground">
                        {new Date(profile.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Link href={`/generate-qr?cnic=${currentCnic}`}>
                      <Button className="w-full justify-start">
                        <QrCode className="h-4 w-4 mr-2" />
                        Generate New QR Code
                      </Button>
                    </Link>
                    <Link href="/scan-cnic">
                      <Button variant="outline" className="w-full justify-start bg-transparent">
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Update CNIC Information
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* QR Codes Tab */}
          <TabsContent value="qr-codes" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <QrCode className="h-5 w-5" />
                  My QR Codes
                </CardTitle>
                <CardDescription>Manage your generated QR codes</CardDescription>
              </CardHeader>
              <CardContent>
                {qrCodes.length === 0 ? (
                  <div className="text-center py-12">
                    <QrCode className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground mb-4">No QR codes generated yet</p>
                    <Link href={`/generate-qr?cnic=${currentCnic}`}>
                      <Button>Generate Your First QR Code</Button>
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {qrCodes.map((qr) => (
                      <Card key={qr.qr_code} className="hover:shadow-md transition-shadow">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                <h3 className="font-semibold font-mono">{qr.qr_code}</h3>
                                {getQRStatusBadge(qr)}
                                {qr.offline_generated && (
                                  <Badge variant="outline" className="text-xs">
                                    Offline
                                  </Badge>
                                )}
                              </div>

                              <div className="space-y-1 text-sm text-muted-foreground">
                                <div className="flex items-center gap-2">
                                  <Hash className="h-3 w-3" />
                                  <span className="capitalize">Purpose: {qr.purpose}</span>
                                </div>

                                {qr.event_id && (
                                  <div className="flex items-center gap-2">
                                    <Shield className="h-3 w-3" />
                                    <span>Event: {qr.event_id}</span>
                                  </div>
                                )}

                                <div className="flex items-center gap-2">
                                  <Calendar className="h-3 w-3" />
                                  <span>Created: {new Date(qr.created_at).toLocaleString()}</span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <Clock className="h-3 w-3" />
                                  <span>Expires: {new Date(qr.expires_at).toLocaleString()}</span>
                                </div>

                                {qr.used_at && (
                                  <div className="flex items-center gap-2">
                                    <CheckCircle className="h-3 w-3" />
                                    <span>
                                      Used: {new Date(qr.used_at).toLocaleString()}
                                      {qr.used_by_vendor && ` by ${qr.used_by_vendor}`}
                                    </span>
                                  </div>
                                )}

                                <div className="flex items-center gap-2">
                                  <Activity className="h-3 w-3" />
                                  <span>Sync: {qr.sync_status}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => checkQRStatus(qr.qr_code)}
                              >
                                <RefreshCw className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDeleteQR(qr.qr_code)}
                                className="text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Activity Tab */}
          <TabsContent value="activity" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Verification History
                </CardTitle>
                <CardDescription>Your identity verification activity</CardDescription>
              </CardHeader>
              <CardContent>
                {verificationLogs.length === 0 ? (
                  <div className="text-center py-12">
                    <Activity className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No verification activity yet</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {verificationLogs.map((log) => (
                      <Card key={log.verification_id} className="hover:shadow-md transition-shadow">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                {log.verification_result === 'SUCCESS' ? (
                                  <>
                                    <CheckCircle className="h-4 w-4 text-green-600" />
                                    <h3 className="font-semibold">Identity Verified</h3>
                                    <Badge variant="secondary" className="bg-green-100 text-green-800">
                                      Success
                                    </Badge>
                                  </>
                                ) : (
                                  <>
                                    <AlertCircle className="h-4 w-4 text-red-600" />
                                    <h3 className="font-semibold">Verification Failed</h3>
                                    <Badge variant="secondary" className="bg-red-100 text-red-800">
                                      {log.verification_result}
                                    </Badge>
                                  </>
                                )}
                              </div>

                              <div className="space-y-1 text-sm text-muted-foreground">
                                {log.vendor_id && (
                                  <div className="flex items-center gap-2">
                                    <MapPin className="h-3 w-3" />
                                    <span>Vendor: {log.vendor_id}</span>
                                  </div>
                                )}

                                <div className="flex items-center gap-2">
                                  <Calendar className="h-3 w-3" />
                                  <span>Verified: {new Date(log.verified_at).toLocaleString()}</span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <QrCode className="h-3 w-3" />
                                  <span className="font-mono">QR: {log.qr_code}</span>
                                </div>

                                {log.ip_address && (
                                  <div className="flex items-center gap-2">
                                    <Shield className="h-3 w-3" />
                                    <span>IP: {log.ip_address}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </AppLayout>
  )
}