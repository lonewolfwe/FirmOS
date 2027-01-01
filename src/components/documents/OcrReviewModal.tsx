import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  History,
  Loader2,
  Play,
  RefreshCw,
  Save,
  ScanText,
  ShieldAlert,
  X,
} from 'lucide-react';
import { apiFetchDocumentBlob } from '../../services/documentsApi';
import {
  apiGetDocumentOcr,
  apiProcessDocumentOcr,
  apiSaveOcrReview,
} from '../../services/ocrApi';
import {
  formatDateTimeShort,
  type DocumentRecord,
} from '../../types/documents';
import {
  getConfidenceBucket,
  OCR_DOCUMENT_TYPES,
  type DocumentOcrRecord,
  type OcrExtractedField,
} from '../../types/ocr';
import { OcrStatusBadge } from './OcrStatusBadge';

type ReviewTab = 'fields' | 'text' | 'history';

interface OcrReviewModalProps {
  document: DocumentRecord | null;
  onClose: () => void;
  onUpdated?: (ocr: DocumentOcrRecord) => void;
}

function ConfidencePill({ confidence, missing }: { confidence: number; missing: boolean }) {
  if (missing) {
    return (
      <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#64748B]">
        Not found
      </span>
    );
  }
  const bucket = getConfidenceBucket(confidence);
  const cls =
    bucket === 'high'
      ? 'bg-[#DCFCE7] text-[#166534]'
      : bucket === 'medium'
        ? 'bg-[#FEF3C7] text-[#92400E]'
        : 'bg-[#FEE2E2] text-[#991B1B]';
  return (
    <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${cls}`}>
      {Math.round(confidence)}%
    </span>
  );
}

export function OcrReviewModal({ document, onClose, onUpdated }: OcrReviewModalProps) {
  const [ocr, setOcr] = useState<DocumentOcrRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Preview blob state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Tabs & editor state
  const [activeTab, setActiveTab] = useState<ReviewTab>('fields');
  const [selectedPage, setSelectedPage] = useState<number>(0); // 0 = combined
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [manualDocType, setManualDocType] = useState<string>('');
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  const hydrateDrafts = useCallback((record: DocumentOcrRecord | null) => {
    if (!record) {
      setDraftValues({});
      setManualDocType('');
      setReviewerNotes('');
      return;
    }
    const vals: Record<string, string> = {};
    for (const f of record.fields) {
      vals[f.key] = f.value ?? '';
    }
    setDraftValues(vals);
    setManualDocType(record.manualDocumentType ?? record.detectedDocumentType);
    setReviewerNotes(record.reviewerNotes ?? '');
    setSelectedPage(0);
  }, []);

  useEffect(() => {
    if (!document) return;
    let active = true;
    let createdBlobUrl: string | null = null;

    setLoading(true);
    setPreviewLoading(true);
    setError(null);
    setNotice(null);
    setPreviewError(null);
    setRevealedKeys({});
    setCorrectionReason('');

    apiGetDocumentOcr(document.documentId)
      .then((res) => {
        if (!active) return;
        setOcr(res);
        hydrateDrafts(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load OCR results.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    apiFetchDocumentBlob(document.documentId, 'preview')
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.objectUrl);
          return;
        }
        createdBlobUrl = res.objectUrl;
        setPreviewUrl(res.objectUrl);
      })
      .catch((err) => {
        if (!active) return;
        setPreviewError(err instanceof Error ? err.message : 'Unable to preview document.');
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
      setPreviewUrl(null);
    };
  }, [document, hydrateDrafts]);

  const handleRunOcr = async (retry: boolean) => {
    if (!document) return;
    setProcessing(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiProcessDocumentOcr(document.documentId, { retry });
      setOcr(updated);
      hydrateDrafts(updated);
      onUpdated?.(updated);
      setNotice(
        updated.status === 'needs_review'
          ? 'OCR finished and flagged for CA review (low confidence or partial extraction).'
          : 'OCR extraction completed. Please review extracted values before approving.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR processing failed.');
      // Reload status in case backend recorded a failed status in Firestore.
      apiGetDocumentOcr(document.documentId)
        .then((res) => {
          if (res) {
            setOcr(res);
            hydrateDrafts(res);
            onUpdated?.(res);
          }
        })
        .catch(() => {});
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveReview = async (markReviewed: boolean) => {
    if (!document || !ocr) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const fieldCorrections: Record<string, string | null> = {};
      for (const f of ocr.fields) {
        if (f.permanentlyMasked && f.key === 'aadhaarNumberMasked') continue;
        const draft = (draftValues[f.key] ?? '').trim();
        const existingVal = (f.value ?? '').trim();
        if (draft !== existingVal) {
          fieldCorrections[f.key] = draft.length > 0 ? draft : null;
        }
      }
      const nextManualType =
        manualDocType && manualDocType !== (ocr.manualDocumentType ?? ocr.detectedDocumentType)
          ? manualDocType
          : undefined;

      const updated = await apiSaveOcrReview(document.documentId, {
        fieldCorrections,
        manualDocumentType: nextManualType,
        reviewerNotes,
        reason: correctionReason.trim() || undefined,
        markReviewed,
      });
      setOcr(updated);
      hydrateDrafts(updated);
      setCorrectionReason('');
      onUpdated?.(updated);
      setNotice(
        markReviewed
          ? 'OCR corrections saved and marked reviewed. Human document verification remains separate.'
          : 'Manual OCR corrections saved with full audit history.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save OCR corrections.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadOriginal = async () => {
    if (!document) return;
    try {
      const res = await apiFetchDocumentBlob(document.documentId, 'download');
      const link = window.document.createElement('a');
      link.href = res.objectUrl;
      link.download = document.originalFileName;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(res.objectUrl), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download document.');
    }
  };

  const displayedText = useMemo(() => {
    if (!ocr) return '';
    if (selectedPage === 0) return ocr.extractedText;
    const match = ocr.pages.find((p) => p.pageNumber === selectedPage);
    return match?.text ?? '';
  }, [ocr, selectedPage]);

  const activePageMeta = useMemo(() => {
    if (!ocr || selectedPage === 0) return null;
    return ocr.pages.find((p) => p.pageNumber === selectedPage) ?? null;
  }, [ocr, selectedPage]);

  if (!document) return null;

  const isPdf = document.mimeType === 'application/pdf';
  const effectiveDocType = ocr?.manualDocumentType ?? ocr?.detectedDocumentType ?? 'Other / Unknown';
  const hasOcrRun = Boolean(ocr && ocr.attemptCount > 0 && ocr.status !== 'pending');

  const renderFieldInput = (field: OcrExtractedField) => {
    const isPermanentlyMasked = Boolean(field.permanentlyMasked);
    const isSensitiveToggleable = Boolean(field.sensitive && !isPermanentlyMasked);
    const isRevealed = Boolean(revealedKeys[field.key]);
    const currentDraft = draftValues[field.key] ?? '';
    const wasModifiedFromOcr = (field.value ?? '') !== (field.originalOcrValue ?? '');

    return (
      <div
        key={field.key}
        className="rounded-md border border-[#E4E9F0] bg-white p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`ocr-field-${field.key}`}
            className="text-[12px] font-medium text-[#334155]"
          >
            {field.label}
          </label>
          <div className="flex items-center gap-1.5">
            {isSensitiveToggleable && currentDraft && (
              <button
                type="button"
                onClick={() =>
                  setRevealedKeys((prev) => ({ ...prev, [field.key]: !prev[field.key] }))
                }
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[#1C406D] hover:bg-[#EFF6FF]"
                aria-label={isRevealed ? `Mask ${field.label}` : `Reveal ${field.label}`}
              >
                {isRevealed ? (
                  <>
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                    Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Reveal
                  </>
                )}
              </button>
            )}
            <ConfidencePill confidence={field.confidence} missing={field.value === null && currentDraft === ''} />
          </div>
        </div>

        <div className="mt-1.5">
          {isPermanentlyMasked ? (
            <input
              id={`ocr-field-${field.key}`}
              type="text"
              readOnly
              value={field.maskedValue ?? field.value ?? 'Not detected'}
              className="h-8 w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 font-mono text-[12px] text-[#475569]"
            />
          ) : isSensitiveToggleable && !isRevealed && field.maskedValue ? (
            <input
              id={`ocr-field-${field.key}`}
              type="text"
              readOnly
              value={field.maskedValue}
              className="h-8 w-full rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 font-mono text-[12px] text-[#475569]"
            />
          ) : (
            <input
              id={`ocr-field-${field.key}`}
              type="text"
              value={currentDraft}
              onChange={(e) =>
                setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))
              }
              placeholder="Not found (leave blank or enter manually)"
              className="h-8 w-full rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A] focus:border-[#0B1F3A] focus:outline-none"
            />
          )}
        </div>

        {wasModifiedFromOcr && (
          <p className="mt-1 text-[11px] text-[#64748B]">
            Original OCR: <span className="font-mono">{field.originalOcrValue ?? '—'}</span>
            {field.editedByName ? ` · edited by ${field.editedByName}` : ''}
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/60 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ocr-review-title"
    >
      <div className="flex h-[92vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E9F0] bg-[#0B1F3A] px-5 py-3 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <ScanText className="h-5 w-5 shrink-0 text-[#93C5FD]" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="ocr-review-title" className="truncate text-[15px] font-semibold">
                OCR Review: {document.originalFileName}
              </h2>
              <p className="truncate text-[11px] text-[#CBD5E1]">
                {document.clientName || document.clientId} · {document.requirementTitle || document.requirementId} · v{document.version}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadOriginal()}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-white/25 px-3 text-[12px] font-medium text-white hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Original
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
              aria-label="Close OCR review"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Split pane */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left: Authenticated Document Preview */}
          <div className="flex min-h-[260px] flex-col border-b border-[#E4E9F0] bg-[#F1F5F9] lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between border-b border-[#E4E9F0] bg-white px-4 py-2 text-[12px] font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#1C406D]" aria-hidden="true" />
                Original Submitted Document
              </span>
              <span className="font-mono text-[11px] text-[#64748B]">
                {document.mimeType}
              </span>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto p-3">
              {previewLoading ? (
                <div className="flex items-center gap-2 text-[13px] text-[#64748B]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading secure preview…
                </div>
              ) : previewError ? (
                <div className="max-w-sm rounded-md border border-[#FECACA] bg-[#FEF2F2] p-4 text-center text-[12px] text-[#991B1B]">
                  {previewError}
                </div>
              ) : previewUrl ? (
                isPdf ? (
                  <iframe
                    src={previewUrl}
                    title={`Preview of ${document.originalFileName}`}
                    className="h-full min-h-[360px] w-full rounded border border-[#CBD5E1] bg-white"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt={document.originalFileName}
                    className="max-h-full max-w-full rounded border border-[#CBD5E1] bg-white object-contain shadow-sm"
                  />
                )
              ) : (
                <p className="text-[13px] text-[#64748B]">Preview unavailable.</p>
              )}
            </div>
          </div>

          {/* Right: OCR Results & Review Controls */}
          <div className="flex min-h-0 flex-col bg-[#F8FAFC] lg:col-span-7">
            {/* Mandatory human review disclaimer + status header */}
            <div className="space-y-3 border-b border-[#E4E9F0] bg-white px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <OcrStatusBadge
                    status={processing ? 'processing' : (ocr?.status ?? document.ocrStatus ?? 'pending')}
                    confidence={ocr?.overallConfidence ?? document.ocrConfidence}
                  />
                  {ocr && (
                    <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
                      {ocr.engineName} · {ocr.processedPageCount}/{ocr.totalPageCount} pg
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {hasOcrRun ? (
                    <button
                      type="button"
                      disabled={processing || loading}
                      onClick={() => void handleRunOcr(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9] disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${processing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      {processing ? 'Processing…' : 'Retry OCR'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={processing || loading}
                      onClick={() => void handleRunOcr(false)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3.5 text-[12px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                    >
                      {processing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {processing ? 'Running OCR…' : 'Run OCR Extraction'}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-2 text-[11px] text-[#1E3A8A]">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Extracted fields are <strong>unverified OCR output</strong>, not authoritative financial data.
                  Human CA review is mandatory—saving corrections never automatically marks this document as Verified.
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div className="flex items-start gap-2 rounded border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[12px] text-[#166534]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{notice}</span>
                </div>
              )}

              {ocr?.status === 'failed' && ocr.errorMessage && (
                <div className="flex items-start gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">OCR processing failed (original file safely preserved)</p>
                    <p className="mt-0.5">{ocr.errorMessage}</p>
                  </div>
                </div>
              )}

              {ocr?.truncatedPages && (
                <div className="flex items-start gap-2 rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Document has {ocr.totalPageCount} pages; processed the first {ocr.processedPageCount} pages
                    within server limits. Review remaining pages manually.
                  </span>
                </div>
              )}

              {/* Tabs */}
              {ocr && (
                <div className="flex items-center gap-1 border-t border-[#F1F5F9] pt-2.5">
                  {([
                    { id: 'fields', label: `Structured Fields (${ocr.fields.length})` },
                    { id: 'text', label: `Extracted Text (${ocr.pages.length} pg)` },
                    { id: 'history', label: `Corrections (${ocr.corrections.length})` },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition ${
                        activeTab === tab.id
                          ? 'bg-[#0B1F3A] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {loading ? (
                <div className="flex h-full items-center justify-center gap-2 text-[13px] text-[#64748B]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading OCR record…
                </div>
              ) : !ocr ? (
                <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                  <ScanText className="h-10 w-10 text-[#94A3B8]" aria-hidden="true" />
                  <h3 className="mt-3 text-[15px] font-semibold text-[#0B1F3A]">
                    OCR has not been run yet
                  </h3>
                  <p className="mt-1 max-w-md text-[13px] text-[#64748B]">
                    Click <strong>Run OCR Extraction</strong> above to extract embedded PDF text or run
                    Tesseract OCR on scanned pages, classify the document type, and populate structured fields.
                  </p>
                </div>
              ) : activeTab === 'fields' ? (
                <div className="space-y-4">
                  {/* Classification override */}
                  <div className="grid gap-3 rounded-lg border border-[#E4E9F0] bg-white p-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                        Detected Document Type
                      </p>
                      <p className="mt-1 text-[14px] font-semibold text-[#0B1F3A]">
                        {ocr.detectedDocumentType}{' '}
                        <span className="font-mono text-[12px] font-normal text-[#64748B]">
                          ({Math.round(ocr.classificationConfidence)}%)
                        </span>
                      </p>
                    </div>
                    <div>
                      <label
                        htmlFor="ocr-manual-doctype"
                        className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]"
                      >
                        Reviewer Classification
                      </label>
                      <select
                        id="ocr-manual-doctype"
                        value={manualDocType || effectiveDocType}
                        onChange={(e) => setManualDocType(e.target.value)}
                        className="mt-1 h-8 w-full rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A]"
                      >
                        {OCR_DOCUMENT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Fields grid */}
                  {ocr.fields.length === 0 ? (
                    <div className="rounded-md border border-[#E4E9F0] bg-white p-6 text-center text-[13px] text-[#64748B]">
                      No structured fields extracted yet. Run or retry OCR.
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {ocr.fields.map(renderFieldInput)}
                    </div>
                  )}

                  {/* Bank statement transactions */}
                  {ocr.transactions.length > 0 && (
                    <div className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white">
                      <div className="border-b border-[#E4E9F0] bg-[#F8FAFC] px-4 py-2 text-[12px] font-semibold text-[#0B1F3A]">
                        Parsed Transactions ({ocr.transactions.length})
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[12px]">
                          <thead>
                            <tr className="border-b border-[#E4E9F0] text-[11px] text-[#64748B]">
                              <th className="px-3 py-2">Date</th>
                              <th className="px-3 py-2">Description</th>
                              <th className="px-3 py-2 text-right">Debit</th>
                              <th className="px-3 py-2 text-right">Credit</th>
                              <th className="px-3 py-2 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1F5F9] font-mono text-[11px]">
                            {ocr.transactions.map((txn, idx) => (
                              <tr key={`${txn.date ?? 'd'}-${idx}`}>
                                <td className="whitespace-nowrap px-3 py-1.5 text-[#334155]">
                                  {txn.date ?? '—'}
                                </td>
                                <td className="max-w-[200px] truncate px-3 py-1.5 font-sans text-[#0F172A]">
                                  {txn.description ?? '—'}
                                </td>
                                <td className="px-3 py-1.5 text-right text-[#B91C1C]">
                                  {txn.debit ?? '—'}
                                </td>
                                <td className="px-3 py-1.5 text-right text-[#166534]">
                                  {txn.credit ?? '—'}
                                </td>
                                <td className="px-3 py-1.5 text-right text-[#0F172A]">
                                  {txn.balance ?? '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Reviewer notes */}
                  <div className="grid gap-3 rounded-lg border border-[#E4E9F0] bg-white p-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="ocr-reviewer-notes"
                        className="block text-[12px] font-medium text-[#334155]"
                      >
                        Reviewer Notes
                      </label>
                      <textarea
                        id="ocr-reviewer-notes"
                        rows={2}
                        maxLength={2000}
                        value={reviewerNotes}
                        onChange={(e) => setReviewerNotes(e.target.value)}
                        placeholder="Document discrepancies, unclear stamps, or follow-up items."
                        className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] focus:border-[#0B1F3A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ocr-correction-reason"
                        className="block text-[12px] font-medium text-[#334155]"
                      >
                        Correction Reason (audit log)
                      </label>
                      <textarea
                        id="ocr-correction-reason"
                        rows={2}
                        maxLength={300}
                        value={correctionReason}
                        onChange={(e) => setCorrectionReason(e.target.value)}
                        placeholder="e.g., Corrected faded digit against original scan"
                        className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] focus:border-[#0B1F3A] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : activeTab === 'text' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedPage(0)}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                        selectedPage === 0
                          ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                          : 'border-[#CBD5E1] bg-white text-[#334155]'
                      }`}
                    >
                      All Pages
                    </button>
                    {ocr.pages.map((p) => (
                      <button
                        key={p.pageNumber}
                        type="button"
                        onClick={() => setSelectedPage(p.pageNumber)}
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                          selectedPage === p.pageNumber
                            ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                            : 'border-[#CBD5E1] bg-white text-[#334155]'
                        }`}
                      >
                        Page {p.pageNumber} ({p.method === 'digital_text' ? 'Text' : 'OCR'} · {Math.round(p.confidence)}%)
                      </button>
                    ))}
                  </div>

                  {activePageMeta?.warnings && activePageMeta.warnings.length > 0 && (
                    <div className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E]">
                      {activePageMeta.warnings.join(' ')}
                    </div>
                  )}

                  <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-lg border border-[#E4E9F0] bg-white p-4 font-mono text-[12px] leading-relaxed text-[#0F172A]">
                    {displayedText || 'No readable text extracted for this view.'}
                  </pre>
                  <p className="text-[11px] text-[#64748B]">
                    Engine: {ocr.engineName} ({ocr.engineVersion}) · Sensitive Aadhaar numbers are automatically redacted.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-[#E4E9F0] bg-white p-4">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[#1C406D]" aria-hidden="true" />
                    <h3 className="text-[13px] font-semibold text-[#0B1F3A]">
                      Original OCR &amp; Human Correction Audit Trail
                    </h3>
                  </div>
                  {ocr.corrections.length === 0 ? (
                    <p className="mt-3 text-[13px] text-[#64748B]">
                      No manual corrections have been recorded yet.
                    </p>
                  ) : (
                    <ol className="mt-4 space-y-3 border-l border-[#CBD5E1] pl-4">
                      {ocr.corrections.map((entry) => (
                        <li key={entry.correctionId} className="relative text-[12px]">
                          <span
                            className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#1C406D]"
                            aria-hidden="true"
                          />
                          <p className="font-medium text-[#0F172A]">
                            {entry.fieldLabel}:{' '}
                            <span className="font-mono text-[#64748B] line-through">
                              {entry.previousValue ?? 'empty'}
                            </span>{' '}
                            →{' '}
                            <span className="font-mono text-[#166534]">
                              {entry.newValue ?? 'empty'}
                            </span>
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B]">
                            <span>{entry.actorName}</span>
                            <span className="capitalize">({entry.actorRole})</span>
                            <span>·</span>
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>{formatDateTimeShort(entry.correctedAt)}</span>
                            {entry.reason && <span>· {entry.reason}</span>}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>

            {/* Footer actions */}
            {ocr && activeTab === 'fields' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E9F0] bg-white px-5 py-3">
                <p className="text-[11px] text-[#64748B]">
                  {ocr.lastReviewedByName
                    ? `Last reviewed by ${ocr.lastReviewedByName} · ${formatDateTimeShort(ocr.lastReviewedAt)}`
                    : `Processed: ${formatDateTimeShort(ocr.completedAt)} · Attempt #${ocr.attemptCount}`}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || processing}
                    onClick={() => void handleSaveReview(false)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9] disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {saving ? 'Saving…' : 'Save Corrections'}
                  </button>
                  <button
                    type="button"
                    disabled={saving || processing || ocr.status === 'failed'}
                    onClick={() => void handleSaveReview(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3.5 text-[12px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Save &amp; Mark Reviewed
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
