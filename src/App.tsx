import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AuthLoadingScreen } from './components/auth/AuthLoadingScreen';
import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { ClientDetailDrawer } from './components/dashboard/ClientDetailDrawer';
import { NewRequestModal } from './components/dashboard/NewRequestModal';
import { Toast } from './components/common/Toast';
import {
  AcceptInvitationPage,
  AssistantPage,
  AuthActionPage,
  ClientsPage,
  ClientWorkspacePage,
  DeadlinesPage,
  DocumentsPage,
  FirmRegistrationPage,
  ForgotPasswordPage,
  LandingPage,
  LoginPage,
  NotFoundPage,
  RequirementsPage,
  SettingsPage,
  TeamManagementPage,
  UnauthorizedPage,
  VerificationPage,
} from './pages';
import { useAuth } from './hooks/useAuth';
import { getDefaultHomeRoute, ROLE_LABELS, SECTION_ALLOWED_ROLES } from './lib/permissions';
import { getSectionFromPathname, getSectionPath } from './routes/routeConfig';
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
  FirmProfile,
  NavSectionId,
  NotificationItem,
  OverviewMetric,
  ReportingPeriod,
  RequirementItem,
} from './types/firmos';

function RootEntry() {
  const { authReady, isAuthenticated, emailVerified, active, role } = useAuth();
  if (!authReady) return <AuthLoadingScreen />;
  if (!isAuthenticated) return <LandingPage />;
  if (!emailVerified || !active || !role) return <Navigate to="/unauthorized" replace />;
  return <Navigate to={getDefaultHomeRoute(role)} replace />;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const activeSection = getSectionFromPathname(location.pathname);
  const {
    displayName,
    email,
    role,
    firmName,
    firmRegistrationNo,
    firmOfficeSummary,
    firmFinancialYear,
  } = useAuth();

  const effectiveFirmProfile = useMemo<FirmProfile>(
    () => ({
      firmName: firmName ?? 'FirmOS Workspace',
      registrationNo: firmRegistrationNo ?? '',
      officeSummary: firmOfficeSummary ?? '',
      financialYear: firmFinancialYear ?? FIRM_PROFILE.financialYear,
      user: {
        name: displayName || email || 'FirmOS User',
        role: role ? ROLE_LABELS[role] : 'Firm Member',
        membershipNo: '',
        email: email ?? '',
        avatarUrl: '',
      },
    }),
    [displayName, email, role, firmName, firmRegistrationNo, firmOfficeSummary, firmFinancialYear]
  );

  const actorName = effectiveFirmProfile.user.name;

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

  const handleNavigateSection = useCallback(
    (section: NavSectionId) => {
      navigate(getSectionPath(section));
    },
    [navigate]
  );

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
          actor: actorName,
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
    [requirements, actorName, showToast]
  );

  const handleCreateRequest = useCallback(
    (newItem: RequirementItem) => {
      setRequirements((prev) => [newItem, ...prev]);
      setActivityEvents((prev) => [
        {
          id: `act-${Date.now()}`,
          actor: actorName,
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
    [actorName, showToast]
  );

  const handleLogClientReminder = useCallback(
    (clientName: string) => {
      setActivityEvents((prev) => [
        {
          id: `act-${Date.now()}`,
          actor: actorName,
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
    [actorName, showToast]
  );

  const handleSelectMetric = useCallback(
    (metric: OverviewMetric) => {
      handleNavigateSection(metric.targetSection);
    },
    [handleNavigateSection]
  );

  const handleMarkAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const handleSelectNotification = useCallback(
    (notification: NotificationItem) => {
      setNotifications((prev) =>
        prev.map((item) => (item.id === notification.id ? { ...item, read: true } : item))
      );
      handleNavigateSection(notification.targetSection);
    },
    [handleNavigateSection]
  );

  const handleExportCsv = useCallback(() => {
    exportRequirementsCsv(requirements);
    showToast('Exported pending requirements CSV.');
  }, [requirements, showToast]);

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

  const firmShell = (
    <ProtectedRoute allowedRoles={['partner', 'manager', 'staff']}>
      <MainLayout
        navItems={NAV_ITEMS}
        activeSection={activeSection}
        onSelectSection={handleNavigateSection}
        firmProfile={effectiveFirmProfile}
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
        <Outlet />
      </MainLayout>

      <ClientDetailDrawer
        client={selectedClient}
        onClose={() => setSelectedClient(null)}
        onNavigateModule={handleNavigateSection}
        onLogReminder={handleLogClientReminder}
      />

      <NewRequestModal
        open={newRequestOpen}
        onClose={() => setNewRequestOpen(false)}
        onCreate={handleCreateRequest}
      />
    </ProtectedRoute>
  );

  return (
    <>
      <Routes>
        {/* Public landing, registration, invitation, and authentication routes */}
        <Route path="/" element={<RootEntry />} />
        <Route path="/register" element={<FirmRegistrationPage />} />
        <Route path="/invite/:token" element={<AcceptInvitationPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/action" element={<AuthActionPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Isolated client workspace route */}
        <Route
          path="/workspace"
          element={
            <ProtectedRoute allowedRoles={['client']}>
              <ClientWorkspacePage />
            </ProtectedRoute>
          }
        />

        {/* Protected firm staff routes */}
        <Route element={firmShell}>
          <Route
            path="/overview"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.overview}>
                <DashboardOverview
                  firmProfile={effectiveFirmProfile}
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
                  onNavigate={handleNavigateSection}
                  onOpenNewRequest={() => setNewRequestOpen(true)}
                  onExportCsv={handleExportCsv}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clients"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.clients}>
                <ClientsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/team"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.team}>
                <TeamManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/documents"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.documents}>
                <DocumentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requirements"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.requirements}>
                <RequirementsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/verification"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.verification}>
                <VerificationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/deadlines"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.deadlines}>
                <DeadlinesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assistant"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES['ai-assistant']}>
                <AssistantPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute allowedRoles={SECTION_ALLOWED_ROLES.settings}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>

      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </>
  );
}
