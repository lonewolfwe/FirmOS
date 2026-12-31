import type { Request, Response } from 'express';
import { AppError } from '../utils/errors.ts';
import {
  cancelRequirement,
  createRequirement,
  createRequirementTemplate,
  getClientWorkspaceRequirements,
  getRequirementDetail,
  getRequirementHistory,
  listClientRequirementsForStaff,
  listFirmRequirements,
  listRequirementTemplates,
  updateRequirement,
  updateRequirementTemplate,
} from '../services/requirementService.ts';

function readQueryString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

export async function listRequirementsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirements = await listFirmRequirements(req.auth, {
    clientId: readQueryString(req.query.clientId),
    status: readQueryString(req.query.status),
    category: readQueryString(req.query.category),
    financialPeriod: readQueryString(req.query.financialPeriod),
    includeCancelled: req.query.includeCancelled === 'true',
  });
  res.status(200).json({ requirements });
}

export async function listClientRequirementsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const clientId = String(req.params.clientId ?? '');
  const requirements = await listClientRequirementsForStaff(req.auth, clientId, {
    status: readQueryString(req.query.status),
    category: readQueryString(req.query.category),
    financialPeriod: readQueryString(req.query.financialPeriod),
    includeCancelled: req.query.includeCancelled === 'true',
  });
  res.status(200).json({ requirements });
}

export async function createRequirementHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirement = await createRequirement(req.auth, req.body ?? {});
  res.status(201).json({ requirement });
}

export async function getRequirementHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirementId = String(req.params.requirementId ?? '');
  const requirement = await getRequirementDetail(req.auth, requirementId);
  res.status(200).json({ requirement });
}

export async function getRequirementHistoryHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirementId = String(req.params.requirementId ?? '');
  const history = await getRequirementHistory(req.auth, requirementId);
  res.status(200).json({ history });
}

export async function updateRequirementHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirementId = String(req.params.requirementId ?? '');
  const requirement = await updateRequirement(req.auth, requirementId, req.body ?? {});
  res.status(200).json({ requirement });
}

export async function cancelRequirementHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const requirementId = String(req.params.requirementId ?? '');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const requirement = await cancelRequirement(req.auth, requirementId, reason);
  res.status(200).json({ requirement });
}

export async function listTemplatesHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const templates = await listRequirementTemplates(req.auth);
  res.status(200).json({ templates });
}

export async function createTemplateHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const template = await createRequirementTemplate(req.auth, req.body ?? {});
  res.status(201).json({ template });
}

export async function updateTemplateHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const templateId = String(req.params.templateId ?? '');
  const template = await updateRequirementTemplate(req.auth, templateId, req.body ?? {});
  res.status(200).json({ template });
}

export async function getWorkspaceRequirementsHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  const data = await getClientWorkspaceRequirements(req.auth);
  res.status(200).json(data);
}
