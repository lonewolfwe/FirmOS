import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileStack,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  apiListClients,
  apiListMembers,
  type FirmClientRecord,
  type FirmMemberRecord,
} from '../services/onboardingApi';
import {
  apiCancelRequirement,
  apiListRequirementTemplates,
  apiListRequirements,
} from '../services/requirementsApi';
import type {
  RequirementRecord,
  RequirementTemplateRecord,
} from '../types/requirements';
import {
  RequirementFilters,
  type RequirementFilterValues,
} from '../components/requirements/RequirementFilters';
import { RequirementTable } from '../components/requirements/RequirementTable';
import { RequirementFormModal } from '../components/requirements/RequirementFormModal';
import { RequirementDetailDrawer } from '../components/requirements/RequirementDetailDrawer';
import { TemplateManagerModal } from '../components/requirements/TemplateManagerModal';
import { isRequirementOverdue } from '../components/requirements/RequirementStatusBadge';

export function RequirementsPage() {
  const { role, firmName } = useAuth();
  const canManage = role === 'partner' || role === 'manager';
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClientParam = searchParams.get('clientId') || 'all';

  const [requirements, setRequirements] = useState<RequirementRecord[]>([]);
  const [clients, setClients] = useState<FirmClientRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<FirmMemberRecord[]>([]);
  const [templates, setTemplates] = useState<RequirementTemplateRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filters, setFilters] = useState<RequirementFilterValues>({
    search: '',
    clientId: initialClientParam,
    status: 'all',
    category: 'all',
    financialPeriod: 'all',
    includeCancelled: false,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingRequirement, setEditingRequirement] = useState<RequirementRecord | null>(null);
  const [selectedRequirement, setSelectedRequirement] = useState<RequirementRecord | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<RequirementRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Keep client filter synced if URL query changes externally
  useEffect(() => {
    const paramClient = searchParams.get('clientId') || 'all';
    setFilters((prev) => (prev.clientId === paramClient ? prev : { ...prev, clientId: paramClient }));
  }, [searchParams]);

  const loadRequirements = useCallback(async (includeCancelled: boolean, clientId: string) => {
    const reqList = await apiListRequirements({
      clientId: clientId !== 'all' ? clientId : undefined,
      includeCancelled,
    });
    setRequirements(reqList);
  }, []);

  const loadTemplates = useCallback(async () => {
    const tplList = await apiListRequirementTemplates();
    setTemplates(tplList);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqList, clientList, tplList] = await Promise.all([
        apiListRequirements({
          clientId: filters.clientId !== 'all' ? filters.clientId : undefined,
          includeCancelled: filters.includeCancelled,
        }),
        apiListClients().catch(() => [] as FirmClientRecord[]),
        apiListRequirementTemplates().catch(() => [] as RequirementTemplateRecord[]),
      ]);
      setRequirements(reqList);
      setClients(clientList);
      setTemplates(tplList);

      if (canManage) {
        const members = await apiListMembers().catch(() => [] as FirmMemberRecord[]);
        setTeamMembers(
          members.filter((m) => m.active && (m.role === 'partner' || m.role === 'manager' || m.role === 'staff'))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load requirements.');
    } finally {
      setLoading(false);
    }
  }, [canManage, filters.clientId, filters.includeCancelled]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleFilterChange = (next: RequirementFilterValues) => {
    setFilters(next);
    if (next.clientId !== filters.clientId) {
      const updated = new URLSearchParams(searchParams);
      if (next.clientId === 'all') {
        updated.delete('clientId');
      } else {
        updated.set('clientId', next.clientId);
      }
      setSearchParams(updated, { replace: true });
    }
  };

  const handleFilterReset = () => {
    setFilters({
      search: '',
      clientId: 'all',
      status: 'all',
      category: 'all',
      financialPeriod: 'all',
      includeCancelled: false,
    });
    if (searchParams.has('clientId')) {
      const updated = new URLSearchParams(searchParams);
      updated.delete('clientId');
      setSearchParams(updated, { replace: true });
    }
  };

  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    for (const r of requirements) {
      if (r.financialPeriod) set.add(r.financialPeriod);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [requirements]);

  const filteredRequirements = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return requirements.filter((item) => {
      if (!filters.includeCancelled && item.cancelled) return false;
      if (filters.status !== 'all' && item.status !== filters.status) return false;
      if (filters.category !== 'all' && item.category !== filters.category) return false;
      if (filters.financialPeriod !== 'all' && item.financialPeriod !== filters.financialPeriod) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.documentType.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q) ||
        item.assignedToName.toLowerCase().includes(q) ||
        item.financialPeriod.toLowerCase().includes(q)
      );
    });
  }, [requirements, filters]);

  const summary = useMemo(() => {
    const active = requirements.filter((r) => !r.cancelled);
    return {
      total: active.length,
      pending: active.filter((r) => r.status === 'pending').length,
      verified: active.filter((r) => r.status === 'verified').length,
      attention: active.filter(
        (r) =>
          r.status === 'flagged' ||
          r.status === 'rejected' ||
          isRequirementOverdue(r.dueDate, r.status, r.cancelled)
      ).length,
    };
  }, [requirements]);

  const activeClientName = useMemo(() => {
    if (filters.clientId === 'all') return null;
    return clients.find((c) => c.clientId === filters.clientId)?.name ?? null;
  }, [clients, filters.clientId]);

  const handleOpenCreate = () => {
    setFormMode('create');
    setEditingRequirement(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (record: RequirementRecord) => {
    setSelectedRequirement(null);
    setFormMode('edit');
    setEditingRequirement(record);
    setFormOpen(true);
  };

  const handleSaved = (record: RequirementRecord) => {
    setNotice(
      formMode === 'create'
        ? `Created requirement "${record.title}" for ${record.clientName || 'client'}.`
        : `Updated requirement "${record.title}".`
    );
    void loadRequirements(filters.includeCancelled, filters.clientId);
  };

  const handleConfirmCancel = async (event: FormEvent) => {
    event.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    setError(null);
    try {
      await apiCancelRequirement(cancelTarget.requirementId, cancelReason.trim() || undefined);
      setNotice(`Cancelled requirement "${cancelTarget.title}".`);
      setCancelTarget(null);
      setCancelReason('');
      setSelectedRequirement(null);
      await loadRequirements(filters.includeCancelled, filters.clientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel requirement.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
            Requirements
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            {activeClientName
              ? `Document requirement checklist for ${activeClientName}.`
              : `Manage client document checklists and staff assignments for ${firmName || 'your firm'}.`}
            {!canManage && ' Showing requirements assigned to you.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setTemplatesOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
              >
                <FileStack className="h-3.5 w-3.5" aria-hidden="true" />
                Templates
              </button>
              <button
                type="button"
                onClick={handleOpenCreate}
                disabled={clients.length === 0}
                title={clients.length === 0 ? 'Add a client first to create requirements.' : undefined}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Requirement
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Active Requirements</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#0B1F3A]">{summary.total}</p>
        </div>
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Pending Submission</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#92400E]">{summary.pending}</p>
        </div>
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Manually Verified</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#166534]">{summary.verified}</p>
        </div>
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Flagged / Overdue</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#B91C1C]">
            {summary.attention}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[13px] text-[#166534]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-0.5 hover:bg-[#DCFCE7]"
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <RequirementFilters
        values={filters}
        clients={clients}
        availablePeriods={availablePeriods}
        onChange={handleFilterChange}
        onReset={handleFilterReset}
      />

      <RequirementTable
        requirements={filteredRequirements}
        loading={loading}
        canManage={canManage}
        onView={(record) => setSelectedRequirement(record)}
        onEdit={handleOpenEdit}
        onCancel={(record) => {
          setCancelTarget(record);
          setCancelReason('');
        }}
      />

      <RequirementFormModal
        open={formOpen}
        mode={formMode}
        initialRequirement={editingRequirement}
        defaultClientId={filters.clientId}
        clients={clients}
        teamMembers={teamMembers}
        templates={templates}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <RequirementDetailDrawer
        requirement={selectedRequirement}
        canManage={canManage}
        onClose={() => setSelectedRequirement(null)}
        onEdit={handleOpenEdit}
        onCancel={(record) => {
          setCancelTarget(record);
          setCancelReason('');
        }}
      />

      <TemplateManagerModal
        open={templatesOpen}
        templates={templates}
        onClose={() => setTemplatesOpen(false)}
        onTemplatesChanged={loadTemplates}
      />

      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-req-title"
        >
          <div className="w-full max-w-[440px] rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
            <h2 id="cancel-req-title" className="text-[17px] font-semibold text-[#0B1F3A]">
              Cancel Requirement
            </h2>
            <p className="mt-1.5 text-[13px] text-[#475569]">
              This will soft-cancel <strong className="text-[#0F172A]">{cancelTarget.title}</strong>{' '}
              and remove it from the client&apos;s active checklist while preserving its audit
              history.
            </p>

            <form onSubmit={handleConfirmCancel} className="mt-4 space-y-4">
              <div>
                <label htmlFor="cancel-reason" className="block text-[13px] font-medium text-[#334155]">
                  Reason for cancellation (optional)
                </label>
                <textarea
                  id="cancel-reason"
                  rows={2}
                  maxLength={500}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Not applicable for this client's turnover threshold."
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155]"
                >
                  Keep Active
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="h-9 rounded-md bg-[#B91C1C] px-4 text-[13px] font-medium text-white hover:bg-[#991B1B] disabled:opacity-60"
                >
                  {cancelling ? 'Cancelling…' : 'Confirm Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
