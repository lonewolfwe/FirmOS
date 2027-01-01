import crypto from 'node:crypto';
import { serverConfig } from '../config/env.ts';
import { isValidUserRole, type UserRole } from '../config/permissions.ts';
import { buildSafeAuthDiag, type AuthenticatedContext } from '../middleware/authMiddleware.ts';
import { AppError } from '../utils/errors.ts';
import { isEmailProviderConfigured, sendInvitationEmail } from './emailService.ts';
import {
  commitFirestoreWrites,
  encodeFields,
  getDocumentIdFromName,
  getDocumentResourceName,
  getFirestoreDoc,
  listFirestoreCollection,
  readBool,
  readString,
  readStringArray,
  readTimestamp,
  runFirestoreQuery,
  type FirestoreDocument,
  type FirestoreWrite,
} from './firestoreRestClient.ts';
import { isValidFirestoreId } from './membershipService.ts';

const INVITATION_TTL_DAYS = 7;

const ROLE_LABELS: Record<UserRole, string> = {
  partner: 'Partner',
  manager: 'Manager',
  staff: 'Staff',
  client: 'Client',
};

const VALID_CATEGORIES = new Set(['GST', 'Direct Tax', 'Audit', 'ROC']);

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function generateSecureId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(8).toString('hex')}`;
}

function generateRawInviteToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

function normalizeEmail(raw: string | undefined): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isBasicEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function currentFinancialYearLabel(): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `FY ${startYear}-${endShort}`;
}

function buildInviteUrl(rawToken: string, requestOrigin: string | null): string {
  const base = (serverConfig.appUrl ?? requestOrigin ?? 'http://localhost:3000').replace(/\/+$/, '');
  return `${base}/invite/${encodeURIComponent(rawToken)}`;
}

function serverTimestampTransforms(...fieldPaths: string[]) {
  return fieldPaths.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME' as const,
  }));
}

export interface RegisterFirmInput {
  firmName: string;
  registrationNo?: string;
  firmEmail: string;
  contactPhone: string;
  officeAddress: string;
  partnerName: string;
  partnerPhone?: string;
}

export async function registerFirmAndPartner(
  auth: AuthenticatedContext,
  input: RegisterFirmInput
) {
  if (!auth.emailVerified || !auth.email) {
    throw new AppError('Please verify your email address before registering a firm.', 403, 'EMAIL_NOT_VERIFIED');
  }

  const firmName = cleanText(input.firmName, 160);
  const registrationNo = cleanText(input.registrationNo, 64);
  const firmEmail = normalizeEmail(input.firmEmail);
  const contactPhone = cleanText(input.contactPhone, 32);
  const officeAddress = cleanText(input.officeAddress, 400);
  const partnerName = cleanText(input.partnerName, 120);
  const partnerPhone = cleanText(input.partnerPhone, 32);

  if (!firmName) throw new AppError('CA firm name is required.', 400, 'VALIDATION_ERROR');
  if (!isBasicEmail(firmEmail)) throw new AppError('A valid firm email address is required.', 400, 'VALIDATION_ERROR');
  if (!contactPhone || contactPhone.length < 7) {
    throw new AppError('A valid firm contact number is required.', 400, 'VALIDATION_ERROR');
  }
  if (!officeAddress || officeAddress.length < 5) {
    throw new AppError('Office address is required.', 400, 'VALIDATION_ERROR');
  }
  if (!partnerName) throw new AppError('First partner full name is required.', 400, 'VALIDATION_ERROR');

  // Idempotency check: if user already registered/owns a firm, return it instead of duplicating.
  const existingOwnerSentinel = await getFirestoreDoc(`firmOwners/${auth.uid}`, auth.token);
  const existingOwnedFirmId = readString(existingOwnerSentinel, 'firmId');
  if (existingOwnedFirmId && isValidFirestoreId(existingOwnedFirmId)) {
    const existingFirmDoc = await getFirestoreDoc(`firms/${existingOwnedFirmId}`, auth.token);
    return {
      alreadyProvisioned: true,
      firmId: existingOwnedFirmId,
      firmName: readString(existingFirmDoc, 'name') ?? firmName,
      role: 'partner' as UserRole,
      active: true,
    };
  }

  // Deterministic firm ID per registering owner guarantees retries cannot fork duplicate firms.
  const ownerHash = sha256Hex(`firmos-firm-owner:${auth.uid}`).slice(0, 12);
  const firmId = `firm-${ownerHash}`;
  const financialYear = currentFinancialYearLabel();
  const officeSummary = officeAddress.split(/\r?\n|,/)[0]?.trim().slice(0, 160) || officeAddress.slice(0, 160);
  const activityId = generateSecureId('act');

  const existingUserDoc = await getFirestoreDoc(`users/${auth.uid}`, auth.token);
  const existingFirmIds = readStringArray(existingUserDoc, 'firmIds');
  const nextFirmIds = Array.from(new Set([firmId, ...existingFirmIds])).slice(0, 10);

  const firmData: Record<string, unknown> = {
    firmId,
    name: firmName,
    firmEmail,
    contactPhone,
    officeAddress,
    officeSummary,
    financialYear,
    ownerId: auth.uid,
  };
  if (registrationNo) firmData.registrationNo = registrationNo;

  const userWrite: FirestoreWrite = existingUserDoc?.fields
    ? {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}`),
          fields: encodeFields({
            displayName: partnerName,
            title: 'Partner',
            activeFirmId: firmId,
            ownedFirmId: firmId,
            firmIds: nextFirmIds,
          }),
        },
        updateMask: {
          fieldPaths: ['displayName', 'title', 'activeFirmId', 'ownedFirmId', 'firmIds', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      }
    : {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}`),
          fields: encodeFields({
            userId: auth.uid,
            displayName: partnerName,
            title: 'Partner',
            activeFirmId: firmId,
            ownedFirmId: firmId,
            firmIds: nextFirmIds,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
        currentDocument: { exists: false },
      };

  const privateData: Record<string, unknown> = {
    userId: auth.uid,
    email: auth.email.toLowerCase(),
  };
  if (partnerPhone) privateData.phone = partnerPhone;

  const existingPrivateDoc = await getFirestoreDoc(`users/${auth.uid}/private/contact`, auth.token);
  const privateWrite: FirestoreWrite = existingPrivateDoc?.fields
    ? {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}/private/contact`),
          fields: encodeFields(
            partnerPhone ? { email: auth.email.toLowerCase(), phone: partnerPhone } : { email: auth.email.toLowerCase() }
          ),
        },
        updateMask: {
          fieldPaths: partnerPhone ? ['email', 'phone', 'updatedAt'] : ['email', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      }
    : {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}/private/contact`),
          fields: encodeFields(privateData),
        },
        updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
        currentDocument: { exists: false },
      };

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firmOwners/${auth.uid}`),
        fields: encodeFields({
          userId: auth.uid,
          firmId,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${firmId}`),
        fields: encodeFields(firmData),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${firmId}/members/${auth.uid}`),
        fields: encodeFields({
          userId: auth.uid,
          firmId,
          displayName: partnerName,
          email: auth.email.toLowerCase(),
          role: 'partner',
          active: true,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    userWrite,
    privateWrite,
    {
      update: {
        name: getDocumentResourceName(`firms/${firmId}/activityLogs/${activityId}`),
        fields: encodeFields({
          activityLogId: activityId,
          firmId,
          actorId: auth.uid,
          actorType: 'system',
          action: 'registered firm workspace',
          subject: firmName,
          category: 'Account',
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
  ];

  await commitFirestoreWrites(writes, auth.token);

  return {
    alreadyProvisioned: false,
    firmId,
    firmName,
    role: 'partner' as UserRole,
    active: true,
  };
}

export async function getCurrentFirmDetails(auth: AuthenticatedContext) {
  if (!auth.firmId) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }

  const firmDoc = await getFirestoreDoc(`firms/${auth.firmId}`, auth.token);
  if (!firmDoc?.fields) {
    throw new AppError('Firm record not found.', 404, 'FIRM_NOT_FOUND');
  }

  return {
    firmId: auth.firmId,
    name: readString(firmDoc, 'name') ?? '',
    registrationNo: readString(firmDoc, 'registrationNo') ?? '',
    firmEmail: readString(firmDoc, 'firmEmail') ?? '',
    contactPhone: readString(firmDoc, 'contactPhone') ?? '',
    officeAddress: readString(firmDoc, 'officeAddress') ?? '',
    officeSummary: readString(firmDoc, 'officeSummary') ?? '',
    financialYear: readString(firmDoc, 'financialYear') ?? '',
    ownerId: readString(firmDoc, 'ownerId') ?? '',
    availableFirms: auth.availableFirms,
    emailProviderConfigured: isEmailProviderConfigured(),
  };
}

export async function updateCurrentFirmDetails(
  auth: AuthenticatedContext,
  input: Record<string, unknown>
) {
  if (!auth.firmId) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }

  const name = cleanText(input.name, 160);
  const registrationNo = cleanText(input.registrationNo, 64);
  const firmEmail = normalizeEmail(typeof input.firmEmail === 'string' ? input.firmEmail : undefined);
  const contactPhone = cleanText(input.contactPhone, 32);
  const officeAddress = cleanText(input.officeAddress, 400);
  const officeSummary = cleanText(input.officeSummary, 160);
  const financialYear = cleanText(input.financialYear, 32);

  if (!name) throw new AppError('Firm name is required.', 400, 'VALIDATION_ERROR');
  if (firmEmail && !isBasicEmail(firmEmail)) {
    throw new AppError('Please enter a valid firm email address.', 400, 'VALIDATION_ERROR');
  }
  if (!financialYear) throw new AppError('Financial year is required.', 400, 'VALIDATION_ERROR');

  const updates: Record<string, unknown> = {
    name,
    registrationNo,
    firmEmail,
    contactPhone,
    officeAddress,
    officeSummary: officeSummary || officeAddress.split(/\r?\n|,/)[0]?.trim().slice(0, 160) || '',
    financialYear,
  };

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}`),
          fields: encodeFields(updates),
        },
        updateMask: {
          fieldPaths: [...Object.keys(updates), 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
    ],
    auth.token
  );

  return getCurrentFirmDetails(auth);
}

export async function switchActiveFirm(auth: AuthenticatedContext, targetFirmId: string) {
  const cleanFirmId = cleanText(targetFirmId, 128);
  if (!isValidFirestoreId(cleanFirmId)) {
    throw new AppError('Invalid firm ID.', 400, 'VALIDATION_ERROR');
  }

  const memberDoc = await getFirestoreDoc(`firms/${cleanFirmId}/members/${auth.uid}`, auth.token);
  if (!memberDoc?.fields || !readBool(memberDoc, 'active')) {
    throw new AppError('You do not have active membership in that firm.', 403, 'MEMBERSHIP_REQUIRED');
  }

  const userDoc = await getFirestoreDoc(`users/${auth.uid}`, auth.token);
  const existingFirmIds = readStringArray(userDoc, 'firmIds');
  const nextFirmIds = Array.from(new Set([cleanFirmId, ...existingFirmIds])).slice(0, 10);

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}`),
          fields: encodeFields({
            activeFirmId: cleanFirmId,
            firmIds: nextFirmIds,
          }),
        },
        updateMask: {
          fieldPaths: ['activeFirmId', 'firmIds', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
    ],
    auth.token
  );

  return { activeFirmId: cleanFirmId };
}

