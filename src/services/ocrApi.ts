import { auth } from '../lib/firebase';
import type { DocumentOcrRecord } from '../types/ocr';

async function getBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in.');
  }
  return user.getIdToken();
}

async function ocrApiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getBearerToken();
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errObj = (payload as { error?: { message?: string; code?: string } })?.error;
    const err = new Error(errObj?.message || 'OCR request failed. Please try again.') as Error & {
      code?: string;
      status?: number;
    };
    err.code = errObj?.code;
    err.status = response.status;
    throw err;
  }
  return payload as T;
}

export async function apiGetDocumentOcr(documentId: string): Promise<DocumentOcrRecord | null> {
  const data = await ocrApiRequest<{ ocr: DocumentOcrRecord | null }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/ocr`
  );
  return data.ocr;
}

export async function apiProcessDocumentOcr(
  documentId: string,
  options?: { retry?: boolean }
): Promise<DocumentOcrRecord> {
  const data = await ocrApiRequest<{ ocr: DocumentOcrRecord }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/ocr/${options?.retry ? 'retry' : 'process'}`,
    {
      method: 'POST',
      body: JSON.stringify({ retry: Boolean(options?.retry) }),
    }
  );
  return data.ocr;
}

export interface SaveOcrReviewPayload {
  fieldCorrections?: Record<string, string | null>;
  manualDocumentType?: string | null;
  reviewerNotes?: string;
  reason?: string;
  markReviewed?: boolean;
}

export async function apiSaveOcrReview(
  documentId: string,
  payload: SaveOcrReviewPayload
): Promise<DocumentOcrRecord> {
  const data = await ocrApiRequest<{ ocr: DocumentOcrRecord }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/ocr/review`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.ocr;
}
