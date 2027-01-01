import crypto from 'node:crypto';
import { buildSafeAuthDiag, type AuthenticatedContext } from '../middleware/authMiddleware.ts';
import { serverRoleHasPermission } from '../config/permissions.ts';
import {
  PREDEFINED_REQUIREMENT_TEMPLATES,
  type RequirementCategory,
  type RequirementTemplateRecord,
} from '../config/requirementTemplates.ts';
import { AppError } from '../utils/errors.ts';
import {
  commitFirestoreWrites,
  encodeFields,
  getDocumentIdFromName,
  getDocumentResourceName,
  getFirestoreDoc,
  listFirestoreCollection,
  readBool,
  readString,
  readTimestamp,
  runFirestoreQuery,
  type FirestoreDocument,
  type FirestoreWrite,
} from './firestoreRestClient.ts';
import { isValidFirestoreId } from './membershipService.ts';

export type RequirementStatus =
  | 'pending'
  | 'received'
  | 'processing'
  | 'verified'
  | 'flagged'
  | 'rejected';

export type RequirementProcessingStatus =
  | 'not_started'
  | 'received'
  | 'processing'
  | 'completed'
  | 'failed';

export type RequirementHistoryAction =
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'assigned'
  | 'cancelled';

export interface RequirementRecord {
  requirementId: string;
  firmId: string;
  clientId: string;
  clientName: string;
  title: string;
  category: RequirementCategory;
  documentType: string;
  description: string;
  instructions: string;
  financialPeriod: string;
  engagement: string;
  templateId: string | null;
  assignedTo: string | null;
  assignedToName: string;
  dueDate: string;
  status: RequirementStatus;
  processingStatus: RequirementProcessingStatus;
  statusNote: string;
  cancelled: boolean;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelledReason: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RequirementHistoryRecord {
  historyId: string;
  firmId: string;
  clientId: string;
  requirementId: string;
  actorId: string;
  actorName: string;
  action: RequirementHistoryAction;
  summary: string;
  previousStatus: RequirementStatus | null;
  nextStatus: RequirementStatus | null;
  createdAt: string;
}

const VALID_CATEGORIES = new Set<string>(['GST', 'Direct Tax', 'Audit', 'ROC']);
const VALID_STATUSES = new Set<string>([
  'pending',
  'received',
  'processing',
  'verified',
  'flagged',
  'rejected',
]);
const VALID_PROCESSING_STATUSES = new Set<string>([
  'not_started',
  'received',
  'processing',
  'completed',
  'failed',
]);

const STATUS_LABELS: Record<RequirementStatus, string> = {
  pending: 'Pending',
  received: 'Received',
  processing: 'Processing',
  verified: 'Verified',
  flagged: 'Flagged',
  rejected: 'Rejected',
};

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function serverTimestampTransforms(...fieldPaths: string[]) {
  return fieldPaths.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME' as const,
  }));
}

function isValidCategory(value: unknown): value is RequirementCategory {
  return typeof value === 'string' && VALID_CATEGORIES.has(value);
}

function isValidStatus(value: unknown): value is RequirementStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value);
}

function isValidProcessingStatus(value: unknown): value is RequirementProcessingStatus {
  return typeof value === 'string' && VALID_PROCESSING_STATUSES.has(value);
}

function mapRequirementDoc(doc: FirestoreDocument, fallbackFirmId: string): RequirementRecord {
  const rawCategory = readString(doc, 'category');
  const rawStatus = readString(doc, 'status');
  const rawProcessingStatus = readString(doc, 'processingStatus');
  const assignedTo = readString(doc, 'assignedTo') ?? readString(doc, 'assignedUserId');

  return {
    requirementId: readString(doc, 'requirementId') ?? getDocumentIdFromName(doc.name),
    firmId: readString(doc, 'firmId') ?? fallbackFirmId,
    clientId: readString(doc, 'clientId') ?? '',
    clientName: readString(doc, 'clientName') ?? '',
    title: readString(doc, 'title') ?? '',
    category: isValidCategory(rawCategory) ? rawCategory : 'GST',
    documentType: readString(doc, 'documentType') ?? readString(doc, 'title') ?? '',
    description: readString(doc, 'description') ?? '',
    instructions: readString(doc, 'instructions') ?? '',
    financialPeriod: readString(doc, 'financialPeriod') ?? readString(doc, 'engagement') ?? '',
    engagement: readString(doc, 'engagement') ?? '',
    templateId: readString(doc, 'templateId'),
    assignedTo,
    assignedToName: readString(doc, 'assignedToName') ?? '',
    dueDate: readString(doc, 'dueDate') ?? '',
    status: isValidStatus(rawStatus) ? rawStatus : 'pending',
    processingStatus: isValidProcessingStatus(rawProcessingStatus)
      ? rawProcessingStatus
      : 'not_started',
    statusNote: readString(doc, 'statusNote') ?? '',
    cancelled: readBool(doc, 'cancelled'),
    cancelledAt: readTimestamp(doc, 'cancelledAt'),
    cancelledBy: readString(doc, 'cancelledBy'),
    cancelledReason: readString(doc, 'cancelledReason') ?? '',
    createdBy: readString(doc, 'createdBy') ?? '',
    createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
    updatedAt: readTimestamp(doc, 'updatedAt') ?? doc.updateTime ?? '',
  };
}

