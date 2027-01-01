import crypto from 'node:crypto';
import type { AuthenticatedContext } from '../middleware/authMiddleware.ts';
import { AppError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';
import { maskPanNumber, redactAadhaarNumbers } from '../utils/ocrMasking.ts';
import type {
  DocumentOcrRecord,
  OcrBankTransaction,
  OcrCorrectionEntry,
  OcrDocumentType,
  OcrExtractedField,
  OcrPageResult,
  OcrProcessingStatus,
} from '../../types/ocr.ts';
import { OCR_DOCUMENT_TYPES } from '../../types/ocr.ts';
import { classifyDocumentText } from './documentClassifier.ts';
import { getDocumentDetail, listDocuments, type DocumentRecord } from './documentService.ts';
import { extractStructuredFields } from './fieldExtractors.ts';
import {
  commitFirestoreWrites,
  encodeFields,
  getDocumentResourceName,
  getFirestoreDoc,
  readBool,
  readNumber,
  readString,
  readTimestamp,
  type FirestoreDocument,
  type FirestoreWrite,
} from './firestoreRestClient.ts';
import { OCR_ENGINE_NAME, OCR_ENGINE_VERSION, runDocumentOcrEngine } from './ocrEngine.ts';
import { downloadObjectFromStorage } from './storageService.ts';

const OCR_DOC_ID = 'latest';
const STALE_PROCESSING_MS = 3 * 60 * 1000;
const MAX_CORRECTIONS_HISTORY = 80;
const VALID_DOC_TYPES = new Set<string>(OCR_DOCUMENT_TYPES);
const VALID_STATUSES = new Set<string>([
  'pending',
  'processing',
  'completed',
  'failed',
  'needs_review',
]);

// Process-level concurrency guard preventing duplicate simultaneous OCR runs for the same document.
const activeOcrJobs = new Set<string>();

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function serverTimestampTransforms(...fieldPaths: string[]) {
  return fieldPaths.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME' as const,
  }));
}

function parseJsonArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function truncateJsonArray<T>(items: T[], maxBytes: number): string {
  let copy = items;
  let encoded = JSON.stringify(copy);
  while (encoded.length > maxBytes && copy.length > 0) {
    copy = copy.slice(0, Math.max(0, copy.length - Math.ceil(copy.length * 0.25)));
    encoded = JSON.stringify(copy);
  }
  return encoded;
}

function assertStaffReviewerAccess(auth: AuthenticatedContext): void {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (auth.role === 'client') {
    throw new AppError(
      'Only authorized CA firm members can run OCR or modify extracted data.',
      403,
      'FORBIDDEN_ROLE'
    );
  }
}

