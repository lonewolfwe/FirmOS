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

export const SERVER_ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  partner: [
    'dashboard:view',
    'clients:view',
    'clients:manage',
    'documents:view',
    'documents:upload',
    'requirements:view',
    'requirements:manage',
    'verification:view',
    'verification:approve',
    'deadlines:view',
    'deadlines:manage',
    'assistant:use',
    'settings:view',
    'settings:manage',
  ],
  manager: [
    'dashboard:view',
    'clients:view',
    'clients:manage',
    'documents:view',
    'documents:upload',
    'requirements:view',
    'requirements:manage',
    'verification:view',
    'verification:approve',
    'deadlines:view',
    'deadlines:manage',
    'assistant:use',
    'settings:view',
  ],
  staff: [
    'dashboard:view',
    'clients:view',
    'documents:view',
    'documents:upload',
    'requirements:view',
    'verification:view',
    'deadlines:view',
    'assistant:use',
  ],
  client: [
    'workspace:client',
    'documents:upload',
  ],
};

export function isValidUserRole(value: unknown): value is UserRole {
  return value === 'partner' || value === 'manager' || value === 'staff' || value === 'client';
}

export function getServerPermissionsForRole(role: UserRole | null): Permission[] {
  if (!role) return [];
  return [...SERVER_ROLE_PERMISSIONS[role]];
}

export function serverRoleHasPermission(role: UserRole | null, permission: Permission): boolean {
  if (!role) return false;
  return SERVER_ROLE_PERMISSIONS[role].includes(permission);
}
