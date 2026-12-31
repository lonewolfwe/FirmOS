import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Inbox,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { useAuth } from '../hooks/useAuth';
import { apiGetClientWorkspace, type ClientWorkspaceSummary } from '../services/onboardingApi';
import { apiGetWorkspaceRequirements } from '../services/requirementsApi';
import {
  apiFetchDocumentBlob,
  apiGetStorageStatus,
  apiGetWorkspaceDocuments,
} from '../services/documentsApi';
import type {
  ClientWorkspaceRequirementsResponse,
  WorkspaceRequirementItem,
} from '../types/requirements';
import type {
  DocumentRecord,
  StorageConfigurationStatus,
} from '../types/documents';
import { ClientChecklist } from '../components/requirements/ClientChecklist';
import {
  RequirementStatusBadge,
  formatIsoDate,
} from '../components/requirements/RequirementStatusBadge';
import {
  DocumentUploadModal,
  type UploadRequirementContext,
} from '../components/documents/DocumentUploadModal';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';

export function ClientWorkspacePage() {
  const { displayName, email, firmName, logout } = useAuth();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<ClientWorkspaceSummary | null>(null);
  const [checklistData, setChecklistData] =
    useState<ClientWorkspaceRequirementsResponse | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageConfigurationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadTarget, setUploadTarget] = useState<UploadRequirementContext | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<DocumentRecord | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ws, reqs, docs, storage] = await Promise.all([
        apiGetClientWorkspace(),
        apiGetWorkspaceRequirements(),
        apiGetWorkspaceDocuments().catch(() => [] as DocumentRecord[]),
        apiGetStorageStatus().catch(() => null),
      ]);
      setWorkspace(ws);
      setChecklistData(reqs);
      setDocuments(docs);
      setStorageStatus(storage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your workspace details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleOpenUpload = (item: WorkspaceRequirementItem, replaceDoc?: DocumentRecord | null) => {
    setUploadTarget({
      requirementId: item.requirementId,
      title: item.title,
      instructions: item.instructions,
      category: item.category,
      financialPeriod: item.financialPeriod,
    });
    setReplaceTarget(replaceDoc ?? null);
  };

  const handleDownloadDoc = async (doc: DocumentRecord) => {
    setError(null);
    try {
      const res = await apiFetchDocumentBlob(doc.documentId, 'download');
      const link = window.document.createElement('a');
      link.href = res.objectUrl;
      link.download = doc.originalFileName;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(res.objectUrl), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download document.');
    }
  };

  const summary = checklistData?.summary ?? {
    total: 0,
    pending: 0,
    received: 0,
    processing: 0,
    verified: 0,
    flagged: 0,
    rejected: 0,
  };
  const flaggedCount = summary.flagged + summary.rejected;
  const upcomingDue = checklistData?.upcomingDue ?? [];

  return (
    <div className="min-h-screen bg-[#F6F8FB]">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#E4E9F0] bg-white px-4 sm:px-8">
        <div className="flex items-center gap-3">
          <FirmLogo variant="dark" />
          <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
            /
          </span>
          <span className="hidden text-[13px] font-medium text-[#475569] sm:inline">
            {workspace?.firmName || checklistData?.firmName || firmName || 'Client Workspace'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {/* Header Card */}
        <section className="rounded-lg border border-[#E4E9F0] bg-white p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.06em] text-[#1C406D]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                CLIENT WORKSPACE
              </p>
              <h1 className="mt-1.5 text-[24px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                {workspace?.clientName || `Welcome, ${displayName}`}
              </h1>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Managed by{' '}
                <span className="font-medium text-[#0F172A]">
                  {workspace?.firmName || checklistData?.firmName || firmName || 'your CA firm'}
                </span>
                {workspace ? ` · ${workspace.entityType} (${workspace.category})` : ''}
              </p>
            </div>

            <div className="rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3.5 py-2 text-[12px]">
              <p className="font-medium text-[#0B1F3A]">Signed in as</p>
              <p className="mt-0.5 font-mono text-[#475569]">{email ?? '—'}</p>
              {workspace?.clientCode && (
                <p className="mt-0.5 font-mono text-[#64748B]">Client Code: {workspace.clientCode}</p>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Summary Counts */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-[#64748B]">Pending</p>
              <Clock className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-[28px] font-semibold text-[#92400E]">
              {summary.pending}
            </p>
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-[#64748B]">Received</p>
              <Inbox className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-[28px] font-semibold text-[#1E40AF]">
              {summary.received}
            </p>
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-[#64748B]">Verified</p>
              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-[28px] font-semibold text-[#166534]">
              {summary.verified}
            </p>
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-[#64748B]">Flagged</p>
              <AlertTriangle className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-[28px] font-semibold text-[#9A3412]">
              {flaggedCount}
            </p>
          </div>
        </section>

        {/* Upcoming Due Dates */}
        {upcomingDue.length > 0 && (
          <section className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#1C406D]" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-[#0B1F3A]">Upcoming Due Dates</h2>
            </div>
            <div className="mt-3 divide-y divide-[#F1F5F9]">
              {upcomingDue.map((item) => (
                <div
                  key={item.requirementId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#0F172A]">{item.title}</p>
                    <p className="text-[12px] text-[#64748B]">
                      {item.category} · {item.financialPeriod}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <RequirementStatusBadge status={item.status} />
                    <span className="font-mono text-[12px] text-[#334155]">
                      {formatIsoDate(item.dueDate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Document Checklist with Upload */}
        <section className="space-y-3">
          <h2 className="text-[16px] font-semibold text-[#0B1F3A]">Your Document Checklist</h2>
          <ClientChecklist
            items={checklistData?.requirements ?? []}
            documents={documents}
            storageStatus={storageStatus}
            loading={loading}
            onUploadClick={handleOpenUpload}
            onPreviewDoc={(doc) => setPreviewDoc(doc)}
            onDownloadDoc={(doc) => void handleDownloadDoc(doc)}
          />
        </section>
      </main>

      <DocumentUploadModal
        open={Boolean(uploadTarget)}
        requirement={uploadTarget}
        replaceDocument={replaceTarget}
        storageStatus={storageStatus}
        onClose={() => {
          setUploadTarget(null);
          setReplaceTarget(null);
        }}
        onUploaded={() => {
          void loadWorkspace();
        }}
      />

      <DocumentPreviewModal document={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
