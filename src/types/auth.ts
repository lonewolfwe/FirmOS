export type UserRole = 'partner' | 'manager' | 'staff' | 'client';

export type Permission =
  | 'dashboard:view'
  | 'clients:view'
  | 'clients:manage'
  | 'documents:view'
  | 'documents:upload'
  | 'requirements:view'
  | 'requirements:manage'
  | 'verification:view'
  | 'verification:approve'
  | 'deadlines:view'
  | 'deadlines:manage'
  | 'assistant:use'
  | 'settings:view'
  | 'settings:manage'
  | 'workspace:client';

export interface FirmSummary {
  firmId: string;
  firmName: string;
  registrationNo: string;
  financialYear: string;
  officeSummary: string;
  role: UserRole;
  clientId: string | null;
  active: boolean;
}

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  firmId: string | null;
  firmName: string | null;
  firmRegistrationNo: string | null;
  firmFinancialYear: string | null;
  firmOfficeSummary: string | null;
  ownedFirmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
  availableFirms: FirmSummary[];
}

export interface PendingFirmRegistrationDraft {
  firmName: string;
  registrationNo?: string;
  firmEmail: string;
  contactPhone: string;
  officeAddress: string;
  partnerName: string;
  partnerPhone?: string;
  termsAccepted: boolean;
  savedAt: string;
}
