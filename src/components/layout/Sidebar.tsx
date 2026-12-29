import { useEffect } from 'react';
import {
  Building2,
  CalendarClock,
  CheckSquare,
  FileCheck2,
  FolderOpen,
  LayoutDashboard,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type { FirmProfile, NavItem, NavSectionId } from '../../types/firmos';
import { FirmLogo } from './FirmLogo';

interface SidebarProps {
  items: NavItem[];
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  firmProfile: FirmProfile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ICONS: Record<NavSectionId, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  clients: Building2,
  documents: FolderOpen,
  requirements: CheckSquare,
  verification: FileCheck2,
  deadlines: CalendarClock,
  'ai-assistant': Sparkles,
  settings: Settings,
};

export function Sidebar({
  items,
  activeSection,
  onSelectSection,
  firmProfile,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const primaryItems = items.filter((item) => item.id !== 'settings');
  const settingsItem = items.find((item) => item.id === 'settings');

  const handleNavClick = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const renderSidebarContent = (showCloseButton: boolean) => (
    <div className="flex h-full flex-col bg-[#0B1F3A] text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="flex items-center rounded-md py-1 text-left focus-visible:outline-white"
          aria-label="Go to FirmOS Overview"
        >
          <FirmLogo variant="light" />
        </button>
        {showCloseButton && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#C2D1E3] transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
        <ul className="space-y-1">
          {primaryItems.map((item) => {
            const Icon = NAV_ICONS[item.id];
            const isActive = activeSection === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[14px] font-medium transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#17335A] text-white'
                      : 'text-[#C2D1E3] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-[#8FA8C7] group-hover:text-white'
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.75}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-white/10 px-3 py-4">
        {settingsItem && (() => {
          const SettingsIcon = NAV_ICONS[settingsItem.id];
          const isSettingsActive = activeSection === settingsItem.id;
          return (
            <button
              type="button"
              onClick={() => handleNavClick(settingsItem.id)}
              aria-current={isSettingsActive ? 'page' : undefined}
              className={`group mb-4 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[14px] font-medium transition-colors duration-150 whitespace-nowrap ${
                isSettingsActive
                  ? 'bg-[#17335A] text-white'
                  : 'text-[#C2D1E3] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <SettingsIcon
                className={`h-[17px] w-[17px] shrink-0 ${
                  isSettingsActive ? 'text-white' : 'text-[#8FA8C7] group-hover:text-white'
                }`}
                strokeWidth={isSettingsActive ? 2.1 : 1.75}
              />
              <span>{settingsItem.label}</span>
            </button>
          );
        })()}

        <div className="px-3">
          <p className="truncate text-[12px] font-medium text-white/90">
            {firmProfile.firmName}
          </p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-[#94ADC9]">
            {firmProfile.registrationNo}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-[248px] shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 z-30 w-[248px]">
          {renderSidebarContent(false)}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            className="fixed inset-0 bg-[#071527]/50 transition-opacity"
            onClick={onCloseMobile}
            aria-label="Close navigation overlay"
          />
          <div className="relative z-10 h-full w-[264px] max-w-[82vw] shadow-xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