function mapTemplateDoc(doc: FirestoreDocument, fallbackFirmId: string): RequirementTemplateRecord {
  const rawCategory = readString(doc, 'category');
  return {
    templateId: readString(doc, 'templateId') ?? getDocumentIdFromName(doc.name),
    firmId: readString(doc, 'firmId') ?? fallbackFirmId,
    name: readString(doc, 'name') ?? '',
    category: isValidCategory(rawCategory) ? rawCategory : 'GST',
    documentType: readString(doc, 'documentType') ?? '',
    description: readString(doc, 'description') ?? '',
    instructions: readString(doc, 'instructions') ?? '',
    defaultFinancialPeriod: readString(doc, 'defaultFinancialPeriod') ?? '',
    active: readBool(doc, 'active'),
    isSystem: false,
    createdBy: readString(doc, 'createdBy'),
    createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
    updatedAt: readTimestamp(doc, 'updatedAt') ?? doc.updateTime ?? '',
  };
}

function mapHistoryDoc(doc: FirestoreDocument, fallbackFirmId: string): RequirementHistoryRecord {
  const rawAction = readString(doc, 'action');
  const validActions = new Set(['created', 'updated', 'status_changed', 'assigned', 'cancelled']);
  const prevStatus = readString(doc, 'previousStatus');
  const nextStatus = readString(doc, 'nextStatus');
  return {
    historyId: readString(doc, 'historyId') ?? getDocumentIdFromName(doc.name),
    firmId: readString(doc, 'firmId') ?? fallbackFirmId,
    clientId: readString(doc, 'clientId') ?? '',
    requirementId: readString(doc, 'requirementId') ?? '',
    actorId: readString(doc, 'actorId') ?? '',
    actorName: readString(doc, 'actorName') ?? '',
    action: (rawAction && validActions.has(rawAction) ? rawAction : 'updated') as RequirementHistoryAction,
    summary: readString(doc, 'summary') ?? '',
    previousStatus: isValidStatus(prevStatus) ? prevStatus : null,
    nextStatus: isValidStatus(nextStatus) ? nextStatus : null,
    createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
  };
}

export interface RequirementFilters {
  clientId?: string;
  status?: string;
  category?: string;
  financialPeriod?: string;
  includeCancelled?: boolean;
}

function applyFilters(items: RequirementRecord[], filters: RequirementFilters): RequirementRecord[] {
  return items
    .filter((item) => {
      if (!filters.includeCancelled && item.cancelled) return false;
      if (filters.clientId && item.clientId !== filters.clientId) return false;
      if (filters.status && filters.status !== 'all' && item.status !== filters.status) return false;
      if (filters.category && filters.category !== 'all' && item.category !== filters.category) return false;
      if (
        filters.financialPeriod &&
        filters.financialPeriod !== 'all' &&
        item.financialPeriod.toLowerCase() !== filters.financialPeriod.toLowerCase()
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.cancelled !== b.cancelled) return a.cancelled ? 1 : -1;
      return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
    });
}

function isStaffAssignedToRequirement(record: RequirementRecord, uid: string): boolean {
  return record.assignedTo === uid || record.createdBy === uid;
}

async function resolveAssignee(
  firmId: string,
  assignedTo: string | null,
  bearerToken: string
): Promise<{ userId: string; displayName: string } | null> {
  if (!assignedTo) return null;
  if (!isValidFirestoreId(assignedTo)) {
    throw new AppError('Invalid assigned staff member ID.', 400, 'VALIDATION_ERROR');
  }
  const memberDoc = await getFirestoreDoc(`firms/${firmId}/members/${assignedTo}`, bearerToken);
  if (!memberDoc?.fields || !readBool(memberDoc, 'active')) {
    throw new AppError('Assigned team member was not found or is inactive in this firm.', 400, 'ASSIGNEE_NOT_FOUND');
  }
  const role = readString(memberDoc, 'role');
  if (role !== 'partner' && role !== 'manager' && role !== 'staff') {
    throw new AppError('Requirements can only be assigned to active firm team members.', 400, 'INVALID_ASSIGNEE_ROLE');
  }
  return {
    userId: assignedTo,
    displayName: readString(memberDoc, 'displayName') ?? readString(memberDoc, 'email') ?? 'Team Member',
  };
}