export async function listFirmMembers(auth: AuthenticatedContext) {
  if (!auth.firmId) throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');

  const docs = await listFirestoreCollection(
    `firms/${auth.firmId}/members`,
    auth.token,
    100,
    buildSafeAuthDiag(auth)
  );
  return docs
    .map((doc) => ({
      userId: readString(doc, 'userId') ?? getDocumentIdFromName(doc.name),
      firmId: readString(doc, 'firmId') ?? auth.firmId!,
      displayName: readString(doc, 'displayName') ?? readString(doc, 'email') ?? 'Team Member',
      email: readString(doc, 'email') ?? '',
      role: (readString(doc, 'role') ?? 'staff') as UserRole,
      clientId: readString(doc, 'clientId'),
      active: readBool(doc, 'active'),
      createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
      updatedAt: readTimestamp(doc, 'updatedAt') ?? doc.updateTime ?? '',
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function updateFirmMember(
  auth: AuthenticatedContext,
  targetUserId: string,
  input: { role?: unknown; active?: unknown }
) {
  if (!auth.firmId) throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  if (auth.role !== 'partner') {
    throw new AppError('Only Partners can modify firm memberships or roles.', 403, 'FORBIDDEN_ROLE');
  }
  if (!isValidFirestoreId(targetUserId)) {
    throw new AppError('Invalid member user ID.', 400, 'VALIDATION_ERROR');
  }

  const members = await listFirmMembers(auth);
  const target = members.find((m) => m.userId === targetUserId);
  if (!target) {
    throw new AppError('Firm member not found.', 404, 'MEMBER_NOT_FOUND');
  }

  const nextRole = input.role !== undefined ? input.role : target.role;
  const nextActive = input.active !== undefined ? Boolean(input.active) : target.active;

  if (!isValidUserRole(nextRole)) {
    throw new AppError('Invalid role specified.', 400, 'VALIDATION_ERROR');
  }
  if (nextRole === 'client' && !target.clientId) {
    throw new AppError('A client membership must remain linked to a client record.', 400, 'VALIDATION_ERROR');
  }

  // Prevent leaving the firm with zero active Partners.
  const otherActivePartners = members.filter(
    (m) => m.userId !== targetUserId && m.role === 'partner' && m.active
  );
  if (target.role === 'partner' && target.active && (!nextActive || nextRole !== 'partner')) {
    if (otherActivePartners.length === 0) {
      throw new AppError(
        'Cannot deactivate or demote the last active Partner of this firm.',
        400,
        'LAST_PARTNER_PROTECTED'
      );
    }
  }

  const activityId = generateSecureId('act');
  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/members/${targetUserId}`),
          fields: encodeFields({
            role: nextRole,
            active: nextActive,
          }),
        },
        updateMask: {
          fieldPaths: ['role', 'active', 'updatedAt'],
        },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
          fields: encodeFields({
            activityLogId: activityId,
            firmId: auth.firmId,
            actorId: auth.uid,
            actorType: 'staff',
            action: nextActive !== target.active
              ? (nextActive ? 'reactivated member' : 'deactivated member')
              : `updated member role to ${ROLE_LABELS[nextRole]}`,
            subject: target.displayName || target.email || targetUserId,
            category: 'Account',
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt'),
        currentDocument: { exists: false },
      },
    ],
    auth.token
  );

  return {
    userId: targetUserId,
    role: nextRole,
    active: nextActive,
  };
}

export async function listFirmInvitations(auth: AuthenticatedContext) {
  if (!auth.firmId) throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');

  const docs = await listFirestoreCollection(
    `firms/${auth.firmId}/invitations`,
    auth.token,
    100,
    buildSafeAuthDiag(auth)
  );
  const nowMs = Date.now();
  return docs
    .map((doc) => {
      const status = readString(doc, 'status') ?? 'pending';
      const expiresAt = readTimestamp(doc, 'expiresAt') ?? '';
      const expired = status === 'pending' && Boolean(expiresAt) && new Date(expiresAt).getTime() <= nowMs;
      return {
        invitationId: readString(doc, 'invitationId') ?? getDocumentIdFromName(doc.name),
        firmId: readString(doc, 'firmId') ?? auth.firmId!,
        firmName: readString(doc, 'firmName') ?? '',
        invitedEmail: readString(doc, 'invitedEmail') ?? '',
        inviteeName: readString(doc, 'inviteeName') ?? '',
        role: (readString(doc, 'role') ?? 'staff') as UserRole,
        clientId: readString(doc, 'clientId'),
        clientName: readString(doc, 'clientName') ?? '',
        status: expired ? 'expired' : status,
        invitedBy: readString(doc, 'invitedBy') ?? '',
        expiresAt,
        createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
      };
    })
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export interface CreateInvitationInput {
  email: string;
  inviteeName?: string;
  role: UserRole;
  clientId?: string | null;
  clientName?: string | null;
}

export async function createFirmInvitation(
  auth: AuthenticatedContext,
  input: CreateInvitationInput,
  requestOrigin: string | null
) {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }

  const invitedEmail = normalizeEmail(input.email);
  const inviteeName = cleanText(input.inviteeName, 120);
  const role = input.role;
  const clientId = input.clientId ? cleanText(input.clientId, 128) : null;
  let clientName = input.clientName ? cleanText(input.clientName, 180) : '';

  if (!isBasicEmail(invitedEmail)) {
    throw new AppError('A valid email address is required for the invitation.', 400, 'VALIDATION_ERROR');
  }
  if (!isValidUserRole(role)) {
    throw new AppError('Invalid invitation role.', 400, 'VALIDATION_ERROR');
  }

  // Managers may ONLY invite client portal users; Partners may invite any role.
  if (auth.role !== 'partner' && role !== 'client') {
    throw new AppError('Only Partners can invite team members (Partner, Manager, or Staff).', 403, 'FORBIDDEN_ROLE');
  }

  if (role === 'client') {
    if (!clientId || !isValidFirestoreId(clientId)) {
      throw new AppError('Client invitations must be linked to a valid client record.', 400, 'VALIDATION_ERROR');
    }
    const clientDoc = await getFirestoreDoc(`firms/${auth.firmId}/clients/${clientId}`, auth.token);
    if (!clientDoc?.fields) {
      throw new AppError('Referenced client record not found in this firm.', 404, 'CLIENT_NOT_FOUND');
    }
    if (!clientName) clientName = readString(clientDoc, 'name') ?? '';
  }

  const firmName = auth.firmName ?? 'FirmOS Firm';
  const invitationId = generateSecureId('inv');
  const rawToken = generateRawInviteToken();
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
  const expiresAtIso = expiresAt.toISOString();
  const activityId = generateSecureId('act');

  const invitationFields: Record<string, unknown> = {
    invitationId,
    firmId: auth.firmId,
    firmName,
    invitedEmail,
    role,
    status: 'pending',
    tokenHash,
    invitedBy: auth.uid,
    expiresAt,
  };
  if (inviteeName) invitationFields.inviteeName = inviteeName;
  if (role === 'client' && clientId) {
    invitationFields.clientId = clientId;
    if (clientName) invitationFields.clientName = clientName;
  }

  const tokenFields: Record<string, unknown> = {
    tokenHash,
    invitationId,
    firmId: auth.firmId,
    firmName,
    invitedEmail,
    role,
    status: 'pending',
    invitedBy: auth.uid,
    expiresAt,
  };
  if (role === 'client' && clientId) {
    tokenFields.clientId = clientId;
    if (clientName) tokenFields.clientName = clientName;
  }

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/invitations/${invitationId}`),
        fields: encodeFields(invitationFields),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`invitationTokens/${tokenHash}`),
        fields: encodeFields(tokenFields),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/activityLogs/${activityId}`),
        fields: encodeFields({
          activityLogId: activityId,
          firmId: auth.firmId,
          ...(role === 'client' && clientId ? { clientId } : {}),
          actorId: auth.uid,
          actorType: 'staff',
          action: `invited ${ROLE_LABELS[role].toLowerCase()}`,
          subject: inviteeName || invitedEmail,
          category: 'Account',
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
  ];

  if (role === 'client' && clientId) {
    writes.push({
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/clients/${clientId}`),
        fields: encodeFields({ invitationStatus: 'pending' }),
      },
      updateMask: { fieldPaths: ['invitationStatus', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    });
  }

  await commitFirestoreWrites(writes, auth.token);

  const inviteUrl = buildInviteUrl(rawToken, requestOrigin);
  const emailDelivery = await sendInvitationEmail({
    to: invitedEmail,
    firmName,
    roleLabel: ROLE_LABELS[role],
    inviterName: auth.displayName ?? auth.email ?? 'Firm Administrator',
    inviteUrl,
    expiresAtIso,
    clientName: clientName || null,
  });

  return {
    invitationId,
    firmId: auth.firmId,
    invitedEmail,
    inviteeName,
    role,
    clientId: role === 'client' ? clientId : null,
    clientName,
    status: 'pending',
    expiresAt: expiresAtIso,
    inviteUrl,
    emailDelivery,
  };
}

