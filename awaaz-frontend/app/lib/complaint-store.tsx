'use client'

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { Droplet, Lightbulb, Trash2, Wrench, AlertTriangle, Building2, type LucideIcon } from 'lucide-react'
import { api } from './api'
import { useAuth } from './auth-store'
import { resolveDepartmentId } from './department-store'
import { STATUS_CONFIG, type StatusKind } from './status-config'
import type { ActivityEntry, PhotoEvidence, FeedbackData, ScheduledCall } from './admin-data'

export type AttachmentItem = {
  type: 'image' | 'video'
  url: string
  name: string
}

export type ComplaintItem = {
  id: string // complaint_number or string ID
  dbId: number // database bigint ID
  title: string
  department: string
  department_id?: number
  icon: LucideIcon
  status: 'Pending' | 'Resolved'
  workflowStatus: StatusKind
  date: string
  time: string
  location: string
  channel: 'Voice' | 'Text'
  transcript: string
  attachments: AttachmentItem[]
  activityLog: ActivityEntry[]
  photos: PhotoEvidence[]
  feedback?: FeedbackData
  scheduledCall?: ScheduledCall
}

function getIconForDept(name: string = '', category: string = ''): LucideIcon {
  const t = (name + ' ' + category).toLowerCase()
  if (t.includes('water') || t.includes('paani') || t.includes('drain')) return Droplet
  if (t.includes('electric') || t.includes('light') || t.includes('bijli')) return Lightbulb
  if (t.includes('garbage') || t.includes('kachra') || t.includes('sanitation')) return Trash2
  if (t.includes('road') || t.includes('pothole') || t.includes('repair') || t.includes('pwd')) return Wrench
  if (t.includes('emergency') || t.includes('critical')) return AlertTriangle
  return Building2
}

function formatDisplayDate(dateStr: string | Date | undefined): { date: string; time: string } {
  if (!dateStr) {
    const now = new Date()
    return {
      date: now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      time: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    }
  }
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) {
    return { date: 'Recent', time: '' }
  }
  return {
    date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
  }
}

interface ComplaintStore {
  complaints: ComplaintItem[]
  loading: boolean
  error: string | null
  refreshComplaints: () => Promise<void>
  fetchComplaintDetail: (id: string | number) => Promise<ComplaintItem | null>
  fetchComplaintHistory: (dbId: number | string) => Promise<ActivityEntry[]>
  addComplaint: (data: {
    title: string
    description: string
    department?: string
    department_id?: number
    category?: string
    urgency?: number
    address?: string
    ward_zone?: string
  }) => Promise<ComplaintItem | null>
  uploadEvidence: (complaintId: number | string, file: File, stage?: string) => Promise<boolean>
  submitFeedback: (complaintId: number | string, feedback: FeedbackData) => Promise<boolean>
  scheduleCall?: (id: string, call: ScheduledCall) => void
}

const ComplaintContext = createContext<ComplaintStore | null>(null)

