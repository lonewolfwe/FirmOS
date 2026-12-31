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

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  firmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
}