export async function listFirmRequirements(
  auth: AuthenticatedContext,
  filters: RequirementFilters = {}
): Promise<RequirementRecord[]> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }

  let docs: FirestoreDocument[];

  if (auth.role === 'partner' || auth.role === 'manager') {
    if (filters.clientId) {
      if (!isValidFirestoreId(filters.clientId)) {
        throw new AppError('Invalid client ID.', 400, 'VALIDATION_ERROR');
      }
      docs = await runFirestoreQuery(
        `firms/${auth.firmId}`,
        {
          from: [{ collectionId: 'requirements' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'clientId' },
              op: 'EQUAL',
              value: { stringValue: filters.clientId },
            },
          },
          limit: 200,
        },
        auth.token
      );
    } else {
      docs = await listFirestoreCollection(
        `firms/${auth.firmId}/requirements`,
        auth.token,
        200,
        buildSafeAuthDiag(auth)
      );
    }
  } else if (auth.role === 'staff') {
    // Firestore list rules require staff queries to constrain by assigned UID.
    const assignmentFields = ['assignedTo', 'assignedUserId', 'createdBy'] as const;
    const batches = await Promise.all(
      assignmentFields.map((field) =>
        runFirestoreQuery(
          `firms/${auth.firmId}`,
          {
            from: [{ collectionId: 'requirements' }],
            where: {
              fieldFilter: {
                field: { fieldPath: field },
                op: 'EQUAL',
                value: { stringValue: auth.uid },
              },
            },
            limit: 200,
          },
          auth.token
        )
      )
    );
    const byId = new Map<string, FirestoreDocument>();
    for (const batch of batches) {
      for (const doc of batch) {
        const id = readString(doc, 'requirementId') ?? getDocumentIdFromName(doc.name);
        if (id && !byId.has(id)) {
          byId.set(id, doc);
        }
      }
    }
    docs = Array.from(byId.values());
  } else {
    throw new AppError('Insufficient role privileges to list firm requirements.', 403, 'FORBIDDEN_ROLE');
  }

  const mapped = docs.map((doc) => mapRequirementDoc(doc, auth.firmId!));
  return applyFilters(mapped, filters);
}

export async function listClientRequirementsForStaff(
  auth: AuthenticatedContext,
  clientId: string,
  filters: Omit<RequirementFilters, 'clientId'> = {}
): Promise<RequirementRecord[]> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!isValidFirestoreId(clientId)) {
    throw new AppError('Invalid client ID.', 400, 'VALIDATION_ERROR');
  }

  const clientDoc = await getFirestoreDoc(`firms/${auth.firmId}/clients/${clientId}`, auth.token);
  if (!clientDoc?.fields) {
    throw new AppError('Client record not found in your firm.', 404, 'CLIENT_NOT_FOUND');
  }

  return listFirmRequirements(auth, { ...filters, clientId });
}

export async function getRequirementDetail(
  auth: AuthenticatedContext,
  requirementId: string
): Promise<RequirementRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!isValidFirestoreId(requirementId)) {
    throw new AppError('Invalid requirement ID.', 400, 'VALIDATION_ERROR');
  }

  const doc = await getFirestoreDoc(`firms/${auth.firmId}/requirements/${requirementId}`, auth.token);
  if (!doc?.fields) {
    throw new AppError('Requirement not found or access denied.', 404, 'REQUIREMENT_NOT_FOUND');
  }

  const record = mapRequirementDoc(doc, auth.firmId);
  if (auth.role === 'client' && record.clientId !== auth.clientId) {
    throw new AppError('You do not have permission to view this requirement.', 403, 'FORBIDDEN_CLIENT');
  }
  if (auth.role === 'staff' && !isStaffAssignedToRequirement(record, auth.uid)) {
    throw new AppError('You do not have permission to view this requirement.', 403, 'FORBIDDEN_ASSIGNMENT');
  }

  return record;
}

