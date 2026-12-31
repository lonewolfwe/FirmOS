import { Download, Plus } from 'lucide-react';
import type {
  ActivityEvent,
  ClientAttentionItem,
  DeadlineItem,
  FirmProfile,
  NavSectionId,
  OverviewMetric,
  ReportingPeriod,
  RequirementItem,
} from '../../types/firmos';
import { MetricsGrid } from './MetricsGrid';
import { PendingRequirementsTable } from './PendingRequirementsTable';
import { ClientsAttentionTable } from './ClientsAttentionTable';
import { UpcomingDeadlinesCard } from './UpcomingDeadlinesCard';
import { RecentActivityFeed } from './RecentActivityFeed';

interface DashboardOverviewProps {
  firmProfile: FirmProfile;
  period: ReportingPeriod;
  onPeriodChange: (period: ReportingPeriod) => void;
  metrics: OverviewMetric[];
  requirements: RequirementItem[];
  clients: ClientAttentionItem[];
  deadlines: DeadlineItem[];
  activityEvents: ActivityEvent[];
  searchQuery: string;
  onSelectMetric: (metric: OverviewMetric) => void;
  onSendReminder: (requirementId: string) => void;
  onSelectClient: (client: ClientAttentionItem) => void;
  onNavigate: (section: NavSectionId) => void;
  onOpenNewRequest: () => void;
  onExportCsv: () => void;
}

const PERIOD_OPTIONS: { id: ReportingPeriod; label: string }[] = [
  { id: 'month', label: 'This month' },
  { id: 'quarter', label: 'Q3' },
  { id: 'fy', label: 'FY 2026–27' },
];

export function DashboardOverview({
  firmProfile,
  period,
  onPeriodChange,
  metrics,
  requirements,
  clients,
  deadlines,
  activityEvents,
  searchQuery,
  onSelectMetric,
  onSendReminder,
  onSelectClient,
  onNavigate,
  onOpenNewRequest,
  onExportCsv,
}: DashboardOverviewProps) {
  return (
    <div className="space-y-6">
      {/* Page Title & Controls Band */}
      <div className="flex flex-col gap-4 border-b border-[#E4E9F0] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.025em] text-[#0B1F3A] text-balance">
            Practice overview
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[14px] text-[#475569]">
            <span>{firmProfile.financialYear}</span>
            {firmProfile.officeSummary && (
              <>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span>{firmProfile.officeSummary}</span>
              </>
            )}
            {firmProfile.registrationNo && (
              <>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <span className="font-mono text-[12px] text-[#64748B]">
                  {firmProfile.registrationNo}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Interactive Period Switcher */}
          <div
            className="inline-flex items-center rounded-md border border-[#E4E9F0] bg-white p-0.5"
            role="group"
            aria-label="Reporting period"
          >
            {PERIOD_OPTIONS.map((option) => {
              const isActive = period === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onPeriodChange(option.id)}
                  className={`rounded px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-[#475569] hover:text-[#0B1F3A]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[13px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F6F8FB] whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-[#475569]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewRequest}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New request</span>
          </button>
        </div>
      </div>

      {/* 4 Overview Metric Cards */}
      <MetricsGrid metrics={metrics} onSelectMetric={onSelectMetric} />

      {/* Main 12-Column Responsive Dashboard Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <PendingRequirementsTable
            items={requirements}
            searchQuery={searchQuery}
            onSendReminder={onSendReminder}
            onViewAll={onNavigate}
          />
          <ClientsAttentionTable
            clients={clients}
            searchQuery={searchQuery}
            onSelectClient={onSelectClient}
            onViewAll={onNavigate}
          />
        </div>

        <div className="space-y-6 xl:col-span-4">
          <UpcomingDeadlinesCard
            deadlines={deadlines}
            onViewAll={onNavigate}
          />
          <RecentActivityFeed events={activityEvents} />
        </div>
      </div>
    </div>
  );
}
