import { useEffect, useState } from 'react';
import {
  Archive,
  Clock,
  Download,
  Eye,
  GitBranch,
  History,
  ScanText,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiGetDocumentHistory,
  apiGetDocumentVersions,
} from '../../services/documentsApi';
import {
  formatDateTimeShort,
  formatFileSize,
  getShortFileTypeLabel,
  type DocumentHistoryRecord,
  type DocumentRecord,
} from '../../types/documents';
import { RequirementStatusBadge } from '../requirements/RequirementStatusBadge';
import { OcrStatusBadge } from './OcrStatusBadge';

interface DocumentDetailDrawerProps {
  document: DocumentRecord | null;
  canArchive: boolean;
  canDelete: boolean;
  onClose: () => void;
  onPreview: (doc: DocumentRecord) => void;
  onDownload: (doc: DocumentRecord) => void;
  onOpenOcr?: (doc: DocumentRecord) => void;
  onArchive: (doc: DocumentRecord) => void;
  onDelete: (doc: DocumentRecord) => void;
  onSelectVersion: (doc: DocumentRecord) => void;
}

export function DocumentDetailDrawer({
  document,
  canArchive,
  canDelete,
  onClose,
  onPreview,
  onDownload,
  onOpenOcr,
  onArchive,
  onDelete,
  onSelectVersion,
}: DocumentDetailDrawerProps) {
  const [history, setHistory] = useState<DocumentHistoryRecord[]>([]);
  const [versions, setVersions] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!document) return;
    let mounted = true;
    setLoading(true);
    Promise.all([
      apiGetDocumentHistory(document.documentId).catch(() => []),
      apiGetDocumentVersions(document.documentId).catch(() => [document]),
    ])
      .then(([hist, vers]) => {
        if (!mounted) return;
        setHistory(hist);
        setVersions(vers);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [document]);

  if (!document) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#071527]/40" role="dialog" aria-modal="true">
      <div className="flex h-full w-full max-w-[500px] flex-col border-l border-[#E4E9F0] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E9F0] px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <RequirementStatusBadge status={document.documentStatus} />
              <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                {getShortFileTypeLabel(document.mimeType)} · v{document.version}
              </span>
              {!document.isLatestVersion && (
                <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                  Superseded
                </span>
              )}
              {document.archived && (
                <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-medium text-[#991B1B]">
                  Archived
                </span>
              )}
            </div>
            <h2 className="mt-2 truncate text-[17px] font-semibold text-[#0B1F3A]">
              {document.originalFileName}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#64748B]">
              {document.clientName || document.clientId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close document details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onPreview(document)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3.5 text-[13px] font-medium text-white hover:bg-[#122E52]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => onDownload(document)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download
            </button>
            {onOpenOcr && (
              <button
                type="button"
                onClick={() => onOpenOcr(document)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#1C406D] bg-[#EFF6FF] px-3.5 text-[13px] font-medium text-[#1C406D] hover:bg-[#DBEAFE]"
              >
                <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
                OCR Review
              </button>
            )}
            {canArchive && !document.archived && (
              <button
                type="button"
                onClick={() => onArchive(document)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#475569] hover:bg-[#F1F5F9]"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Archive
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(document)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-[13px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                OCR Extraction Status
              </p>
              <OcrStatusBadge status={document.ocrStatus} confidence={document.ocrConfidence} />
            </div>
            {document.ocrDetectedType && (
              <p className="mt-2 text-[13px] font-medium text-[#0F172A]">
                Detected Type: {document.ocrDetectedType}
              </p>
            )}
            {document.ocrHasManualCorrections && (
              <p className="mt-1 text-[11px] text-[#1C406D]">Contains manual CA corrections.</p>
            )}
            {document.ocrErrorMessage && (
              <p className="mt-1 text-[12px] text-[#B91C1C]">{document.ocrErrorMessage}</p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-lg border border-[#E4E9F0] bg-[#F8FAFC] p-4 text-[13px]">
            <div className="col-span-2">
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Linked Requirement
              </dt>
              <dd className="mt-1 font-medium text-[#0F172A]">
                {document.requirementTitle || document.requirementId}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Category &amp; Period
              </dt>
              <dd className="mt-1 text-[#0F172A]">
                {document.category} · {document.financialPeriod || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                File Size
              </dt>
              <dd className="mt-1 font-mono text-[#0F172A]">{formatFileSize(document.fileSize)}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Uploaded By
              </dt>
              <dd className="mt-1 text-[#0F172A]">
                {document.uploadedByName || document.uploadedBy}{' '}
                <span className="text-[11px] capitalize text-[#64748B]">
                  ({document.uploadedByRole})
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                Uploaded At
              </dt>
              <dd className="mt-1 font-mono text-[12px] text-[#0F172A]">
                {formatDateTimeShort(document.uploadedAt)}
              </dd>
            </div>
            {document.sha256 && (
              <div className="col-span-2">
                <dt className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
                  Integrity Fingerprint (SHA-256)
                </dt>
                <dd className="mt-1 truncate font-mono text-[11px] text-[#475569]">
                  {document.sha256}
                </dd>
              </div>
            )}
          </dl>

          {document.note && (
            <div className="rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                Submission Note
              </p>
              <p className="mt-1 text-[13px] text-[#334155]">{document.note}</p>
            </div>
          )}

          {versions.length > 1 && (
            <div className="border-t border-[#E4E9F0] pt-5">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#1C406D]" aria-hidden="true" />
                <h3 className="text-[13px] font-semibold text-[#0B1F3A]">
                  Submission Versions ({versions.length})
                </h3>
              </div>
              <div className="mt-3 space-y-2">
                {versions.map((ver) => {
                  const selected = ver.documentId === document.documentId;
                  return (
                    <button
                      key={ver.documentId}
                      type="button"
                      onClick={() => onSelectVersion(ver)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-[12px] transition ${
                        selected
                          ? 'border-[#0B1F3A] bg-[#EFF6FF]'
                          : 'border-[#E4E9F0] bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0B1F3A]">
                          v{ver.version} · {ver.originalFileName}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {formatDateTimeShort(ver.uploadedAt)} · {formatFileSize(ver.fileSize)}
                        </p>
                      </div>
                      {ver.isLatestVersion && (
                        <span className="shrink-0 rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[10px] font-medium text-[#166534]">
                          Latest
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="border-t border-[#E4E9F0] pt-5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#1C406D]" aria-hidden="true" />
              <h3 className="text-[13px] font-semibold text-[#0B1F3A]">Document Audit History</h3>
            </div>
            {loading ? (
              <p className="mt-3 text-[13px] text-[#64748B]">Loading history…</p>
            ) : history.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#64748B]">No history entries recorded yet.</p>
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
                      <span>{entry.actorName || 'FirmOS User'}</span>
                      <span className="capitalize">({entry.actorRole})</span>
                      <span aria-hidden="true">·</span>
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatDateTimeShort(entry.createdAt)}</span>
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