export async function getRequirementHistory(
  auth: AuthenticatedContext,
  requirementId: string
): Promise<RequirementHistoryRecord[]> {
  // Re-verify caller can view the parent requirement inside their firm.
  await getRequirementDetail(auth, requirementId);
  if (auth.role === 'client') {
    throw new AppError('Internal requirement history is restricted to firm staff.', 403, 'FORBIDDEN_ROLE');
  }

  const docs = await listFirestoreCollection(
    `firms/${auth.firmId}/requirements/${requirementId}/history`,
    auth.token,
    100
  );
  return docs
    .map((doc) => mapHistoryDoc(doc, auth.firmId!))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export interface CreateRequirementInput {
  clientId: string;
  title: string;
  category: string;
  documentType?: string;
  description?: string;
  instructions?: string;
  financialPeriod?: string;
  engagement?: string;
  templateId?: string | null;
  assignedTo?: string | null;
  dueDate: string;
}

export async function createRequirement(
  auth: AuthenticatedContext,
  input: CreateRequirementInput
): Promise<RequirementRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'requirements:manage')) {
    throw new AppError('Only Partners and Managers can create requirements.', 403, 'FORBIDDEN_PERMISSION');
  }

  const clientId = cleanText(input.clientId, 128);
  const title = cleanText(input.title, 200);
  const category = cleanText(input.category, 32);
  const documentType = cleanText(input.documentType, 120) || title.slice(0, 120);
  const description = cleanText(input.description, 1000);
  const instructions = cleanText(input.instructions, 1500);
  const financialPeriod = cleanText(input.financialPeriod, 64);
  const engagement = cleanText(input.engagement, 160) || financialPeriod;
  const dueDate = cleanText(input.dueDate, 32);
  const templateId = input.templateId ? cleanText(input.templateId, 128) : null;
  const requestedAssignee = input.assignedTo ? cleanText(input.assignedTo, 128) : null;

  if (!isValidFirestoreId(clientId)) {
    throw new AppError('Please select a valid client.', 400, 'VALIDATION_ERROR');
  }
  if (!title) {
    throw new AppError('Document name / requirement title is required.', 400, 'VALIDATION_ERROR');
  }
  if (!isValidCategory(category)) {
    throw new AppError('Category must be GST, Direct Tax, Audit, or ROC.', 400, 'VALIDATION_ERROR');
  }
  if (!financialPeriod) {
    throw new AppError('Financial or assessment period is required (e.g., FY 2026-27).', 400, 'VALIDATION_ERROR');
  }
  if (!isValidIsoDate(dueDate)) {
    throw new AppError('Due date must be a valid date in YYYY-MM-DD format.', 400, 'VALIDATION_ERROR');
  }
  if (templateId && !isValidFirestoreId(templateId)) {
    throw new AppError('Invalid template ID.', 400, 'VALIDATION_ERROR');
  }

  const clientDoc = await getFirestoreDoc(`firms/${auth.firmId}/clients/${clientId}`, auth.token);
  if (!clientDoc?.fields) {
    throw new AppError('Selected client was not found in your firm.', 404, 'CLIENT_NOT_FOUND');
  }
  const clientName = readString(clientDoc, 'name') ?? '';
  const assignee = await resolveAssignee(auth.firmId, requestedAssignee, auth.token);

  const requirementId = generateId('req');
  const historyId = generateId('hist');
  const activityId = generateId('act');
  const actorName = auth.displayName ?? auth.email ?? 'Firm Administrator';

  const requirementFields: Record<string, unknown> = {
    requirementId,
    firmId: auth.firmId,
    clientId,
    clientName,
    title,
    category,
    documentType,
    description,
    instructions,
    financialPeriod,
    engagement,
    dueDate,
    status: 'pending',
    processingStatus: 'not_started',
    cancelled: false,
    createdBy: auth.uid,
  };
  if (templateId) requirementFields.templateId = templateId;
  if (assignee) {
    requirementFields.assignedUserId = assignee.userId;
    requirementFields.assignedTo = assignee.userId;
    requirementFields.assignedToName = assignee.displayName;
  }

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}`),
        fields: encodeFields(requirementFields),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}/history/${historyId}`),
        fields: encodeFields({
          historyId,
          firmId: auth.firmId,
          clientId,
          requirementId,
          actorId: auth.uid,
          actorName,
          action: 'created',
          summary: assignee
            ? `Created requirement (${financialPeriod}) and assigned to ${assignee.displayName}.`
            : `Created requirement (${financialPeriod}) with status Pending.`,
          nextStatus: 'pending',
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
        fields: encodeFields({
          activityLogId: activityId,
          firmId: auth.firmId,
          clientId,
          actorId: auth.uid,
          actorType: 'staff',
          action: 'created requirement',
          subject: `${title} (${clientName || clientId})`,
          category,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
  ];

  await commitFirestoreWrites(writes, auth.token);

  const nowIso = new Date().toISOString();
  return {
    requirementId,
    firmId: auth.firmId,
    clientId,
    clientName,
    title,
    category,
    documentType,
    description,
    instructions,
    financialPeriod,
    engagement,
    templateId,
    assignedTo: assignee?.userId ?? null,
    assignedToName: assignee?.displayName ?? '',
    dueDate,
    status: 'pending',
    processingStatus: 'not_started',
    statusNote: '',
    cancelled: false,
    cancelledAt: null,
    cancelledBy: null,
    cancelledReason: '',
    createdBy: auth.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface UpdateRequirementInput {
  title?: unknown;
  category?: unknown;
  documentType?: unknown;
  description?: unknown;
  instructions?: unknown;
  financialPeriod?: unknown;
  engagement?: unknown;
  dueDate?: unknown;
  assignedTo?: unknown;
  status?: unknown;
  processingStatus?: unknown;
  statusNote?: unknown;
  confirmVerification?: unknown;
}

export async function updateRequirement(
  auth: AuthenticatedContext,
  requirementId: string,
  input: UpdateRequirementInput
): Promise<RequirementRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'requirements:manage')) {
    throw new AppError('Only Partners and Managers can update requirements.', 403, 'FORBIDDEN_PERMISSION');
  }
  if (!isValidFirestoreId(requirementId)) {
    throw new AppError('Invalid requirement ID.', 400, 'VALIDATION_ERROR');
  }

  const existingDoc = await getFirestoreDoc(`firms/${auth.firmId}/requirements/${requirementId}`, auth.token);
  if (!existingDoc?.fields) {
    throw new AppError('Requirement not found in your firm.', 404, 'REQUIREMENT_NOT_FOUND');
  }

  const current = mapRequirementDoc(existingDoc, auth.firmId);
  if (current.cancelled) {
    throw new AppError('Cancelled requirements cannot be edited.', 400, 'REQUIREMENT_CANCELLED');
  }

  const patch: Record<string, unknown> = {};
  const maskFields: string[] = [];
  const changes: string[] = [];

  if (input.title !== undefined) {
    const title = cleanText(input.title, 200);
    if (!title) throw new AppError('Requirement title cannot be empty.', 400, 'VALIDATION_ERROR');
    if (title !== current.title) {
      patch.title = title;
      maskFields.push('title');
      changes.push('updated title');
    }
  }

  if (input.category !== undefined) {
    const category = cleanText(input.category, 32);
    if (!isValidCategory(category)) {
      throw new AppError('Category must be GST, Direct Tax, Audit, or ROC.', 400, 'VALIDATION_ERROR');
    }
    if (category !== current.category) {
      patch.category = category;
      maskFields.push('category');
      changes.push(`changed category to ${category}`);
    }
  }

  if (input.documentType !== undefined) {
    const documentType = cleanText(input.documentType, 120);
    if (documentType !== current.documentType) {
      patch.documentType = documentType;
      maskFields.push('documentType');
      changes.push('updated document type');
    }
  }

  if (input.description !== undefined) {
    const description = cleanText(input.description, 1000);
    if (description !== current.description) {
      patch.description = description;
      maskFields.push('description');
      changes.push('updated description');
    }
  }

  if (input.instructions !== undefined) {
    const instructions = cleanText(input.instructions, 1500);
    if (instructions !== current.instructions) {
      patch.instructions = instructions;
      maskFields.push('instructions');
      changes.push('updated instructions');
    }
  }

  if (input.financialPeriod !== undefined) {
    const financialPeriod = cleanText(input.financialPeriod, 64);
    if (!financialPeriod) {
      throw new AppError('Financial period cannot be empty.', 400, 'VALIDATION_ERROR');
    }
    if (financialPeriod !== current.financialPeriod) {
      patch.financialPeriod = financialPeriod;
      patch.engagement = financialPeriod;
      maskFields.push('financialPeriod', 'engagement');
      changes.push(`changed period to ${financialPeriod}`);
    }
  }

  if (input.dueDate !== undefined) {
    const dueDate = cleanText(input.dueDate, 32);
    if (!isValidIsoDate(dueDate)) {
      throw new AppError('Due date must be in YYYY-MM-DD format.', 400, 'VALIDATION_ERROR');
    }
    if (dueDate !== current.dueDate) {
      patch.dueDate = dueDate;
      maskFields.push('dueDate');
      changes.push(`changed due date to ${dueDate}`);
    }
  }

  let historyAction: RequirementHistoryAction = 'updated';
  if (input.assignedTo !== undefined) {
    const requestedAssignee =
      typeof input.assignedTo === 'string' && input.assignedTo.trim()
        ? input.assignedTo.trim()
        : null;
    if (requestedAssignee !== current.assignedTo) {
      if (requestedAssignee) {
        const assignee = await resolveAssignee(auth.firmId, requestedAssignee, auth.token);
        if (assignee) {
          patch.assignedUserId = assignee.userId;
          patch.assignedTo = assignee.userId;
          patch.assignedToName = assignee.displayName;
          maskFields.push('assignedUserId', 'assignedTo', 'assignedToName');
          changes.push(`assigned to ${assignee.displayName}`);
          historyAction = 'assigned';
        }
      } else {
        patch.assignedUserId = null;
        patch.assignedTo = null;
        patch.assignedToName = '';
        maskFields.push('assignedUserId', 'assignedTo', 'assignedToName');
        changes.push('cleared staff assignment');
        historyAction = 'assigned';
      }
    }
  }

  let nextStatus: RequirementStatus = current.status;
  if (input.status !== undefined) {
    const candidate = cleanText(input.status, 32);
    if (!isValidStatus(candidate)) {
      throw new AppError('Invalid requirement status.', 400, 'VALIDATION_ERROR');
    }
    if (candidate !== current.status) {
      if (candidate === 'verified') {
        if (!serverRoleHasPermission(auth.role, 'verification:approve')) {
          throw new AppError(
            'Only authorized reviewers (Partner/Manager) can mark requirements as Verified.',
            403,
            'FORBIDDEN_VERIFICATION'
          );
        }
        if (input.confirmVerification !== true) {
          throw new AppError(
            'Manual CA verification confirmation is required before marking a requirement as Verified.',
            400,
            'VERIFICATION_CONFIRMATION_REQUIRED'
          );
        }
      }
      patch.status = candidate;
      maskFields.push('status');
      changes.push(`changed status from ${STATUS_LABELS[current.status]} to ${STATUS_LABELS[candidate]}`);
      nextStatus = candidate;
      historyAction = 'status_changed';
    }
  }

  if (input.processingStatus !== undefined) {
    const processingStatus = cleanText(input.processingStatus, 32);
    if (!isValidProcessingStatus(processingStatus)) {
      throw new AppError('Invalid document processing status.', 400, 'VALIDATION_ERROR');
    }
    if (processingStatus !== current.processingStatus) {
      patch.processingStatus = processingStatus;
      maskFields.push('processingStatus');
      changes.push(`updated processing status to ${processingStatus}`);
    }
  }

  if (input.statusNote !== undefined) {
    const statusNote = cleanText(input.statusNote, 500);
    if (statusNote !== current.statusNote) {
      patch.statusNote = statusNote;
      maskFields.push('statusNote');
    }
  }

  if (maskFields.length === 0) {
    return current;
  }

  const uniqueMask = Array.from(new Set([...maskFields, 'updatedAt']));
  const historyId = generateId('hist');
  const actorName = auth.displayName ?? auth.email ?? 'Firm Administrator';
  const summary = changes.length > 0
    ? `${changes.join('; ')}.`.slice(0, 500)
    : 'Updated requirement details.';

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}`),
        fields: encodeFields(patch),
      },
      updateMask: { fieldPaths: uniqueMask },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}/history/${historyId}`),
        fields: encodeFields({
          historyId,
          firmId: auth.firmId,
          clientId: current.clientId,
          requirementId,
          actorId: auth.uid,
          actorName,
          action: historyAction,
          summary,
          previousStatus: current.status,
          nextStatus,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
  ];

  // Note: Firestore validation checks optional ID fields are valid strings when present; if clearing assignment,
  // avoid writing null to assignedUserId/assignedTo by removing them via empty updateMask instead.
  if (patch.assignedTo === null) {
    delete patch.assignedUserId;
    delete patch.assignedTo;
    writes[0].update!.fields = encodeFields(patch);
  }

  await commitFirestoreWrites(writes, auth.token);

  return {
    ...current,
    ...(patch as Partial<RequirementRecord>),
    assignedTo: input.assignedTo !== undefined
      ? (typeof input.assignedTo === 'string' && input.assignedTo.trim() ? input.assignedTo.trim() : null)
      : current.assignedTo,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
}

export async function cancelRequirement(
  auth: AuthenticatedContext,
  requirementId: string,
  reason?: string
): Promise<RequirementRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'requirements:manage')) {
    throw new AppError('Only Partners and Managers can cancel requirements.', 403, 'FORBIDDEN_PERMISSION');
  }
  if (!isValidFirestoreId(requirementId)) {
    throw new AppError('Invalid requirement ID.', 400, 'VALIDATION_ERROR');
  }

  const existingDoc = await getFirestoreDoc(`firms/${auth.firmId}/requirements/${requirementId}`, auth.token);
  if (!existingDoc?.fields) {
    throw new AppError('Requirement not found in your firm.', 404, 'REQUIREMENT_NOT_FOUND');
  }

  const current = mapRequirementDoc(existingDoc, auth.firmId);
  if (current.cancelled) {
    return current;
  }

  const cancelledReason = cleanText(reason, 500) || 'Cancelled by firm administrator.';
  const historyId = generateId('hist');
  const activityId = generateId('act');
  const actorName = auth.displayName ?? auth.email ?? 'Firm Administrator';

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}`),
          fields: encodeFields({
            cancelled: true,
            cancelledBy: auth.uid,
            cancelledReason,
          }),
        },
        updateMask: {
          fieldPaths: ['cancelled', 'cancelledAt', 'cancelledBy', 'cancelledReason', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('cancelledAt', 'updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/requirements/${requirementId}/history/${historyId}`),
          fields: encodeFields({
            historyId,
            firmId: auth.firmId,
            clientId: current.clientId,
            requirementId,
            actorId: auth.uid,
            actorName,
            action: 'cancelled',
            summary: `Cancelled requirement. Reason: ${cancelledReason}`.slice(0, 500),
            previousStatus: current.status,
            nextStatus: current.status,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt'),
        currentDocument: { exists: false },
      },
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
          fields: encodeFields({
            activityLogId: activityId,
            firmId: auth.firmId,
            clientId: current.clientId,
            actorId: auth.uid,
            actorType: 'staff',
            action: 'cancelled requirement',
            subject: `${current.title} (${current.clientName || current.clientId})`,
            category: current.category,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt'),
        currentDocument: { exists: false },
      },
    ],
    auth.token
  );

  const nowIso = new Date().toISOString();
  return {
    ...current,
    cancelled: true,
    cancelledAt: nowIso,
    cancelledBy: auth.uid,
    cancelledReason,
    updatedAt: nowIso,
  };
}

