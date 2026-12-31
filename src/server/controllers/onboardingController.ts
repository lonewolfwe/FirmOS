import type { Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';
import {
  acceptInvitationToken,
  cancelFirmInvitation,
  createFirmClient,
  createFirmInvitation,
  getClientWorkspaceSummary,
  getCurrentFirmDetails,
  listFirmClients,
  listFirmInvitations,
  listFirmMembers,
  registerFirmAndPartner,
  resendFirmInvitation,
  switchActiveFirm,
  updateCurrentFirmDetails,
  updateFirmMember,
} from '../services/onboardingService.ts';
import type { UserRole } from '../config/permissions.ts';

function extractRequestOrigin(req: Request): string | null {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && /^https?:\/\//i.test(origin)) {
    return origin;
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const forwardedHost = req.headers['x-forwarded-host'] ?? req.headers.host;
  if (typeof forwardedHost === 'string' && forwardedHost.length > 0) {
    const proto = typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : 'https';
    return `${proto}://${forwardedHost.split(',')[0].trim()}`;
  }
  return null;
}

export async function registerFirmHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const result = await registerFirmAndPartner(req.auth, req.body ?? {});
  res.status(result.alreadyProvisioned ? 200 : 201).json(result);
}

export async function getCurrentFirmHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const result = await getCurrentFirmDetails(req.auth);
  res.status(200).json(result);
}

export async function updateCurrentFirmHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const result = await updateCurrentFirmDetails(req.auth, req.body ?? {});
  res.status(200).json(result);
}

export async function switchFirmHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const firmId = typeof req.body?.firmId === 'string' ? req.body.firmId : '';
  const result = await switchActiveFirm(req.auth, firmId);
  res.status(200).json(result);
}

export async function listMembersHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const members = await listFirmMembers(req.auth);
  res.status(200).json({ members });
}

export async function updateMemberHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const memberId = String(req.params.memberId ?? '');
  const result = await updateFirmMember(req.auth, memberId, req.body ?? {});
  res.status(200).json(result);
}

export async function listInvitationsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const invitations = await listFirmInvitations(req.auth);
  res.status(200).json({ invitations });
}

export async function createInvitationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const result = await createFirmInvitation(
    req.auth,
    {
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      inviteeName: typeof req.body?.inviteeName === 'string' ? req.body.inviteeName : undefined,
      role: req.body?.role as UserRole,
      clientId: typeof req.body?.clientId === 'string' ? req.body.clientId : null,
      clientName: typeof req.body?.clientName === 'string' ? req.body.clientName : null,
    },
    extractRequestOrigin(req)
  );
  res.status(201).json(result);
}

export async function resendInvitationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const invitationId = String(req.params.invitationId ?? '');
  const result = await resendFirmInvitation(req.auth, invitationId, extractRequestOrigin(req));
  res.status(200).json(result);
}

export async function cancelInvitationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const invitationId = String(req.params.invitationId ?? '');
  const result = await cancelFirmInvitation(req.auth, invitationId);
  res.status(200).json(result);
}

export async function acceptInvitationHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  const result = await acceptInvitationToken(req.auth, token);
  res.status(200).json(result);
}

export async function listClientsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const clients = await listFirmClients(req.auth);
  res.status(200).json({ clients });
}

export async function createClientHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const result = await createFirmClient(req.auth, req.body ?? {}, extractRequestOrigin(req));
  res.status(201).json(result);
}

export async function inviteClientHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const clientId = String(req.params.clientId ?? '');
  const result = await createFirmInvitation(
    req.auth,
    {
      email: typeof req.body?.email === 'string' ? req.body.email : '',
      inviteeName: typeof req.body?.contactName === 'string' ? req.body.contactName : undefined,
      role: 'client',
      clientId,
      clientName: typeof req.body?.clientName === 'string' ? req.body.clientName : null,
    },
    extractRequestOrigin(req)
  );
  res.status(201).json(result);
}

export async function getClientWorkspaceHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const workspace = await getClientWorkspaceSummary(req.auth);
  res.status(200).json({ workspace });
}
