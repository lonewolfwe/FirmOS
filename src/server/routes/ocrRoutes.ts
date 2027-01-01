import { Router } from 'express';
import {
  getDocumentOcrHandler,
  listOcrQueueHandler,
  processDocumentOcrHandler,
  retryDocumentOcrHandler,
  saveOcrReviewHandler,
} from '../controllers/ocrController.ts';
import {
  attachFirmMembership,
  requireActiveFirmMember,
  requireAuth,
  requirePermission,
  requireRole,
} from '../middleware/authMiddleware.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

export const ocrRouter = Router();

// Queue of firm/assigned documents for OCR review (CA staff/manager/partner only)
ocrRouter.get(
  '/ocr/queue',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('documents:view'),
  asyncHandler(listOcrQueueHandler)
);

// Fetch OCR extraction results (scoped strictly by firm, client, and staff assignment)
ocrRouter.get(
  '/documents/:documentId/ocr',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(getDocumentOcrHandler)
);

// Start OCR processing (authorized CA firm members only)
ocrRouter.post(
  '/documents/:documentId/ocr/process',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('documents:view'),
  asyncHandler(processDocumentOcrHandler)
);

// Retry OCR processing explicitly (authorized CA firm members only)
ocrRouter.post(
  '/documents/:documentId/ocr/retry',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('documents:view'),
  asyncHandler(retryDocumentOcrHandler)
);

// Save manual CA review corrections while preserving original OCR values (never auto-verifies)
ocrRouter.patch(
  '/documents/:documentId/ocr/review',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('documents:view'),
  asyncHandler(saveOcrReviewHandler)
);