export async function listRequirementTemplates(
  auth: AuthenticatedContext
): Promise<RequirementTemplateRecord[]> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (auth.role === 'client') {
    throw new AppError('Requirement templates are restricted to firm staff.', 403, 'FORBIDDEN_ROLE');
  }

  const docs = await listFirestoreCollection(
    `firms/${auth.firmId}/requirementTemplates`,
    auth.token,
    100,
    buildSafeAuthDiag(auth)
  );
  const customTemplates = docs
    .map((doc) => mapTemplateDoc(doc, auth.firmId!))
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...customTemplates, ...PREDEFINED_REQUIREMENT_TEMPLATES];
}

export interface CreateTemplateInput {
  name: string;
  category: string;
  documentType: string;
  description?: string;
  instructions?: string;
  defaultFinancialPeriod?: string;
}

export async function createRequirementTemplate(
  auth: AuthenticatedContext,
  input: CreateTemplateInput
): Promise<RequirementTemplateRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'requirements:manage')) {
    throw new AppError('Only Partners and Managers can create templates.', 403, 'FORBIDDEN_PERMISSION');
  }

  const name = cleanText(input.name, 160);
  const category = cleanText(input.category, 32);
  const documentType = cleanText(input.documentType, 120) || name.slice(0, 120);
  const description = cleanText(input.description, 1000);
  const instructions = cleanText(input.instructions, 1500);
  const defaultFinancialPeriod = cleanText(input.defaultFinancialPeriod, 64) || 'FY 2026-27';

  if (!name) throw new AppError('Template name is required.', 400, 'VALIDATION_ERROR');
  if (!isValidCategory(category)) {
    throw new AppError('Category must be GST, Direct Tax, Audit, or ROC.', 400, 'VALIDATION_ERROR');
  }

  const templateId = generateId('tpl');
  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/requirementTemplates/${templateId}`),
          fields: encodeFields({
            templateId,
            firmId: auth.firmId,
            name,
            category,
            documentType,
            description,
            instructions,
            defaultFinancialPeriod,
            active: true,
            createdBy: auth.uid,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
        currentDocument: { exists: false },
      },
    ],
    auth.token
  );

  const nowIso = new Date().toISOString();
  return {
    templateId,
    firmId: auth.firmId,
    name,
    category,
    documentType,
    description,
    instructions,
    defaultFinancialPeriod,
    active: true,
    isSystem: false,
    createdBy: auth.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateRequirementTemplate(
  auth: AuthenticatedContext,
  templateId: string,
  input: Record<string, unknown>
): Promise<RequirementTemplateRecord> {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!serverRoleHasPermission(auth.role, 'requirements:manage')) {
    throw new AppError('Only Partners and Managers can update templates.', 403, 'FORBIDDEN_PERMISSION');
  }
  if (!isValidFirestoreId(templateId)) {
    throw new AppError('Invalid template ID.', 400, 'VALIDATION_ERROR');
  }
  if (templateId.startsWith('sys-')) {
    throw new AppError(
      'Built-in predefined templates cannot be overwritten directly. Save a customized copy instead.',
      400,
      'SYSTEM_TEMPLATE_IMMUTABLE'
    );
  }

  const existingDoc = await getFirestoreDoc(
    `firms/${auth.firmId}/requirementTemplates/${templateId}`,
    auth.token
  );
  if (!existingDoc?.fields) {
    throw new AppError('Template not found in your firm.', 404, 'TEMPLATE_NOT_FOUND');
  }

  const current = mapTemplateDoc(existingDoc, auth.firmId);
  const patch: Record<string, unknown> = {};
  const maskFields: string[] = [];

  if (input.name !== undefined) {
    const name = cleanText(input.name, 160);
    if (!name) throw new AppError('Template name cannot be empty.', 400, 'VALIDATION_ERROR');
    patch.name = name;
    maskFields.push('name');
  }
  if (input.category !== undefined) {
    const category = cleanText(input.category, 32);
    if (!isValidCategory(category)) {
      throw new AppError('Category must be GST, Direct Tax, Audit, or ROC.', 400, 'VALIDATION_ERROR');
    }
    patch.category = category;
    maskFields.push('category');
  }
  if (input.documentType !== undefined) {
    const documentType = cleanText(input.documentType, 120);
    if (!documentType) throw new AppError('Document type cannot be empty.', 400, 'VALIDATION_ERROR');
    patch.documentType = documentType;
    maskFields.push('documentType');
  }
  if (input.description !== undefined) {
    patch.description = cleanText(input.description, 1000);
    maskFields.push('description');
  }
  if (input.instructions !== undefined) {
    patch.instructions = cleanText(input.instructions, 1500);
    maskFields.push('instructions');
  }
  if (input.defaultFinancialPeriod !== undefined) {
    patch.defaultFinancialPeriod = cleanText(input.defaultFinancialPeriod, 64);
    maskFields.push('defaultFinancialPeriod');
  }
  if (input.active !== undefined) {
    patch.active = Boolean(input.active);
    maskFields.push('active');
  }

  if (maskFields.length === 0) return current;

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/requirementTemplates/${templateId}`),
          fields: encodeFields(patch),
        },
        updateMask: { fieldPaths: Array.from(new Set([...maskFields, 'updatedAt'])) },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
    ],
    auth.token
  );

  return {
    ...current,
    ...(patch as Partial<RequirementTemplateRecord>),
    updatedAt: new Date().toISOString(),
  };
}

