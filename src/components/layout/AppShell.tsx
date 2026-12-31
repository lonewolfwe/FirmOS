import type { ReactNode } from 'react';
import type {
  ClientAttentionItem,
  DeadlineItem,
  FirmProfile,
  NavItem,
  NavSectionId,
  NotificationItem,
  RequirementItem,
} from '../../types/firmos';
import { Sidebar } from './Sidebar';
import { TopNav } from './TopNav';

interface AppShellProps {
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

export function AppShell({
  navItems,
  activeSection,
  onSelectSection,
  firmProfile,
  mobileMenuOpen,
  onOpenMobileMenu,
  onCloseMobileMenu,
  searchQuery,
  onSearchChange,
  notifications,
  onMarkAllRead,
  onSelectNotification,
  requirements,
  clients,
  deadlines,
  onSelectClient,
  children,
}: AppShellProps) {
  const activeItem = activeSection
    ? navItems.find((item) => item.id === activeSection) ?? null
    : null;
  const activeLabel = activeItem ? activeItem.label : 'Page not found';

  return (
    <div className="flex min-h-screen bg-[#F6F8FB] text-[#0F172A]">
      <Sidebar
        items={navItems}
        firmProfile={firmProfile}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={onCloseMobileMenu}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          firmProfile={firmProfile}
          activeLabel={activeLabel}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notifications={notifications}
          onMarkAllRead={onMarkAllRead}
          onSelectNotification={onSelectNotification}
          onNavigate={onSelectSection}
          onOpenMobileMenu={onOpenMobileMenu}
          requirements={requirements}
          clients={clients}
          deadlines={deadlines}
          onSelectClient={onSelectClient}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
