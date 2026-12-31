import { auth } from '../lib/firebase';
import type {
  ClientWorkspaceRequirementsResponse,
  RequirementCategory,
  RequirementHistoryRecord,
  RequirementProcessingStatus,
  RequirementRecord,
  RequirementStatus,
  RequirementTemplateRecord,
} from '../types/requirements';

async function requirementsApiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in.');
  }

  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (payload as { error?: { message?: string } })?.error?.message ??
      'Request failed. Please try again.';
    const err = new Error(message) as Error & { code?: string; status?: number };
    err.code = (payload as { error?: { code?: string } })?.error?.code;
    err.status = response.status;
    throw err;
  }

  return payload as T;
}

export interface ListRequirementsParams {
  clientId?: string;
  status?: string;
  category?: string;
  financialPeriod?: string;
  includeCancelled?: boolean;
}

export interface CreateRequirementPayload {
  clientId: string;
  title: string;
  category: RequirementCategory;
  documentType?: string;
  description?: string;
  instructions?: string;
  financialPeriod: string;
  templateId?: string | null;
  assignedTo?: string | null;
  dueDate: string;
}

export interface UpdateRequirementPayload {
  title?: string;
  category?: RequirementCategory;
  documentType?: string;
  description?: string;
  instructions?: string;
  financialPeriod?: string;
  dueDate?: string;
  assignedTo?: string | null;
  status?: RequirementStatus;
  processingStatus?: RequirementProcessingStatus;
  statusNote?: string;
  confirmVerification?: boolean;
}

export interface CreateTemplatePayload {
  name: string;
  category: RequirementCategory;
  documentType: string;
  description?: string;
  instructions?: string;
  defaultFinancialPeriod?: string;
}

export interface UpdateTemplatePayload {
  name?: string;
  category?: RequirementCategory;
  documentType?: string;
  description?: string;
  instructions?: string;
  defaultFinancialPeriod?: string;
  active?: boolean;
}

function buildQuery(params: Record<string, string | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || value === 'all') continue;
    search.set(key, String(value));
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export async function apiListRequirements(
  params: ListRequirementsParams = {}
): Promise<RequirementRecord[]> {
  const query = buildQuery({
    clientId: params.clientId,
    status: params.status,
    category: params.category,
    financialPeriod: params.financialPeriod,
    includeCancelled: params.includeCancelled ? 'true' : undefined,
  });
  const data = await requirementsApiRequest<{ requirements: RequirementRecord[] }>(
    `/api/v1/requirements${query}`
  );
  return data.requirements;
}

export async function apiListClientRequirements(
  clientId: string,
  params: Omit<ListRequirementsParams, 'clientId'> = {}
): Promise<RequirementRecord[]> {
  const query = buildQuery({
    status: params.status,
    category: params.category,
    financialPeriod: params.financialPeriod,
    includeCancelled: params.includeCancelled ? 'true' : undefined,
  });
  const data = await requirementsApiRequest<{ requirements: RequirementRecord[] }>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/requirements${query}`
  );
  return data.requirements;
}

export async function apiGetRequirement(requirementId: string): Promise<RequirementRecord> {
  const data = await requirementsApiRequest<{ requirement: RequirementRecord }>(
    `/api/v1/requirements/${encodeURIComponent(requirementId)}`
  );
  return data.requirement;
}

export async function apiGetRequirementHistory(
  requirementId: string
): Promise<RequirementHistoryRecord[]> {
  const data = await requirementsApiRequest<{ history: RequirementHistoryRecord[] }>(
    `/api/v1/requirements/${encodeURIComponent(requirementId)}/history`
  );
  return data.history;
}

export async function apiCreateRequirement(
  payload: CreateRequirementPayload
): Promise<RequirementRecord> {
  const data = await requirementsApiRequest<{ requirement: RequirementRecord }>(
    '/api/v1/requirements',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.requirement;
}

export async function apiUpdateRequirement(
  requirementId: string,
  payload: UpdateRequirementPayload
): Promise<RequirementRecord> {
  const data = await requirementsApiRequest<{ requirement: RequirementRecord }>(
    `/api/v1/requirements/${encodeURIComponent(requirementId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.requirement;
}

export async function apiCancelRequirement(
  requirementId: string,
  reason?: string
): Promise<RequirementRecord> {
  const data = await requirementsApiRequest<{ requirement: RequirementRecord }>(
    `/api/v1/requirements/${encodeURIComponent(requirementId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }
  );
  return data.requirement;
}

export async function apiListRequirementTemplates(): Promise<RequirementTemplateRecord[]> {
  const data = await requirementsApiRequest<{ templates: RequirementTemplateRecord[] }>(
    '/api/v1/requirement-templates'
  );
  return data.templates;
}

export async function apiCreateRequirementTemplate(
  payload: CreateTemplatePayload
): Promise<RequirementTemplateRecord> {
  const data = await requirementsApiRequest<{ template: RequirementTemplateRecord }>(
    '/api/v1/requirement-templates',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.template;
}

export async function apiUpdateRequirementTemplate(
  templateId: string,
  payload: UpdateTemplatePayload
): Promise<RequirementTemplateRecord> {
  const data = await requirementsApiRequest<{ template: RequirementTemplateRecord }>(
    `/api/v1/requirement-templates/${encodeURIComponent(templateId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.template;
}

export async function apiGetWorkspaceRequirements(): Promise<ClientWorkspaceRequirementsResponse> {
  return requirementsApiRequest<ClientWorkspaceRequirementsResponse>(
    '/api/v1/workspace/requirements'
  );
}
