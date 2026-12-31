import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, ChevronDown, LogOut, Menu, Search, Users, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type {
  ClientAttentionItem,
  DeadlineItem,
  FirmProfile,
  NavSectionId,
  NotificationItem,
  RequirementItem,
} from '../../types/firmos';
import { useAuth } from '../../hooks/useAuth';
import { getInitials } from '../../lib/formatters';
import { canAccessSection, ROLE_LABELS } from '../../lib/permissions';

interface TopNavProps {
  firmProfile: FirmProfile;
  activeLabel: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSelectNotification: (notification: NotificationItem) => void;
  onNavigate: (section: NavSectionId) => void;
  onOpenMobileMenu: () => void;
  requirements: RequirementItem[];
  clients: ClientAttentionItem[];
  deadlines: DeadlineItem[];
  onSelectClient: (client: ClientAttentionItem) => void;
}

export function TopNav({
  firmProfile,
  activeLabel,
  searchQuery,
  onSearchChange,
  notifications,
  onMarkAllRead,
  onSelectNotification,
  onNavigate,
  onOpenMobileMenu,
  requirements,
  clients,
  deadlines,
  onSelectClient,
}: TopNavProps) {
  const {
    displayName,
    email,
    role,
    firmId,
    firmName,
    availableFirms,
    switchFirm,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const [searchFocused, setSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [switchingFirmId, setSwitchingFirmId] = useState<string | null>(null);

  const displayedFirmName = firmName ?? firmProfile.firmName;
  const accountName = displayName || firmProfile.user.name;
  const accountEmail = email ?? '';
  const accountRoleLabel = role ? ROLE_LABELS[role] : 'Firm Member';
  const canOpenSettings = canAccessSection(role, 'settings');
  const canOpenTeam = canAccessSection(role, 'team');

  const handleSwitchFirm = async (targetFirmId: string) => {
    if (!targetFirmId || targetFirmId === firmId) return;
    setSwitchingFirmId(targetFirmId);
    try {
      const updated = await switchFirm(targetFirmId);
      setProfileOpen(false);
      if (updated?.role === 'client') {
        navigate('/workspace', { replace: true });
      } else {
        navigate('/overview', { replace: true });
      }
    } finally {
      setSwitchingFirmId(null);
    }
  };

  const handleSignOut = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);
  const profileContainerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((item) => !item.read).length;

  // Cmd/Ctrl+K keyboard shortcut for global search
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setSearchFocused(false);
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileContainerRef.current && !profileContainerRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return null;

    const matchedClients = clients
      .filter(
        (c) =>
          c.clientName.toLowerCase().includes(normalized) ||
          c.taxId.toLowerCase().includes(normalized) ||
          c.issueSummary.toLowerCase().includes(normalized)
      )
      .slice(0, 3);

    const matchedRequirements = requirements
      .filter(
        (r) =>
          r.clientName.toLowerCase().includes(normalized) ||
          r.requirementTitle.toLowerCase().includes(normalized) ||
          r.assignedTo.toLowerCase().includes(normalized) ||
          r.clientCode.toLowerCase().includes(normalized)
      )
      .slice(0, 3);

    const matchedDeadlines = deadlines
      .filter(
        (d) =>
          d.title.toLowerCase().includes(normalized) ||
          d.category.toLowerCase().includes(normalized) ||
          d.owner.toLowerCase().includes(normalized)
      )
      .slice(0, 2);

    const total = matchedClients.length + matchedRequirements.length + matchedDeadlines.length;

    return { matchedClients, matchedRequirements, matchedDeadlines, total };
  }, [searchQuery, clients, requirements, deadlines]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E4E9F0] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      {/* Left: Mobile toggle + Firm Name & Current Route Context */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E4E9F0] text-[#334155] transition-colors hover:bg-[#F6F8FB] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 items-center gap-2.5 text-[14px]">
          <span className="hidden truncate font-semibold text-[#0B1F3A] sm:inline">
            {displayedFirmName}
          </span>
          <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
            /
          </span>
          <span className="truncate font-medium text-[#475569]">{activeLabel}</span>
        </div>
      </div>

      {/* Right: Global Search, Notifications, User Profile */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {/* Global Search */}
        <div ref={searchContainerRef} className="relative hidden md:block">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search clients, filings, documents..."
              aria-label="Global search"
              className="h-9 w-[260px] rounded-md border border-[#E4E9F0] bg-[#F8FAFC] pl-9 pr-14 text-[13px] text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#1C406D] focus:bg-white focus:outline-none lg:w-[320px]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 flex h-5 w-5 items-center justify-center rounded text-[#64748B] hover:text-[#0F172A]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 hidden rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#64748B] lg:inline">
                ⌘K
              </kbd>
            )}
          </div>

          {searchFocused && searchResults && (
            <div className="absolute right-0 mt-2 w-[380px] overflow-hidden rounded-lg border border-[#E4E9F0] bg-white shadow-lg">
              {searchResults.total === 0 ? (
                <div className="px-4 py-6 text-center text-[13px] text-[#64748B]">
                  No records match <span className="font-medium text-[#0F172A]">“{searchQuery}”</span>.
                </div>
              ) : (
                <div className="max-h-[380px] divide-y divide-[#F1F5F9] overflow-y-auto">
                  {searchResults.matchedClients.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 pb-1 pt-0.5 text-[11px] font-semibold text-[#64748B]">
                        Clients
                      </p>
                      {searchResults.matchedClients.map((client) => (
                        <button
                          key={client.id}
                          type="button"
                          onClick={() => {
                            onNavigate('clients');
                            onSelectClient(client);
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-start justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-[#F6F8FB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[#0F172A]">
                              {client.clientName}
                            </p>
                            <p className="truncate font-mono text-[11px] text-[#64748B]">
                              {client.taxId}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] text-[#64748B]">
                            {client.filingType}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedRequirements.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 pb-1 pt-0.5 text-[11px] font-semibold text-[#64748B]">
                        Requirements
                      </p>
                      {searchResults.matchedRequirements.map((req) => (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => {
                            onNavigate('requirements');
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-start justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-[#F6F8FB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[#0F172A]">
                              {req.requirementTitle}
                            </p>
                            <p className="truncate text-[12px] text-[#64748B]">
                              {req.clientName}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                            {req.dueDate.replace(' 2026', '').replace(' 2027', '')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedDeadlines.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 pb-1 pt-0.5 text-[11px] font-semibold text-[#64748B]">
                        Deadlines
                      </p>
                      {searchResults.matchedDeadlines.map((dl) => (
                        <button
                          key={dl.id}
                          type="button"
                          onClick={() => {
                            onNavigate('deadlines');
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-[#F6F8FB]"
                        >
                          <p className="truncate text-[13px] font-medium text-[#0F172A]">
                            {dl.title}
                          </p>
                          <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                            {dl.day} {dl.month}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-[#475569] transition-colors hover:border-[#E4E9F0] hover:bg-[#F6F8FB] hover:text-[#0B1F3A]"
            aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            aria-expanded={notificationsOpen}
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={1.8} />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded bg-[#0B1F3A] px-1 font-mono text-[10px] font-medium leading-none text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-[330px] overflow-hidden rounded-lg border border-[#E4E9F0] bg-white shadow-lg sm:w-[360px]">
              <div className="flex items-center justify-between border-b border-[#E4E9F0] px-4 py-3">
                <h2 className="text-[13px] font-semibold text-[#0F172A]">Notifications</h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[12px] font-medium text-[#1C406D] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <ul className="max-h-[340px] divide-y divide-[#F1F5F9] overflow-y-auto">
                {notifications.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNotification(item);
                        setNotificationsOpen(false);
                      }}
                      className={`w-full px-4 py-3 text-left transition-colors hover:bg-[#F6F8FB] ${
                        item.read ? 'bg-white' : 'bg-[#F2F6FA]/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className={`text-[13px] ${item.read ? 'font-medium text-[#334155]' : 'font-semibold text-[#0B1F3A]'}`}>
                          {item.title}
                        </p>
                        <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-[#475569]">
                        {item.detail}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="h-6 w-px bg-[#E4E9F0]" aria-hidden="true" />

        {/* User Profile */}
        <div ref={profileContainerRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotificationsOpen(false);
            }}
            className="flex items-center gap-2.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[#F6F8FB]"
            aria-expanded={profileOpen}
            aria-label="Account menu"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#CBD5E1] bg-[#0B1F3A] text-[11px] font-semibold text-white">
              {getInitials(accountName)}
            </div>
            <div className="hidden min-w-0 leading-tight sm:block">
              <p className="truncate text-[13px] font-semibold text-[#0F172A]">
                {accountName}
              </p>
              <p className="truncate text-[11px] text-[#64748B]">
                {accountRoleLabel}
              </p>
            </div>
            <ChevronDown className="hidden h-4 w-4 text-[#64748B] sm:block" aria-hidden="true" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-[250px] overflow-hidden rounded-lg border border-[#E4E9F0] bg-white shadow-lg">
              <div className="border-b border-[#E4E9F0] px-4 py-3">
                <p className="truncate text-[13px] font-semibold text-[#0F172A]">
                  {accountName}
                </p>
                <p className="mt-0.5 text-[12px] text-[#64748B]">
                  {accountRoleLabel}
                </p>
                {accountEmail && (
                  <p className="mt-1 truncate font-mono text-[11px] text-[#64748B]">
                    {accountEmail}
                  </p>
                )}
              </div>
              <div className="p-1.5">
                {canOpenTeam && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('team');
                      setProfileOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F6F8FB] hover:text-[#0B1F3A]"
                  >
                    <Users className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>Team &amp; invitations</span>
                  </button>
                )}
                {canOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('settings');
                      setProfileOpen(false);
                    }}
                    className="flex w-full items-center rounded-md px-3 py-2 text-left text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F6F8FB] hover:text-[#0B1F3A]"
                  >
                    Firm settings
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('overview');
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center rounded-md px-3 py-2 text-left text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F6F8FB] hover:text-[#0B1F3A]"
                >
                  Practice overview
                </button>
                {availableFirms.length > 1 && (
                  <>
                    <div className="my-1 border-t border-[#F1F5F9]" />
                    <p className="px-3 pb-1 pt-1 text-[11px] font-semibold text-[#64748B]">
                      Switch firm
                    </p>
                    {availableFirms.map((firm) => {
                      const isActive = firm.firmId === firmId;
                      return (
                        <button
                          key={firm.firmId}
                          type="button"
                          disabled={isActive || switchingFirmId === firm.firmId}
                          onClick={() => void handleSwitchFirm(firm.firmId)}
                          className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-[12px] transition-colors ${
                            isActive
                              ? 'bg-[#F2F6FA] font-semibold text-[#0B1F3A]'
                              : 'font-medium text-[#334155] hover:bg-[#F6F8FB] hover:text-[#0B1F3A]'
                          }`}
                        >
                          <span className="truncate">{firm.firmName}</span>
                          {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-[#0B1F3A]" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </>
                )}
                <div className="my-1 border-t border-[#F1F5F9]" />
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-medium text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