export async function resendFirmInvitation(
  auth: AuthenticatedContext,
  invitationId: string,
  requestOrigin: string | null
) {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!isValidFirestoreId(invitationId)) {
    throw new AppError('Invalid invitation ID.', 400, 'VALIDATION_ERROR');
  }

  const invDoc = await getFirestoreDoc(`firms/${auth.firmId}/invitations/${invitationId}`, auth.token);
  if (!invDoc?.fields) {
    throw new AppError('Invitation not found.', 404, 'INVITATION_NOT_FOUND');
  }

  const status = readString(invDoc, 'status');
  const role = readString(invDoc, 'role') as UserRole;
  const oldTokenHash = readString(invDoc, 'tokenHash');
  const invitedEmail = readString(invDoc, 'invitedEmail') ?? '';
  const firmName = readString(invDoc, 'firmName') ?? auth.firmName ?? 'FirmOS Firm';
  const clientId = readString(invDoc, 'clientId');
  const clientName = readString(invDoc, 'clientName');

  if (status !== 'pending') {
    throw new AppError('Only pending invitations can be resent.', 400, 'INVITATION_NOT_PENDING');
  }
  if (auth.role !== 'partner' && role !== 'client') {
    throw new AppError('Only Partners can resend team member invitations.', 403, 'FORBIDDEN_ROLE');
  }
  if (!oldTokenHash) {
    throw new AppError('Invitation token record is missing.', 500, 'INVITATION_CORRUPT');
  }

  const newRawToken = generateRawInviteToken();
  const newTokenHash = sha256Hex(newRawToken);
  const newExpiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
  const newExpiresAtIso = newExpiresAt.toISOString();

  const newTokenFields: Record<string, unknown> = {
    tokenHash: newTokenHash,
    invitationId,
    firmId: auth.firmId,
    firmName,
    invitedEmail,
    role,
    status: 'pending',
    invitedBy: auth.uid,
    expiresAt: newExpiresAt,
  };
  if (role === 'client' && clientId) {
    newTokenFields.clientId = clientId;
    if (clientName) newTokenFields.clientName = clientName;
  }

  await commitFirestoreWrites(
    [
      {
        update: {
          name: getDocumentResourceName(`invitationTokens/${oldTokenHash}`),
          fields: encodeFields({ status: 'cancelled' }),
        },
        updateMask: { fieldPaths: ['status', 'updatedAt'] },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
      {
        update: {
          name: getDocumentResourceName(`invitationTokens/${newTokenHash}`),
          fields: encodeFields(newTokenFields),
        },
        updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
        currentDocument: { exists: false },
      },
      {
        update: {
          name: getDocumentResourceName(`firms/${auth.firmId}/invitations/${invitationId}`),
          fields: encodeFields({
            tokenHash: newTokenHash,
            expiresAt: newExpiresAt,
          }),
        },
        updateMask: { fieldPaths: ['tokenHash', 'expiresAt', 'updatedAt'] },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      },
    ],
    auth.token
  );

  const inviteUrl = buildInviteUrl(newRawToken, requestOrigin);
  const emailDelivery = await sendInvitationEmail({
    to: invitedEmail,
    firmName,
    roleLabel: ROLE_LABELS[role] ?? role,
    inviterName: auth.displayName ?? auth.email ?? 'Firm Administrator',
    inviteUrl,
    expiresAtIso: newExpiresAtIso,
    clientName,
  });

  return {
    invitationId,
    invitedEmail,
    expiresAt: newExpiresAtIso,
    inviteUrl,
    emailDelivery,
  };
}

