import type { Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';

export async function getAuthMeHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  }

  res.status(200).json({
    uid: req.auth.uid,
    email: req.auth.email,
    emailVerified: req.auth.emailVerified,
    displayName: req.auth.displayName ?? req.auth.email ?? 'FirmOS User',
    firmId: req.auth.firmId,
    firmName: req.auth.firmName,
    firmRegistrationNo: req.auth.firmRegistrationNo,
    firmFinancialYear: req.auth.firmFinancialYear,
    firmOfficeSummary: req.auth.firmOfficeSummary,
    ownedFirmId: req.auth.ownedFirmId,
    role: req.auth.role,
    clientId: req.auth.clientId,
    active: req.auth.active,
    permissions: req.auth.permissions,
    availableFirms: req.auth.availableFirms,
  });
}

export async function verifyTokenHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  }

  res.status(200).json({
    authenticated: true,
    uid: req.auth.uid,
    email: req.auth.email,
    emailVerified: req.auth.emailVerified,
  });
}
