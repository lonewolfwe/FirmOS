import crypto from 'node:crypto';
import { buildSafeAuthDiag, type AuthenticatedContext } from '../middleware/authMiddleware.ts';
import { serverConfig } from '../config/env.ts';
import { serverRoleHasPermission, type UserRole } from '../config/permissions.ts';
import { AppError } from '../utils/errors.ts';
import {
  buildSafeStoragePath,
  validateUploadedDocument,
  type AllowedDocumentMimeType,
} from '../utils/fileValidation.ts';
import {
  commitFirestoreWrites,
  encodeFields,
  getDocumentIdFromName,
  getDocumentResourceName,
  getFirestoreDoc,
  listFirestoreCollection,
  readBool,
  readNumber,
  readString,
  readTimestamp,
  runFirestoreQuery,
  type FirestoreDocument,
  type FirestoreWrite,
} from './firestoreRestClient.ts';
import { isValidFirestoreId } from './membershipService.ts';
import { listFirmClients } from './onboardingService.ts';
import {
  createSignedDownloadUrl,
  deleteObjectFromStorage,
  downloadObjectFromStorage,
  getStorageStatus,
  uploadObjectToStorage,
  type StorageConfigurationStatus,
} from './storageService.ts';

export type DocumentLifecycleStatus =
  | 'pending'
  | 'received'
  | 'processing'
  | 'verified'
  | 'flagged'
  | 'rejected';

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
  category: 'GST' | 'Direct Tax' | 'Audit' | 'ROC';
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
  documentStatus: DocumentLifecycleStatus;
  status: DocumentLifecycleStatus;
  version: number;
  isLatestVersion: boolean;
  previousDocumentId: string | null;
  replacedByDocumentId: string | null;
  note: string;
  archived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  archiveReason: string;
  ocrStatus: 'pending' | 'processing' | 'completed' | 'failed' | 'needs_review' | null;
  ocrDetectedType: string | null;
  ocrConfidence: number | null;
  ocrNeedsReview: boolean;
  ocrHasManualCorrections: boolean;
  ocrAttemptCount: number;
  ocrLastProcessedAt: string | null;
  ocrErrorMessage: string | null;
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

export interface DocumentListFilters {
  clientId?: string;
  requirementId?: string;
  documentType?: string;
  category?: string;
  financialPeriod?: string;
  status?: string;
  ocrStatus?: string;
  dateFrom?: string;
  dateTo?: string;
  includeArchived?: boolean;
  latestOnly?: boolean;
}

const VALID_CATEGORIES = new Set(['GST', 'Direct Tax', 'Audit', 'ROC']);
const VALID_STATUSES = new Set([
  'pending',
  'received',
  'processing',
  'verified',
  'flagged',
  'rejected',
]);
const VALID_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const VALID_ROLES = new Set(['partner', 'manager', 'staff', 'client']);
const VALID_HISTORY_ACTIONS = new Set([
  'uploaded',
  'upload_failed',
  'viewed',
  'downloaded',
  'replaced',
  'archived',
  'deleted',
  'ocr_started',
  'ocr_completed',
  'ocr_failed',
  'ocr_reviewed',
  'ocr_corrected',
  'ocr_retried',
]);
const VALID_OCR_STATUSES = new Set([
  'pending',
  'processing',
  'completed',
  'failed',
  'needs_review',
]);

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function serverTimestampTransforms(...fieldPaths: string[]) {
  return fieldPaths.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME' as const,
  }));
}