export async function cancelFirmInvitation(auth: AuthenticatedContext, invitationId: string) {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }
  if (!isValidFirestoreId(invitationId)) {
    throw new AppError('Invalid invitation ID.', 400, 'VALIDATION_ERROR');
  }

  const invDoc = await getFirestoreDoc(`firms/${auth.firmId}/invitations/${invitationId}`, auth.token);
  if (!invDoc?.fields) {
    throw new AppError('Invitation not found.', 404, 'INVITATION_NOT_FOUND');
  }

  const status = readString(invDoc, 'status');
  const role = readString(invDoc, 'role') as UserRole;
  const tokenHash = readString(invDoc, 'tokenHash');
  const clientId = readString(invDoc, 'clientId');

  if (status !== 'pending') {
    throw new AppError('Only pending invitations can be cancelled.', 400, 'INVITATION_NOT_PENDING');
  }
  if (auth.role !== 'partner' && role !== 'client') {
    throw new AppError('Only Partners can cancel team member invitations.', 403, 'FORBIDDEN_ROLE');
  }

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/invitations/${invitationId}`),
        fields: encodeFields({ status: 'cancelled' }),
      },
      updateMask: { fieldPaths: ['status', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    },
  ];

  if (tokenHash) {
    writes.push({
      update: {
        name: getDocumentResourceName(`invitationTokens/${tokenHash}`),
        fields: encodeFields({ status: 'cancelled' }),
      },
      updateMask: { fieldPaths: ['status', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    });
  }

  if (role === 'client' && clientId && isValidFirestoreId(clientId)) {
    writes.push({
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/clients/${clientId}`),
        fields: encodeFields({ invitationStatus: 'none' }),
      },
      updateMask: { fieldPaths: ['invitationStatus', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    });
  }

  await commitFirestoreWrites(writes, auth.token);

  return { invitationId, status: 'cancelled' };
}

