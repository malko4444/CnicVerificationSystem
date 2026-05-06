"use client"

import { useState, useEffect } from "react"
import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowLeft,
  Settings,
  Database,
  Activity,
  Users,
  QrCode,
  Shield,
  CheckCircle,
  AlertCircle,
  Loader2,
  RefreshCw,
  Download,
  Trash2,
  Server,
  HardDrive,
  Cpu,
  Wifi,
  Clock,
  TrendingUp,
  BarChart3,
  FileText,
  Send as Sync,
} from "lucide-react"
import Link from "next/link"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts"

// API Configuration

interface SystemStats {
  total_citizens: number
  active_qr_codes: number
  used_qr_codes: number
  expired_qr_codes: number
  total_qr_generated: number
  stats?: any
}

interface SystemHealth {
  status: string
  timestamp: string
  version: string
  system: string
  features: string[]
  dependencies: {
    yolo_available: boolean
    easyocr_available: boolean
  }
}

interface DashboardStats {
  citizens: {
    total_registered: number
  }
  qr_codes: {
    total_generated: number
    active: number
    used: number
    expired: number
    offline_generated: number
    pending_sync: number
    success_rate: number
  }
  verifications: {
    recent_24h: number
    results_breakdown: Array<{
      verification_result: string
      count: number
    }>
  }
  vendors: {
    active_count: number
  }
  last_updated: string
}

interface VerificationLog {
  id: number
  qr_code: string
  vendor_id: string
  cnic: string
  verification_result: string
  verified_at: string
  ip_address: string
  user_agent: string
  name?: string
  father_name?: string
}

interface Vendor {
  id: number
  vendor_id: string
  vendor_name: string
  location: string
  event_id: string
  created_at: string
  is_active: boolean
}

