import { serverConfig } from '../config/env.ts';
import { getFirebaseProjectMetadata } from '../config/firebaseAdmin.ts';
import { AppError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';

export interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: {
    values?: FirestoreValue[];
  };
  mapValue?: {
    fields?: Record<string, FirestoreValue>;
  };
}

export interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreWrite {
  update?: {
    name: string;
    fields: Record<string, FirestoreValue>;
  };
  delete?: string;
  updateMask?: {
    fieldPaths: string[];
  };
  updateTransforms?: Array<{
    fieldPath: string;
    setToServerValue: 'REQUEST_TIME';
  }>;
  currentDocument?: {
    exists?: boolean;
    updateTime?: string;
  };
}

export function getDatabaseRootName(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseProjectMetadata();
  return `projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
}

export function getDocumentResourceName(relativePath: string): string {
  return `${getDatabaseRootName()}/${relativePath}`;
}

export function getDocumentIdFromName(resourceName: string | undefined): string {
  if (!resourceName) return '';
  const segments = resourceName.split('/');
  return segments[segments.length - 1] ?? '';
}

export function encodeFields(input: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    fields[key] = encodeValue(value);
  }
  return fields;
}

export function encodeValue(value: unknown): FirestoreValue {
  if (value === null) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return { integerValue: String(value) };
    return { doubleValue: value };
  }
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => encodeValue(item)) } };
  }
  if (typeof value === 'object') {
    return { mapValue: { fields: encodeFields(value as Record<string, unknown>) } };
  }
  return { stringValue: String(value) };
}

export function readString(doc: FirestoreDocument | null, field: string): string | null {
  const val = doc?.fields?.[field];
  return typeof val?.stringValue === 'string' ? val.stringValue : null;
}

export function readBool(doc: FirestoreDocument | null, field: string): boolean {
  return doc?.fields?.[field]?.booleanValue === true;
}

export function readNumber(doc: FirestoreDocument | null, field: string): number | null {
  const val = doc?.fields?.[field];
  if (typeof val?.doubleValue === 'number' && Number.isFinite(val.doubleValue)) {
    return val.doubleValue;
  }
  if (typeof val?.integerValue === 'string') {
    const parsed = Number(val.integerValue);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function readTimestamp(doc: FirestoreDocument | null, field: string): string | null {
  const val = doc?.fields?.[field];
  return typeof val?.timestampValue === 'string' ? val.timestampValue : null;
}

export function readStringArray(doc: FirestoreDocument | null, field: string): string[] {
  const values = doc?.fields?.[field]?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((entry) => entry.stringValue)
    .filter((item): item is string => typeof item === 'string');
}

function encodeDocumentPath(relativePath: string): string {
  return relativePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function buildRestBaseUrl(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseProjectMetadata();
  return (
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`
  );
}

export async function getFirestoreDoc(
  relativePath: string,
  bearerToken: string
): Promise<FirestoreDocument | null> {
  const url = `${buildRestBaseUrl()}/${encodeDocumentPath(relativePath)}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
      signal: AbortSignal.timeout(serverConfig.dbCheckTimeoutMs),
    });

    if (response.status === 404) {
      return null;
    }

    if (response.status === 403) {
      const errorDetail = await readFirestoreErrorDetail(response);
      logger.error('Firestore document read denied', {
        httpStatus: response.status,
        pathPattern: sanitizePathPattern(relativePath),
        ...errorDetail,
      });
      return null;
    }

    if (!response.ok) {
      const errorDetail = await readFirestoreErrorDetail(response);
      logger.warn('Unexpected status fetching Firestore document', {
        status: response.status,
        pathPattern: sanitizePathPattern(relativePath),
        ...errorDetail,
      });
      return null;
    }

    return (await response.json()) as FirestoreDocument;
  } catch (error) {
    logger.warn('Failed to fetch Firestore document', {
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
    return null;
  }
}

function sanitizePathPattern(relativePath: string): string {
  const parts = relativePath.split('/');
  return parts
    .map((part, idx) => (idx % 2 === 1 ? ':id' : part))
    .join('/');
}

async function readFirestoreErrorDetail(
  response: Response
): Promise<{ firestoreStatus?: string; firestoreMessage?: string }> {
  try {
    const body = (await response.json()) as
      | { error?: { status?: string; message?: string } }
      | Array<{ error?: { status?: string; message?: string } }>;
    const errObj = Array.isArray(body) ? body[0]?.error : body?.error;
    return {
      firestoreStatus: errObj?.status,
      firestoreMessage: errObj?.message,
    };
  } catch {
    return {};
  }
}

export async function listFirestoreCollection(
  relativeCollectionPath: string,
  bearerToken: string,
  pageSize = 100,
  diag?: Record<string, string | number | boolean | null>
): Promise<FirestoreDocument[]> {
  const boundedSize = Math.min(Math.max(pageSize, 1), 200);
  const url = `${buildRestBaseUrl()}/${encodeDocumentPath(relativeCollectionPath)}?pageSize=${boundedSize}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
      signal: AbortSignal.timeout(serverConfig.dbCheckTimeoutMs),
    });

    if (response.status === 404) {
      return [];
    }

    if (response.status === 403) {
      const errorDetail = await readFirestoreErrorDetail(response);
      logger.error('Firestore collection list denied', {
        httpStatus: response.status,
        pathPattern: sanitizePathPattern(relativeCollectionPath),
        ...errorDetail,
        ...(diag ? { diag } : {}),
      });
      throw new AppError(
        'You do not have permission to view these records.',
        403,
        'FIRESTORE_PERMISSION_DENIED'
      );
    }

    if (!response.ok) {
      const errorDetail = await readFirestoreErrorDetail(response);
      logger.warn('Unexpected status listing Firestore collection', {
        status: response.status,
        pathPattern: sanitizePathPattern(relativeCollectionPath),
        ...errorDetail,
      });
      throw new AppError('Unable to load records right now.', 502, 'FIRESTORE_READ_FAILED');
    }

    const payload = (await response.json()) as { documents?: FirestoreDocument[] };
    return Array.isArray(payload.documents) ? payload.documents : [];
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn('Failed to list Firestore collection', {
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
    throw new AppError('Unable to reach the database right now.', 503, 'FIRESTORE_UNAVAILABLE');
  }
}

