import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { apiUploadDocumentWithProgress } from '../../services/documentsApi';
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  DEFAULT_MAX_UPLOAD_BYTES,
  formatFileSize,
  type DocumentRecord,
  type StorageConfigurationStatus,
} from '../../types/documents';

export interface UploadRequirementContext {
  requirementId: string;
  title: string;
  instructions: string;
  category: string;
  financialPeriod: string;
}

interface DocumentUploadModalProps {
  open: boolean;
  requirement: UploadRequirementContext | null;
  replaceDocument?: DocumentRecord | null;
  storageStatus: StorageConfigurationStatus | null;
  onClose: () => void;
  onUploaded: (doc: DocumentRecord) => void;
}

export function DocumentUploadModal({
  open,
  requirement,
  replaceDocument,
  storageStatus,
  onClose,
  onUploaded,
}: DocumentUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<DocumentRecord | null>(null);

  if (!open || !requirement) return null;

  const maxBytes = storageStatus?.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;

  const resetAndClose = () => {
    if (uploading) return;
    setSelectedFile(null);
    setNote('');
    setProgress(0);
    setError(null);
    setUploadedDoc(null);
    onClose();
  };

  const validateClientFile = (file: File): string | null => {
    const lower = file.name.toLowerCase();
    const extOk = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!extOk) {
      return 'Unsupported file type. Please choose a PDF, JPG, JPEG, or PNG file.';
    }
    if (file.size === 0) {
      return 'The selected file is empty (0 bytes).';
    }
    if (file.size > maxBytes) {
      return `File size (${formatFileSize(file.size)}) exceeds the ${maxMb} MB limit.`;
    }
    return null;
  };

  const handleFileChosen = (file: File | null | undefined) => {
    setError(null);
    setUploadedDoc(null);
    setProgress(0);
    if (!file) return;
    const validationError = validateClientFile(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    handleFileChosen(file);
  };

  const performUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError(null);
    setProgress(5);
    try {
      const saved = await apiUploadDocumentWithProgress({
        requirementId: requirement.requirementId,
        file: selectedFile,
        replaceDocumentId: replaceDocument?.documentId ?? null,
        note: note.trim() || undefined,
        onProgress: (pct) => setProgress(pct),
      });
      setUploadedDoc(saved);
      onUploaded(saved);
    } catch (err) {
      setProgress(0);
      setError(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-[600px] overflow-y-auto rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E9F0] pb-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-medium text-[#1C406D]">
              {requirement.category} · {requirement.financialPeriod}
            </p>
            <h2 id="upload-modal-title" className="mt-1 text-[18px] font-semibold text-[#0B1F3A]">
              {replaceDocument ? 'Upload Replacement Document' : 'Upload Document'}
            </h2>
            <p className="mt-0.5 text-[13px] font-medium text-[#334155]">{requirement.title}</p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            disabled={uploading}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-40"
            aria-label="Close upload modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Instructions panel beside upload control */}
        {requirement.instructions && (
          <div className="mt-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
              CA Firm Instructions
            </p>
            <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
              {requirement.instructions}
            </p>
          </div>
        )}

        {replaceDocument && (
          <div className="mt-3 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-[12px] text-[#1E3A8A]">
            Uploading a new file will create <strong>v{replaceDocument.version + 1}</strong> while
            preserving <strong>{replaceDocument.originalFileName}</strong> (v
            {replaceDocument.version}) in version history.
          </div>
        )}

        {storageStatus && !storageStatus.ready && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-[12px] text-[#92400E]"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {storageStatus.isPrivate === false
                    ? 'Private Bucket Required'
                    : 'Supabase Storage Setup Required'}
                </p>
                <p className="mt-0.5">{storageStatus.reason}</p>
                <p className="mt-1 text-[#78350F]">
                  Uploads will not be marked as Received until the private Supabase Storage bucket
                  is created and connected on the server.
                </p>
              </div>
            </div>
          </div>
        )}

        {uploadedDoc ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-[#166534]">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-[14px] font-semibold">Document uploaded successfully</p>
                <p className="mt-1 text-[13px]">
                  <strong>{uploadedDoc.originalFileName}</strong> (
                  {formatFileSize(uploadedDoc.fileSize)}, v{uploadedDoc.version}) has been stored
                  securely. This requirement status is now <strong>Received</strong> and awaits CA
                  review.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetAndClose}
                className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Drag & drop area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-lg border-2 border-dashed p-6 text-center transition ${
                isDragging
                  ? 'border-[#0B1F3A] bg-[#EFF6FF]'
                  : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8]'
              }`}
            >
              <UploadCloud className="mx-auto h-8 w-8 text-[#1C406D]" aria-hidden="true" />
              <p className="mt-2 text-[13px] font-medium text-[#0F172A]">
                Drag and drop your file here, or{' '}
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="font-semibold text-[#1C406D] underline hover:text-[#0B1F3A]"
                >
                  browse from device
                </button>
              </p>
              <p className="mt-1 text-[12px] text-[#64748B]">
                Accepted formats: PDF, JPG, JPEG, PNG · Max size {maxMb} MB
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  handleFileChosen(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {selectedFile && (
              <div className="flex items-center justify-between gap-3 rounded-md border border-[#E4E9F0] bg-white px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 shrink-0 text-[#1C406D]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#0F172A]">
                      {selectedFile.name}
                    </p>
                    <p className="font-mono text-[11px] text-[#64748B]">
                      {formatFileSize(selectedFile.size)}
                      {selectedFile.type ? ` · ${selectedFile.type}` : ''}
                    </p>
                  </div>
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setError(null);
                      setProgress(0);
                    }}
                    className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                    aria-label="Remove selected file"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <div>
              <label htmlFor="upload-note" className="block text-[13px] font-medium text-[#334155]">
                Submission note (optional)
              </label>
              <textarea
                id="upload-note"
                rows={2}
                maxLength={500}
                disabled={uploading}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add any context for your CA reviewer."
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px] focus:border-[#0B1F3A] focus:outline-none disabled:bg-[#F8FAFC]"
              />
            </div>

            {uploading && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[12px] text-[#475569]">
                  <span>Validating &amp; uploading securely…</span>
                  <span className="font-mono font-medium">{progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className="h-full bg-[#0B1F3A] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E4E9F0] pt-4">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={uploading}
                className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedFile || uploading}
                onClick={() => void performUpload()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {error && selectedFile ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry Upload
                  </>
                ) : uploading ? (
                  'Uploading…'
                ) : (
                  'Upload Document'
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
