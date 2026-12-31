import type { NavItem, NavSectionId } from '../types/firmos';

export const SECTION_PATHS: Record<NavSectionId, string> = {
  overview: '/overview',
  clients: '/clients',
  team: '/team',
  documents: '/documents',
  requirements: '/requirements',
  verification: '/verification',
  deadlines: '/deadlines',
  'ai-assistant': '/assistant',
  settings: '/settings',
};

export function getSectionPath(section: NavSectionId): string {
  return SECTION_PATHS[section];
}

export function getSectionFromPathname(pathname: string): NavSectionId | null {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/') {
    return 'overview';
  }

  const entry = (Object.entries(SECTION_PATHS) as [NavSectionId, string][]).find(
    ([, path]) => normalized === path || normalized.startsWith(`${path}/`)
  );

  return entry ? entry[0] : null;
}

export function getNavItemById(navItems: NavItem[], id: NavSectionId): NavItem {
  return navItems.find((item) => item.id === id) ?? navItems[0];
}
