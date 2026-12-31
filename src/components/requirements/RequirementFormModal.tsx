import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ShieldAlert, Sparkles, X } from 'lucide-react';
import {
  FINANCIAL_PERIOD_PRESETS,
  PROCESSING_STATUS_OPTIONS,
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_STATUS_OPTIONS,
  type RequirementCategory,
  type RequirementProcessingStatus,
  type RequirementRecord,
  type RequirementStatus,
  type RequirementTemplateRecord,
} from '../../types/requirements';
import type { FirmClientRecord, FirmMemberRecord } from '../../services/onboardingApi';
import {
  apiCreateRequirement,
  apiUpdateRequirement,
} from '../../services/requirementsApi';

interface RequirementFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialRequirement?: RequirementRecord | null;
  defaultClientId?: string;
  clients: FirmClientRecord[];
  teamMembers: FirmMemberRecord[];
  templates: RequirementTemplateRecord[];
  onClose: () => void;
  onSaved: (record: RequirementRecord) => void;
}

export function RequirementFormModal({
  open,
  mode,
  initialRequirement,
  defaultClientId,
  clients,
  teamMembers,
  templates,
  onClose,
  onSaved,
}: RequirementFormModalProps) {
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RequirementCategory>('GST');
  const [documentType, setDocumentType] = useState('');
  const [financialPeriod, setFinancialPeriod] = useState('FY 2026-27');
  const [dueDate, setDueDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [status, setStatus] = useState<RequirementStatus>('pending');
  const [processingStatus, setProcessingStatus] =
    useState<RequirementProcessingStatus>('not_started');
  const [statusNote, setStatusNote] = useState('');
  const [confirmVerification, setConfirmVerification] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeTemplates = templates.filter((t) => t.active);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmVerification(false);

    if (mode === 'edit' && initialRequirement) {
      setSelectedTemplateId(initialRequirement.templateId ?? '');
      setClientId(initialRequirement.clientId);
      setTitle(initialRequirement.title);
      setCategory(initialRequirement.category);
      setDocumentType(initialRequirement.documentType);
      setFinancialPeriod(initialRequirement.financialPeriod);
      setDueDate(initialRequirement.dueDate);
      setAssignedTo(initialRequirement.assignedTo ?? '');
      setDescription(initialRequirement.description);
      setInstructions(initialRequirement.instructions);
      setStatus(initialRequirement.status);
      setProcessingStatus(initialRequirement.processingStatus);
      setStatusNote(initialRequirement.statusNote);
    } else {
      setSelectedTemplateId('');
      setClientId(
        defaultClientId && defaultClientId !== 'all'
          ? defaultClientId
          : clients[0]?.clientId ?? ''
      );
      setTitle('');
      setCategory('GST');
      setDocumentType('');
      setFinancialPeriod('FY 2026-27');
      const plusSeven = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      setDueDate(plusSeven);
      setAssignedTo('');
      setDescription('');
      setInstructions('');
      setStatus('pending');
      setProcessingStatus('not_started');
      setStatusNote('');
    }
  }, [open, mode, initialRequirement, defaultClientId, clients]);

  if (!open) return null;

  const isTransitioningToVerified =
    mode === 'edit' &&
    status === 'verified' &&
    initialRequirement?.status !== 'verified';

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = activeTemplates.find((t) => t.templateId === templateId);
    if (!tpl) return;
    setTitle(tpl.name);
    setCategory(tpl.category);
    setDocumentType(tpl.documentType);
    setDescription(tpl.description);
    setInstructions(tpl.instructions);
    if (tpl.defaultFinancialPeriod) {
      setFinancialPeriod(tpl.defaultFinancialPeriod);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (isTransitioningToVerified && !confirmVerification) {
      setError('Please confirm manual CA review before marking this requirement as Verified.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await apiCreateRequirement({
          clientId,
          title: title.trim(),
          category,
          documentType: documentType.trim() || title.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          financialPeriod: financialPeriod.trim(),
          templateId: selectedTemplateId || null,
          assignedTo: assignedTo || null,
          dueDate,
        });
        onSaved(created);
      } else if (initialRequirement) {
        const updated = await apiUpdateRequirement(initialRequirement.requirementId, {
          title: title.trim(),
          category,
          documentType: documentType.trim() || title.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
          financialPeriod: financialPeriod.trim(),
          dueDate,
          assignedTo: assignedTo || null,
          status,
          processingStatus,
          statusNote: statusNote.trim(),
          confirmVerification: isTransitioningToVerified ? confirmVerification : undefined,
        });
        onSaved(updated);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save requirement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="req-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-[640px] overflow-y-auto rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E9F0] pb-4">
          <div>
            <h2 id="req-modal-title" className="text-[18px] font-semibold text-[#0B1F3A]">
              {mode === 'create' ? 'Create Document Requirement' : 'Edit Document Requirement'}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              {mode === 'create'
                ? 'Define a checklist item for a client. New requirements always start as Pending.'
                : `Updating checklist item for ${initialRequirement?.clientName || 'client'}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'create' && activeTemplates.length > 0 && (
            <div className="rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-3.5">
              <label
                htmlFor="req-template"
                className="flex items-center gap-1.5 text-[12px] font-medium text-[#0B1F3A]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#1C406D]" aria-hidden="true" />
                Pre-fill from a CA workflow template (optional)
              </label>
              <select
                id="req-template"
                value={selectedTemplateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155] focus:border-[#0B1F3A] focus:outline-none"
              >
                <option value="">Start from blank requirement</option>
                {activeTemplates.some((t) => !t.isSystem) && (
                  <optgroup label="Firm Custom Templates">
                    {activeTemplates
                      .filter((t) => !t.isSystem)
                      .map((tpl) => (
                        <option key={tpl.templateId} value={tpl.templateId}>
                          {tpl.name} ({tpl.category})
                        </option>
                      ))}
                  </optgroup>
                )}
                <optgroup label="Predefined CA Templates">
                  {activeTemplates
                    .filter((t) => t.isSystem)
                    .map((tpl) => (
                      <option key={tpl.templateId} value={tpl.templateId}>
                        {tpl.name} ({tpl.category})
                      </option>
                    ))}
                </optgroup>
              </select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="req-client" className="block text-[13px] font-medium text-[#334155]">
                Client *
              </label>
              {mode === 'create' ? (
                <select
                  id="req-client"
                  required
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#0B1F3A] focus:outline-none"
                >
                  <option value="" disabled>
                    Select a client
                  </option>
                  {clients.map((c) => (
                    <option key={c.clientId} value={c.clientId}>
                      {c.name} ({c.category})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="req-client"
                  type="text"
                  disabled
                  value={initialRequirement?.clientName || initialRequirement?.clientId || ''}
                  className="mt-1 h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#475569]"
                />
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="req-title" className="block text-[13px] font-medium text-[#334155]">
                Requirement title *
              </label>
              <input
                id="req-title"
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monthly Bank Statements (Current Account)"
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-category" className="block text-[13px] font-medium text-[#334155]">
                Document category *
              </label>
              <select
                id="req-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RequirementCategory)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              >
                {REQUIREMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-doctype" className="block text-[13px] font-medium text-[#334155]">
                Document type *
              </label>
              <input
                id="req-doctype"
                type="text"
                required
                maxLength={120}
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                placeholder="e.g. Bank Statements"
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="req-period" className="block text-[13px] font-medium text-[#334155]">
                Financial / assessment period *
              </label>
              <input
                id="req-period"
                list="req-period-presets"
                type="text"
                required
                maxLength={64}
                value={financialPeriod}
                onChange={(e) => setFinancialPeriod(e.target.value)}
                placeholder="e.g. FY 2026-27"
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
              <datalist id="req-period-presets">
                {FINANCIAL_PERIOD_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="req-due" className="block text-[13px] font-medium text-[#334155]">
                Due date *
              </label>
              <input
                id="req-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="req-assignee" className="block text-[13px] font-medium text-[#334155]">
                Responsible staff member
              </label>
              <select
                id="req-assignee"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {teamMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.displayName} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="req-desc" className="block text-[13px] font-medium text-[#334155]">
                Description
              </label>
              <textarea
                id="req-desc"
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of the document required for compliance."
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="req-instr" className="block text-[13px] font-medium text-[#334155]">
                Instructions for client
              </label>
              <textarea
                id="req-instr"
                rows={2}
                maxLength={1500}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Include preferred format, period coverage, signatures, or password notes."
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>
          </div>

          {mode === 'edit' && (
            <div className="space-y-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                Lifecycle &amp; Review Status
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="req-status" className="block text-[13px] font-medium text-[#334155]">
                    Requirement status
                  </label>
                  <select
                    id="req-status"
                    value={status}
                    onChange={(e) => {
                      const next = e.target.value as RequirementStatus;
                      setStatus(next);
                      if (next !== 'verified') setConfirmVerification(false);
                    }}
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  >
                    {REQUIREMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="req-proc-status" className="block text-[13px] font-medium text-[#334155]">
                    Document processing status
                  </label>
                  <select
                    id="req-proc-status"
                    value={processingStatus}
                    onChange={(e) =>
                      setProcessingStatus(e.target.value as RequirementProcessingStatus)
                    }
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  >
                    {PROCESSING_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isTransitioningToVerified && (
                <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3">
                  <div className="flex items-start gap-2 text-[12px] text-[#92400E]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      Automated verification is not enabled. Marking a requirement as{' '}
                      <strong>Verified</strong> requires explicit manual confirmation by an
                      authorized Partner or Manager.
                    </p>
                  </div>
                  <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-[12px] font-medium text-[#78350F]">
                    <input
                      type="checkbox"
                      checked={confirmVerification}
                      onChange={(e) => setConfirmVerification(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#D97706] accent-[#0B1F3A]"
                    />
                    <span>
                      I confirm that I have manually reviewed the required document(s) and approve
                      marking this requirement as Verified.
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label htmlFor="req-note" className="block text-[13px] font-medium text-[#334155]">
                  Review / status note (visible to client)
                </label>
                <textarea
                  id="req-note"
                  rows={2}
                  maxLength={500}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional clarification if flagged, rejected, or awaiting follow-up."
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E4E9F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (isTransitioningToVerified && !confirmVerification)}
              className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? 'Saving…'
                : mode === 'create'
                  ? 'Create Requirement'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