export async function runFirestoreQuery(
  parentRelativePath: string,
  structuredQuery: Record<string, unknown>,
  bearerToken: string,
  diag?: Record<string, string | number | boolean | null>
): Promise<FirestoreDocument[]> {
  const encodedParent = parentRelativePath
    ? `/${encodeDocumentPath(parentRelativePath)}`
    : '';
  const url = `${buildRestBaseUrl()}${encodedParent}:runQuery`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ structuredQuery }),
      signal: AbortSignal.timeout(serverConfig.dbCheckTimeoutMs),
    });

    if (response.status === 404) {
      return [];
    }

    if (response.status === 403) {
      const errorDetail = await readFirestoreErrorDetail(response);
      logger.error('Firestore query denied', {
        httpStatus: response.status,
        pathPattern: sanitizePathPattern(parentRelativePath),
        ...errorDetail,
        ...(diag ? { diag } : {}),
      });
      throw new AppError(
        'You do not have permission to view these records.',
        403,
        'FIRESTORE_PERMISSION_DENIED'
      );
    }

    if (!response.ok) {
      const errorDetail = await readFirestoreErrorDetail(response);
      logger.warn('Unexpected status running Firestore query', {
        status: response.status,
        pathPattern: sanitizePathPattern(parentRelativePath),
        ...errorDetail,
      });
      throw new AppError('Unable to load records right now.', 502, 'FIRESTORE_READ_FAILED');
    }

    const rows = (await response.json()) as Array<{ document?: FirestoreDocument }>;
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row) => row.document)
      .filter((doc): doc is FirestoreDocument => Boolean(doc?.fields));
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn('Failed to run Firestore query', {
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
    throw new AppError('Unable to reach the database right now.', 503, 'FIRESTORE_UNAVAILABLE');
  }
}

export async function commitFirestoreWrites(
  writes: FirestoreWrite[],
  bearerToken: string
): Promise<void> {
  const url = `${buildRestBaseUrl()}:commit`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
      signal: AbortSignal.timeout(serverConfig.dbCheckTimeoutMs),
    });
  } catch (error) {
    logger.warn('Failed to reach Firestore commit endpoint', {
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
    throw new AppError('Unable to reach the database right now.', 503, 'FIRESTORE_UNAVAILABLE');
  }

  if (response.ok) return;

  let firestoreMessage = '';
  let firestoreStatus = '';
  try {
    const body = (await response.json()) as {
      error?: { status?: string; message?: string };
    };
    firestoreStatus = body.error?.status ?? '';
    firestoreMessage = body.error?.message ?? '';
  } catch {
    // Ignore JSON parse errors.
  }

  logger.warn('Firestore commit rejected', {
    httpStatus: response.status,
    firestoreStatus,
  });

  if (response.status === 403 || firestoreStatus === 'PERMISSION_DENIED') {
    throw new AppError(
      'This operation was denied by FirmOS security rules. Confirm your email is verified and you have the required role.',
      403,
      'FIRESTORE_PERMISSION_DENIED'
    );
  }

  if (
    response.status === 409 ||
    firestoreStatus === 'ALREADY_EXISTS' ||
    firestoreStatus === 'ABORTED' ||
    firestoreStatus === 'FAILED_PRECONDITION'
  ) {
    throw new AppError(
      'This record already exists or has already been modified. Refresh and try again.',
      409,
      'FIRESTORE_CONFLICT'
    );
  }

  throw new AppError(
    firestoreMessage || 'Unable to save changes to Firestore.',
    502,
    'FIRESTORE_WRITE_FAILED'
  );
}
