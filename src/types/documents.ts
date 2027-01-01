import type { UserRole } from './auth';
import type { RequirementCategory, RequirementStatus } from './requirements';
import type { OcrProcessingStatus } from './ocr';

export type AllowedDocumentMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';

export type DocumentHistoryAction =
  | 'uploaded'
  | 'upload_failed'
  | 'viewed'
  | 'downloaded'
  | 'replaced'
  | 'archived'
  | 'deleted'
  | 'ocr_started'
  | 'ocr_completed'
  | 'ocr_failed'
  | 'ocr_reviewed'
  | 'ocr_corrected'
  | 'ocr_retried';

export interface DocumentRecord {
  documentId: string;
  firmId: string;
  clientId: string;
  clientName: string;
  requirementId: string;
  requirementTitle: string;
  documentType: string;
  financialPeriod: string;
  category: RequirementCategory;
  originalFileName: string;
  fileName: string;
  storagePath: string;
  storageKey: string;
  mimeType: AllowedDocumentMimeType;
  fileSize: number;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string;
  uploadedByName: string;
  uploadedByRole: UserRole;
  uploadedAt: string;
  documentStatus: RequirementStatus;
  status: RequirementStatus;
  version: number;
  isLatestVersion: boolean;
  previousDocumentId: string | null;
  replacedByDocumentId: string | null;
  note: string;
  archived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  archiveReason: string;
  ocrStatus?: OcrProcessingStatus | null;
  ocrDetectedType?: string | null;
  ocrConfidence?: number | null;
  ocrNeedsReview?: boolean;
  ocrHasManualCorrections?: boolean;
  ocrAttemptCount?: number;
  ocrLastProcessedAt?: string | null;
  ocrErrorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentHistoryRecord {
  historyId: string;
  firmId: string;
  clientId: string;
  requirementId: string;
  documentId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: DocumentHistoryAction;
  summary: string;
  version: number;
  createdAt: string;
}

export interface StorageConfigurationStatus {
  provider?: 'supabase';
  configured: boolean;
  ready: boolean;
  bucketName: string | null;
  credentialsConfigured: boolean;
  bucketExists: boolean | null;
  isPrivate?: boolean | null;
  reason: string | null;
  setupInstructions: string[];
  maxUploadBytes: number;
  signedUrlTtlSeconds?: number;
}

export interface SignedDocumentUrlResult {
  url: string;
  expiresInSeconds: number;
  expiresAt: string;
  mode: 'preview' | 'download';
  fileName: string;
  mimeType: AllowedDocumentMimeType;
}

export const ALLOWED_DOCUMENT_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'] as const;
export const DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getShortFileTypeLabel(mimeType: string): string {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType === 'image/png') return 'PNG';
  if (mimeType === 'image/jpeg') return 'JPG';
  return 'FILE';
}

export function formatDateTimeShort(iso: string | null | undefined): string {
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
