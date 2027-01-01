import type { UserRole } from './auth';

export type OcrProcessingStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'needs_review';

export const OCR_DOCUMENT_TYPES = [
  'PAN Card',
  'Aadhaar Card',
  'Bank Statement',
  'Sales Invoice',
  'Purchase Invoice',
  'GST Return',
  'Form 16',
  'Salary Statement',
  'Investment Proof',
  'Balance Sheet',
  'Profit and Loss Statement',
  'Audit-related Document',
  'Other / Unknown',
] as const;

export type OcrDocumentType = (typeof OCR_DOCUMENT_TYPES)[number];

export interface OcrPageResult {
  pageNumber: number;
  method: 'digital_text' | 'ocr';
  text: string;
  charCount: number;
  confidence: number; // 0-100
  warnings: string[];
}

export interface OcrExtractedField {
  key: string;
  label: string;
  value: string | null;
  originalOcrValue: string | null;
  confidence: number; // 0-100
  sensitive?: boolean;
  permanentlyMasked?: boolean;
  maskedValue?: string | null;
  editedBy?: string | null;
  editedByName?: string | null;
  editedAt?: string | null;
}

export interface OcrBankTransaction {
  date: string | null;
  description: string | null;
  debit: string | null;
  credit: string | null;
  balance: string | null;
}

export interface OcrCorrectionEntry {
  correctionId: string;
  fieldKey: string;
  fieldLabel: string;
  previousValue: string | null;
  newValue: string | null;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  reason: string;
  correctedAt: string;
}

export interface DocumentOcrRecord {
  ocrId: string;
  firmId: string;
  clientId: string;
  requirementId: string;
  documentId: string;
  status: OcrProcessingStatus;
  engineName: string;
  engineVersion: string;
  detectedDocumentType: OcrDocumentType;
  classificationConfidence: number; // 0-100
  manualDocumentType: OcrDocumentType | null;
  overallConfidence: number; // 0-100
  totalPageCount: number;
  processedPageCount: number;
  truncatedPages: boolean;
  attemptCount: number;
  extractedText: string;
  pages: OcrPageResult[];
  fields: OcrExtractedField[];
  transactions: OcrBankTransaction[];
  corrections: OcrCorrectionEntry[];
  reviewerNotes: string;
  errorMessage: string | null;
  lastReviewedBy: string | null;
  lastReviewedByName: string | null;
  lastReviewedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  processedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export function getOcrStatusLabel(status: OcrProcessingStatus | null | undefined): string {
  switch (status) {
    case 'pending':
      return 'Pending';
    case 'processing':
      return 'Processing';
    case 'completed':
      return 'Completed';
    case 'needs_review':
      return 'Needs Review';
    case 'failed':
      return 'Failed';
    default:
      return 'Not Run';
  }
}

export function getConfidenceBucket(confidence: number): 'high' | 'medium' | 'low' | 'missing' {
  if (!Number.isFinite(confidence) || confidence <= 0) return 'missing';
  if (confidence >= 80) return 'high';
  if (confidence >= 50) return 'medium';
  return 'low';
}
