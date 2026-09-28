/**
 * Authoritative 12-Status Configuration for Awaaz-AI Grievance Lifecycle
 */

export type StatusKind =
  | 'received'
  | 'under-review'
  | 'assigned-je'
  | 'assigned-field'
  | 'inspection'
  | 'photo-uploaded'
  | 'senior-review'
  | 'completed'
  | 'feedback-pending'
  | 'not-satisfied'
  | 'closed'
  | 'escalated';

export interface StatusMeta {
  value: StatusKind;
  label: string;
  citizenLabel: string;
  badgeClass: string;
  iconName: string;
  description: string;
}

export const STATUS_CONFIG: Record<StatusKind, StatusMeta> = {
  'received': {
    value: 'received',
    label: 'Received',
    citizenLabel: 'Complaint Received',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    iconName: 'Inbox',
    description: 'Complaint has been registered and queued for initial department review.'
  },
  'under-review': {
    value: 'under-review',
    label: 'Under Review',
    citizenLabel: 'Under Review by Officer',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    iconName: 'Search',
    description: 'Senior officer is verifying jurisdiction and examining complaint details.'
  },
  'assigned-je': {
    value: 'assigned-je',
    label: 'Assigned to JE',
    citizenLabel: 'Assigned to Junior Engineer',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    iconName: 'ClipboardList',
    description: 'Delegated to Junior Engineer for technical assessment and field dispatch.'
  },
  'assigned-field': {
    value: 'assigned-field',
    label: 'Field Assigned',
    citizenLabel: 'Assigned to Field Worker',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    iconName: 'HardHat',
    description: 'Field sanitation/utility worker assigned to resolve the grievance on-site.'
  },
  'inspection': {
    value: 'inspection',
    label: 'Inspection',
    citizenLabel: 'Inspection in Progress',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    iconName: 'Wrench',
    description: 'Physical inspection or repair work is actively underway.'
  },
  'photo-uploaded': {
    value: 'photo-uploaded',
    label: 'Photo Uploaded',
    citizenLabel: 'Evidence Uploaded',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    iconName: 'Camera',
    description: 'Resolution proof photo uploaded by field staff.'
  },
  'senior-review': {
    value: 'senior-review',
    label: 'Senior Review',
    citizenLabel: 'Final Supervisory Review',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    iconName: 'CheckSquare',
    description: 'Senior officer evaluating repair completion before sign-off.'
  },
  'completed': {
    value: 'completed',
    label: 'Completed',
    citizenLabel: 'Work Completed',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconName: 'CheckCircle2',
    description: 'Department has completed the requested grievance repair.'
  },
  'feedback-pending': {
    value: 'feedback-pending',
    label: 'Feedback Pending',
    citizenLabel: 'Awaiting Your Rating',
    badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    iconName: 'MessageSquare',
    description: 'Awaiting citizen verification and feedback rating.'
  },
  'not-satisfied': {
    value: 'not-satisfied',
    label: 'Not Satisfied',
    citizenLabel: 'Re-opened (Unsatisfied)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    iconName: 'AlertCircle',
    description: 'Citizen was unsatisfied with work. Escalated for supervisor re-inspection.'
  },
  'closed': {
    value: 'closed',
    label: 'Closed',
    citizenLabel: 'Formally Closed ✅',
    badgeClass: 'bg-gray-100 text-gray-700 border-gray-300',
    iconName: 'CheckCheck',
    description: 'Grievance lifecycle concluded with accepted citizen feedback.'
  },
  'escalated': {
    value: 'escalated',
    label: 'Escalated',
    citizenLabel: 'Escalated to Higher Authority ⚠️',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    iconName: 'AlertTriangle',
    description: 'SLA breached or urgency escalated to municipal leadership.'
  }
};

export const ALL_STATUSES = Object.keys(STATUS_CONFIG) as StatusKind[];
