import { Router } from 'express';
import {
  cancelRequirementHandler,
  createRequirementHandler,
  createTemplateHandler,
  getRequirementHandler,
  getRequirementHistoryHandler,
  getWorkspaceRequirementsHandler,
  listClientRequirementsHandler,
  listRequirementsHandler,
  listTemplatesHandler,
  updateRequirementHandler,
  updateTemplateHandler,
} from '../controllers/requirementController.ts';
import {
  attachFirmMembership,
  requireActiveFirmMember,
  requireAuth,
  requirePermission,
  requireRole,
} from '../middleware/authMiddleware.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

export const requirementRouter = Router();

// Requirement templates (firm staff read; Partner/Manager manage)
requirementRouter.get(
  '/requirement-templates',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('requirements:view'),
  asyncHandler(listTemplatesHandler)
);
requirementRouter.post(
  '/requirement-templates',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager'),
  requirePermission('requirements:manage'),
  asyncHandler(createTemplateHandler)
);
requirementRouter.patch(
  '/requirement-templates/:templateId',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager'),
  requirePermission('requirements:manage'),
  asyncHandler(updateTemplateHandler)
);

// Firm & client-scoped requirements
requirementRouter.get(
  '/requirements',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('requirements:view'),
  asyncHandler(listRequirementsHandler)
);
requirementRouter.post(
  '/requirements',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager'),
  requirePermission('requirements:manage'),
  asyncHandler(createRequirementHandler)
);
requirementRouter.get(
  '/clients/:clientId/requirements',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('requirements:view'),
  asyncHandler(listClientRequirementsHandler)
);
requirementRouter.get(
  '/requirements/:requirementId',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff', 'client'),
  asyncHandler(getRequirementHandler)
);
requirementRouter.get(
  '/requirements/:requirementId/history',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager', 'staff'),
  requirePermission('requirements:view'),
  asyncHandler(getRequirementHistoryHandler)
);
requirementRouter.patch(
  '/requirements/:requirementId',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager'),
  requirePermission('requirements:manage'),
  asyncHandler(updateRequirementHandler)
);
requirementRouter.post(
  '/requirements/:requirementId/cancel',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('partner', 'manager'),
  requirePermission('requirements:manage'),
  asyncHandler(cancelRequirementHandler)
);

// Isolated client workspace checklist
requirementRouter.get(
  '/workspace/requirements',
  requireAuth,
  attachFirmMembership,
  requireActiveFirmMember,
  requireRole('client'),
  requirePermission('workspace:client'),
  asyncHandler(getWorkspaceRequirementsHandler)
);
