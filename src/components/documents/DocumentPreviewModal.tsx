import { useEffect, useState } from 'react';
import { AlertCircle, Download, Loader2, X } from 'lucide-react';
import { apiFetchDocumentBlob } from '../../services/documentsApi';
import {
  formatFileSize,
  getShortFileTypeLabel,
  type DocumentRecord,
} from '../../types/documents';

interface DocumentPreviewModalProps {
  document: DocumentRecord | null;
  onClose: () => void;
}

export function DocumentPreviewModal({ document, onClose }: DocumentPreviewModalProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!document) return;
    let mounted = true;
    let activeUrl: string | null = null;

    setLoading(true);
    setError(null);
    setObjectUrl(null);

    apiFetchDocumentBlob(document.documentId, 'preview')
      .then((res) => {
        if (!mounted) {
          URL.revokeObjectURL(res.objectUrl);
          return;
        }
        activeUrl = res.objectUrl;
        setObjectUrl(res.objectUrl);
      })
      .catch((err) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unable to preview this document.');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [document]);

  if (!document) return null;

  const handleDownload = async () => {
    try {
      const res = await apiFetchDocumentBlob(document.documentId, 'download');
      const link = window.document.createElement('a');
      link.href = res.objectUrl;
      link.download = document.originalFileName;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(res.objectUrl), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download document.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#071527]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="flex h-[88vh] w-full max-w-[960px] flex-col overflow-hidden rounded-lg border border-[#E4E9F0] bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E9F0] px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="preview-modal-title"
              className="truncate text-[15px] font-semibold text-[#0B1F3A]"
            >
              {document.originalFileName}
            </h2>
            <p className="font-mono text-[11px] text-[#64748B]">
              {getShortFileTypeLabel(document.mimeType)} · {formatFileSize(document.fileSize)} · v
              {document.version}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-[#F1F5F9] p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-[13px] text-[#475569]">
              <Loader2 className="h-6 w-6 animate-spin text-[#1C406D]" aria-hidden="true" />
              <span>Loading encrypted preview…</span>
            </div>
          ) : error ? (
            <div className="flex max-w-md items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : objectUrl && document.mimeType === 'application/pdf' ? (
            <iframe
              src={objectUrl}
              title={`Preview of ${document.originalFileName}`}
              className="h-full w-full rounded border border-[#CBD5E1] bg-white"
            />
          ) : objectUrl ? (
            <img
              src={objectUrl}
              alt={document.originalFileName}
              className="max-h-full max-w-full rounded border border-[#CBD5E1] bg-white object-contain shadow"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
