import type { Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';
import {
  archiveDocument,
  deleteDocument,
  downloadDocumentBinary,
  getDocumentDetail,
  getDocumentHistory,
  getDocumentSignedUrl,
  getDocumentStorageStatus,
  getDocumentVersions,
  listDocuments,
  listDocumentsByClient,
  listDocumentsByRequirement,
  uploadDocument,
} from '../services/documentService.ts';
import { triggerBackgroundOcrForStaffUpload } from '../services/ocrService.ts';

function readQueryString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

function readHeaderString(req: Request, headerName: string): string {
  const raw = req.header(headerName);
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export async function storageStatusHandler(_req: Request, res: Response): Promise<void> {
  const status = await getDocumentStorageStatus();
  res.status(200).json({ storage: status });
}

export async function uploadDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');

  const requirementId =
    readHeaderString(req, 'x-requirement-id') || readQueryString(req.query.requirementId) || '';
  const rawFileName =
    readHeaderString(req, 'x-file-name') || readQueryString(req.query.fileName) || '';
  const declaredMimeType =
    readHeaderString(req, 'x-declared-mime-type') ||
    req.header('content-type') ||
    null;
  const replaceDocumentId = readHeaderString(req, 'x-replace-document-id') || null;
  const note = readHeaderString(req, 'x-document-note');

  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

  const document = await uploadDocument(req.auth, {
    requirementId,
    rawFileName,
    declaredMimeType,
    replaceDocumentId,
    note,
    buffer,
  });

  // Non-blocking OCR start for authorized CA staff uploads (client uploads queue as Pending).
  if (req.auth.role && req.auth.role !== 'client') {
    triggerBackgroundOcrForStaffUpload(req.auth, document.documentId);
  }

  res.status(201).json({ document });
}

export async function listDocumentsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documents = await listDocuments(req.auth, {
    clientId: readQueryString(req.query.clientId),
    requirementId: readQueryString(req.query.requirementId),
    documentType: readQueryString(req.query.documentType),
    category: readQueryString(req.query.category),
    financialPeriod: readQueryString(req.query.financialPeriod),
    status: readQueryString(req.query.status),
    ocrStatus: readQueryString(req.query.ocrStatus),
    dateFrom: readQueryString(req.query.dateFrom),
    dateTo: readQueryString(req.query.dateTo),
    includeArchived: req.query.includeArchived === 'true',
    latestOnly: req.query.latestOnly === 'true',
  });
  res.status(200).json({ documents });
}

export async function listClientDocumentsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const clientId = String(req.params.clientId ?? '');
  const documents = await listDocumentsByClient(req.auth, clientId, {
    includeArchived: req.query.includeArchived === 'true',
    latestOnly: req.query.latestOnly === 'true',
  });
  res.status(200).json({ documents });
}

export async function listRequirementDocumentsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirementId = String(req.params.requirementId ?? '');
  const documents = await listDocumentsByRequirement(req.auth, requirementId);
  res.status(200).json({ documents });
}

export async function getDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const document = await getDocumentDetail(req.auth, documentId, {
    recordView: req.query.recordView === 'true',
  });
  res.status(200).json({ document });
}

export async function getDocumentHistoryHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const history = await getDocumentHistory(req.auth, documentId);
  res.status(200).json({ history });
}

export async function getDocumentVersionsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const versions = await getDocumentVersions(req.auth, documentId);
  res.status(200).json({ versions });
}

export async function downloadDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const file = await downloadDocumentBinary(req.auth, documentId, 'download');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `${file.disposition}; filename="${file.fileName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).send(file.buffer);
}

export async function previewDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const file = await downloadDocumentBinary(req.auth, documentId, 'preview');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `${file.disposition}; filename="${file.fileName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).send(file.buffer);
}

export async function signedUrlDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const modeParam = readQueryString(req.query.mode);
  const mode: 'preview' | 'download' = modeParam === 'preview' ? 'preview' : 'download';
  const result = await getDocumentSignedUrl(req.auth, documentId, mode);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json(result);
}

export async function archiveDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const document = await archiveDocument(req.auth, documentId, reason);
  res.status(200).json({ document });
}

export async function deleteDocumentHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const result = await deleteDocument(req.auth, documentId);
  res.status(200).json(result);
}

export async function workspaceDocumentsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  if (!req.auth.clientId) {
    throw new AppError('Client workspace assignment is required.', 403, 'CLIENT_WORKSPACE_REQUIRED');
  }
  const documents = await listDocumentsByClient(req.auth, req.auth.clientId, {
    includeArchived: false,
  });
  res.status(200).json({ documents });
}