function mapOcrDoc(doc: FirestoreDocument, fallbackFirmId: string): DocumentOcrRecord {
  const rawStatus = readString(doc, 'status');
  const rawDetected = readString(doc, 'detectedDocumentType');
  const rawManual = readString(doc, 'manualDocumentType');

  return {
    ocrId: readString(doc, 'ocrId') ?? OCR_DOC_ID,
    firmId: readString(doc, 'firmId') ?? fallbackFirmId,
    clientId: readString(doc, 'clientId') ?? '',
    requirementId: readString(doc, 'requirementId') ?? '',
    documentId: readString(doc, 'documentId') ?? '',
    status: (rawStatus && VALID_STATUSES.has(rawStatus)
      ? rawStatus
      : 'pending') as OcrProcessingStatus,
    engineName: readString(doc, 'engineName') ?? OCR_ENGINE_NAME,
    engineVersion: readString(doc, 'engineVersion') ?? OCR_ENGINE_VERSION,
    detectedDocumentType: (rawDetected && VALID_DOC_TYPES.has(rawDetected)
      ? rawDetected
      : 'Other / Unknown') as OcrDocumentType,
    classificationConfidence: readNumber(doc, 'classificationConfidence') ?? 0,
    manualDocumentType:
      rawManual && VALID_DOC_TYPES.has(rawManual) ? (rawManual as OcrDocumentType) : null,
    overallConfidence: readNumber(doc, 'overallConfidence') ?? 0,
    totalPageCount: readNumber(doc, 'totalPageCount') ?? 0,
    processedPageCount: readNumber(doc, 'processedPageCount') ?? 0,
    truncatedPages: readBool(doc, 'truncatedPages'),
    attemptCount: readNumber(doc, 'attemptCount') ?? 0,
    extractedText: readString(doc, 'extractedText') ?? '',
    pages: parseJsonArray<OcrPageResult>(readString(doc, 'pagesJson')),
    fields: parseJsonArray<OcrExtractedField>(readString(doc, 'fieldsJson')),
    transactions: parseJsonArray<OcrBankTransaction>(readString(doc, 'transactionsJson')),
    corrections: parseJsonArray<OcrCorrectionEntry>(readString(doc, 'correctionsJson')),
    reviewerNotes: readString(doc, 'reviewerNotes') ?? '',
    errorMessage: readString(doc, 'errorMessage'),
    lastReviewedBy: readString(doc, 'lastReviewedBy'),
    lastReviewedByName: readString(doc, 'lastReviewedByName'),
    lastReviewedAt: readTimestamp(doc, 'lastReviewedAt'),
    startedAt: readTimestamp(doc, 'startedAt'),
    completedAt: readTimestamp(doc, 'completedAt'),
    processedBy: readString(doc, 'processedBy'),
    createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
    updatedAt: readTimestamp(doc, 'updatedAt') ?? doc.updateTime ?? '',
  };
}

function redactRecordForClientRole(record: DocumentOcrRecord): DocumentOcrRecord {
  return {
    ...record,
    extractedText: redactAadhaarNumbers(record.extractedText),
    fields: record.fields.map((field) => {
      if (field.sensitive && field.key.toLowerCase().includes('pan')) {
        const masked = maskPanNumber(field.value);
        return {
          ...field,
          value: masked,
          originalOcrValue: maskPanNumber(field.originalOcrValue),
          maskedValue: masked,
          permanentlyMasked: true,
        };
      }
      return field;
    }),
  };
}

async function writeOcrAuditHistoryBestEffort(
  auth: AuthenticatedContext,
  detail: DocumentRecord,
  action: 'ocr_started' | 'ocr_completed' | 'ocr_failed' | 'ocr_reviewed' | 'ocr_corrected' | 'ocr_retried',
  summary: string
): Promise<void> {
  if (!auth.firmId || !auth.role) return;
  try {
    const historyId = generateId('dhist');
    const activityId = generateId('act');
    await commitFirestoreWrites(
      [
        {
          update: {
            name: getDocumentResourceName(
              `firms/${auth.firmId}/documents/${detail.documentId}/history/${historyId}`
            ),
            fields: encodeFields({
              historyId,
              firmId: auth.firmId,
              clientId: detail.clientId,
              requirementId: detail.requirementId,
              documentId: detail.documentId,
              actorId: auth.uid,
              actorName: auth.displayName ?? auth.email ?? 'FirmOS User',
              actorRole: auth.role,
              action,
              summary: summary.slice(0, 500),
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
              action: action.replace(/_/g, ' '),
              // Never log extracted text or sensitive identifiers in activity logs.
              subject: `${detail.originalFileName} (${detail.documentId})`.slice(0, 240),
              category: detail.category,
            }),
          },
          updateTransforms: serverTimestampTransforms('createdAt'),
          currentDocument: { exists: false },
        },
      ],
      auth.token
    );
  } catch {
    // Audit logging must not crash OCR state updates.
  }
}

