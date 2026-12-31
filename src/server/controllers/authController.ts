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
    role: req.auth.role,
    clientId: req.auth.clientId,
    active: req.auth.active,
    permissions: req.auth.permissions,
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
