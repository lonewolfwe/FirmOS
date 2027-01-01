import type { Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';
import {
  getDocumentOcr,
  listOcrQueue,
  processDocumentOcr,
  saveOcrReview,
} from '../services/ocrService.ts';

function readQueryString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

export async function getDocumentOcrHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const ocr = await getDocumentOcr(req.auth, documentId);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ ocr });
}

export async function processDocumentOcrHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const retry = Boolean(req.body?.retry === true);
  const ocr = await processDocumentOcr(req.auth, documentId, { retry });
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ ocr });
}

export async function retryDocumentOcrHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const ocr = await processDocumentOcr(req.auth, documentId, { retry: true });
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ ocr });
}

export async function saveOcrReviewHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const documentId = String(req.params.documentId ?? '');
  const body = (req.body ?? {}) as Record<string, unknown>;

  let fieldCorrections: Record<string, string | null> | undefined;
  if (body.fieldCorrections && typeof body.fieldCorrections === 'object' && !Array.isArray(body.fieldCorrections)) {
    fieldCorrections = {};
    for (const [k, v] of Object.entries(body.fieldCorrections as Record<string, unknown>)) {
      if (typeof k !== 'string' || k.length > 64) continue;
      if (v === null || typeof v === 'string') {
        fieldCorrections[k] = v;
      }
    }
  }

  const ocr = await saveOcrReview(req.auth, documentId, {
    fieldCorrections,
    manualDocumentType:
      body.manualDocumentType === null || typeof body.manualDocumentType === 'string'
        ? body.manualDocumentType
        : undefined,
    reviewerNotes: typeof body.reviewerNotes === 'string' ? body.reviewerNotes : undefined,
    reason: typeof body.reason === 'string' ? body.reason : undefined,
    markReviewed: body.markReviewed === true,
  });

  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ ocr });
}

export async function listOcrQueueHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const ocrStatus = readQueryString(req.query.ocrStatus);
  const documents = await listOcrQueue(req.auth, ocrStatus);
  res.setHeader('Cache-Control', 'private, no-store');
  res.status(200).json({ documents });
}
