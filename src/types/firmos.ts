export type NavSectionId =
  | 'overview'
  | 'clients'
  | 'team'
  | 'documents'
  | 'requirements'
  | 'verification'
  | 'deadlines'
  | 'ai-assistant'
  | 'settings';

export type ReportingPeriod = 'month' | 'quarter' | 'fy';

export type RequirementStatus = 'Overdue' | 'Awaiting upload' | 'In review';

export type FilingCategory = 'GST' | 'Direct Tax' | 'Audit' | 'ROC';

export type UrgencyLevel = 'Critical' | 'High' | 'Moderate';

export interface NavItem {
  id: NavSectionId;
  label: string;
  description: string;
  plannedFeatures: string[];
  primaryRoute: string;
}

export interface FirmProfile {
  firmName: string;
  registrationNo: string;
  officeSummary: string;
  financialYear: string;
  user: {
    name: string;
    role: string;
    membershipNo: string;
    email: string;
    avatarUrl: string;
  };
}

export interface OverviewMetric {
  id: 'clients' | 'received' | 'pending' | 'flagged';
  label: string;
  value: number;
  subtext: string;
  deltaLabel: string;
  deltaTone: 'positive' | 'neutral' | 'warning' | 'critical';
  targetSection: NavSectionId;
}

export interface RequirementItem {
  id: string;
  clientName: string;
  clientCode: string;
  engagement: string;
  requirementTitle: string;
  category: FilingCategory;
  assignedTo: string;
  dueDate: string; // Display string e.g. "28 Dec 2026"
  dueSortOrder: number;
  status: RequirementStatus;
  reminderSentAt?: string;
}

export interface DeadlineItem {
  id: string;
  month: string;
  day: string;
  title: string;
  category: FilingCategory;
  clientsAffected: number;
  clientsFiled: number;
  urgency: 'Upcoming' | 'Due soon' | 'Urgent';
  owner: string;
}

export interface ClientAttentionItem {
  id: string;
  clientName: string;
  entityType: string;
  taxId: string; // GSTIN / PAN style identifier
  issueSummary: string;
  detailedNote: string;
  manager: string;
  partner: string;
  openFlags: number;
  pendingDocs: number;
  urgency: UrgencyLevel;
  lastContact: string;
  filingType: FilingCategory;
  actionItems: string[];
}

export interface ActivityEvent {
  id: string;
  actor: string;
  actorType: 'Client' | 'Staff' | 'System';
  action: string;
  subject: string;
  clientName: string;
  timestamp: string;
  category: FilingCategory | 'Account';
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  targetSection: NavSectionId;
}
