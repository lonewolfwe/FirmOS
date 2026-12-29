import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { ClientDetailDrawer } from './components/dashboard/ClientDetailDrawer';
import { NewRequestModal } from './components/dashboard/NewRequestModal';
import { ModulePlaceholder } from './components/common/ModulePlaceholder';
import { Toast } from './components/common/Toast';
import {
  CLIENTS_REQUIRING_ATTENTION,
  FIRM_PROFILE,
  INITIAL_NOTIFICATIONS,
  INITIAL_REQUIREMENTS,
  METRICS_BY_PERIOD,
  NAV_ITEMS,
  RECENT_ACTIVITY,
  UPCOMING_DEADLINES,
} from './data/mockData';
import { exportRequirementsCsv } from './lib/formatters';
import type {
  ActivityEvent,
  ClientAttentionItem,
  NavSectionId,
  NotificationItem,
  OverviewMetric,
  ReportingPeriod,
  RequirementItem,
} from './types/firmos';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [period, setPeriod] = useState<ReportingPeriod>('month');

  const [requirements, setRequirements] = useState<RequirementItem[]>(INITIAL_REQUIREMENTS);
  const [activityEvents, setActivityEvents] = useState<ActivityEvent[]>(RECENT_ACTIVITY);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  const [selectedClient, setSelectedClient] = useState<ClientAttentionItem | null>(null);
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleSendReminder = useCallback(
    (requirementId: string) => {
      const target = requirements.find((item) => item.id === requirementId);
      if (!target) return;

      setRequirements((prev) =>
        prev.map((item) =>
          item.id === requirementId ? { ...item, reminderSentAt: 'Just now' } : item
        )
      );

      setActivityEvents((prev) => [
        {
          id: `act-${Date.now()}`,
          actor: FIRM_PROFILE.user.name,
          actorType: 'Staff',
          action: 'sent reminder for',
          subject: target.requirementTitle,
          clientName: target.clientName,
          timestamp: 'Just now',
          category: target.category,
        },
        ...prev,
      ]);

      showToast(`Reminder sent to ${target.clientName}.`);
    },
    [requirements, showToast]
  );

  const handleCreateRequest = useCallback(
    (newItem: RequirementItem) => {
      setRequirements((prev) => [newItem, ...prev]);
      setActivityEvents((prev) => [
        {
          id: `act-${Date.now()}`,
          actor: FIRM_PROFILE.user.name,
          actorType: 'Staff',
          action: 'requested document',
          subject: newItem.requirementTitle,
          clientName: newItem.clientName,
          timestamp: 'Just now',
          category: newItem.category,
        },
        ...prev,
      ]);
      showToast(`Added requirement for ${newItem.clientName}.`);
    },
    [showToast]
  );

  const handleLogClientReminder = useCallback(
    (clientName: string) => {
      setActivityEvents((prev) => [
        {
          id: `act-${Date.now()}`,
          actor: FIRM_PROFILE.user.name,
          actorType: 'Staff',
          action: 'logged follow-up for',
          subject: 'Open compliance flags',
          clientName,
          timestamp: 'Just now',
          category: 'Account',
        },
        ...prev,
      ]);
      showToast(`Follow-up logged for ${clientName}.`);
    },
    [showToast]
  );

  const handleSelectMetric = useCallback((metric: OverviewMetric) => {
    setActiveSection(metric.targetSection);
  }, []);

  const handleMarkAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const handleSelectNotification = useCallback((notification: NotificationItem) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === notification.id ? { ...item, read: true } : item))
    );
    setActiveSection(notification.targetSection);
  }, []);

  const handleExportCsv = useCallback(() => {
    exportRequirementsCsv(requirements);
    showToast('Exported pending requirements CSV.');
  }, [requirements, showToast]);

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const baseMetrics = METRICS_BY_PERIOD[period];
  const addedCount = requirements.length - INITIAL_REQUIREMENTS.length;
  const computedMetrics =
    addedCount > 0
      ? baseMetrics.map((metric) =>
          metric.id === 'pending'
            ? { ...metric, value: metric.value + addedCount }
            : metric
        )
      : baseMetrics;

  return (
    <>
      <AppShell
        navItems={NAV_ITEMS}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        firmProfile={FIRM_PROFILE}
        mobileMenuOpen={mobileMenuOpen}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        notifications={notifications}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        requirements={requirements}
        clients={CLIENTS_REQUIRING_ATTENTION}
        deadlines={UPCOMING_DEADLINES}
        onSelectClient={setSelectedClient}
      >
        {activeSection === 'overview' ? (
          <DashboardOverview
            firmProfile={FIRM_PROFILE}
            period={period}
            onPeriodChange={setPeriod}
            metrics={computedMetrics}
            requirements={requirements}
            clients={CLIENTS_REQUIRING_ATTENTION}
            deadlines={UPCOMING_DEADLINES}
            activityEvents={activityEvents}
            searchQuery={searchQuery}
            onSelectMetric={handleSelectMetric}
            onSendReminder={handleSendReminder}
            onSelectClient={setSelectedClient}
            onNavigate={setActiveSection}
            onOpenNewRequest={() => setNewRequestOpen(true)}
            onExportCsv={handleExportCsv}
          />
        ) : (
          <ModulePlaceholder
            item={activeNavItem}
            onBackToOverview={() => setActiveSection('overview')}
          />
        )}
      </AppShell>

      <ClientDetailDrawer
        client={selectedClient}
        onClose={() => setSelectedClient(null)}
        onNavigateModule={setActiveSection}
        onLogReminder={handleLogClientReminder}
      />

      <NewRequestModal
        open={newRequestOpen}
        onClose={() => setNewRequestOpen(false)}
        onCreate={handleCreateRequest}
      />

      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </>
  );
}
