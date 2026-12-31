export type RequirementCategory = 'GST' | 'Direct Tax' | 'Audit' | 'ROC';

export type RequirementStatus =
  | 'pending'
  | 'received'
  | 'processing'
  | 'verified'
  | 'flagged'
  | 'rejected';

export type RequirementProcessingStatus =
  | 'not_started'
  | 'received'
  | 'processing'
  | 'completed'
  | 'failed';

export type RequirementHistoryAction =
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'assigned'
  | 'cancelled';

export interface RequirementRecord {
  requirementId: string;
  firmId: string;
  clientId: string;
  clientName: string;
  title: string;
  category: RequirementCategory;
  documentType: string;
  description: string;
  instructions: string;
  financialPeriod: string;
  engagement: string;
  templateId: string | null;
  assignedTo: string | null;
  assignedToName: string;
  dueDate: string;
  status: RequirementStatus;
  processingStatus: RequirementProcessingStatus;
  statusNote: string;
  cancelled: boolean;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelledReason: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RequirementHistoryRecord {
  historyId: string;
  firmId: string;
  clientId: string;
  requirementId: string;
  actorId: string;
  actorName: string;
  action: RequirementHistoryAction;
  summary: string;
  previousStatus: RequirementStatus | null;
  nextStatus: RequirementStatus | null;
  createdAt: string;
}

export interface RequirementTemplateRecord {
  templateId: string;
  firmId: string | null;
  name: string;
  category: RequirementCategory;
  documentType: string;
  description: string;
  instructions: string;
  defaultFinancialPeriod: string;
  active: boolean;
  isSystem: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceRequirementItem {
  requirementId: string;
  title: string;
  category: RequirementCategory;
  documentType: string;
  description: string;
  instructions: string;
  financialPeriod: string;
  dueDate: string;
  status: RequirementStatus;
  processingStatus: RequirementProcessingStatus;
  statusNote: string;
  updatedAt: string;
}

export interface ClientWorkspaceRequirementsResponse {
  firmId: string;
  firmName: string;
  clientId: string;
  summary: {
    total: number;
    pending: number;
    received: number;
    processing: number;
    verified: number;
    flagged: number;
    rejected: number;
  };
  upcomingDue: WorkspaceRequirementItem[];
  requirements: WorkspaceRequirementItem[];
}

export const REQUIREMENT_CATEGORIES: RequirementCategory[] = [
  'GST',
  'Direct Tax',
  'Audit',
  'ROC',
];

export const REQUIREMENT_STATUS_OPTIONS: Array<{ value: RequirementStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'received', label: 'Received' },
  { value: 'processing', label: 'Processing' },
  { value: 'verified', label: 'Verified' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'rejected', label: 'Rejected' },
];

export const PROCESSING_STATUS_OPTIONS: Array<{ value: RequirementProcessingStatus; label: string }> = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'received', label: 'Received' },
  { value: 'processing', label: 'Processing' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
];

export const FINANCIAL_PERIOD_PRESETS: string[] = [
  'FY 2026-27',
  'FY 2025-26',
  'FY 2024-25',
  'AY 2026-27',
  'AY 2025-26',
  'Q1 FY 2026-27',
  'Q2 FY 2026-27',
  'Q3 FY 2026-27',
  'Q4 FY 2026-27',
];
