import type { ReactNode } from 'react';
import { AppShell } from '../components/layout/AppShell';
import type {
  ClientAttentionItem,
  DeadlineItem,
  FirmProfile,
  NavItem,
  NavSectionId,
  NotificationItem,
  RequirementItem,
} from '../types/firmos';

export interface MainLayoutProps {
  navItems: NavItem[];
  activeSection: NavSectionId | null;
  onSelectSection: (section: NavSectionId) => void;
  firmProfile: FirmProfile;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
  onCloseMobileMenu: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSelectNotification: (notification: NotificationItem) => void;
  requirements: RequirementItem[];
  clients: ClientAttentionItem[];
  deadlines: DeadlineItem[];
  onSelectClient: (client: ClientAttentionItem) => void;
  children: ReactNode;
}

export function MainLayout(props: MainLayoutProps) {
  return <AppShell {...props} />;
}
