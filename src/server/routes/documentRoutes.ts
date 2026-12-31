import express, { Router } from 'express';
import { serverConfig } from '../config/env.ts';
import {
  archiveDocumentHandler,
  deleteDocumentHandler,
  downloadDocumentHandler,
  getDocumentHandler,
  getDocumentHistoryHandler,
  getDocumentVersionsHandler,
  listClientDocumentsHandler,
  listDocumentsHandler,
  listRequirementDocumentsHandler,
  previewDocumentHandler,
  signedUrlDocumentHandler,
  storageStatusHandler,
  uploadDocumentHandler,
  workspaceDocumentsHandler,
} from '../controllers/documentController.ts';
import {
  attachFirmMembership,
  requireActiveFirmMember,
  requireAuth,
  requirePermission,
  requireRole,
} from '../middleware/authMiddleware.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

export const documentRouter = Router();

// Allow reading slightly above the configured limit so our validator returns a structured 413 error.
const rawUploadParser = express.raw({
  type: ['application/pdf', 'image/jpeg', 'image/png', 'application/octet-stream'],
  limit: serverConfig.maxDocumentUploadBytes + 1024 * 64,
});

// Authenticated storage configuration readiness check (never leaks credentials)
documentRouter.get(
  '/documents/storage-status',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(storageStatusHandler)
);

// Upload validated binary linked to a valid requirement
documentRouter.post(
  '/documents/upload',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  requirePermission('documents:upload'),
  rawUploadParser,
  asyncHandler(uploadDocumentHandler)
);

// Client workspace documents (strictly scoped to caller's verified clientId)
documentRouter.get(
  '/workspace/documents',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('client'),
  requirePermission('workspace:client'),
  asyncHandler(workspaceDocumentsHandler)
);

// List documents across firm (scoped by role & client assignment)
documentRouter.get(
  '/documents',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('documents:view'),
  asyncHandler(listDocumentsHandler)
);

// List documents by client
documentRouter.get(
  '/clients/:clientId/documents',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(listClientDocumentsHandler)
);

// List documents by requirement
documentRouter.get(
  '/requirements/:requirementId/documents',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(listRequirementDocumentsHandler)
);

// Single document metadata, history, versions
documentRouter.get(
  '/documents/:documentId',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(getDocumentHandler)
);
documentRouter.get(
  '/documents/:documentId/history',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(getDocumentHistoryHandler)
);
documentRouter.get(
  '/documents/:documentId/versions',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(getDocumentVersionsHandler)
);

// Secure authenticated binary download & inline preview (zero public Storage URLs)
documentRouter.get(
  '/documents/:documentId/download',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(downloadDocumentHandler)
);
documentRouter.get(
  '/documents/:documentId/preview',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(previewDocumentHandler)
);
documentRouter.get(
  '/documents/:documentId/signed-url',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(signedUrlDocumentHandler)
);

// Archive (Partner/Manager) and permanent delete (Partner only)
documentRouter.post(
  '/documents/:documentId/archive',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager'),
  requirePermission('requirements:manage'),
  asyncHandler(archiveDocumentHandler)
);
documentRouter.delete(
  '/documents/:documentId',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner'),
  requirePermission('settings:manage'),
  asyncHandler(deleteDocumentHandler)
);
