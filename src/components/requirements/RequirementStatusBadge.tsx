import type { RequirementProcessingStatus, RequirementStatus } from '../../types/requirements';

const STATUS_META: Record<RequirementStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]',
  },
  received: {
    label: 'Received',
    className: 'bg-[#DBEAFE] text-[#1E40AF] border border-[#BFDBFE]',
  },
  processing: {
    label: 'Processing',
    className: 'bg-[#E0E7FF] text-[#3730A3] border border-[#C7D2FE]',
  },
  verified: {
    label: 'Verified',
    className: 'bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]',
  },
  flagged: {
    label: 'Flagged',
    className: 'bg-[#FFEDD5] text-[#9A3412] border border-[#FED7AA]',
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]',
  },
};

const PROCESSING_META: Record<RequirementProcessingStatus, { label: string; className: string }> = {
  not_started: {
    label: 'Not Started',
    className: 'bg-[#F1F5F9] text-[#475569]',
  },
  received: {
    label: 'Received',
    className: 'bg-[#EFF6FF] text-[#1D4ED8]',
  },
  processing: {
    label: 'Processing',
    className: 'bg-[#EEF2FF] text-[#4338CA]',
  },
  completed: {
    label: 'Completed',
    className: 'bg-[#F0FDF4] text-[#15803D]',
  },
  failed: {
    label: 'Failed',
    className: 'bg-[#FEF2F2] text-[#B91C1C]',
  },
};

export function getRequirementStatusLabel(status: RequirementStatus): string {
  return STATUS_META[status]?.label ?? status;
}

export function getProcessingStatusLabel(status: RequirementProcessingStatus): string {
  return PROCESSING_META[status]?.label ?? status;
}

export function isRequirementOverdue(
  dueDate: string,
  status: RequirementStatus,
  cancelled = false
): boolean {
  if (cancelled || status === 'verified' || !dueDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

export function formatIsoDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function RequirementStatusBadge({
  status,
  cancelled = false,
}: {
  status: RequirementStatus;
  cancelled?: boolean;
}) {
  if (cancelled) {
    return (
      <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1] line-through">
        Cancelled
      </span>
    );
  }
  const meta = STATUS_META[status] ?? STATUS_META.pending;
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium ${meta.className}`}>
      {meta.label}
    </span>
  );
}

export function ProcessingStatusBadge({
  status,
}: {
  status: RequirementProcessingStatus;
}) {
  const meta = PROCESSING_META[status] ?? PROCESSING_META.not_started;
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium ${meta.className}`}>
      {meta.label}
    </span>
  );
}
