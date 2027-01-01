import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileImage,
  FileText,
  History,
  RefreshCw,
  ScanText,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiListClients, type FirmClientRecord } from '../services/onboardingApi';
import {
  apiArchiveDocument,
  apiDeleteDocument,
  apiFetchDocumentBlob,
  apiGetStorageStatus,
  apiListDocuments,
} from '../services/documentsApi';
import {
  formatDateTimeShort,
  formatFileSize,
  getShortFileTypeLabel,
  type DocumentRecord,
  type StorageConfigurationStatus,
} from '../types/documents';
import {
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_STATUS_OPTIONS,
} from '../types/requirements';
import { RequirementStatusBadge } from '../components/requirements/RequirementStatusBadge';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { DocumentDetailDrawer } from '../components/documents/DocumentDetailDrawer';
import { OcrReviewModal } from '../components/documents/OcrReviewModal';
import { OcrStatusBadge } from '../components/documents/OcrStatusBadge';

export function DocumentsPage() {
  const { role, firmName } = useAuth();
  const canArchive = role === 'partner' || role === 'manager';
  const canDelete = role === 'partner';

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [clients, setClients] = useState<FirmClientRecord[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageConfigurationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState('all');
  const [documentType, setDocumentType] = useState('all');
  const [category, setCategory] = useState('all');
  const [financialPeriod, setFinancialPeriod] = useState('all');
  const [status, setStatus] = useState('all');
  const [ocrStatusFilter, setOcrStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [latestOnly, setLatestOnly] = useState(false);

  // Overlays
  const [selectedDoc, setSelectedDoc] = useState<DocumentRecord | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [ocrReviewDoc, setOcrReviewDoc] = useState<DocumentRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<DocumentRecord | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);
  const [mutating, setMutating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docs, clientList, storage] = await Promise.all([
        apiListDocuments({
          clientId: clientId !== 'all' ? clientId : undefined,
          includeArchived,
          latestOnly,
        }),
        apiListClients().catch(() => [] as FirmClientRecord[]),
        apiGetStorageStatus().catch(() => null),
      ]);
      setDocuments(docs);
      setClients(clientList);
      setStorageStatus(storage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }, [clientId, includeArchived, latestOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const availableDocumentTypes = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents) if (d.documentType) set.add(d.documentType);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [documents]);

  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents) if (d.financialPeriod) set.add(d.financialPeriod);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (!includeArchived && doc.archived) return false;
      if (latestOnly && !doc.isLatestVersion) return false;
      if (documentType !== 'all' && doc.documentType !== documentType) return false;
      if (category !== 'all' && doc.category !== category) return false;
      if (financialPeriod !== 'all' && doc.financialPeriod !== financialPeriod) return false;
      if (status !== 'all' && doc.documentStatus !== status) return false;
      if (ocrStatusFilter !== 'all' && (doc.ocrStatus ?? 'pending') !== ocrStatusFilter) return false;
      const uploadedDate = (doc.uploadedAt || doc.createdAt || '').slice(0, 10);
      if (dateFrom && uploadedDate && uploadedDate < dateFrom) return false;
      if (dateTo && uploadedDate && uploadedDate > dateTo) return false;
      if (!q) return true;
      return (
        doc.originalFileName.toLowerCase().includes(q) ||
        doc.clientName.toLowerCase().includes(q) ||
        doc.requirementTitle.toLowerCase().includes(q) ||
        doc.documentType.toLowerCase().includes(q) ||
        (doc.ocrDetectedType ?? '').toLowerCase().includes(q) ||
        doc.uploadedByName.toLowerCase().includes(q)
      );
    });
  }, [
    documents,
    search,
    documentType,
    category,
    financialPeriod,
    status,
    ocrStatusFilter,
    dateFrom,
    dateTo,
    includeArchived,
    latestOnly,
  ]);

  const summary = useMemo(() => {
    const active = documents.filter((d) => !d.archived && d.isLatestVersion);
    return {
      total: active.length,
      received: active.filter((d) => d.documentStatus === 'received').length,
      verified: active.filter((d) => d.documentStatus === 'verified').length,
      flagged: active.filter(
        (d) => d.documentStatus === 'flagged' || d.documentStatus === 'rejected'
      ).length,
    };
  }, [documents]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    clientId !== 'all' ||
    documentType !== 'all' ||
    category !== 'all' ||
    financialPeriod !== 'all' ||
    status !== 'all' ||
    ocrStatusFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    includeArchived ||
    latestOnly;

  const resetFilters = () => {
    setSearch('');
    setClientId('all');
    setDocumentType('all');
    setCategory('all');
    setFinancialPeriod('all');
    setStatus('all');
    setOcrStatusFilter('all');
    setDateFrom('');
    setDateTo('');
    setIncludeArchived(false);
    setLatestOnly(false);
  };

  const handleDownload = async (doc: DocumentRecord) => {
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

  const handleConfirmArchive = async (event: FormEvent) => {
    event.preventDefault();
    if (!archiveTarget) return;
    setMutating(true);
    setError(null);
    try {
      await apiArchiveDocument(archiveTarget.documentId, archiveReason.trim() || undefined);
      setNotice(`Archived "${archiveTarget.originalFileName}".`);
      setArchiveTarget(null);
      setArchiveReason('');
      setSelectedDoc(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive document.');
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setMutating(true);
    setError(null);
    try {
      await apiDeleteDocument(deleteTarget.documentId);
      setNotice(`Permanently deleted "${deleteTarget.originalFileName}".`);
      setDeleteTarget(null);
      setSelectedDoc(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete document.');
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
            Documents
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Secure tenant-isolated document vault for{' '}
            <span className="font-medium text-[#0F172A]">{firmName || 'your firm'}</span>.
            {role === 'staff' && ' Showing documents for your assigned clients.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {storageStatus && !storageStatus.ready && (
        <div
          role="alert"
          className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[13px] text-[#92400E]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold">
                {storageStatus.isPrivate === false
                  ? 'Security alert: Supabase bucket must be Private'
                  : 'Supabase Storage setup required'}
              </p>
              <p>{storageStatus.reason}</p>
              {storageStatus.setupInstructions.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-[12px] text-[#78350F]">
                  {storageStatus.setupInstructions.slice(0, 5).map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Active Submissions</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#0B1F3A]">{summary.total}</p>
        </div>
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Awaiting Review</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#1E40AF]">
            {summary.received}
          </p>
        </div>
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Verified</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#166534]">
            {summary.verified}
          </p>
        </div>
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
          <p className="text-[12px] font-medium text-[#64748B]">Flagged / Rejected</p>
          <p className="mt-1 font-mono text-[26px] font-semibold text-[#B91C1C]">
            {summary.flagged}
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
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label htmlFor="doc-search" className="sr-only">
              Search documents
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                id="doc-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search file, client, requirement…"
                className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="doc-filter-client" className="sr-only">
              Filter by client
            </label>
            <select
              id="doc-filter-client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155]"
            >
              <option value="all">All clients</option>
              {clients.map((c) => (
                <option key={c.clientId} value={c.clientId}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="doc-filter-type" className="sr-only">
              Filter by document type
            </label>
            <select
              id="doc-filter-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155]"
            >
              <option value="all">All doc types</option>
              {availableDocumentTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="doc-filter-cat" className="sr-only">
              Filter by category
            </label>
            <select
              id="doc-filter-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155]"
            >
              <option value="all">All categories</option>
              {REQUIREMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="doc-filter-status" className="sr-only">
              Filter by status
            </label>
            <select
              id="doc-filter-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#334155]"
            >
              <option value="all">All statuses</option>
              {REQUIREMENT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by financial period"
              value={financialPeriod}
              onChange={(e) => setFinancialPeriod(e.target.value)}
              className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#334155]"
            >
              <option value="all">All periods</option>
              {availablePeriods.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by OCR status"
              value={ocrStatusFilter}
              onChange={(e) => setOcrStatusFilter(e.target.value)}
              className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#334155]"
            >
              <option value="all">All OCR statuses</option>
              <option value="pending">OCR: Pending</option>
              <option value="processing">OCR: Processing</option>
              <option value="completed">OCR: Completed</option>
              <option value="needs_review">OCR: Needs Review</option>
              <option value="failed">OCR: Failed</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B]">
              <span>From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-8 rounded-md border border-[#CBD5E1] px-2 text-[12px] text-[#334155]"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B]">
              <span>To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-8 rounded-md border border-[#CBD5E1] px-2 text-[12px] text-[#334155]"
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-[#475569]">
              <input
                type="checkbox"
                checked={latestOnly}
                onChange={(e) => setLatestOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#0B1F3A]"
              />
              <span>Latest versions only</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-[#475569]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#0B1F3A]"
              />
              <span>Show archived</span>
            </label>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1C406D] hover:text-[#0B1F3A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <section className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E4E9F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                <th className="px-4 py-3">File &amp; Type</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Linked Requirement</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Uploaded By</th>
                <th className="px-4 py-3">Uploaded Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">OCR</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading && documents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-[#64748B]">
                    Loading documents…
                  </td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-[#64748B]">
                    No submitted documents found matching the current filters.
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => {
                  const isPdf = doc.mimeType === 'application/pdf';
                  return (
                    <tr
                      key={doc.documentId}
                      className={`hover:bg-[#F8FAFC] ${doc.archived ? 'opacity-65' : ''}`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-2.5">
                          {isPdf ? (
                            <FileText
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]"
                              aria-hidden="true"
                            />
                          ) : (
                            <FileImage
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setSelectedDoc(doc)}
                              className="max-w-[230px] truncate text-left font-medium text-[#0B1F3A] hover:underline"
                            >
                              {doc.originalFileName}
                            </button>
                            <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                              {getShortFileTypeLabel(doc.mimeType)} · v{doc.version}
                              {!doc.isLatestVersion ? ' · superseded' : ''}
                              {doc.archived ? ' · archived' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {doc.clientName || doc.clientId}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#0F172A]">
                          {doc.requirementTitle || doc.requirementId}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {doc.category} · {doc.financialPeriod || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] text-[#475569]">
                        {formatFileSize(doc.fileSize)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[#334155]">{doc.uploadedByName || '—'}</p>
                        <p className="text-[11px] capitalize text-[#64748B]">
                          {doc.uploadedByRole}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] text-[#475569]">
                        {formatDateTimeShort(doc.uploadedAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <RequirementStatusBadge status={doc.documentStatus} />
                      </td>
                      <td className="px-4 py-3.5">
                        <OcrStatusBadge status={doc.ocrStatus} confidence={doc.ocrConfidence} />
                        {doc.ocrDetectedType && (
                          <p className="mt-0.5 max-w-[140px] truncate text-[10px] text-[#64748B]">
                            {doc.ocrDetectedType}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setOcrReviewDoc(doc)}
                            title="OCR Review & Extraction"
                            aria-label={`OCR Review for ${doc.originalFileName}`}
                            className="rounded p-1.5 text-[#1C406D] hover:bg-[#EFF6FF]"
                          >
                            <ScanText className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            title="Preview document"
                            aria-label={`Preview ${doc.originalFileName}`}
                            className="rounded p-1.5 text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0B1F3A]"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(doc)}
                            title="Download document"
                            aria-label={`Download ${doc.originalFileName}`}
                            className="rounded p-1.5 text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0B1F3A]"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedDoc(doc)}
                            title="View details & history"
                            aria-label={`View history for ${doc.originalFileName}`}
                            className="rounded p-1.5 text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0B1F3A]"
                          >
                            <History className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <DocumentDetailDrawer
        document={selectedDoc}
        canArchive={canArchive}
        canDelete={canDelete}
        onClose={() => setSelectedDoc(null)}
        onPreview={(doc) => setPreviewDoc(doc)}
        onDownload={(doc) => void handleDownload(doc)}
        onOpenOcr={(doc) => {
          setSelectedDoc(null);
          setOcrReviewDoc(doc);
        }}
        onArchive={(doc) => {
          setArchiveTarget(doc);
          setArchiveReason('');
        }}
        onDelete={(doc) => setDeleteTarget(doc)}
        onSelectVersion={(doc) => setSelectedDoc(doc)}
      />

      <DocumentPreviewModal document={previewDoc} onClose={() => setPreviewDoc(null)} />

      <OcrReviewModal
        document={ocrReviewDoc}
        onClose={() => setOcrReviewDoc(null)}
        onUpdated={(ocr) => {
          setDocuments((prev) =>
            prev.map((d) =>
              d.documentId === ocr.documentId
                ? {
                    ...d,
                    ocrStatus: ocr.status,
                    ocrDetectedType: ocr.manualDocumentType ?? ocr.detectedDocumentType,
                    ocrConfidence: ocr.overallConfidence,
                    ocrNeedsReview: ocr.status === 'needs_review',
                    ocrHasManualCorrections: ocr.corrections.length > 0,
                    ocrAttemptCount: ocr.attemptCount,
                    ocrErrorMessage: ocr.errorMessage,
                  }
                : d
            )
          );
        }}
      />

      {archiveTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#071527]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[440px] rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
            <h2 className="text-[17px] font-semibold text-[#0B1F3A]">Archive Document</h2>
            <p className="mt-1.5 text-[13px] text-[#475569]">
              Archive <strong>{archiveTarget.originalFileName}</strong>? Its file and audit history
              will remain preserved in the firm record.
            </p>
            <form onSubmit={handleConfirmArchive} className="mt-4 space-y-4">
              <div>
                <label htmlFor="arch-reason" className="block text-[13px] font-medium text-[#334155]">
                  Reason (optional)
                </label>
                <textarea
                  id="arch-reason"
                  rows={2}
                  maxLength={500}
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setArchiveTarget(null)}
                  className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mutating}
                  className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white disabled:opacity-60"
                >
                  {mutating ? 'Archiving…' : 'Confirm Archive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#071527]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[440px] rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
            <h2 className="text-[17px] font-semibold text-[#B91C1C]">Delete Document Permanently</h2>
            <p className="mt-1.5 text-[13px] text-[#475569]">
              This will permanently remove <strong>{deleteTarget.originalFileName}</strong> (v
              {deleteTarget.version}) from Supabase Storage and Firestore. Only Partners can perform
              this action.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void handleConfirmDelete()}
                className="h-9 rounded-md bg-[#B91C1C] px-4 text-[13px] font-medium text-white hover:bg-[#991B1B] disabled:opacity-60"
              >
                {mutating ? 'Deleting…' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