export function ComplaintProvider({ children }: { children: ReactNode }) {
  const [complaints, setComplaints] = useState<ComplaintItem[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const { token, role } = useAuth()

  // Map raw backend row to ComplaintItem
  const transformRow = (row: any): ComplaintItem => {
    const dates = formatDisplayDate(row.created_at)
    const status = (row.status || 'received') as StatusKind
    const isResolved = status === 'completed' || status === 'closed'

    return {
      id: row.complaint_number || `CMP-${row.id}`,
      dbId: row.id,
      title: row.title || 'Untitled Grievance',
      department: row.department_name || 'Municipal Services',
      department_id: row.department_id,
      icon: getIconForDept(row.department_name, row.category),
      status: isResolved ? 'Resolved' : 'Pending',
      workflowStatus: status,
      date: dates.date,
      time: dates.time,
      location: row.address || row.ward_zone || 'Location not specified',
      channel: 'Voice',
      transcript: row.description || '',
      attachments: [],
      activityLog: [
        {
          status,
          label: STATUS_CONFIG[status]?.citizenLabel || STATUS_CONFIG[status]?.label || status,
          officer: 'Municipal Authority',
          timestamp: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString()
        }
      ],
      photos: []
    }
  }

  // Fetch citizen's complaints from GET /api/my-complaints
  const refreshComplaints = useCallback(async () => {
    if (!token) {
      setComplaints([])
      return
    }

    setLoading(true)
    setError(null)
    try {
      // If citizen, use /api/my-complaints; if staff/admin, use /api/officer/complaints
      const endpoint = role === 'citizen' ? '/api/my-complaints' : '/api/officer/complaints'
      const res = await api.get(endpoint)
      if (res.success && Array.isArray(res.data)) {
        const mapped = res.data.map(transformRow)
        setComplaints(mapped)
      } else {
        setComplaints([])
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load grievances.')
      setComplaints([])
    } finally {
      setLoading(false)
    }
  }, [token, role])

  useEffect(() => {
    refreshComplaints()
  }, [refreshComplaints])

  // Fetch chronological history from GET /api/complaints/:id/history
  const fetchComplaintHistory = async (dbId: number | string): Promise<ActivityEntry[]> => {
    try {
      const res = await api.get(`/api/complaints/${dbId}/history`)
      if (res.success && Array.isArray(res.data)) {
        const history: ActivityEntry[] = res.data.map((h: any) => ({
          status: h.status as StatusKind,
          label: h.remark || STATUS_CONFIG[h.status as StatusKind]?.citizenLabel || h.status,
          officer: h.updated_by_name ? `${h.updated_by_name} (${h.updated_by_role || 'Staff'})` : 'System',
          timestamp: h.created_at || new Date().toISOString()
        }))

        // Update local complaint's activityLog
        setComplaints(prev => prev.map(c => (c.dbId === Number(dbId) ? { ...c, activityLog: history } : c)))
        return history
      }
    } catch (err) {
      console.error('Failed to fetch complaint history:', err)
    }
    return []
  }

  // Fetch full detail for a single complaint
  const fetchComplaintDetail = async (id: string | number): Promise<ComplaintItem | null> => {
    try {
      const res = await api.get(`/api/complaints/${id}`)
      if (res.success && res.data) {
        const transformed = transformRow(res.data)
        // Map photo evidence with real photo AI verdict
        if (Array.isArray(res.data.evidence)) {
          transformed.photos = res.data.evidence.map((e: any) => ({
            url: e.file_url ? (e.file_url.startsWith('http') ? e.file_url : `${api.getBaseUrl()}${e.file_url}`) : e.url,
            timestamp: e.created_at || new Date().toISOString(),
            uploadedBy: e.stage === 'INITIAL_LODGE' ? 'Citizen' : 'Staff Officer',
            aiVerdict: e.photo_ai_status && e.photo_ai_status !== 'AI_UNAVAILABLE' && e.photo_ai_status !== 'PENDING_AI' ? {
              match: e.photo_ai_status === 'VERIFIED_DEFECT_PERSISTS' || e.photo_ai_status === 'VERIFIED_CLEAN',
              confidence: e.photo_ai_confidence != null ? Math.round(Number(e.photo_ai_confidence) * 100) : 80,
              suggestion: e.photo_ai_message || (e.photo_ai_status === 'VERIFIED_DEFECT_PERSISTS' ? 'Defect verified by multimodal AI.' : 'Clean state verified.')
            } : undefined
          }))
        }
        // Also fetch history
        const history = await fetchComplaintHistory(transformed.dbId)
        transformed.activityLog = history.length > 0 ? history : transformed.activityLog
        return transformed
      }
    } catch (err) {
      console.error('Failed to fetch complaint detail:', err)
    }
    return null
  }

  // Create new complaint: calls POST /api/complaints
  const addComplaint = async (data: {
    title: string
    description: string
    department?: string
    department_id?: number
    category?: string
    urgency?: number
    address?: string
    ward_zone?: string
  }): Promise<ComplaintItem | null> => {
    try {
      const resolvedDeptId = data.department_id || resolveDepartmentId(data.department || data.title)
      const payload = {
        title: data.title.trim(),
        description: data.description.trim(),
        department_id: resolvedDeptId,
        category: data.category || 'CIVIC_ISSUE',
        urgency: data.urgency || 2,
        address: data.address ? data.address.trim() : null,
        ward_zone: data.ward_zone ? data.ward_zone.trim() : null
      }

      const res = await api.post('/api/complaints', payload)
      if (res.success && res.data) {
        await refreshComplaints()
        const created: ComplaintItem = {
          id: res.data.complaint_number,
          dbId: res.data.id,
          title: data.title,
          department: data.department || 'Municipal Department',
          department_id: resolvedDeptId,
          icon: getIconForDept(data.department),
          status: 'Pending',
          workflowStatus: (res.data.status || 'received') as StatusKind,
          date: formatDisplayDate(new Date()).date,
          time: formatDisplayDate(new Date()).time,
          location: data.address || data.ward_zone || 'Location not specified',
          channel: 'Voice',
          transcript: data.description,
          attachments: [],
          activityLog: [
            {
              status: 'received',
              label: 'Complaint Received',
              officer: 'Citizen',
              timestamp: new Date().toISOString()
            }
          ],
          photos: []
        }
        return created
      }
    } catch (err: any) {
      console.error('Failed to lodge complaint:', err)
      throw err
    }
    return null
  }

  // Upload Evidence: calls POST /api/complaints/:id/evidence
  const uploadEvidence = async (complaintId: number | string, file: File, stage = 'INITIAL_LODGE'): Promise<boolean> => {
    try {
      const formData = new FormData()
      formData.append('evidence', file)
      formData.append('stage', stage)

      const endpoint = role === 'citizen' ? `/api/complaints/${complaintId}/evidence` : `/api/officer/complaints/${complaintId}/evidence`
      const res = await api.upload(endpoint, formData)
      if (res.success) {
        await refreshComplaints()
        return true
      }
    } catch (err) {
      console.error('Evidence upload failed:', err)
      throw err
    }
    return false
  }

  // Submit Feedback: calls POST /api/complaints/:id/feedback
  const submitFeedback = async (complaintId: number | string, feedback: FeedbackData): Promise<boolean> => {
    try {
      const res = await api.post(`/api/complaints/${complaintId}/feedback`, {
        rating: feedback.rating,
        comment: feedback.comment
      })
      if (res.success) {
        await refreshComplaints()
        return true
      }
    } catch (err) {
      console.error('Feedback submission failed:', err)
      throw err
    }
    return false
  }

  return (
    <ComplaintContext.Provider
      value={{
        complaints,
        loading,
        error,
        refreshComplaints,
        fetchComplaintDetail,
        fetchComplaintHistory,
        addComplaint,
        uploadEvidence,
        submitFeedback
      }}
    >
      {children}
    </ComplaintContext.Provider>
  )
}

export function useComplaints(): ComplaintStore {
  const ctx = useContext(ComplaintContext)
  if (!ctx) throw new Error('useComplaints must be used inside ComplaintProvider')
  return ctx
}