export async function getClientWorkspaceRequirements(auth: AuthenticatedContext) {
  if (!auth.firmId || auth.role !== 'client' || !auth.clientId) {
    throw new AppError(
      'An active client workspace assignment is required.',
      403,
      'CLIENT_WORKSPACE_REQUIRED'
    );
  }

  // Strictly scoped to server-verified auth.firmId + auth.clientId; never trusts request params.
  const docs = await runFirestoreQuery(
    `firms/${auth.firmId}`,
    {
      from: [{ collectionId: 'requirements' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'clientId' },
          op: 'EQUAL',
          value: { stringValue: auth.clientId },
        },
      },
      limit: 200,
    },
    auth.token
  );

  const items = docs
    .map((doc) => mapRequirementDoc(doc, auth.firmId!))
    .filter((item) => !item.cancelled && item.clientId === auth.clientId)
    .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))
    .map((item) => ({
      requirementId: item.requirementId,
      title: item.title,
      category: item.category,
      documentType: item.documentType,
      description: item.description,
      instructions: item.instructions,
      financialPeriod: item.financialPeriod,
      dueDate: item.dueDate,
      status: item.status,
      processingStatus: item.processingStatus,
      statusNote: item.statusNote,
      updatedAt: item.updatedAt,
    }));

  const summary = {
    total: items.length,
    pending: items.filter((i) => i.status === 'pending').length,
    received: items.filter((i) => i.status === 'received').length,
    processing: items.filter((i) => i.status === 'processing').length,
    verified: items.filter((i) => i.status === 'verified').length,
    flagged: items.filter((i) => i.status === 'flagged').length,
    rejected: items.filter((i) => i.status === 'rejected').length,
  };

  const today = new Date().toISOString().slice(0, 10);
  const upcomingDue = items
    .filter((i) => i.status !== 'verified' && i.dueDate && i.dueDate >= today)
    .slice(0, 5);

  return {
    firmId: auth.firmId,
    firmName: auth.firmName ?? '',
    clientId: auth.clientId,
    summary,
    upcomingDue,
    requirements: items,
  };
}
