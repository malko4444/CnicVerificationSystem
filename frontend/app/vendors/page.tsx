"use client"

import AppLayout from "@/components/AppLayout"
import apiFetch from "@/lib/api"
import type React from "react"
import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Textarea } from "@/components/ui/textarea"
import {
  ArrowLeft,
  Users,
  Plus,
  MapPin,
  Building,
  CheckCircle,
  AlertCircle,
  Loader2,
  Edit,
  Trash2,
  Activity,
  Shield,
  Search,
  Filter,
  MoreVertical,
} from "lucide-react"
import Link from "next/link"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

interface Vendor {
  id?: number
  vendor_id: string
  vendor_name: string
  location: string
  event_id?: string
  is_active: boolean
  created_at: string
  last_activity?: string
  verifications_today?: number
  total_verifications?: number
  contact_person?: string
  phone?: string
  description?: string
}

interface VendorFormData {
  vendor_name: string
  location: string
  event_id: string
  contact_person: string
  phone: string
  description: string
}

interface VendorStats {
  total_vendors: number
  active_vendors: number
  today_verifications: number
  pending_vendors: number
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
    results_breakdown: Array<{ verification_result: string; count: number }>
  }
  vendors: {
    active_count: number
  }
  last_updated: string
}


export default function VendorManagement() {
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [stats, setStats] = useState<VendorStats>({
    total_vendors: 0,
    active_vendors: 0,
    today_verifications: 0,
    pending_vendors: 0,
  })
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [showAddForm, setShowAddForm] = useState(false)
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null)
  const [formData, setFormData] = useState<VendorFormData>({
    vendor_name: "",
    location: "",
    event_id: "",
    contact_person: "",
    phone: "",
    description: "",
  })

  // Load vendors and stats
  useEffect(() => {
    const fetchVendors = async () => {
      try {
        // Fetch vendors
        const vendorsData = await apiFetch<Vendor[]>("/api/vendors")
        setVendors(vendorsData || [])

        // Fetch dashboard stats
        const statsData = await apiFetch<DashboardStats>("/api/dashboard-stats")
        if (statsData) {
          setStats({
            total_vendors: Array.isArray(vendorsData) ? vendorsData.length : 0,
            active_vendors: (statsData as any).vendors?.active_count || 0,
            today_verifications: (statsData as any).verifications?.recent_24h || 0,
            pending_vendors: Array.isArray(vendorsData) ? vendorsData.filter((v: Vendor) => !v.is_active).length : 0,
          })
        }

      } catch (err) {
        setError("Failed to load vendors")
        console.error('Error loading vendors:', err)
      } finally {
        setIsLoading(false)
      }
    }

    fetchVendors()
  }, [])

  const generateVendorId = () => {
    const existingIds = vendors.map(v => v.vendor_id)
    let counter = 1
    let newId = `VENDOR${String(counter).padStart(3, '0')}`
    
    while (existingIds.includes(newId)) {
      counter++
      newId = `VENDOR${String(counter).padStart(3, '0')}`
    }
    
    return newId
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.vendor_name || !formData.location) {
      setError("Vendor name and location are required")
      return
    }

    setIsSubmitting(true)
    setError("")
    setSuccess("")

    try {
      if (editingVendor) {
        // Update vendor (simulate since backend doesn't have update endpoint)
        await new Promise((resolve) => setTimeout(resolve, 1000))
        
        setVendors((prev) =>
          prev.map((vendor) =>
            vendor.vendor_id === editingVendor.vendor_id
              ? { 
                  ...vendor, 
                  vendor_name: formData.vendor_name, 
                  location: formData.location,
                  event_id: formData.event_id,
                  contact_person: formData.contact_person,
                  phone: formData.phone,
                  description: formData.description
                }
              : vendor
          )
        )
        setSuccess("Vendor updated successfully!")
        setEditingVendor(null)
      } else {
        // Register new vendor
        const newVendorId = generateVendorId()
        const registerData = new FormData()
        registerData.append('vendor_id', newVendorId)
        registerData.append('vendor_name', formData.vendor_name)
        registerData.append('location', formData.location)
        if (formData.event_id) registerData.append('event_id', formData.event_id)

        await apiFetch("/api/register-vendor", { method: "POST", body: {
          vendor_id: newVendorId,
          vendor_name: formData.vendor_name,
          location: formData.location,
          event_id: formData.event_id || null,
        }})

        // Refresh vendors list
        const refreshedVendors = await apiFetch<Vendor[]>("/api/vendors")
        setVendors(refreshedVendors || [])

        setSuccess("Vendor registered successfully!")
      }

      // Reset form
      setFormData({
        vendor_name: "",
        location: "",
        event_id: "",
        contact_person: "",
        phone: "",
        description: "",
      })
      setShowAddForm(false)

    } catch (err: any) {
      setError(err.message || "Failed to register vendor. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEdit = (vendor: Vendor) => {
    setEditingVendor(vendor)
    setFormData({
      vendor_name: vendor.vendor_name,
      location: vendor.location,
      event_id: vendor.event_id || "",
      contact_person: vendor.contact_person || "",
      phone: vendor.phone || "",
      description: vendor.description || "",
    })
    setShowAddForm(true)
  }

  const handleDelete = async (vendorId: string) => {
    try {
      // Backend doesn't have delete endpoint, so simulate
      await new Promise((resolve) => setTimeout(resolve, 500))
      setVendors((prev) => prev.filter((vendor) => vendor.vendor_id !== vendorId))
      setSuccess("Vendor deleted successfully!")
    } catch (err) {
      setError("Failed to delete vendor")
    }
  }

  const handleStatusChange = async (vendorId: string, newStatus: boolean) => {
    try {
      // Backend doesn't have status update endpoint, so simulate
      await new Promise((resolve) => setTimeout(resolve, 500))
      setVendors((prev) =>
        prev.map((vendor) =>
          vendor.vendor_id === vendorId 
            ? { ...vendor, is_active: newStatus }
            : vendor
        )
      )
      setSuccess(`Vendor ${newStatus ? "activated" : "deactivated"} successfully!`)
    } catch (err) {
      setError("Failed to update vendor status")
    }
  }

  const filteredVendors = vendors.filter((vendor) => {
    const matchesSearch =
      vendor.vendor_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      vendor.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
      vendor.vendor_id.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesStatus = 
      statusFilter === "all" ||
      (statusFilter === "active" && vendor.is_active) ||
      (statusFilter === "inactive" && !vendor.is_active)

    return matchesSearch && matchesStatus
  })

  const getStatusBadge = (vendor: Vendor) => {
    if (vendor.is_active) {
      return (
        <Badge variant="secondary" className="bg-green-100 text-green-800">
          <CheckCircle className="h-3 w-3 mr-1" />
          Active
        </Badge>
      )
    } else {
      return (
        <Badge variant="secondary" className="bg-gray-100 text-gray-800">
          Inactive
        </Badge>
      )
    }
  }

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString()
    } catch {
      return "Unknown"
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
              <div className="h-8 w-8 bg-purple-600 rounded-lg flex items-center justify-center">
                <Users className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-balance">Vendor Management</h1>
                <p className="text-sm text-muted-foreground">Manage verification points</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Vendors</p>
                  <p className="text-2xl font-bold">{stats.total_vendors}</p>
                </div>
                <Users className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Active Vendors</p>
                  <p className="text-2xl font-bold text-green-600">{stats.active_vendors}</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Today's Verifications</p>
                  <p className="text-2xl font-bold text-blue-600">{stats.today_verifications}</p>
                </div>
                <Activity className="h-8 w-8 text-blue-600" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Inactive</p>
                  <p className="text-2xl font-bold text-orange-600">{stats.pending_vendors}</p>
                </div>
                <AlertCircle className="h-8 w-8 text-orange-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Vendor Registration Form */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  {editingVendor ? "Edit Vendor" : "Register New Vendor"}
                </CardTitle>
                <CardDescription>
                  {editingVendor ? "Update vendor information" : "Add a new verification point"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!showAddForm ? (
                  <Button onClick={() => setShowAddForm(true)} className="w-full">
                    <Plus className="h-4 w-4 mr-2" />
                    Add New Vendor
                  </Button>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="vendor_name">Vendor Name *</Label>
                      <Input
                        id="vendor_name"
                        placeholder="e.g., Main Security Gate"
                        value={formData.vendor_name}
                        onChange={(e) => setFormData({ ...formData, vendor_name: e.target.value })}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="location">Location *</Label>
                      <Input
                        id="location"
                        placeholder="e.g., Conference Hall A - Entrance"
                        value={formData.location}
                        onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="event_id">Event ID (Optional)</Label>
                      <Input
                        id="event_id"
                        placeholder="e.g., EVENT001, WEDDING001"
                        value={formData.event_id}
                        onChange={(e) => setFormData({ ...formData, event_id: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="contact_person">Contact Person</Label>
                      <Input
                        id="contact_person"
                        placeholder="e.g., Ahmed Hassan"
                        value={formData.contact_person}
                        onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone Number</Label>
                      <Input
                        id="phone"
                        placeholder="e.g., +92-300-1234567"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        placeholder="Brief description of the verification point..."
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        rows={3}
                      />
                    </div>

                    <div className="flex gap-2 pt-4">
                      <Button type="submit" disabled={isSubmitting} className="flex-1">
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            {editingVendor ? "Updating..." : "Registering..."}
                          </>
                        ) : (
                          <>
                            {editingVendor ? <Edit className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                            {editingVendor ? "Update Vendor" : "Register Vendor"}
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditingVendor(null)
                          setFormData({
                            vendor_name: "",
                            location: "",
                            event_id: "",
                            contact_person: "",
                            phone: "",
                            description: "",
                          })
                          setShowAddForm(false)
                        }}
                      >
                        Cancel
                      </Button>
                    </div>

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
                  </form>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Vendor List */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building className="h-5 w-5" />
                  Registered Vendors
                </CardTitle>
                <CardDescription>Manage existing verification points</CardDescription>
              </CardHeader>
              <CardContent>
                {/* Search and Filter */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search vendors..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-full sm:w-40">
                      <Filter className="h-4 w-4 mr-2" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Vendor Cards */}
                {isLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="p-4 border rounded-lg">
                        <div className="animate-pulse space-y-3">
                          <div className="h-4 bg-muted rounded w-1/3" />
                          <div className="h-3 bg-muted rounded w-1/2" />
                          <div className="h-3 bg-muted rounded w-2/3" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredVendors.length === 0 ? (
                  <div className="text-center py-12">
                    <Building className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">
                      {searchTerm || statusFilter !== "all"
                        ? "No vendors match your criteria"
                        : "No vendors registered yet"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredVendors.map((vendor) => (
                      <Card key={vendor.vendor_id} className="hover:shadow-md transition-shadow">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                <h3 className="font-semibold text-balance">{vendor.vendor_name}</h3>
                                {getStatusBadge(vendor)}
                              </div>

                              <div className="space-y-1 text-sm text-muted-foreground">
                                <div className="flex items-center gap-2">
                                  <MapPin className="h-3 w-3" />
                                  <span>{vendor.location}</span>
                                </div>

                                {vendor.event_id && (
                                  <div className="flex items-center gap-2">
                                    <Shield className="h-3 w-3" />
                                    <span>Event: {vendor.event_id}</span>
                                  </div>
                                )}

                                <div className="flex items-center gap-4 mt-2">
                                  <span className="text-xs">
                                    ID: <span className="font-mono">{vendor.vendor_id}</span>
                                  </span>
                                  <span className="text-xs">
                                    Created: {formatDate(vendor.created_at)}
                                  </span>
                                </div>
                              </div>

                              {vendor.description && (
                                <p className="text-sm text-muted-foreground mt-2 text-pretty">{vendor.description}</p>
                              )}
                            </div>

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEdit(vendor)}>
                                  <Edit className="h-4 w-4 mr-2" />
                                  Edit
                                </DropdownMenuItem>
                                {vendor.is_active ? (
                                  <DropdownMenuItem onClick={() => handleStatusChange(vendor.vendor_id, false)}>
                                    Deactivate
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem onClick={() => handleStatusChange(vendor.vendor_id, true)}>
                                    <CheckCircle className="h-4 w-4 mr-2" />
                                    Activate
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                  onClick={() => handleDelete(vendor.vendor_id)}
                                  className="text-red-600"
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* API Information */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Integration Information
            </CardTitle>
            <CardDescription>Backend API endpoints and integration details</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h4 className="font-semibold mb-3">Available Endpoints</h4>
                <div className="space-y-2 text-sm font-mono">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-green-50 text-green-700">GET</Badge>
                    <span>/api/vendors</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-blue-50 text-blue-700">POST</Badge>
                    <span>/api/register-vendor</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-green-50 text-green-700">GET</Badge>
                    <span>/api/verification-logs</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-green-50 text-green-700">GET</Badge>
                    <span>/api/dashboard-stats</span>
                  </div>
                </div>
              </div>
              
              <div>
                <h4 className="font-semibold mb-3">Required Fields</h4>
                <div className="space-y-1 text-sm">
                  <div><span className="font-medium">vendor_id:</span> Auto-generated unique identifier</div>
                  <div><span className="font-medium">vendor_name:</span> Display name (required)</div>
                  <div><span className="font-medium">location:</span> Physical location (required)</div>
                  <div><span className="font-medium">event_id:</span> Associated event (optional)</div>
                </div>
                
                <div className="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                  <p className="text-sm text-orange-800">
                    <strong>Note:</strong> Vendor update and deletion features are simulated in the frontend 
                    as the backend doesn't yet have these endpoints implemented.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </AppLayout>
  )
}