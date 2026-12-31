import { useEffect, useState } from 'react';
import { Ban, Clock, History, Pencil, X } from 'lucide-react';
import type {
  RequirementHistoryRecord,
  RequirementRecord,
} from '../../types/requirements';
import { apiGetRequirementHistory } from '../../services/requirementsApi';
import {
  ProcessingStatusBadge,
  RequirementStatusBadge,
  formatIsoDate,
  isRequirementOverdue,
} from './RequirementStatusBadge';

interface RequirementDetailDrawerProps {
  requirement: RequirementRecord | null;
  canManage: boolean;
  onClose: () => void;
  onEdit: (requirement: RequirementRecord) => void;
  onCancel: (requirement: RequirementRecord) => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RequirementDetailDrawer({
  requirement,
  canManage,
  onClose,
  onEdit,
  onCancel,
}: RequirementDetailDrawerProps) {
  const [history, setHistory] = useState<RequirementHistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    if (!requirement) return;
    let mounted = true;
    setLoadingHistory(true);
    setHistoryError(null);
    apiGetRequirementHistory(requirement.requirementId)
      .then((records) => {
        if (mounted) setHistory(records);
      })
      .catch((err) => {
        if (mounted) {
          setHistoryError(
            err instanceof Error ? err.message : 'Unable to load requirement history.'
          );
        }
      })
      .finally(() => {
        if (mounted) setLoadingHistory(false);
      });
    return () => {
      mounted = false;
    };
  }, [requirement]);

  if (!requirement) return null;

  const overdue = isRequirementOverdue(
    requirement.dueDate,
    requirement.status,
    requirement.cancelled
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#071527]/40" role="dialog" aria-modal="true">
      <div className="flex h-full w-full max-w-[480px] flex-col border-l border-[#E4E9F0] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E9F0] px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <RequirementStatusBadge
                status={requirement.status}
                cancelled={requirement.cancelled}
              />
              <span className="font-mono text-[11px] text-[#64748B]">
                {requirement.category} · {requirement.financialPeriod}
              </span>
            </div>
            <h2 className="mt-2 text-[18px] font-semibold text-[#0B1F3A]">{requirement.title}</h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              {requirement.clientName || requirement.clientId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {canManage && !requirement.cancelled && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onEdit(requirement)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3.5 text-[13px] font-medium text-white hover:bg-[#122E52]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit / Update Status
              </button>
              <button
                type="button"
                onClick={() => onCancel(requirement)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-[13px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel Requirement
              </button>
            </div>
          )}

          {requirement.cancelled && (
            <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 text-[13px] text-[#475569]">
              <p className="font-semibold text-[#0F172A]">Requirement Cancelled</p>
              <p className="mt-1">{requirement.cancelledReason || 'No reason recorded.'}</p>
              {requirement.cancelledAt && (
                <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                  Cancelled on {formatDateTime(requirement.cancelledAt)}
                </p>
              )}
            </div>
          )}

          <dl className="grid grid-cols-2 gap-4 rounded-lg border border-[#E4E9F0] bg-[#F8FAFC] p-4 text-[13px]">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Document Type
              </dt>
              <dd className="mt-1 font-medium text-[#0F172A]">{requirement.documentType}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Due Date
              </dt>
              <dd className={`mt-1 font-mono font-medium ${overdue ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}>
                {formatIsoDate(requirement.dueDate)}
                {overdue ? ' (Overdue)' : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Assigned Staff
              </dt>
              <dd className="mt-1 text-[#0F172A]">
                {requirement.assignedToName || (requirement.assignedTo ? 'Assigned' : 'Unassigned')}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Processing Status
              </dt>
              <dd className="mt-1">
                <ProcessingStatusBadge status={requirement.processingStatus} />
              </dd>
            </div>
          </dl>

          <div className="space-y-4">
            <div>
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                Description
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#334155]">
                {requirement.description || 'No description provided.'}
              </p>
            </div>

            <div>
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                Client Instructions
              </h3>
              <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
                {requirement.instructions || 'No specific instructions added yet.'}
              </p>
            </div>

            {requirement.statusNote && (
              <div className="rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-3.5">
                <h3 className="text-[12px] font-semibold text-[#0B1F3A]">Status / Review Note</h3>
                <p className="mt-1 text-[13px] text-[#334155]">{requirement.statusNote}</p>
              </div>
            )}
          </div>

          <div className="border-t border-[#E4E9F0] pt-5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#1C406D]" aria-hidden="true" />
              <h3 className="text-[13px] font-semibold text-[#0B1F3A]">Requirement History</h3>
            </div>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Immutable audit trail of creation, edits, assignments, and status changes.
            </p>

            {loadingHistory ? (
              <p className="mt-4 text-[13px] text-[#64748B]">Loading history…</p>
            ) : historyError ? (
              <p className="mt-4 text-[13px] text-[#B91C1C]">{historyError}</p>
            ) : history.length === 0 ? (
              <p className="mt-4 text-[13px] text-[#64748B]">No history entries recorded yet.</p>
            ) : (
              <ol className="mt-4 space-y-3 border-l border-[#CBD5E1] pl-4">
                {history.map((entry) => (
                  <li key={entry.historyId} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#1C406D]"
                      aria-hidden="true"
                    />
                    <p className="text-[13px] font-medium text-[#0F172A]">{entry.summary}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <span>{entry.actorName || 'Firm Member'}</span>
                      <span aria-hidden="true">·</span>
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatDateTime(entry.createdAt)}</span>
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
