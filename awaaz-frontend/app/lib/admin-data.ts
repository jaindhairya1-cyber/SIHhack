// ─── Workflow Status Pipeline ──────────────────────────────────────────────────
export type StatusKind =
  | 'received'
  | 'under-review'
  | 'assigned-je'
  | 'assigned-field'
  | 'inspection'
  | 'photo-uploaded'
  | 'senior-review'
  | 'completed'
  | 'escalated'
  | 'feedback-pending'
  | 'not-satisfied'
  | 'closed'

export type Priority = 'critical' | 'high' | 'medium' | 'low'

export type OfficerRole = 'senior' | 'je' | 'karamchari'

export type Officer = {
  id: string
  name: string
  role: OfficerRole
  department: string
  designation: string
  wardZone: string
  email: string
}

export type ActivityEntry = {
  status: StatusKind
  label: string
  officer: string
  timestamp: string // ISO
}

export type FeedbackData = {
  rating: number // 1-5
  comment: string
  satisfied?: boolean
}

export type PhotoEvidence = {
  url: string // base64 or blob URL
  timestamp: string
  uploadedBy: string
  aiVerdict?: {
    match: boolean
    confidence: number
    suggestion: string
  }
}

export type ScheduledCall = {
  date: string
  time: string
  status: 'scheduled' | 'completed' | 'missed'
}

export type Complaint = {
  id: string
  dbId?: number
  citizen: string
  phone: string
  intent: string
  detail: string
  department: string
  category: string
  priority: Priority
  status: StatusKind
  location: string
  submittedAt: string // display string
  date: string // ISO date for filtering
  slaHoursLeft: number
  channel: 'Voice' | 'Text' | 'IVR'
  assignedJE?: string // officer id
  assignedKaramchari?: string // officer id
  activityLog: ActivityEntry[]
  photos: PhotoEvidence[]
  feedback?: FeedbackData
  scheduledCall?: ScheduledCall
}

// ─── Status Config ─────────────────────────────────────────────────────────────
export const STATUS_PIPELINE: { value: StatusKind; label: string; citizenLabel: string; icon: string }[] = [
  { value: 'received', label: 'Received', citizenLabel: 'Complaint Received', icon: '📥' },
  { value: 'under-review', label: 'Under Review', citizenLabel: 'Under Review by Officer', icon: '🔍' },
  { value: 'assigned-je', label: 'Assigned to JE', citizenLabel: 'Assigned to Junior Executive', icon: '📋' },
  { value: 'assigned-field', label: 'Field Assigned', citizenLabel: 'Assigned to Field Worker', icon: '👷' },
  { value: 'inspection', label: 'Inspection', citizenLabel: 'Inspection in Progress', icon: '🔧' },
  { value: 'photo-uploaded', label: 'Photo Uploaded', citizenLabel: 'Evidence Collected', icon: '📸' },
  { value: 'senior-review', label: 'Senior Review', citizenLabel: 'Final Review', icon: '✅' },
  { value: 'completed', label: 'Completed', citizenLabel: 'Resolved ✅', icon: '🏁' },
  { value: 'feedback-pending', label: 'Feedback Pending', citizenLabel: 'Awaiting Your Feedback', icon: '💬' },
  { value: 'not-satisfied', label: 'Not Satisfied', citizenLabel: 'Under Re-review', icon: '❌' },
  { value: 'closed', label: 'Closed', citizenLabel: 'Closed Concluded', icon: '✅' },
  { value: 'escalated', label: 'Escalated', citizenLabel: 'Escalated ⚠️', icon: '⚠️' },
]

export const STATUS_OPTIONS = STATUS_PIPELINE.map(s => ({ value: s.value, label: s.label }))

export const PRIORITY_CONFIG: Record<Priority, { label: string; className: string }> = {
  critical: { label: 'Critical', className: 'bg-red-100 text-red-700' },
  high: { label: 'High', className: 'bg-orange-100 text-orange-700' },
  medium: { label: 'Medium', className: 'bg-amber-100 text-amber-700' },
  low: { label: 'Low', className: 'bg-gray-100 text-gray-600' },
}

// ─── Default / Fallback Officers ───────────────────────────────────────────────
export const OFFICERS: Officer[] = [
  { id: '1', name: 'Officer Verma', role: 'senior', department: 'Water Supply Department', designation: 'Senior Executive', wardZone: 'Ward 14', email: 'verma@awaaz.gov.in' },
  { id: '2', name: 'Rajesh Mehra', role: 'je', department: 'Water Supply Department', designation: 'Junior Engineer', wardZone: 'Ward 14', email: 'mehra@awaaz.gov.in' },
  { id: '3', name: 'Ramu Kaka', role: 'karamchari', department: 'Water Supply Department', designation: 'Field Worker', wardZone: 'Ward 14', email: 'ramu@awaaz.gov.in' },
]

// ─── Current Admin Profile Default ────────────────────────────────────────────
export const CURRENT_ADMIN: Officer & { lastLogin: string } = {
  ...OFFICERS[0],
  lastLogin: 'Today',
}

/**
 * Transform real MySQL complaint row to Admin Dashboard Complaint shape
 */
export function transformBackendComplaintToAdmin(row: any): Complaint {
  const d = row.created_at ? new Date(row.created_at) : new Date()
  const dateIso = !isNaN(d.getTime()) ? d.toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
  const displayTime = !isNaN(d.getTime())
    ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    : 'Recent'

  const rawPriority = String(row.priority || 'medium').toLowerCase()
  const cleanPriority: Priority = ['critical', 'high', 'medium', 'low'].includes(rawPriority)
    ? (rawPriority as Priority)
    : 'medium'

  const status = (row.status || 'received') as StatusKind

  return {
    id: row.complaint_number || `CMP-${row.id}`,
    dbId: row.id,
    citizen: row.citizen_name || 'Citizen',
    phone: row.citizen_phone ? `+91 ${row.citizen_phone}` : '+91 98765 00000',
    intent: row.title || 'Civic Grievance',
    detail: row.description || '',
    department: row.department_name || 'Municipal Department',
    category: row.category || 'Civic Issue',
    priority: cleanPriority,
    status,
    location: row.address || row.ward_zone || 'Municipal Ward',
    submittedAt: displayTime,
    date: dateIso,
    slaHoursLeft: row.sla_hours !== undefined ? row.sla_hours : 24,
    channel: 'Voice',
    assignedJE: undefined,
    assignedKaramchari: undefined,
    activityLog: [
      {
        status,
        label: STATUS_PIPELINE.find(s => s.value === status)?.label || status,
        officer: 'System',
        timestamp: d.toISOString()
      }
    ],
    photos: []
  }
}

// ─── Empty Default Complaints Array (loaded dynamically from backend) ─────────
export const COMPLAINTS: Complaint[] = []
