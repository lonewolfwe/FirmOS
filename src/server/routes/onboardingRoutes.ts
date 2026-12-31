import { Router } from 'express';
import {
  acceptInvitationHandler,
  cancelInvitationHandler,
  createClientHandler,
  createInvitationHandler,
  getClientWorkspaceHandler,
  getCurrentFirmHandler,
  inviteClientHandler,
  listClientsHandler,
  listInvitationsHandler,
  listMembersHandler,
  registerFirmHandler,
  resendInvitationHandler,
  switchFirmHandler,
  updateCurrentFirmHandler,
  updateMemberHandler,
} from '../controllers/onboardingController.ts';
import {
  attachFirmMembership,
  requireActiveFirmMember,
  requireAuth,
  requirePermission,
  requireRole,
  requireVerifiedEmail,
} from '../middleware/authMiddleware.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

export const onboardingRouter = Router();

// Firm provisioning & switching (verified email required; no existing membership required)
onboardingRouter.post('/firms/register', requireAuth, requireVerifiedEmail, asyncHandler(registerFirmHandler));
onboardingRouter.post('/firms/switch', requireAuth, requireVerifiedEmail, asyncHandler(switchFirmHandler));
onboardingRouter.post('/invitations/accept', requireAuth, requireVerifiedEmail, asyncHandler(acceptInvitationHandler));

// Active firm profile
onboardingRouter.get('/firms/current', requireAuth, attachFirmMembership, requireActiveFirmMember, asyncHandler(getCurrentFirmHandler));
onboardingRouter.patch('/firms/current', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner'), requirePermission('settings:manage'), asyncHandler(updateCurrentFirmHandler));

// Team management (Partner manages members/roles; Partner & Manager can read members & manage client invites)
onboardingRouter.get('/team/members', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), asyncHandler(listMembersHandler));
onboardingRouter.patch('/team/members/:memberId', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner'), requirePermission('settings:manage'), asyncHandler(updateMemberHandler));

onboardingRouter.get('/team/invitations', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), asyncHandler(listInvitationsHandler));
onboardingRouter.post('/team/invitations', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), asyncHandler(createInvitationHandler));
onboardingRouter.post('/team/invitations/:invitationId/resend', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), asyncHandler(resendInvitationHandler));
onboardingRouter.post('/team/invitations/:invitationId/cancel', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), asyncHandler(cancelInvitationHandler));

// Client management & onboarding
onboardingRouter.get('/clients', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager', 'staff'), requirePermission('clients:view'), asyncHandler(listClientsHandler));
onboardingRouter.post('/clients', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), requirePermission('clients:manage'), asyncHandler(createClientHandler));
onboardingRouter.post('/clients/:clientId/invite', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('partner', 'manager'), requirePermission('clients:manage'), asyncHandler(inviteClientHandler));

// Isolated client workspace
onboardingRouter.get('/workspace', requireAuth, attachFirmMembership, requireActiveFirmMember, requireRole('client'), requirePermission('workspace:client'), asyncHandler(getClientWorkspaceHandler));