function sanitizeHeaderFileName(fileName: string): string {
  return fileName.replace(/[\r\n"\\]/g, '_').slice(0, 180) || 'document';
}

function mapDocumentDoc(doc: FirestoreDocument, fallbackFirmId: string): DocumentRecord {
  const rawCategory = readString(doc, 'category');
  const rawMime = readString(doc, 'mimeType');
  const rawStatus = readString(doc, 'documentStatus') ?? readString(doc, 'status');
  const rawRole = readString(doc, 'uploadedByRole');
  const size = readNumber(doc, 'fileSize') ?? readNumber(doc, 'sizeBytes') ?? 0;
  const storagePath = readString(doc, 'storagePath') ?? readString(doc, 'storageKey') ?? '';
  const originalFileName = readString(doc, 'originalFileName') ?? readString(doc, 'fileName') ?? '';
  const status = (rawStatus && VALID_STATUSES.has(rawStatus)
    ? rawStatus
    : 'received') as DocumentLifecycleStatus;

  return {
    documentId: readString(doc, 'documentId') ?? getDocumentIdFromName(doc.name),
    firmId: readString(doc, 'firmId') ?? fallbackFirmId,
    clientId: readString(doc, 'clientId') ?? '',
    clientName: readString(doc, 'clientName') ?? '',
    requirementId: readString(doc, 'requirementId') ?? '',
    requirementTitle: readString(doc, 'requirementTitle') ?? '',
    documentType: readString(doc, 'documentType') ?? '',
    financialPeriod: readString(doc, 'financialPeriod') ?? '',
    category: (rawCategory && VALID_CATEGORIES.has(rawCategory)
      ? rawCategory
      : 'GST') as DocumentRecord['category'],
    originalFileName,
    fileName: readString(doc, 'fileName') ?? originalFileName,
    storagePath,
    storageKey: readString(doc, 'storageKey') ?? storagePath,
    mimeType: (rawMime && VALID_MIMES.has(rawMime)
      ? rawMime
      : 'application/pdf') as AllowedDocumentMimeType,
    fileSize: size,
    sizeBytes: size,
    sha256: readString(doc, 'sha256') ?? '',
    uploadedBy: readString(doc, 'uploadedBy') ?? '',
    uploadedByName: readString(doc, 'uploadedByName') ?? '',
    uploadedByRole: (rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'client') as UserRole,
    uploadedAt:
      readTimestamp(doc, 'uploadedAt') ??
      readTimestamp(doc, 'createdAt') ??
      doc.createTime ??
      '',
    documentStatus: status,
    status,
    version: readNumber(doc, 'version') ?? 1,
    isLatestVersion: doc.fields?.isLatestVersion ? readBool(doc, 'isLatestVersion') : true,
    previousDocumentId: readString(doc, 'previousDocumentId'),
    replacedByDocumentId: readString(doc, 'replacedByDocumentId'),
    note: readString(doc, 'note') ?? '',
    archived: readBool(doc, 'archived'),
    archivedAt: readTimestamp(doc, 'archivedAt'),
    archivedBy: readString(doc, 'archivedBy'),
    archiveReason: readString(doc, 'archiveReason') ?? '',
    ocrStatus: (() => {
      const raw = readString(doc, 'ocrStatus');
      return raw && VALID_OCR_STATUSES.has(raw) ? (raw as DocumentRecord['ocrStatus']) : null;
    })(),
    ocrDetectedType: readString(doc, 'ocrDetectedType'),
    ocrConfidence: readNumber(doc, 'ocrConfidence'),
    ocrNeedsReview: readBool(doc, 'ocrNeedsReview'),
    ocrHasManualCorrections: readBool(doc, 'ocrHasManualCorrections'),
    ocrAttemptCount: readNumber(doc, 'ocrAttemptCount') ?? 0,
    ocrLastProcessedAt: readTimestamp(doc, 'ocrLastProcessedAt'),
    ocrErrorMessage: readString(doc, 'ocrErrorMessage'),
    createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
    updatedAt: readTimestamp(doc, 'updatedAt') ?? doc.updateTime ?? '',
  };
}

function mapDocumentHistoryDoc(
  doc: FirestoreDocument,
  fallbackFirmId: string
): DocumentHistoryRecord {
  const rawRole = readString(doc, 'actorRole');
  const rawAction = readString(doc, 'action');
  return {
    historyId: readString(doc, 'historyId') ?? getDocumentIdFromName(doc.name),
    firmId: readString(doc, 'firmId') ?? fallbackFirmId,
    clientId: readString(doc, 'clientId') ?? '',
    requirementId: readString(doc, 'requirementId') ?? '',
    documentId: readString(doc, 'documentId') ?? '',
    actorId: readString(doc, 'actorId') ?? '',
    actorName: readString(doc, 'actorName') ?? '',
    actorRole: (rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'client') as UserRole,
    action: (rawAction && VALID_HISTORY_ACTIONS.has(rawAction)
      ? rawAction
      : 'uploaded') as DocumentHistoryAction,
    summary: readString(doc, 'summary') ?? '',
    version: readNumber(doc, 'version') ?? 1,
    createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
  };
}

async function logActivityBestEffort(
  auth: AuthenticatedContext,
  input: {
    clientId?: string;
    action: string;
    subject: string;
    category: 'GST' | 'Direct Tax' | 'Audit' | 'ROC' | 'Account';
  }
): Promise<void> {
  if (!auth.firmId || !auth.role) return;
  try {
    const activityId = generateId('act');
    const fields: Record<string, unknown> = {
      activityLogId: activityId,
      firmId: auth.firmId,
      actorId: auth.uid,
      actorType: auth.role === 'client' ? 'client' : 'staff',
      action: input.action.slice(0, 120),
      subject: input.subject.slice(0, 240),
      category: input.category,
    };
    if (input.clientId && isValidFirestoreId(input.clientId)) {
      fields.clientId = input.clientId;
    }
    await commitFirestoreWrites(
      [
        {
          update: {
            name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
            fields: encodeFields(fields),
          },
          updateTransforms: serverTimestampTransforms('createdAt'),
          currentDocument: { exists: false },
        },
      ],
      auth.token
    );
  } catch {
    // Best-effort audit log; never mask the primary result or error.
  }
}

async function recordDocumentHistoryBestEffort(
  auth: AuthenticatedContext,
  doc: DocumentRecord,
  action: DocumentHistoryAction,
  summary: string
): Promise<void> {
  if (!auth.firmId || !auth.role) return;
  try {
    const historyId = generateId('dhist');
    await commitFirestoreWrites(
      [
        {
          update: {
            name: getDocumentResourceName(
              `firms/${auth.firmId}/documents/${doc.documentId}/history/${historyId}`
            ),
            fields: encodeFields({
              historyId,
              firmId: auth.firmId,
              clientId: doc.clientId,
              requirementId: doc.requirementId,
              documentId: doc.documentId,
              actorId: auth.uid,
              actorName: auth.displayName ?? auth.email ?? 'FirmOS User',
              actorRole: auth.role,
              action,
              summary: summary.slice(0, 500),
              version: doc.version,
            }),
          },
          updateTransforms: serverTimestampTransforms('createdAt'),
          currentDocument: { exists: false },
        },
      ],
      auth.token
    );
  } catch {
    // Best-effort audit trail for view/download actions.
  }
}

async function getStaffAssignedClientIds(auth: AuthenticatedContext): Promise<Set<string>> {
  const clients = await listFirmClients(auth);
  return new Set(clients.map((c) => c.clientId));
}

function applyDocumentFilters(
  docs: DocumentRecord[],
  filters: DocumentListFilters
): DocumentRecord[] {
  return docs
    .filter((doc) => {
      if (!filters.includeArchived && doc.archived) return false;
      if (filters.latestOnly && !doc.isLatestVersion) return false;
      if (filters.clientId && filters.clientId !== 'all' && doc.clientId !== filters.clientId) {
        return false;
      }
      if (
        filters.requirementId &&
        filters.requirementId !== 'all' &&
        doc.requirementId !== filters.requirementId
      ) {
        return false;
      }
      if (
        filters.documentType &&
        filters.documentType !== 'all' &&
        doc.documentType.toLowerCase() !== filters.documentType.toLowerCase()
      ) {
        return false;
      }
      if (filters.category && filters.category !== 'all' && doc.category !== filters.category) {
        return false;
      }
      if (
        filters.financialPeriod &&
        filters.financialPeriod !== 'all' &&
        doc.financialPeriod.toLowerCase() !== filters.financialPeriod.toLowerCase()
      ) {
        return false;
      }
      if (filters.status && filters.status !== 'all' && doc.documentStatus !== filters.status) {
        return false;
      }
      if (filters.ocrStatus && filters.ocrStatus !== 'all') {
        const effectiveOcr = doc.ocrStatus ?? 'pending';
        if (effectiveOcr !== filters.ocrStatus) return false;
      }
      const dateOnly = (doc.uploadedAt || doc.createdAt || '').slice(0, 10);
      if (filters.dateFrom && dateOnly && dateOnly < filters.dateFrom) return false;
      if (filters.dateTo && dateOnly && dateOnly > filters.dateTo) return false;
      return true;
    })
    .sort((a, b) => (b.uploadedAt || b.createdAt || '').localeCompare(a.uploadedAt || a.createdAt || ''));
}

export async function getDocumentStorageStatus(): Promise<StorageConfigurationStatus> {
  return getStorageStatus({ probeBucket: true });
}

export interface UploadDocumentInput {
  requirementId: string;
  rawFileName: string;
  declaredMimeType?: string | null;
  replaceDocumentId?: string | null;
  note?: string;
  buffer: Buffer;
}

export async function uploadDocument(
  auth: AuthenticatedContext,
  input: UploadDocumentInput
): Promise<DocumentRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'documents:upload')) {
    throw new AppError('You do not have permission to upload documents.', 403, 'FORBIDDEN_PERMISSION');
  }

  const requirementId = cleanText(input.requirementId, 128);
  if (!requirementId || !isValidFirestoreId(requirementId)) {
    throw new AppError(
      'A valid linked document requirement is required before uploading a file.',
      400,
      'REQUIREMENT_REQUIRED'
    );
  }

  // Load requirement inside the authenticated user's firm only (never trust client firmId/clientId).
  const reqDoc = await getFirestoreDoc(
    `firms/${auth.firmId}/requirements/${requirementId}`,
    auth.token
  );
  if (!reqDoc?.fields) {
    throw new AppError(
      'The specified document requirement was not found in your firm.',
      404,
      'REQUIREMENT_NOT_FOUND'
    );
  }

  const clientId = readString(reqDoc, 'clientId') ?? '';
  const clientName = readString(reqDoc, 'clientName') ?? '';
  const requirementTitle = readString(reqDoc, 'title') ?? '';
  const requirementCategory = (readString(reqDoc, 'category') ?? 'GST') as DocumentRecord['category'];
  const documentType = readString(reqDoc, 'documentType') ?? requirementTitle;
  const financialPeriod = readString(reqDoc, 'financialPeriod') ?? readString(reqDoc, 'engagement') ?? '';
  const reqStatus = (readString(reqDoc, 'status') ?? 'pending') as DocumentLifecycleStatus;
  const reqProcessingStatus = readString(reqDoc, 'processingStatus') ?? 'not_started';
  const reqCancelled = readBool(reqDoc, 'cancelled');
  const reqDocCount = readNumber(reqDoc, 'documentCount') ?? 0;

  // Enforce tenant & client ownership / assignment.
  if (auth.role === 'client') {
    if (!auth.clientId || clientId !== auth.clientId) {
      await logActivityBestEffort(auth, {
        clientId: auth.clientId ?? undefined,
        action: 'document upload failed',
        subject: 'Unauthorized upload attempt against another client requirement.',
        category: requirementCategory,
      });
      throw new AppError(
        'You can only upload documents against your own client requirements.',
        403,
        'FORBIDDEN_CLIENT'
      );
    }
  } else if (auth.role === 'staff') {
    const assignedIds = await getStaffAssignedClientIds(auth);
    const assignedToReq =
      readString(reqDoc, 'assignedTo') === auth.uid ||
      readString(reqDoc, 'assignedUserId') === auth.uid ||
      readString(reqDoc, 'createdBy') === auth.uid;
    if (!assignedIds.has(clientId) && !assignedToReq) {
      throw new AppError(
        'You are not assigned to this client or requirement.',
        403,
        'FORBIDDEN_ASSIGNMENT'
      );
    }
  }

  if (reqCancelled) {
    throw new AppError(
      'Documents cannot be uploaded against a cancelled requirement.',
      400,
      'REQUIREMENT_CANCELLED'
    );
  }

  if (reqStatus === 'verified') {
    throw new AppError(
      'This requirement has already been manually verified and cannot be overwritten. Contact your CA firm if a revised filing is required.',
      409,
      'REQUIREMENT_ALREADY_VERIFIED'
    );
  }

  // Validate file extension, size, magic bytes, structure, and MIME consistency.
  let validated;
  try {
    validated = validateUploadedDocument({
      rawFileName: input.rawFileName,
      declaredMimeType: input.declaredMimeType,
      buffer: input.buffer,
      maxBytes: serverConfig.maxDocumentUploadBytes,
    });
  } catch (err) {
    await logActivityBestEffort(auth, {
      clientId,
      action: 'document upload failed',
      subject: `Rejected file for ${requirementTitle || requirementId}: ${
        err instanceof AppError ? err.code : 'VALIDATION_ERROR'
      }`,
      category: requirementCategory,
    });
    throw err;
  }

  // Determine version / replacement metadata without silently overwriting prior files.
  const replaceDocumentId = input.replaceDocumentId
    ? cleanText(input.replaceDocumentId, 128)
    : null;
  let previousDoc: DocumentRecord | null = null;
  let nextVersion = 1;

  if (replaceDocumentId) {
    if (!isValidFirestoreId(replaceDocumentId)) {
      throw new AppError('Invalid replacement document ID.', 400, 'VALIDATION_ERROR');
    }
    const prevFirestoreDoc = await getFirestoreDoc(
      `firms/${auth.firmId}/documents/${replaceDocumentId}`,
      auth.token
    );
    if (!prevFirestoreDoc?.fields) {
      throw new AppError('Document to replace was not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    previousDoc = mapDocumentDoc(prevFirestoreDoc, auth.firmId);
    if (previousDoc.clientId !== clientId || previousDoc.requirementId !== requirementId) {
      throw new AppError(
        'Replacement document must belong to the same client and requirement.',
        400,
        'REPLACEMENT_MISMATCH'
      );
    }
    nextVersion = Math.max(previousDoc.version, 1) + 1;
  } else {
    // Check existing documents for this requirement to keep version numbering monotonic.
    const versionQueryField =
      auth.role === 'client'
        ? 'clientId'
        : auth.role === 'staff'
          ? 'uploadedBy'
          : 'requirementId';
    const versionQueryValue =
      auth.role === 'client'
        ? auth.clientId ?? clientId
        : auth.role === 'staff'
          ? auth.uid
          : requirementId;
    const existingDocs = await runFirestoreQuery(
      `firms/${auth.firmId}`,
      {
        from: [{ collectionId: 'documents' }],
        where: {
          fieldFilter: {
            field: { fieldPath: versionQueryField },
            op: 'EQUAL',
            value: { stringValue: versionQueryValue },
          },
        },
        limit: 100,
      },
      auth.token,
      buildSafeAuthDiag(auth)
    );
    const matching = existingDocs
      .map((d) => mapDocumentDoc(d, auth.firmId!))
      .filter((d) => d.clientId === clientId && d.requirementId === requirementId);
    if (matching.length > 0) {
      const maxVersion = Math.max(...matching.map((d) => d.version));
      nextVersion = maxVersion + 1;
      const latestHead = matching.find((d) => d.isLatestVersion && !d.archived);
      if (latestHead) {
        previousDoc = latestHead;
      }
    }
  }

  const documentId = generateId('doc');
  const storagePath = buildSafeStoragePath({
    firmId: auth.firmId,
    clientId,
    requirementId,
    documentId,
  });

  // Upload binary to private Supabase Storage BEFORE mutating Firestore or requirement status.
  try {
    await uploadObjectToStorage({
      storagePath,
      buffer: input.buffer,
      contentType: validated.mimeType,
      metadata: {
        firmId: auth.firmId,
        clientId,
        requirementId,
        documentId,
        sha256: validated.sha256,
        version: String(nextVersion),
      },
    });
  } catch (err) {
    await logActivityBestEffort(auth, {
      clientId,
      action: 'document upload failed',
      subject: `Storage failure for ${requirementTitle || requirementId}: ${
        err instanceof AppError ? err.code : 'STORAGE_ERROR'
      }`,
      category: requirementCategory,
    });
    throw err;
  }

  const actorName = auth.displayName ?? auth.email ?? 'FirmOS User';
  const note = cleanText(input.note, 500);
  const isReplacement = Boolean(previousDoc);
  const reqHistoryId = generateId('hist');
  const docHistoryId = generateId('dhist');
  const activityId = generateId('act');

  const docFields: Record<string, unknown> = {
    documentId,
    firmId: auth.firmId,
    clientId,
    clientName,
    requirementId,
    requirementTitle,
    documentType,
    financialPeriod,
    fileName: validated.originalFileName,
    originalFileName: validated.originalFileName,
    mimeType: validated.mimeType,
    sizeBytes: validated.sizeBytes,
    fileSize: validated.sizeBytes,
    category: requirementCategory,
    storageKey: storagePath,
    storagePath,
    sha256: validated.sha256,
    status: 'received',
    documentStatus: 'received',
    version: nextVersion,
    isLatestVersion: true,
    archived: false,
    ocrStatus: 'pending',
    ocrAttemptCount: 0,
    uploadedBy: auth.uid,
    uploadedByName: actorName,
    uploadedByRole: auth.role,
  };
  if (previousDoc) docFields.previousDocumentId = previousDoc.documentId;
  if (note) docFields.note = note;

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/documents/${documentId}`),
        fields: encodeFields(docFields),
      },
      updateTransforms: serverTimestampTransforms('uploadedAt', 'createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
  ];

  // Preserve previous version record and mark it superseded by the new documentId.
  if (previousDoc) {
    writes.push({
      update: {
        name: getDocumentResourceName(
          `firms/${auth.firmId}/documents/${previousDoc.documentId}`
        ),
        fields: encodeFields({
          isLatestVersion: false,
          replacedByDocumentId: documentId,
        }),
      },
      updateMask: {
        fieldPaths: ['isLatestVersion', 'replacedByDocumentId', 'updatedAt'],
      },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    });
  }

  // Advance requirement status to Received (never Verified, never downgrading Processing).
  const nextReqStatus: DocumentLifecycleStatus =
    reqStatus === 'processing' ? 'processing' : 'received';
  const nextReqProcessingStatus =
    reqProcessingStatus === 'completed' || reqProcessingStatus === 'processing'
      ? reqProcessingStatus
      : 'received';

  writes.push(
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}`),
        fields: encodeFields({
          status: nextReqStatus,
          processingStatus: nextReqProcessingStatus,
          latestDocumentId: documentId,
          lastSubmittedBy: auth.uid,
          lastSubmittedByName: actorName,
          documentCount: reqDocCount + 1,
        }),
      },
      updateMask: {
        fieldPaths: [
          'status',
          'processingStatus',
          'latestDocumentId',
          'lastSubmittedAt',
          'lastSubmittedBy',
          'lastSubmittedByName',
          'documentCount',
          'updatedAt',
        ],
      },
      updateTransforms: serverTimestampTransforms('lastSubmittedAt', 'updatedAt'),
    },
    {
      update: {
        name: getDocumentResourceName(
          `firms/${auth.firmId}/requirements/${requirementId}/history/${reqHistoryId}`
        ),
        fields: encodeFields({
          historyId: reqHistoryId,
          firmId: auth.firmId,
          clientId,
          requirementId,
          actorId: auth.uid,
          actorName,
          action: isReplacement ? 'document_replaced' : 'document_received',
          summary: isReplacement
            ? `Replaced submission with "${validated.originalFileName}" (v${nextVersion}).`
            : `Document "${validated.originalFileName}" uploaded (v${nextVersion}). Status updated to Received.`,
          previousStatus: reqStatus,
          nextStatus: nextReqStatus,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(
          `firms/${auth.firmId}/documents/${documentId}/history/${docHistoryId}`
        ),
        fields: encodeFields({
          historyId: docHistoryId,
          firmId: auth.firmId,
          clientId,
          requirementId,
          documentId,
          actorId: auth.uid,
          actorName,
          actorRole: auth.role,
          action: isReplacement ? 'replaced' : 'uploaded',
          summary: isReplacement
            ? `Uploaded replacement file "${validated.originalFileName}" (v${nextVersion}), superseding v${previousDoc!.version}.`
            : `Uploaded "${validated.originalFileName}" (v${nextVersion}) for ${requirementTitle}.`,
          version: nextVersion,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
        fields: encodeFields({
          activityLogId: activityId,
          firmId: auth.firmId,
          clientId,
          actorId: auth.uid,
          actorType: auth.role === 'client' ? 'client' : 'staff',
          action: isReplacement ? 'replaced document' : 'uploaded document',
          subject: `${validated.originalFileName} → ${requirementTitle || requirementId} (v${nextVersion})`,
          category: requirementCategory,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    }
  );

  try {
    await commitFirestoreWrites(writes, auth.token);
  } catch (err) {
    // Compensating rollback: remove orphaned Supabase Storage object if metadata commit fails.
    try {
      await deleteObjectFromStorage(storagePath);
    } catch {
      // Do not mask Firestore commit failure.
    }
    await logActivityBestEffort(auth, {
      clientId,
      action: 'document upload failed',
      subject: `Metadata commit failed for ${requirementTitle || requirementId}; rolled back stored object.`,
      category: requirementCategory,
    });
    throw err;
  }

  const nowIso = new Date().toISOString();
  return {
    documentId,
    firmId: auth.firmId,
    clientId,
    clientName,
    requirementId,
    requirementTitle,
    documentType,
    financialPeriod,
    category: requirementCategory,
    originalFileName: validated.originalFileName,
    fileName: validated.originalFileName,
    storagePath,
    storageKey: storagePath,
    mimeType: validated.mimeType,
    fileSize: validated.sizeBytes,
    sizeBytes: validated.sizeBytes,
    sha256: validated.sha256,
    uploadedBy: auth.uid,
    uploadedByName: actorName,
    uploadedByRole: auth.role,
    uploadedAt: nowIso,
    documentStatus: 'received',
    status: 'received',
    version: nextVersion,
    isLatestVersion: true,
    previousDocumentId: previousDoc?.documentId ?? null,
    replacedByDocumentId: null,
    note,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    archiveReason: '',
    ocrStatus: 'pending',
    ocrDetectedType: null,
    ocrConfidence: null,
    ocrNeedsReview: false,
    ocrHasManualCorrections: false,
    ocrAttemptCount: 0,
    ocrLastProcessedAt: null,
    ocrErrorMessage: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function listDocuments(
  auth: AuthenticatedContext,
  filters: DocumentListFilters = {}
): Promise<DocumentRecord[]> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }

  let docs: FirestoreDocument[] = [];

  if (auth.role === 'partner' || auth.role === 'manager') {
    if (filters.clientId && filters.clientId !== 'all') {
      if (!isValidFirestoreId(filters.clientId)) {
        throw new AppError('Invalid client ID.', 400, 'VALIDATION_ERROR');
      }
      docs = await runFirestoreQuery(
        `firms/${auth.firmId}`,
        {
          from: [{ collectionId: 'documents' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'clientId' },
              op: 'EQUAL',
              value: { stringValue: filters.clientId },
            },
          },
          limit: 200,
        },
        auth.token
      );
    } else if (filters.requirementId && filters.requirementId !== 'all') {
      if (!isValidFirestoreId(filters.requirementId)) {
        throw new AppError('Invalid requirement ID.', 400, 'VALIDATION_ERROR');
      }
      docs = await runFirestoreQuery(
        `firms/${auth.firmId}`,
        {
          from: [{ collectionId: 'documents' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'requirementId' },
              op: 'EQUAL',
              value: { stringValue: filters.requirementId },
            },
          },
          limit: 200,
        },
        auth.token
      );
    } else {
      docs = await listFirestoreCollection(
        `firms/${auth.firmId}/documents`,
        auth.token,
        200,
        buildSafeAuthDiag(auth)
      );
    }
  } else if (auth.role === 'staff') {
    const assignedClientIds = await getStaffAssignedClientIds(auth);
    if (filters.clientId && filters.clientId !== 'all' && !assignedClientIds.has(filters.clientId)) {
      throw new AppError(
        'You do not have permission to view documents for this client.',
        403,
        'FORBIDDEN_CLIENT'
      );
    }
    docs = await runFirestoreQuery(
      `firms/${auth.firmId}`,
      {
        from: [{ collectionId: 'documents' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'uploadedBy' },
            op: 'EQUAL',
            value: { stringValue: auth.uid },
          },
        },
        limit: 200,
      },
      auth.token,
      buildSafeAuthDiag(auth)
    );
  } else if (auth.role === 'client') {
    if (!auth.clientId) {
      throw new AppError('Active client workspace required.', 403, 'CLIENT_WORKSPACE_REQUIRED');
    }
    docs = await runFirestoreQuery(
      `firms/${auth.firmId}`,
      {
        from: [{ collectionId: 'documents' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'clientId' },
            op: 'EQUAL',
            value: { stringValue: auth.clientId },
          },
        },
        limit: 200,
      },
      auth.token
    );
  } else {
    throw new AppError('Insufficient role permissions.', 403, 'FORBIDDEN_ROLE');
  }

  const mapped = docs.map((d) => mapDocumentDoc(d, auth.firmId!));
  return applyDocumentFilters(mapped, filters);
}

export async function listDocumentsByClient(
  auth: AuthenticatedContext,
  clientId: string,
  filters: Omit<DocumentListFilters, 'clientId'> = {}
): Promise<DocumentRecord[]> {
  if (!isValidFirestoreId(clientId)) {
    throw new AppError('Invalid client ID.', 400, 'VALIDATION_ERROR');
  }
  if (auth.role === 'client' && clientId !== auth.clientId) {
    throw new AppError('You can only access your own client documents.', 403, 'FORBIDDEN_CLIENT');
  }
  return listDocuments(auth, { ...filters, clientId });
}

export async function listDocumentsByRequirement(
  auth: AuthenticatedContext,
  requirementId: string
): Promise<DocumentRecord[]> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!isValidFirestoreId(requirementId)) {
    throw new AppError('Invalid requirement ID.', 400, 'VALIDATION_ERROR');
  }

  const reqDoc = await getFirestoreDoc(
    `firms/${auth.firmId}/requirements/${requirementId}`,
    auth.token
  );
  if (!reqDoc?.fields) {
    throw new AppError('Requirement not found in your firm.', 404, 'REQUIREMENT_NOT_FOUND');
  }
  const clientId = readString(reqDoc, 'clientId') ?? '';

  if (auth.role === 'client' && clientId !== auth.clientId) {
    throw new AppError('You do not have permission to view these documents.', 403, 'FORBIDDEN_CLIENT');
  }
  if (auth.role === 'staff') {
    const assigned = await getStaffAssignedClientIds(auth);
    const assignedToReq =
      readString(reqDoc, 'assignedTo') === auth.uid ||
      readString(reqDoc, 'assignedUserId') === auth.uid ||
      readString(reqDoc, 'createdBy') === auth.uid;
    if (!assigned.has(clientId) && !assignedToReq) {
      throw new AppError('You do not have permission to view these documents.', 403, 'FORBIDDEN_ASSIGNMENT');
    }
  }

  const docs = await runFirestoreQuery(
    `firms/${auth.firmId}`,
    {
      from: [{ collectionId: 'documents' }],
      where: {
        fieldFilter: {
          field: {
            fieldPath: auth.role === 'staff' ? 'uploadedBy' : 'requirementId',
          },
          op: 'EQUAL',
          value: {
            stringValue: auth.role === 'staff' ? auth.uid : requirementId,
          },
        },
      },
      limit: 100,
    },
    auth.token,
    buildSafeAuthDiag(auth)
  );

  return docs
    .map((d) => mapDocumentDoc(d, auth.firmId!))
    .filter((d) => d.clientId === clientId && d.requirementId === requirementId)
    .sort((a, b) => b.version - a.version);
}

