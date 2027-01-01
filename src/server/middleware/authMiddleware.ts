import type { NextFunction, Request, Response } from 'express';
import { verifyFirebaseIdToken } from '../config/firebaseAdmin.ts';
import {
  getServerPermissionsForRole,
  serverRoleHasPermission,
  type Permission,
  type UserRole,
} from '../config/permissions.ts';
import {
  resolveMembershipForVerifiedUser,
  type FirmSummary,
} from '../services/membershipService.ts';
import { AppError } from '../utils/errors.ts';

export interface AuthenticatedContext {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  token: string;
  displayName: string | null;
  firmId: string | null;
  firmName: string | null;
  firmRegistrationNo: string | null;
  firmFinancialYear: string | null;
  firmOfficeSummary: string | null;
  ownedFirmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
  availableFirms: FirmSummary[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
    }

    const decoded = await verifyFirebaseIdToken(token);
    req.auth = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      emailVerified: decoded.email_verified === true,
      token,
      displayName: typeof decoded.name === 'string' ? decoded.name : null,
      firmId: null,
      firmName: null,
      firmRegistrationNo: null,
      firmFinancialYear: null,
      firmOfficeSummary: null,
      ownedFirmId: null,
      role: null,
      clientId: null,
      active: false,
      permissions: [],
      availableFirms: [],
    };
    next();
  } catch (error) {
    next(error);
  }
}

export async function attachFirmMembership(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.auth) {
      throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
    }

    // Unverified accounts never receive firm membership details or permissions.
    if (!req.auth.emailVerified) {
      req.auth = {
        ...req.auth,
        firmId: null,
        firmName: null,
        firmRegistrationNo: null,
        firmFinancialYear: null,
        firmOfficeSummary: null,
        ownedFirmId: null,
        role: null,
        clientId: null,
        active: false,
        permissions: [],
        availableFirms: [],
      };
      next();
      return;
    }

    const membership = await resolveMembershipForVerifiedUser(req.auth.uid, req.auth.token);
    req.auth = {
      ...req.auth,
      displayName: membership.displayName ?? req.auth.displayName,
      firmId: membership.firmId,
      firmName: membership.firmName,
      firmRegistrationNo: membership.firmRegistrationNo,
      firmFinancialYear: membership.firmFinancialYear,
      firmOfficeSummary: membership.firmOfficeSummary,
      ownedFirmId: membership.ownedFirmId,
      role: membership.role,
      clientId: membership.clientId,
      active: membership.active,
      permissions: membership.active ? getServerPermissionsForRole(membership.role) : [],
      availableFirms: membership.availableFirms,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireVerifiedEmail(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
    return;
  }
  if (!req.auth.emailVerified) {
    next(new AppError('Verified email address required.', 403, 'EMAIL_NOT_VERIFIED'));
    return;
  }
  next();
}

export function requireActiveFirmMember(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
    return;
  }
  if (!req.auth.emailVerified) {
    next(new AppError('Verified email address required.', 403, 'EMAIL_NOT_VERIFIED'));
    return;
  }
  if (!req.auth.active || !req.auth.firmId || !req.auth.role) {
    next(new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED'));
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth || !req.auth.active || !req.auth.role) {
      next(new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED'));
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(new AppError('Insufficient role privileges for this action.', 403, 'FORBIDDEN_ROLE'));
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth || !req.auth.active || !req.auth.role) {
      next(new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED'));
      return;
    }
    if (!serverRoleHasPermission(req.auth.role, permission)) {
      next(new AppError('Missing required permission for this action.', 403, 'FORBIDDEN_PERMISSION'));
      return;
    }
    next();
  };
}

export function buildSafeAuthDiag(auth: AuthenticatedContext): Record<string, string | boolean | null> {
  return {
    role: auth.role,
    emailVerified: auth.emailVerified,
    active: auth.active,
    hasFirmId: Boolean(auth.firmId),
    firmDocResolved: Boolean(auth.firmName && auth.firmId && auth.firmName !== auth.firmId),
    firmIdLen: auth.firmId ? String(auth.firmId.length) : null,
    firmIdValid: auth.firmId ? /^[a-zA-Z0-9_-]{1,128}$/.test(auth.firmId) : false,
    uidValid: /^[a-zA-Z0-9_-]{1,128}$/.test(auth.uid),
  };
}
