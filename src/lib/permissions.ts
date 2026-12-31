import type { Permission, UserRole } from '../types/auth';
import type { NavSectionId } from '../types/firmos';

export const ROLE_LABELS: Record<UserRole, string> = {
  partner: 'Partner',
  manager: 'Manager',
  staff: 'Staff',
  client: 'Client',
};

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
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

export const SECTION_REQUIRED_PERMISSION: Record<NavSectionId, Permission> = {
  overview: 'dashboard:view',
  clients: 'clients:view',
  team: 'settings:view',
  documents: 'documents:view',
  requirements: 'requirements:view',
  verification: 'verification:view',
  deadlines: 'deadlines:view',
  'ai-assistant': 'assistant:use',
  settings: 'settings:view',
};

export const SECTION_ALLOWED_ROLES: Record<NavSectionId, readonly UserRole[]> = {
  overview: ['partner', 'manager', 'staff'],
  clients: ['partner', 'manager', 'staff'],
  team: ['partner', 'manager'],
  documents: ['partner', 'manager', 'staff'],
  requirements: ['partner', 'manager', 'staff'],
  verification: ['partner', 'manager', 'staff'],
  deadlines: ['partner', 'manager', 'staff'],
  'ai-assistant': ['partner', 'manager', 'staff'],
  settings: ['partner', 'manager'],
};

export function isFirmStaffRole(role: UserRole | null | undefined): boolean {
  return role === 'partner' || role === 'manager' || role === 'staff';
}

export function getPermissionsForRole(role: UserRole | null | undefined): Permission[] {
  if (!role) return [];
  return [...ROLE_PERMISSIONS[role]];
}

export function roleHasPermission(
  role: UserRole | null | undefined,
  permission: Permission
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAccessSection(
  role: UserRole | null | undefined,
  section: NavSectionId
): boolean {
  if (!role) return false;
  return (
    SECTION_ALLOWED_ROLES[section].includes(role) &&
    roleHasPermission(role, SECTION_REQUIRED_PERMISSION[section])
  );
}

export function getDefaultHomeRoute(role: UserRole | null | undefined): string {
  if (role === 'client') return '/workspace';
  if (isFirmStaffRole(role)) return '/overview';
  return '/unauthorized';
}