export async function acceptInvitationToken(auth: AuthenticatedContext, rawToken: string) {
  if (!auth.emailVerified || !auth.email) {
    throw new AppError('Please verify your email address before accepting an invitation.', 403, 'EMAIL_NOT_VERIFIED');
  }

  const trimmed = cleanText(rawToken, 200);
  if (trimmed.length < 20) {
    throw new AppError('Invalid invitation token.', 400, 'INVITATION_INVALID');
  }

  const tokenHash = sha256Hex(trimmed);
  const tokenDoc = await getFirestoreDoc(`invitationTokens/${tokenHash}`, auth.token);

  if (!tokenDoc?.fields) {
    throw new AppError(
      'This invitation link is invalid, already used, or addressed to a different email address.',
      403,
      'INVITATION_UNAVAILABLE'
    );
  }

  const status = readString(tokenDoc, 'status');
  const invitedEmail = normalizeEmail(readString(tokenDoc, 'invitedEmail') ?? '');
  const expiresAtRaw = readTimestamp(tokenDoc, 'expiresAt');
  const firmId = readString(tokenDoc, 'firmId') ?? '';
  const firmName = readString(tokenDoc, 'firmName') ?? '';
  const invitationId = readString(tokenDoc, 'invitationId') ?? '';
  const rawRole = readString(tokenDoc, 'role');
  const invitedBy = readString(tokenDoc, 'invitedBy') ?? '';
  const clientId = readString(tokenDoc, 'clientId');

  if (invitedEmail !== auth.email.toLowerCase()) {
    throw new AppError(
      'This invitation was issued for a different email address. Sign in with the invited email to continue.',
      403,
      'INVITATION_EMAIL_MISMATCH'
    );
  }
  if (status !== 'pending') {
    throw new AppError(
      status === 'accepted'
        ? 'This invitation has already been accepted.'
        : 'This invitation has been cancelled.',
      409,
      'INVITATION_NOT_PENDING'
    );
  }
  if (expiresAtRaw && new Date(expiresAtRaw).getTime() <= Date.now()) {
    throw new AppError(
      'This invitation link has expired. Ask your firm administrator to resend it.',
      410,
      'INVITATION_EXPIRED'
    );
  }
  if (!isValidUserRole(rawRole) || !isValidFirestoreId(firmId) || !isValidFirestoreId(invitationId)) {
    throw new AppError('Invitation record is incomplete.', 500, 'INVITATION_CORRUPT');
  }
  if (rawRole === 'client' && (!clientId || !isValidFirestoreId(clientId))) {
    throw new AppError('Client invitation is missing its linked client ID.', 500, 'INVITATION_CORRUPT');
  }

  const existingMember = await getFirestoreDoc(`firms/${firmId}/members/${auth.uid}`, auth.token);
  if (existingMember?.fields) {
    throw new AppError('You are already a member of this firm.', 409, 'ALREADY_MEMBER');
  }

  const existingUserDoc = await getFirestoreDoc(`users/${auth.uid}`, auth.token);
  const existingFirmIds = readStringArray(existingUserDoc, 'firmIds');
  const nextFirmIds = Array.from(new Set([firmId, ...existingFirmIds])).slice(0, 10);
  const displayName =
    readString(existingUserDoc, 'displayName') ??
    auth.displayName ??
    auth.email.split('@')[0] ??
    'FirmOS User';

  const memberFields: Record<string, unknown> = {
    userId: auth.uid,
    firmId,
    displayName,
    email: auth.email.toLowerCase(),
    role: rawRole,
    invitationId,
    invitationTokenHash: tokenHash,
    invitedBy,
    active: true,
  };
  if (rawRole === 'client' && clientId) {
    memberFields.clientId = clientId;
  }

  const userWrite: FirestoreWrite = existingUserDoc?.fields
    ? {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}`),
          fields: encodeFields({
            activeFirmId: firmId,
            firmIds: nextFirmIds,
          }),
        },
        updateMask: { fieldPaths: ['activeFirmId', 'firmIds', 'updatedAt'] },
        updateTransforms: serverTimestampTransforms('updatedAt'),
      }
    : {
        update: {
          name: getDocumentResourceName(`users/${auth.uid}`),
          fields: encodeFields({
            userId: auth.uid,
            displayName,
            title: ROLE_LABELS[rawRole],
            activeFirmId: firmId,
            firmIds: nextFirmIds,
          }),
        },
        updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
        currentDocument: { exists: false },
      };

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`invitationTokens/${tokenHash}`),
        fields: encodeFields({
          status: 'accepted',
          acceptedBy: auth.uid,
        }),
      },
      updateMask: { fieldPaths: ['status', 'acceptedBy', 'acceptedAt', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('acceptedAt', 'updatedAt'),
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${firmId}/invitations/${invitationId}`),
        fields: encodeFields({
          status: 'accepted',
          acceptedBy: auth.uid,
        }),
      },
      updateMask: { fieldPaths: ['status', 'acceptedBy', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${firmId}/members/${auth.uid}`),
        fields: encodeFields(memberFields),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    userWrite,
  ];

  if (rawRole === 'client' && clientId) {
    writes.push({
      update: {
        name: getDocumentResourceName(`firms/${firmId}/clients/${clientId}`),
        fields: encodeFields({
          invitationStatus: 'active',
          hasPortalAccess: true,
        }),
      },
      updateMask: { fieldPaths: ['invitationStatus', 'hasPortalAccess', 'updatedAt'] },
      updateTransforms: serverTimestampTransforms('updatedAt'),
    });
  } else {
    const activityId = generateSecureId('act');
    writes.push({
      update: {
        name: getDocumentResourceName(`firms/${firmId}/activityLogs/${activityId}`),
        fields: encodeFields({
          activityLogId: activityId,
          firmId,
          actorId: auth.uid,
          actorType: 'system',
          action: `accepted ${ROLE_LABELS[rawRole].toLowerCase()} invitation`,
          subject: displayName,
          category: 'Account',
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    });
  }

  await commitFirestoreWrites(writes, auth.token);

  return {
    firmId,
    firmName,
    role: rawRole,
    clientId: rawRole === 'client' ? clientId : null,
    active: true,
  };
}

export async function listFirmClients(auth: AuthenticatedContext) {
  if (!auth.firmId || !auth.role) {
    throw new AppError('Active firm membership is required.', 403, 'MEMBERSHIP_REQUIRED');
  }

  let docs: FirestoreDocument[];
  const canReadPrivate = auth.role === 'partner' || auth.role === 'manager';

  if (canReadPrivate) {
    docs = await listFirestoreCollection(
      `firms/${auth.firmId}/clients`,
      auth.token,
      100,
      buildSafeAuthDiag(auth)
    );
  } else {
    // Firestore list rules require staff queries to constrain by an assigned UID field.
    const assignmentFields = ['staffId', 'managerId', 'partnerId', 'createdBy'] as const;
    const batches = await Promise.all(
      assignmentFields.map((field) =>
        runFirestoreQuery(
          `firms/${auth.firmId}`,
          {
            from: [{ collectionId: 'clients' }],
            where: {
              fieldFilter: {
                field: { fieldPath: field },
                op: 'EQUAL',
                value: { stringValue: auth.uid },
              },
            },
            limit: 100,
          },
          auth.token
        )
      )
    );
    const byId = new Map<string, FirestoreDocument>();
    for (const batch of batches) {
      for (const doc of batch) {
        const id = readString(doc, 'clientId') ?? getDocumentIdFromName(doc.name);
        if (id && !byId.has(id)) {
          byId.set(id, doc);
        }
      }
    }
    docs = Array.from(byId.values());
  }

  const clients = await Promise.all(
    docs.map(async (doc) => {
      const clientId = readString(doc, 'clientId') ?? getDocumentIdFromName(doc.name);
      const staffId = readString(doc, 'staffId');
      const managerId = readString(doc, 'managerId');
      const partnerId = readString(doc, 'partnerId');
      const createdBy = readString(doc, 'createdBy');

      const includePrivate =
        canReadPrivate ||
        (auth.role === 'staff' &&
          (staffId === auth.uid ||
            managerId === auth.uid ||
            partnerId === auth.uid ||
            createdBy === auth.uid));

      const privateDoc =
        includePrivate && clientId
          ? await getFirestoreDoc(`firms/${auth.firmId}/clients/${clientId}/private/contact`, auth.token)
          : null;

      return {
        clientId,
        firmId: readString(doc, 'firmId') ?? auth.firmId!,
        clientCode: readString(doc, 'clientCode') ?? '',
        name: readString(doc, 'name') ?? '',
        entityType: readString(doc, 'entityType') ?? '',
        category: readString(doc, 'category') ?? 'GST',
        taxId: readString(doc, 'taxId') ?? '',
        status: readString(doc, 'status') ?? 'active',
        invitationStatus: readString(doc, 'invitationStatus') ?? 'none',
        hasPortalAccess: readBool(doc, 'hasPortalAccess'),
        partnerId,
        managerId,
        staffId,
        email: readString(privateDoc, 'email') ?? '',
        phone: readString(privateDoc, 'phone') ?? '',
        contactName: readString(privateDoc, 'contactName') ?? '',
        address: readString(privateDoc, 'address') ?? '',
        createdAt: readTimestamp(doc, 'createdAt') ?? doc.createTime ?? '',
      };
    })
  );

  return clients.sort((a, b) => a.name.localeCompare(b.name));
}

export interface CreateClientInput {
  name: string;
  entityType: string;
  category: string;
  email?: string;
  phone?: string;
  contactName?: string;
  address?: string;
  taxId?: string;
  assignedUserId?: string;
  assignedRole?: 'manager' | 'staff';
  sendInvite?: boolean;
}

export async function createFirmClient(
  auth: AuthenticatedContext,
  input: CreateClientInput,
  requestOrigin: string | null
) {
  if (!auth.firmId || (auth.role !== 'partner' && auth.role !== 'manager')) {
    throw new AppError('Only Partners or Managers can add clients.', 403, 'FORBIDDEN_ROLE');
  }

  const name = cleanText(input.name, 180);
  const entityType = cleanText(input.entityType, 64) || 'Private Limited';
  const category = VALID_CATEGORIES.has(input.category) ? input.category : 'GST';
  const email = normalizeEmail(input.email);
  const phone = cleanText(input.phone, 32);
  const contactName = cleanText(input.contactName, 120);
  const address = cleanText(input.address, 400);
  const taxId = cleanText(input.taxId, 32).toUpperCase();
  const assignedUserId = cleanText(input.assignedUserId, 128);
  const sendInvite = Boolean(input.sendInvite && email);

  if (!name) throw new AppError('Client name is required.', 400, 'VALIDATION_ERROR');
  if (email && !isBasicEmail(email)) {
    throw new AppError('Please provide a valid client email address.', 400, 'VALIDATION_ERROR');
  }
  if (assignedUserId && !isValidFirestoreId(assignedUserId)) {
    throw new AppError('Invalid assigned team member ID.', 400, 'VALIDATION_ERROR');
  }

  const clientId = generateSecureId('cli');
  const clientCode = `CL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const activityId = generateSecureId('act');

  const clientFields: Record<string, unknown> = {
    clientId,
    firmId: auth.firmId,
    clientCode,
    name,
    entityType,
    category,
    assignedServices: [category],
    status: 'active',
    invitationStatus: sendInvite ? 'pending' : 'none',
    hasPortalAccess: false,
    partnerId: auth.role === 'partner' ? auth.uid : undefined,
    managerId:
      input.assignedRole === 'manager' && assignedUserId
        ? assignedUserId
        : auth.role === 'manager'
          ? auth.uid
          : undefined,
    staffId: input.assignedRole === 'staff' && assignedUserId ? assignedUserId : undefined,
    createdBy: auth.uid,
  };
  if (taxId) clientFields.taxId = taxId;

  const privateFields: Record<string, unknown> = {
    clientId,
    firmId: auth.firmId,
  };
  if (email) privateFields.email = email;
  if (phone) privateFields.phone = phone;
  if (contactName) privateFields.contactName = contactName;
  if (address) privateFields.address = address;

  const writes: FirestoreWrite[] = [
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/clients/${clientId}`),
        fields: encodeFields(clientFields),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
      currentDocument: { exists: false },
    },
    {
      update: {
        name: getDocumentResourceName(`firms/${auth.firmId}/clients/${clientId}/private/contact`),
        fields: encodeFields(privateFields),
      },
      updateTransforms: serverTimestampTransforms('createdAt', 'updatedAt'),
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
          action: 'added client entity',
          subject: name,
          category,
        }),
      },
      updateTransforms: serverTimestampTransforms('createdAt'),
      currentDocument: { exists: false },
    },
  ];

  await commitFirestoreWrites(writes, auth.token);

  let invitation = null;
  if (sendInvite && email) {
    invitation = await createFirmInvitation(
      auth,
      {
        email,
        inviteeName: contactName || name,
        role: 'client',
        clientId,
        clientName: name,
      },
      requestOrigin
    );
  }

  return {
    client: {
      clientId,
      firmId: auth.firmId,
      clientCode,
      name,
      entityType,
      category,
      taxId,
      status: 'active',
      invitationStatus: invitation ? 'pending' : 'none',
      hasPortalAccess: false,
      email,
      phone,
      contactName,
      address,
    },
    invitation,
  };
}

export async function getClientWorkspaceSummary(auth: AuthenticatedContext) {
  if (!auth.firmId || auth.role !== 'client' || !auth.clientId) {
    throw new AppError('Client workspace access is required.', 403, 'FORBIDDEN_ROLE');
  }

  const clientDoc = await getFirestoreDoc(
    `firms/${auth.firmId}/clients/${auth.clientId}`,
    auth.token
  );
  if (!clientDoc?.fields) {
    throw new AppError('Assigned client record not found.', 404, 'CLIENT_NOT_FOUND');
  }

  return {
    firmId: auth.firmId,
    firmName: auth.firmName ?? '',
    clientId: auth.clientId,
    clientCode: readString(clientDoc, 'clientCode') ?? '',
    clientName: readString(clientDoc, 'name') ?? '',
    entityType: readString(clientDoc, 'entityType') ?? '',
    category: readString(clientDoc, 'category') ?? '',
    status: readString(clientDoc, 'status') ?? 'active',
  };
}