export async function getDocumentOcr(
  auth: AuthenticatedContext,
  documentId: string
): Promise<DocumentOcrRecord | null> {
  // Reuses Phase 7 RBAC, firm isolation, staff assignment, and client ownership checks.
  const detail = await getDocumentDetail(auth, documentId);
  const ocrDoc = await getFirestoreDoc(
    `firms/${auth.firmId}/documents/${detail.documentId}/ocr/${OCR_DOC_ID}`,
    auth.token
  );
  if (!ocrDoc?.fields) return null;
  const record = mapOcrDoc(ocrDoc, auth.firmId!);
  return auth.role === 'client' ? redactRecordForClientRole(record) : record;
}

export async function processDocumentOcr(
  auth: AuthenticatedContext,
  documentId: string,
  options?: { retry?: boolean }
): Promise<DocumentOcrRecord> {
  assertStaffReviewerAccess(auth);
  const detail = await getDocumentDetail(auth, documentId);
  const firmId = auth.firmId!;
  const lockKey = `${firmId}/${detail.documentId}`;
  const isRetry = Boolean(options?.retry);

  if (activeOcrJobs.has(lockKey)) {
    throw new AppError(
      'OCR processing is already running for this document. Please wait for it to finish.',
      409,
      'OCR_ALREADY_PROCESSING'
    );
  }

  const ocrPath = `firms/${firmId}/documents/${detail.documentId}/ocr/${OCR_DOC_ID}`;
  const docPath = `firms/${firmId}/documents/${detail.documentId}`;
  let nextAttemptCount = (detail.ocrAttemptCount ?? 0) + 1;
  let jobStarted = false;

  activeOcrJobs.add(lockKey);
  try {
    const existingDoc = await getFirestoreDoc(ocrPath, auth.token);
    const existing = existingDoc?.fields ? mapOcrDoc(existingDoc, firmId) : null;

    if (existing) {
      if (existing.status === 'processing') {
        const startedMs = existing.startedAt ? Date.parse(existing.startedAt) : 0;
        const isFresh = startedMs > 0 && Date.now() - startedMs < STALE_PROCESSING_MS;
        if (isFresh) {
          throw new AppError(
            'OCR processing is already in progress for this document.',
            409,
            'OCR_ALREADY_PROCESSING'
          );
        }
      }
      if (
        !isRetry &&
        (existing.status === 'completed' || existing.status === 'needs_review')
      ) {
        throw new AppError(
          'OCR has already completed for this document. Use Retry OCR to re-process it.',
          409,
          'OCR_ALREADY_COMPLETED'
        );
      }
    }

    nextAttemptCount = (existing?.attemptCount ?? detail.ocrAttemptCount ?? 0) + 1;
    jobStarted = true;
    const startedAtIso = new Date().toISOString();
    // 1. Mark document & OCR record as Processing before downloading binary.
    const startOcrFields: Record<string, unknown> = {
      ocrId: OCR_DOC_ID,
      firmId,
      clientId: detail.clientId,
      documentId: detail.documentId,
      status: 'processing',
      engineName: OCR_ENGINE_NAME,
      engineVersion: OCR_ENGINE_VERSION,
      attemptCount: nextAttemptCount,
      processedBy: auth.uid,
    };
    if (detail.requirementId) startOcrFields.requirementId = detail.requirementId;

    const startWrites: FirestoreWrite[] = [
      {
        update: {
          name: getDocumentResourceName(ocrPath),
          fields: encodeFields(startOcrFields),
        },
        updateMask: existing
          ? {
              fieldPaths: [
                'status',
                'engineName',
                'engineVersion',
                'attemptCount',
                'processedBy',
                'errorMessage',
                'startedAt',
                'updatedAt',
              ],
            }
          : undefined,
        updateTransforms: existing
          ? serverTimestampTransforms('startedAt', 'updatedAt')
          : serverTimestampTransforms('startedAt', 'createdAt', 'updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(docPath),
          fields: encodeFields({
            ocrStatus: 'processing',
            ocrAttemptCount: nextAttemptCount,
            ocrErrorMessage: '',
          }),
        },
        updateMask: {
          fieldPaths: ['ocrStatus', 'ocrAttemptCount', 'ocrErrorMessage', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
    ];
    await commitFirestoreWrites(startWrites, auth.token);
    await writeOcrAuditHistoryBestEffort(
      auth,
      detail,
      isRetry ? 'ocr_retried' : 'ocr_started',
      isRetry
        ? `Retried OCR extraction (attempt #${nextAttemptCount}).`
        : `Started OCR extraction (attempt #${nextAttemptCount}).`
    );

    // 2. Download binary exclusively through authorized tenant-scoped storagePath.
    const binaryBuffer = await downloadObjectFromStorage(detail.storagePath);

    // 3. Run real open-source OCR / digital PDF text extraction.
    const engineResult = await runDocumentOcrEngine({
      buffer: binaryBuffer,
      mimeType: detail.mimeType,
      maxPages: 15,
      timeoutMs: 90000,
    });

    // 4. Classify document type honestly (returns 'Other / Unknown' when confidence is low).
    const classification = classifyDocumentText(engineResult.combinedText, {
      requirementTitle: detail.requirementTitle,
      documentType: detail.documentType,
    });

    // 5. Extract structured fields (null for missing/unreadable values; never invents data).
    const extraction = extractStructuredFields(
      classification.documentType,
      engineResult.combinedText,
      engineResult.averageConfidence
    );

    const populatedCount = extraction.fields.filter((f) => f.value !== null).length;
    const completeness =
      extraction.fields.length === 0 ? 0 : populatedCount / extraction.fields.length;
    const hasPageWarnings = engineResult.pages.some((p) => p.warnings.length > 0);

    const finalStatus: OcrProcessingStatus =
      classification.documentType === 'Other / Unknown' ||
      extraction.overallConfidence < 70 ||
      engineResult.truncatedPages ||
      hasPageWarnings ||
      completeness < 0.4
        ? 'needs_review'
        : 'completed';

    const pagesJson = truncateJsonArray(engineResult.pages, 115000);
    const fieldsJson = truncateJsonArray(extraction.fields, 75000);
    const transactionsJson = truncateJsonArray(extraction.transactions, 75000);

    // Preserve previous reviewer notes & manual correction history across retries?
    // Keep prior corrections log so nothing is silently lost!
    const preservedCorrections = existing?.corrections ?? [];
    const correctionsJson = truncateJsonArray(preservedCorrections, 55000);

    const doneFields: Record<string, unknown> = {
      status: finalStatus,
      engineName: engineResult.engineName,
      engineVersion: engineResult.engineVersion,
      detectedDocumentType: classification.documentType,
      classificationConfidence: classification.confidence,
      overallConfidence: extraction.overallConfidence,
      totalPageCount: engineResult.totalPageCount,
      processedPageCount: engineResult.processedPageCount,
      truncatedPages: engineResult.truncatedPages,
      attemptCount: nextAttemptCount,
      extractedText: engineResult.combinedText.slice(0, 54000),
      pagesJson,
      fieldsJson,
      transactionsJson,
      correctionsJson,
      errorMessage: '',
      processedBy: auth.uid,
    };

    const doneWrites: FirestoreWrite[] = [
      {
        update: {
          name: getDocumentResourceName(ocrPath),
          fields: encodeFields(doneFields),
        },
        updateMask: {
          fieldPaths: [
            'status',
            'engineName',
            'engineVersion',
            'detectedDocumentType',
            'classificationConfidence',
            'overallConfidence',
            'totalPageCount',
            'processedPageCount',
            'truncatedPages',
            'attemptCount',
            'extractedText',
            'pagesJson',
            'fieldsJson',
            'transactionsJson',
            'correctionsJson',
            'errorMessage',
            'processedBy',
            'completedAt',
            'updatedAt',
          ],
        },
        updateTransforms: serverTimestampTransforms('completedAt', 'updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(docPath),
          fields: encodeFields({
            ocrStatus: finalStatus,
            ocrDetectedType: classification.documentType,
            ocrConfidence: extraction.overallConfidence,
            ocrNeedsReview: finalStatus === 'needs_review',
            ocrAttemptCount: nextAttemptCount,
            ocrErrorMessage: '',
          }),
        },
        updateMask: {
          fieldPaths: [
            'ocrStatus',
            'ocrDetectedType',
            'ocrConfidence',
            'ocrNeedsReview',
            'ocrAttemptCount',
            'ocrLastProcessedAt',
            'ocrErrorMessage',
            'updatedAt',
          ],
        },
        // IMPORTANT: Never auto-verify documentStatus or requirement status here!
        updateTransforms: serverTimestampTransforms('ocrLastProcessedAt', 'updatedAt'),
      },
    ];
    await commitFirestoreWrites(doneWrites, auth.token);

    logger.info('OCR processing completed', {
      documentId: detail.documentId,
      status: finalStatus,
      detectedType: classification.documentType,
      pagesProcessed: engineResult.processedPageCount,
      confidence: extraction.overallConfidence,
    });

    await writeOcrAuditHistoryBestEffort(
      auth,
      detail,
      'ocr_completed',
      `OCR ${finalStatus === 'needs_review' ? 'completed (Needs Review)' : 'completed'}: detected "${classification.documentType}" (${extraction.overallConfidence}% confidence, ${engineResult.processedPageCount}/${engineResult.totalPageCount} page(s)).`
    );

    const nowIso = new Date().toISOString();
    return {
      ocrId: OCR_DOC_ID,
      firmId,
      clientId: detail.clientId,
      requirementId: detail.requirementId,
      documentId: detail.documentId,
      status: finalStatus,
      engineName: engineResult.engineName,
      engineVersion: engineResult.engineVersion,
      detectedDocumentType: classification.documentType,
      classificationConfidence: classification.confidence,
      manualDocumentType: existing?.manualDocumentType ?? null,
      overallConfidence: extraction.overallConfidence,
      totalPageCount: engineResult.totalPageCount,
      processedPageCount: engineResult.processedPageCount,
      truncatedPages: engineResult.truncatedPages,
      attemptCount: nextAttemptCount,
      extractedText: engineResult.combinedText.slice(0, 54000),
      pages: engineResult.pages,
      fields: extraction.fields,
      transactions: extraction.transactions,
      corrections: preservedCorrections,
      reviewerNotes: existing?.reviewerNotes ?? '',
      errorMessage: null,
      lastReviewedBy: existing?.lastReviewedBy ?? null,
      lastReviewedByName: existing?.lastReviewedByName ?? null,
      lastReviewedAt: existing?.lastReviewedAt ?? null,
      startedAt: startedAtIso,
      completedAt: nowIso,
      processedBy: auth.uid,
      createdAt: existing?.createdAt ?? startedAtIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    if (!jobStarted) {
      throw err;
    }
    const safeErrorMsg = (
      err instanceof AppError
        ? err.message
        : 'OCR processing failed due to an unexpected engine error.'
    ).slice(0, 480);

    logger.warn('OCR processing failed', {
      documentId: detail.documentId,
      code: err instanceof AppError ? err.code : 'OCR_ERROR',
    });

    // Never delete the original document in Supabase Storage on OCR failure.
    try {
      await commitFirestoreWrites(
        [
          {
            update: {
              name: getDocumentResourceName(ocrPath),
              fields: encodeFields({
                status: 'failed',
                errorMessage: safeErrorMsg,
                attemptCount: nextAttemptCount,
                processedBy: auth.uid,
              }),
            },
            updateMask: {
              fieldPaths: ['status', 'errorMessage', 'attemptCount', 'processedBy', 'updatedAt'],
            },
            updateTransforms: serverTimestampTransforms('updatedAt'),
          },
          {
            update: {
              name: getDocumentResourceName(docPath),
              fields: encodeFields({
                ocrStatus: 'failed',
                ocrNeedsReview: true,
                ocrAttemptCount: nextAttemptCount,
                ocrErrorMessage: safeErrorMsg,
              }),
            },
            updateMask: {
              fieldPaths: [
                'ocrStatus',
                'ocrNeedsReview',
                'ocrAttemptCount',
                'ocrLastProcessedAt',
                'ocrErrorMessage',
                'updatedAt',
              ],
            },
            updateTransforms: serverTimestampTransforms('ocrLastProcessedAt', 'updatedAt'),
          },
        ],
        auth.token
      );
      await writeOcrAuditHistoryBestEffort(
        auth,
        detail,
        'ocr_failed',
        `OCR failed on attempt #${nextAttemptCount}: ${safeErrorMsg}`.slice(0, 500)
      );
    } catch {
      // Do not mask the primary OCR error.
    }

    if (err instanceof AppError) throw err;
    throw new AppError(safeErrorMsg, 500, 'OCR_ENGINE_FAILED');
  } finally {
    activeOcrJobs.delete(lockKey);
  }
}

export interface SaveOcrReviewInput {
  fieldCorrections?: Record<string, string | null>;
  manualDocumentType?: string | null;
  reviewerNotes?: string;
  reason?: string;
  markReviewed?: boolean;
}

export async function saveOcrReview(
  auth: AuthenticatedContext,
  documentId: string,
  input: SaveOcrReviewInput
): Promise<DocumentOcrRecord> {
  assertStaffReviewerAccess(auth);
  const detail = await getDocumentDetail(auth, documentId);
  const firmId = auth.firmId!;
  const ocrPath = `firms/${firmId}/documents/${detail.documentId}/ocr/${OCR_DOC_ID}`;
  const docPath = `firms/${firmId}/documents/${detail.documentId}`;

  const ocrDoc = await getFirestoreDoc(ocrPath, auth.token);
  if (!ocrDoc?.fields) {
    throw new AppError(
      'Run OCR on this document before saving extracted field corrections.',
      404,
      'OCR_NOT_FOUND'
    );
  }

  const existing = mapOcrDoc(ocrDoc, firmId);
  const actorName = auth.displayName ?? auth.email ?? 'Firm Reviewer';
  const nowIso = new Date().toISOString();
  const reason = (input.reason ?? 'Manual CA review correction').trim().slice(0, 300);

  const newCorrections: OcrCorrectionEntry[] = [];
  const updatedFields = existing.fields.map((field) => {
    if (!input.fieldCorrections || !(field.key in input.fieldCorrections)) {
      return field;
    }
    // Never allow rewriting permanently masked Aadhaar digits into plaintext accidentally.
    if (field.permanentlyMasked && field.key === 'aadhaarNumberMasked') {
      return field;
    }
    const rawNew = input.fieldCorrections[field.key];
    const normalizedNew =
      typeof rawNew === 'string' && rawNew.trim().length > 0
        ? redactAadhaarNumbers(rawNew.trim()).slice(0, 240)
        : null;
    if (normalizedNew === field.value) return field;

    newCorrections.push({
      correctionId: generateId('corr'),
      fieldKey: field.key,
      fieldLabel: field.label,
      previousValue: field.value,
      newValue: normalizedNew,
      actorId: auth.uid,
      actorName,
      actorRole: auth.role!,
      reason,
      correctedAt: nowIso,
    });

    return {
      ...field,
      // Always preserve originalOcrValue untouched!
      value: normalizedNew,
      editedBy: auth.uid,
      editedByName: actorName,
      editedAt: nowIso,
    };
  });

  let nextManualType = existing.manualDocumentType;
  if (input.manualDocumentType !== undefined) {
    const trimmedType = typeof input.manualDocumentType === 'string' ? input.manualDocumentType.trim() : '';
    if (trimmedType && VALID_DOC_TYPES.has(trimmedType) && trimmedType !== nextManualType) {
      newCorrections.push({
        correctionId: generateId('corr'),
        fieldKey: 'documentType',
        fieldLabel: 'Document Type',
        previousValue: nextManualType ?? existing.detectedDocumentType,
        newValue: trimmedType,
        actorId: auth.uid,
        actorName,
        actorRole: auth.role!,
        reason,
        correctedAt: nowIso,
      });
      nextManualType = trimmedType as OcrDocumentType;
    }
  }

  const combinedCorrections = [...newCorrections, ...existing.corrections].slice(
    0,
    MAX_CORRECTIONS_HISTORY
  );
  const nextNotes =
    typeof input.reviewerNotes === 'string'
      ? redactAadhaarNumbers(input.reviewerNotes.trim()).slice(0, 2000)
      : existing.reviewerNotes;

  const nextStatus: OcrProcessingStatus = input.markReviewed
    ? 'completed'
    : existing.status;
  const hasAnyCorrections = combinedCorrections.length > 0;

  const updateFields: Record<string, unknown> = {
    status: nextStatus,
    fieldsJson: truncateJsonArray(updatedFields, 75000),
    correctionsJson: truncateJsonArray(combinedCorrections, 55000),
    reviewerNotes: nextNotes,
    lastReviewedBy: auth.uid,
    lastReviewedByName: actorName,
  };
  if (nextManualType) updateFields.manualDocumentType = nextManualType;

  const updateMaskPaths = [
    'status',
    'fieldsJson',
    'correctionsJson',
    'reviewerNotes',
    'lastReviewedBy',
    'lastReviewedByName',
    'lastReviewedAt',
    'updatedAt',
  ];
  if (nextManualType) updateMaskPaths.push('manualDocumentType');

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(ocrPath),
          fields: encodeFields(updateFields),
        },
        updateMask: { fieldPaths: updateMaskPaths },
        updateTransforms: serverTimestampTransforms('lastReviewedAt', 'updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(docPath),
          fields: encodeFields({
            ocrStatus: nextStatus,
            ocrDetectedType: nextManualType ?? existing.detectedDocumentType,
            ocrNeedsReview: nextStatus === 'needs_review',
            ocrHasManualCorrections: hasAnyCorrections,
          }),
        },
        updateMask: {
          fieldPaths: [
            'ocrStatus',
            'ocrDetectedType',
            'ocrNeedsReview',
            'ocrHasManualCorrections',
            'updatedAt',
          ],
        },
        // IMPORTANT: Saving OCR corrections NEVER auto-verifies the document!
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
    ],
    auth.token
  );

  await writeOcrAuditHistoryBestEffort(
    auth,
    detail,
    newCorrections.length > 0 ? 'ocr_corrected' : 'ocr_reviewed',
    newCorrections.length > 0
      ? `Saved ${newCorrections.length} manual OCR correction(s) (${newCorrections.map((c) => c.fieldLabel).join(', ')}).`.slice(0, 500)
      : 'Reviewed OCR extraction results and updated reviewer notes.'
  );

  return {
    ...existing,
    status: nextStatus,
    manualDocumentType: nextManualType,
    fields: updatedFields,
    corrections: combinedCorrections,
    reviewerNotes: nextNotes,
    lastReviewedBy: auth.uid,
    lastReviewedByName: actorName,
    lastReviewedAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function listOcrQueue(
  auth: AuthenticatedContext,
  ocrStatus?: string
): Promise<DocumentRecord[]> {
  assertStaffReviewerAccess(auth);
  return listDocuments(auth, {
    includeArchived: false,
    latestOnly: true,
    ocrStatus: ocrStatus && ocrStatus !== 'all' ? ocrStatus : undefined,
  });
}

/**
 * Fires OCR asynchronously after a staff/partner/manager upload without blocking
 * or failing the HTTP upload response.
 */
export function triggerBackgroundOcrForStaffUpload(
  auth: AuthenticatedContext,
  documentId: string
): void {
  if (!auth.role || auth.role === 'client') return;
  setImmediate(() => {
    processDocumentOcr(auth, documentId, { retry: false }).catch(() => {
      // Errors are safely recorded on the OCR document inside processDocumentOcr.
    });
  });
}