export async function getDocumentDetail(
  auth: AuthenticatedContext,
  documentId: string,
  options?: { recordView?: boolean }
): Promise<DocumentRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!isValidFirestoreId(documentId)) {
    throw new AppError('Invalid document ID.', 400, 'VALIDATION_ERROR');
  }

  const doc = await getFirestoreDoc(`firms/${auth.firmId}/documents/${documentId}`, auth.token);
  if (!doc?.fields) {
    throw new AppError('Document not found or access denied.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const mapped = mapDocumentDoc(doc, auth.firmId);

  if (auth.role === 'client' && mapped.clientId !== auth.clientId) {
    throw new AppError('You do not have permission to view this document.', 403, 'FORBIDDEN_CLIENT');
  }
  if (auth.role === 'staff' && mapped.uploadedBy !== auth.uid) {
    const assignedIds = await getStaffAssignedClientIds(auth);
    if (!assignedIds.has(mapped.clientId)) {
      throw new AppError('You do not have permission to view this document.', 403, 'FORBIDDEN_ASSIGNMENT');
    }
  }

  if (options?.recordView) {
    await recordDocumentHistoryBestEffort(
      auth,
      mapped,
      'viewed',
      `Viewed document metadata for "${mapped.originalFileName}".`
    );
  }

  return mapped;
}

export async function getDocumentHistory(
  auth: AuthenticatedContext,
  documentId: string
): Promise<DocumentHistoryRecord[]> {
  await getDocumentDetail(auth, documentId);
  const docs = await listFirestoreCollection(
    `firms/${auth.firmId}/documents/${documentId}/history`,
    auth.token,
    100
  );
  return docs
    .map((d) => mapDocumentHistoryDoc(d, auth.firmId!))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function getDocumentVersions(
  auth: AuthenticatedContext,
  documentId: string
): Promise<DocumentRecord[]> {
  const detail = await getDocumentDetail(auth, documentId);
  if (!detail.requirementId) return [detail];
  return listDocumentsByRequirement(auth, detail.requirementId);
}

export async function downloadDocumentBinary(
  auth: AuthenticatedContext,
  documentId: string,
  mode: 'preview' | 'download'
): Promise<{
  buffer: Buffer;
  mimeType: AllowedDocumentMimeType;
  fileName: string;
  disposition: 'inline' | 'attachment';
}> {
  const detail = await getDocumentDetail(auth, documentId);
  if (detail.archived && auth.role === 'client') {
    throw new AppError('This document has been archived.', 404, 'DOCUMENT_ARCHIVED');
  }

  const buffer = await downloadObjectFromStorage(detail.storagePath);

  await recordDocumentHistoryBestEffort(
    auth,
    detail,
    mode === 'preview' ? 'viewed' : 'downloaded',
    mode === 'preview'
      ? `Previewed "${detail.originalFileName}" (v${detail.version}).`
      : `Downloaded "${detail.originalFileName}" (v${detail.version}).`
  );
  await logActivityBestEffort(auth, {
    clientId: detail.clientId,
    action: mode === 'preview' ? 'viewed document' : 'downloaded document',
    subject: `${detail.originalFileName} (v${detail.version})`,
    category: detail.category,
  });

  return {
    buffer,
    mimeType: detail.mimeType,
    fileName: sanitizeHeaderFileName(detail.originalFileName),
    disposition: mode === 'preview' ? 'inline' : 'attachment',
  };
}

export async function getDocumentSignedUrl(
  auth: AuthenticatedContext,
  documentId: string,
  mode: 'preview' | 'download'
): Promise<{
  url: string;
  expiresInSeconds: number;
  expiresAt: string;
  mode: 'preview' | 'download';
  fileName: string;
  mimeType: AllowedDocumentMimeType;
}> {
  const detail = await getDocumentDetail(auth, documentId);
  if (detail.archived && auth.role === 'client') {
    throw new AppError('This document has been archived.', 404, 'DOCUMENT_ARCHIVED');
  }

  const safeFileName = sanitizeHeaderFileName(detail.originalFileName);
  const signed = await createSignedDownloadUrl({
    storagePath: detail.storagePath,
    fileName: safeFileName,
    mode,
  });

  await recordDocumentHistoryBestEffort(
    auth,
    detail,
    mode === 'preview' ? 'viewed' : 'downloaded',
    mode === 'preview'
      ? `Issued short-lived preview link for "${detail.originalFileName}" (v${detail.version}).`
      : `Issued short-lived download link for "${detail.originalFileName}" (v${detail.version}).`
  );
  await logActivityBestEffort(auth, {
    clientId: detail.clientId,
    action: mode === 'preview' ? 'viewed document' : 'downloaded document',
    subject: `${detail.originalFileName} (v${detail.version})`,
    category: detail.category,
  });

  return {
    url: signed.url,
    expiresInSeconds: signed.expiresInSeconds,
    expiresAt: signed.expiresAt,
    mode,
    fileName: safeFileName,
    mimeType: detail.mimeType,
  };
}

export async function archiveDocument(
  auth: AuthenticatedContext,
  documentId: string,
  reason?: string
): Promise<DocumentRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'requirements:manage')) {
    throw new AppError('Only Partners and Managers can archive documents.', 403, 'FORBIDDEN_PERMISSION');
  }

  const detail = await getDocumentDetail(auth, documentId);
  if (detail.archived) return detail;

  const archiveReason = cleanText(reason, 500) || 'Archived by firm administrator.';
  const historyId = generateId('dhist');
  const activityId = generateId('act');
  const actorName = auth.displayName ?? auth.email ?? 'Firm Administrator';

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/documents/${documentId}`),
          fields: encodeFields({
            archived: true,
            archivedBy: auth.uid,
            archiveReason,
          }),
        },
        updateMask: {
          fieldPaths: ['archived', 'archivedAt', 'archivedBy', 'archiveReason', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('archivedAt', 'updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(
            `firms/${auth.firmId}/documents/${documentId}/history/${historyId}`
          ),
          fields: encodeFields({
            historyId,
            firmId: auth.firmId,
            clientId: detail.clientId,
            requirementId: detail.requirementId,
            documentId,
            actorId: auth.uid,
            actorName,
            actorRole: auth.role,
            action: 'archived',
            summary: `Archived "${detail.originalFileName}". Reason: ${archiveReason}`.slice(0, 500),
            version: detail.version,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt'),
        currentDocument: { exists: false },
      },
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
          fields: encodeFields({
            activityLogId: activityId,
            firmId: auth.firmId,
            clientId: detail.clientId,
            actorId: auth.uid,
            actorType: 'staff',
            action: 'archived document',
            subject: `${detail.originalFileName} (${detail.clientName || detail.clientId})`,
            category: detail.category,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt'),
        currentDocument: { exists: false },
      },
    ],
    auth.token
  );

  const nowIso = new Date().toISOString();
  return {
    ...detail,
    archived: true,
    archivedAt: nowIso,
    archivedBy: auth.uid,
    archiveReason,
    updatedAt: nowIso,
  };
}

export async function deleteDocument(
  auth: AuthenticatedContext,
  documentId: string
): Promise<{ deleted: true; documentId: string }> {
  if (!auth.firmId || auth.role !== 'partner') {
    throw new AppError('Only Firm Partners can permanently delete documents.', 403, 'FORBIDDEN_PERMISSION');
  }

  const detail = await getDocumentDetail(auth, documentId);

  // Remove binary first if storage is ready; propagate storage errors honestly.
  await deleteObjectFromStorage(detail.storagePath);

  const activityId = generateId('act');
  await commitFirestoreWrites(
    [
      {
        delete: getDocumentResourceName(`firms/${auth.firmId}/documents/${documentId}`),
      },
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
          fields: encodeFields({
            activityLogId: activityId,
            firmId: auth.firmId,
            clientId: detail.clientId,
            actorId: auth.uid,
            actorType: 'staff',
            action: 'deleted document',
            subject: `${detail.originalFileName} (v${detail.version})`,
            category: detail.category,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt'),
        currentDocument: { exists: false },
      },
    ],
    auth.token
  );

  return { deleted: true, documentId };
}

export async function getClientWorkspaceDocuments(
  auth: AuthenticatedContext
): Promise<DocumentRecord[]> {
  if (!auth.firmId || auth.role !== 'client' || !auth.clientId) {
    throw new AppError(
      'An active client workspace assignment is required.',
      403,
      'CLIENT_WORKSPACE_REQUIRED'
    );
  }
  return listDocuments(auth, {
    clientId: auth.clientId,
    includeArchived: false,
  });
}