export default function SystemManagement() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true)
  const [stats, setStats] = useState<SystemStats | null>(null)
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null)
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [verificationLogs, setVerificationLogs] = useState<VerificationLog[]>([])
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [chartData, setChartData] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCleaningUp, setIsCleaningUp] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  // Password protection
  useEffect(() => {
    const checkAuth = () => {
      // Check if already authenticated in session
      const isAuth = sessionStorage.getItem('adminAuth')
      if (isAuth === 'true') {
        setIsAuthenticated(true)
        setIsCheckingAuth(false)
        return
      }

      // Prompt for password
      const password = prompt("Enter admin password to access System Management:")
      if (password === "admin") {
        sessionStorage.setItem('adminAuth', 'true')
        setIsAuthenticated(true)
        setIsCheckingAuth(false)
      } else if (password !== null) {
        alert("Access denied. Incorrect password.")
        window.location.href = "/"
      } else {
        // User cancelled prompt
        window.location.href = "/"
      }
    }

    checkAuth()
  }, [])

  // API Helper Functions
  const apiCall = async (endpoint: string, options: { method?: string; body?: unknown } = {}) => {
    try {
      const response = await apiFetch(endpoint, {
        method: options.method || 'GET',
        body: options.body,
      })
      return response
    } catch (error) {
      console.error(`API call failed for ${endpoint}:`, error)
      throw error
    }
  }

  // Load system data
  useEffect(() => {
    if (!isAuthenticated) return // Only load data when authenticated
    
    const loadSystemData = async () => {
      try {
        setIsLoading(true)
        setError("")

        // Load all data in parallel
        const [
          homeData,
          healthData,
          dashboardStatsData,
          verificationLogsData,
          vendorsData
        ] = await Promise.all([
          apiCall('/'),
          apiCall('/health'),
          apiCall('/api/dashboard-stats'),
          apiCall('/api/verification-logs?limit=10'),
          apiCall('/api/vendors')
        ]) as any[]

        // Set basic stats from home endpoint
        setStats({
          total_citizens: homeData.stats.total_citizens,
          active_qr_codes: homeData.stats.active_qr_codes,
          used_qr_codes: homeData.stats.used_qr_codes,
          total_qr_generated: homeData.stats.total_qr_generated,
          expired_qr_codes: homeData.stats.total_qr_generated - homeData.stats.active_qr_codes - homeData.stats.used_qr_codes,
          stats: homeData.stats
        })

        // Set health data
        setHealth(healthData)

        // Set dashboard stats
        setDashboardStats(dashboardStatsData)

        // Set verification logs
        setVerificationLogs(verificationLogsData)

        // Set vendors
        setVendors(vendorsData)

        // Generate chart data based on verification results
        if (dashboardStatsData.verifications.results_breakdown) {
          const chartData = dashboardStatsData.verifications.results_breakdown.map((item: any) => ({
            name: item.verification_result,
            count: item.count
          }))
          setChartData(chartData)
        }

      } catch (err) {
        console.error('Error loading system data:', err)
        setError("Failed to load system data. Please check if the backend server is running.")
      } finally {
        setIsLoading(false)
      }
    }

    loadSystemData()
  }, [isAuthenticated]) // Depend on isAuthenticated

  const handleCleanupExpired = async () => {
    setIsCleaningUp(true)
    setError("")
    setSuccess("")

    try {
      const response = await apiCall('/api/cleanup-expired-qr', {
        method: 'DELETE'
      }) as any

      setSuccess(response.message || "Expired QR codes cleaned up successfully!")
      
      // Reload data to get updated stats
      const homeData = await apiCall('/') as any
      setStats(prev => ({
        ...prev!,
        expired_qr_codes: 0,
        stats: homeData.stats
      }))

    } catch (err) {
      console.error('Cleanup error:', err)
      setError("Failed to cleanup expired QR codes. Please try again.")
    } finally {
      setIsCleaningUp(false)
    }
  }

  const handleSyncOfflineData = async () => {
    setIsSyncing(true)
    setError("")
    setSuccess("")

    try {
      const response = await apiCall('/sync-offline-data', {
        method: 'POST'
      }) as any

      setSuccess(`${response.message} - Synced: ${response.synced_qr_codes}, Invalid: ${response.invalid_qr_codes}`)

      // Reload dashboard stats
      const dashboardStatsData = await apiCall('/api/dashboard-stats') as any
      setDashboardStats(dashboardStatsData)

    } catch (err) {
      console.error('Sync error:', err)
      setError("Failed to sync offline data. Please try again.")
    } finally {
      setIsSyncing(false)
    }
  }

  const getHealthBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case "healthy":
      case "online":
      case "operational":
        return (
          <Badge variant="secondary" className="bg-green-100 text-green-800">
            <CheckCircle className="h-3 w-3 mr-1" />
            {status}
          </Badge>
        )
      case "warning":
      case "degraded":
      case "slow":
        return (
          <Badge variant="secondary" className="bg-orange-100 text-orange-800">
            <AlertCircle className="h-3 w-3 mr-1" />
            {status}
          </Badge>
        )
      case "error":
      case "offline":
      case "down":
        return (
          <Badge variant="secondary" className="bg-red-100 text-red-800">
            <AlertCircle className="h-3 w-3 mr-1" />
            {status}
          </Badge>
        )
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString()
  }

  const getVerificationStatusBadge = (result: string) => {
    switch (result.toUpperCase()) {
      case "SUCCESS":
        return (
          <Badge variant="secondary" className="bg-green-100 text-green-800">
            <CheckCircle className="h-3 w-3 mr-1" />
            Success
          </Badge>
        )
      case "EXPIRED":
      case "ALREADY_USED":
      case "QR_NOT_FOUND":
      case "INACTIVE":
        return (
          <Badge variant="secondary" className="bg-red-100 text-red-800">
            <AlertCircle className="h-3 w-3 mr-1" />
            {result.replace('_', ' ')}
          </Badge>
        )
      default:
        return (
          <Badge variant="outline">
            {result.replace('_', ' ')}
          </Badge>
        )
    }
  }

  // Show authentication loading screen
  if (isCheckingAuth) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" /><p className="text-muted-foreground">Authenticating...</p></div>
        </div>
      </AppLayout>
    )
  }

  // Show authentication screen if not authenticated
  if (!isAuthenticated) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center"><h1 className="text-2xl font-bold mb-2">Access Restricted</h1><p className="text-muted-foreground">Verifying admin credentials...</p></div>
        </div>
      </AppLayout>
    )
  }

  // Show data loading screen
  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" /><p className="text-muted-foreground">Loading system data...</p></div>
        </div>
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
              <div className="h-8 w-8 bg-red-600 rounded-lg flex items-center justify-center">
                <Settings className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-balance">System Management</h1>
                <p className="text-sm text-muted-foreground">Monitor and maintain the system</p>
              </div>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => {
                sessionStorage.removeItem('adminAuth')
                window.location.href = "/"
              }}
            >
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-7xl">
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
            <TabsTrigger value="health">System Health</TabsTrigger>
            <TabsTrigger value="logs">Logs</TabsTrigger>
            <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Total Citizens</p>
                      <p className="text-2xl font-bold">{stats?.total_citizens?.toLocaleString() || 0}</p>
                    </div>
                    <Users className="h-8 w-8 text-blue-600" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Active QR Codes</p>
                      <p className="text-2xl font-bold text-green-600">{stats?.active_qr_codes || 0}</p>
                    </div>
                    <QrCode className="h-8 w-8 text-green-600" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Recent Verifications</p>
                      <p className="text-2xl font-bold text-purple-600">{dashboardStats?.verifications.recent_24h || 0}</p>
                    </div>
                    <Activity className="h-8 w-8 text-purple-600" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Active Vendors</p>
                      <p className="text-2xl font-bold text-orange-600">{dashboardStats?.vendors.active_count || 0}</p>
                    </div>
                    <Shield className="h-8 w-8 text-orange-600" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* System Status */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Server className="h-5 w-5" />
                    System Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">API Server</span>
                    {getHealthBadge(health?.status || "unknown")}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">YOLO Service</span>
                    {getHealthBadge(health?.dependencies.yolo_available ? "online" : "offline")}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">OCR Service</span>
                    {getHealthBadge(health?.dependencies.easyocr_available ? "online" : "offline")}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">System Version</span>
                    <span className="text-sm text-muted-foreground">{health?.version}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Last Updated</span>
                    <span className="text-sm text-muted-foreground">
                      {dashboardStats?.last_updated ? formatTimestamp(dashboardStats.last_updated) : "Unknown"}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    Database Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Total QR Generated</span>
                    <span className="text-sm text-muted-foreground">
                      {stats?.total_qr_generated?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Success Rate</span>
                    <span className="text-sm text-muted-foreground">{dashboardStats?.qr_codes.success_rate || 0}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Offline Generated</span>
                    <span className="text-sm text-muted-foreground">{dashboardStats?.qr_codes.offline_generated || 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Pending Sync</span>
                    <div className="flex items-center gap-1">
                      {(dashboardStats?.qr_codes.pending_sync || 0) > 0 ? (
                        <Loader2 className="h-3 w-3 animate-spin text-orange-600" />
                      ) : (
                        <Sync className="h-3 w-3 text-green-600" />
                      )}
                      <span className="text-sm text-muted-foreground">{dashboardStats?.qr_codes.pending_sync || 0}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Total Records</span>
                    <span className="text-sm text-muted-foreground">
                      {((stats?.total_citizens || 0) + (stats?.total_qr_generated || 0)).toLocaleString()}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Common system maintenance tasks</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Button onClick={handleCleanupExpired} disabled={isCleaningUp} variant="outline">
                    {isCleaningUp ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4 mr-2" />
                    )}
                    Cleanup Expired QR ({stats?.expired_qr_codes || 0})
                  </Button>
                  <Button onClick={handleSyncOfflineData} disabled={isSyncing} variant="outline">
                    {isSyncing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sync className="h-4 w-4 mr-2" />}
                    Sync Offline Data ({dashboardStats?.qr_codes.pending_sync || 0})
                  </Button>
                  <Button variant="outline" disabled>
                    <Download className="h-4 w-4 mr-2" />
                    Export Data
                  </Button>
                </div>
              </CardContent>
            </Card>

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
          </TabsContent>

          {/* Analytics Tab */}
          <TabsContent value="analytics" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5" />
                    Verification Results
                  </CardTitle>
                  <CardDescription>Breakdown of verification attempts</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="count" fill="#3b82f6" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5" />
                    QR Code Status Distribution
                  </CardTitle>
                  <CardDescription>Current QR code status breakdown</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart
                      data={[
                        { name: "Active", count: dashboardStats?.qr_codes.active || 0, fill: "#22c55e" },
                        { name: "Used", count: dashboardStats?.qr_codes.used || 0, fill: "#3b82f6" },
                        { name: "Expired", count: dashboardStats?.qr_codes.expired || 0, fill: "#ef4444" },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="count" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Statistics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Total Generated</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-blue-600">{dashboardStats?.qr_codes.total_generated || 0}</div>
                  <p className="text-sm text-muted-foreground">QR codes created</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recent Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">{dashboardStats?.verifications.recent_24h || 0}</div>
                  <p className="text-sm text-muted-foreground">Verifications in 24h</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Success Rate</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-purple-600">{dashboardStats?.qr_codes.success_rate || 0}%</div>
                  <p className="text-sm text-muted-foreground">Verification success rate</p>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* System Health Tab */}
          <TabsContent value="health" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Service Status
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4" />
                    <span className="font-medium">API Server</span>
                  </div>
                  {getHealthBadge(health?.status || "unknown")}
                </div>

                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-2">
                    <Wifi className="h-4 w-4" />
                    <span className="font-medium">OCR Service (EasyOCR)</span>
                  </div>
                  {getHealthBadge(health?.dependencies.easyocr_available ? "online" : "offline")}
                </div>

                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4" />
                    <span className="font-medium">YOLO Detection</span>
                  </div>
                  {getHealthBadge(health?.dependencies.yolo_available ? "online" : "offline")}
                </div>

                <div className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4" />
                    <span className="font-medium">Database</span>
                  </div>
                  <Badge variant="secondary" className="bg-green-100 text-green-800">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Online
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Features List */}
            <Card>
              <CardHeader>
                <CardTitle>System Features</CardTitle>
                <CardDescription>Available system capabilities</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {health?.features.map((feature: string, index: number) => (
                    <div key={index} className="flex items-center gap-2 p-3 border rounded-lg">
                      <CheckCircle className="h-4 w-4 text-green-600" />
                      <span className="text-sm font-medium">{feature}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Logs Tab */}
          <TabsContent value="logs" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Recent Verification Logs
                </CardTitle>
                <CardDescription>Latest verification attempts and results</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {verificationLogs.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">No verification logs found</p>
                  ) : (
                    verificationLogs.map((log) => (
                      <Card key={log.id} className="hover:shadow-md transition-shadow">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                {log.verification_result === "SUCCESS" ? (
                                  <CheckCircle className="h-4 w-4 text-green-600" />
                                ) : (
                                  <AlertCircle className="h-4 w-4 text-red-600" />
                                )}
                                <h3 className="font-semibold">
                                  Verification {log.verification_result === "SUCCESS" ? "Successful" : "Failed"}
                                </h3>
                                {getVerificationStatusBadge(log.verification_result)}
                              </div>

                              <div className="space-y-1 text-sm text-muted-foreground">
                                <div className="flex items-center gap-2">
                                  <Users className="h-3 w-3" />
                                  <span>CNIC: {log.cnic.replace(/(\d{5})(\d{7})(\d{1})/, '$1-$2-$3')}</span>
                                  {log.name && <span>• {log.name}</span>}
                                </div>
                                <div className="flex items-center gap-2">
                                  <Shield className="h-3 w-3" />
                                  <span>Vendor: {log.vendor_id}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <QrCode className="h-3 w-3" />
                                  <span>QR Code: {log.qr_code}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Clock className="h-3 w-3" />
                                  <span>{formatTimestamp(log.verified_at)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Server className="h-3 w-3" />
                                  <span>IP: {log.ip_address}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Vendors List */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Active Vendors
                </CardTitle>
                <CardDescription>Registered vendors for QR verification</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {vendors.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">No vendors registered</p>
                  ) : (
                    vendors.map((vendor) => (
                      <Card key={vendor.id} className="hover:shadow-md transition-shadow">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                <Shield className="h-4 w-4 text-blue-600" />
                                <h3 className="font-semibold">{vendor.vendor_name}</h3>
                                <Badge variant="secondary" className="bg-blue-100 text-blue-800">
                                  {vendor.vendor_id}
                                </Badge>
                              </div>

                              <div className="space-y-1 text-sm text-muted-foreground">
                                <div className="flex items-center gap-2">
                                  <Server className="h-3 w-3" />
                                  <span>Location: {vendor.location}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Activity className="h-3 w-3" />
                                  <span>Event: {vendor.event_id}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Clock className="h-3 w-3" />
                                  <span>Registered: {formatTimestamp(vendor.created_at)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <CheckCircle className="h-3 w-3" />
                                  <span>Status: {vendor.is_active ? 'Active' : 'Inactive'}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Maintenance Tab */}
          <TabsContent value="maintenance" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    Database Maintenance
                  </CardTitle>
                  <CardDescription>Database cleanup and optimization tools</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button 
                    onClick={handleCleanupExpired} 
                    disabled={isCleaningUp} 
                    className="w-full justify-start"
                  >
                    {isCleaningUp ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4 mr-2" />
                    )}
                    Cleanup Expired QR Codes ({dashboardStats?.qr_codes.expired || 0} items)
                  </Button>

                  <Button variant="outline" className="w-full justify-start bg-transparent" disabled>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Optimize Database (Coming Soon)
                  </Button>

                  <Button variant="outline" className="w-full justify-start bg-transparent" disabled>
                    <Download className="h-4 w-4 mr-2" />
                    Create Backup (Coming Soon)
                  </Button>

                  <Button variant="outline" className="w-full justify-start bg-transparent" disabled>
                    <HardDrive className="h-4 w-4 mr-2" />
                    Vacuum Database (Coming Soon)
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sync className="h-5 w-5" />
                    Data Synchronization
                  </CardTitle>
                  <CardDescription>Sync offline data and manage data integrity</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button 
                    onClick={handleSyncOfflineData} 
                    disabled={isSyncing} 
                    className="w-full justify-start"
                  >
                    {isSyncing ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Sync className="h-4 w-4 mr-2" />
                    )}
                    Sync Offline Data ({dashboardStats?.qr_codes.pending_sync || 0} pending)
                  </Button>

                  <Button variant="outline" className="w-full justify-start bg-transparent" disabled>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Verify Data Integrity (Coming Soon)
                  </Button>

                  <Button variant="outline" className="w-full justify-start bg-transparent" disabled>
                    <Download className="h-4 w-4 mr-2" />
                    Export System Data (Coming Soon)
                  </Button>

                  <Button variant="outline" className="w-full justify-start bg-transparent" disabled>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Reset Sync Status (Coming Soon)
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* System Information */}
            <Card>
              <CardHeader>
                <CardTitle>System Information</CardTitle>
                <CardDescription>Current system configuration and status</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">System Version</span>
                      <span className="text-sm text-muted-foreground">{health?.version || 'Unknown'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">System Name</span>
                      <span className="text-sm text-muted-foreground">{health?.system || 'Unknown'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">OCR Engine</span>
                      <span className="text-sm text-muted-foreground">
                        {health?.dependencies.easyocr_available ? 'EasyOCR Available' : 'EasyOCR Not Available'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">YOLO Detection</span>
                      <span className="text-sm text-muted-foreground">
                        {health?.dependencies.yolo_available ? 'YOLO Available' : 'YOLO Not Available'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">System Status</span>
                      <span className="text-sm text-muted-foreground capitalize">{health?.status || 'Unknown'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Last Health Check</span>
                      <span className="text-sm text-muted-foreground">
                        {health?.timestamp ? formatTimestamp(health.timestamp) : 'Unknown'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Database Type</span>
                      <span className="text-sm text-muted-foreground">SQLite</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Environment</span>
                      <span className="text-sm text-muted-foreground">Production</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Real-time System Status */}
            <Card>
              <CardHeader>
                <CardTitle>Real-time Status</CardTitle>
                <CardDescription>Live system metrics and status</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">
                      {dashboardStats?.citizens.total_registered || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Registered Citizens</div>
                  </div>
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-green-600">
                      {dashboardStats?.qr_codes.active || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Active QR Codes</div>
                  </div>
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-purple-600">
                      {dashboardStats?.verifications.recent_24h || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">24h Verifications</div>
                  </div>
                  <div className="text-center p-4 border rounded-lg">
                    <div className="text-2xl font-bold text-orange-600">
                      {dashboardStats?.vendors.active_count || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Active Vendors</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </AppLayout>
  )
}