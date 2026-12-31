import { auth } from '../lib/firebase';
import type {
  DocumentHistoryRecord,
  DocumentRecord,
  SignedDocumentUrlResult,
  StorageConfigurationStatus,
} from '../types/documents';

async function getBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in.');
  }
  return user.getIdToken();
}

async function documentsApiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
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
    const message =
      (payload as { error?: { message?: string } })?.error?.message ??
      'Request failed. Please try again.';
    const err = new Error(message) as Error & { code?: string; status?: number };
    err.code = (payload as { error?: { code?: string } })?.error?.code;
    err.status = response.status;
    throw err;
  }
  return payload as T;
}

export interface ListDocumentsParams {
  clientId?: string;
  requirementId?: string;
  documentType?: string;
  category?: string;
  financialPeriod?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  includeArchived?: boolean;
  latestOnly?: boolean;
}

function buildQuery(params: Record<string, string | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || value === 'all') continue;
    search.set(key, String(value));
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export async function apiGetStorageStatus(): Promise<StorageConfigurationStatus> {
  const data = await documentsApiRequest<{ storage: StorageConfigurationStatus }>(
    '/api/v1/documents/storage-status'
  );
  return data.storage;
}

export interface UploadDocumentOptions {
  requirementId: string;
  file: File;
  replaceDocumentId?: string | null;
  note?: string;
  onProgress?: (percent: number) => void;
}

export async function apiUploadDocumentWithProgress(
  options: UploadDocumentOptions
): Promise<DocumentRecord> {
  const token = await getBearerToken();

  return new Promise<DocumentRecord>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/documents/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', options.file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-Requirement-Id', encodeURIComponent(options.requirementId));
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(options.file.name));
    if (options.file.type) {
      xhr.setRequestHeader('X-Declared-Mime-Type', encodeURIComponent(options.file.type));
    }
    if (options.replaceDocumentId) {
      xhr.setRequestHeader('X-Replace-Document-Id', encodeURIComponent(options.replaceDocumentId));
    }
    if (options.note?.trim()) {
      xhr.setRequestHeader('X-Document-Note', encodeURIComponent(options.note.trim()));
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        options.onProgress(pct);
      }
    };

    xhr.onload = () => {
      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}');
      } catch {
        // Ignore parse error.
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress?.(100);
        resolve((payload as { document: DocumentRecord }).document);
        return;
      }
      const errObj = payload.error as { message?: string; code?: string } | undefined;
      const err = new Error(errObj?.message || 'Document upload failed.') as Error & {
        code?: string;
        status?: number;
      };
      err.code = errObj?.code;
      err.status = xhr.status;
      reject(err);
    };

    xhr.onerror = () => {
      reject(new Error('Network error during document upload. Please check your connection and retry.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.send(options.file);
  });
}

export async function apiListDocuments(params: ListDocumentsParams = {}): Promise<DocumentRecord[]> {
  const query = buildQuery({
    clientId: params.clientId,
    requirementId: params.requirementId,
    documentType: params.documentType,
    category: params.category,
    financialPeriod: params.financialPeriod,
    status: params.status,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    includeArchived: params.includeArchived ? 'true' : undefined,
    latestOnly: params.latestOnly ? 'true' : undefined,
  });
  const data = await documentsApiRequest<{ documents: DocumentRecord[] }>(
    `/api/v1/documents${query}`
  );
  return data.documents;
}

export async function apiListClientDocuments(
  clientId: string,
  options?: { includeArchived?: boolean; latestOnly?: boolean }
): Promise<DocumentRecord[]> {
  const query = buildQuery({
    includeArchived: options?.includeArchived ? 'true' : undefined,
    latestOnly: options?.latestOnly ? 'true' : undefined,
  });
  const data = await documentsApiRequest<{ documents: DocumentRecord[] }>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/documents${query}`
  );
  return data.documents;
}

export async function apiListRequirementDocuments(requirementId: string): Promise<DocumentRecord[]> {
  const data = await documentsApiRequest<{ documents: DocumentRecord[] }>(
    `/api/v1/requirements/${encodeURIComponent(requirementId)}/documents`
  );
  return data.documents;
}

export async function apiGetWorkspaceDocuments(): Promise<DocumentRecord[]> {
  const data = await documentsApiRequest<{ documents: DocumentRecord[] }>(
    '/api/v1/workspace/documents'
  );
  return data.documents;
}

export async function apiGetDocumentHistory(documentId: string): Promise<DocumentHistoryRecord[]> {
  const data = await documentsApiRequest<{ history: DocumentHistoryRecord[] }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/history`
  );
  return data.history;
}

export async function apiGetDocumentVersions(documentId: string): Promise<DocumentRecord[]> {
  const data = await documentsApiRequest<{ versions: DocumentRecord[] }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/versions`
  );
  return data.versions;
}

export async function apiFetchDocumentBlob(
  documentId: string,
  mode: 'preview' | 'download'
): Promise<{ blob: Blob; objectUrl: string; contentType: string }> {
  const token = await getBearerToken();
  const response = await fetch(
    `/api/v1/documents/${encodeURIComponent(documentId)}/${mode}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const message =
      (payload as { error?: { message?: string } })?.error?.message ??
      'Unable to retrieve document file.';
    throw new Error(message);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  return {
    blob,
    objectUrl,
    contentType: response.headers.get('content-type') || blob.type || 'application/octet-stream',
  };
}

export async function apiGetDocumentSignedUrl(
  documentId: string,
  mode: 'preview' | 'download' = 'download'
): Promise<SignedDocumentUrlResult> {
  return documentsApiRequest<SignedDocumentUrlResult>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/signed-url?mode=${encodeURIComponent(mode)}`
  );
}

export async function apiArchiveDocument(
  documentId: string,
  reason?: string
): Promise<DocumentRecord> {
  const data = await documentsApiRequest<{ document: DocumentRecord }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/archive`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }
  );
  return data.document;
}

export async function apiDeleteDocument(
  documentId: string
): Promise<{ deleted: true; documentId: string }> {
  return documentsApiRequest<{ deleted: true; documentId: string }>(
    `/api/v1/documents/${encodeURIComponent(documentId)}`,
    { method: 'DELETE' }
  );
}
