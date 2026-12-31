import { isValidUserRole, type UserRole } from '../config/permissions.ts';
import {
  getFirestoreDoc,
  readBool,
  readString,
  readStringArray,
} from './firestoreRestClient.ts';

export interface FirmSummary {
  firmId: string;
  firmName: string;
  registrationNo: string;
  financialYear: string;
  officeSummary: string;
  role: UserRole;
  clientId: string | null;
  active: boolean;
}

export interface ResolvedFirmMembership {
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
  availableFirms: FirmSummary[];
}

export function isValidFirestoreId(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(value);
}

const EMPTY_MEMBERSHIP: ResolvedFirmMembership = {
  displayName: null,
  firmId: null,
  firmName: null,
  firmRegistrationNo: null,
  firmFinancialYear: null,
  firmOfficeSummary: null,
  ownedFirmId: null,
  role: null,
  clientId: null,
  active: false,
  availableFirms: [],
};

export async function resolveMembershipForVerifiedUser(
  uid: string,
  verifiedIdToken: string
): Promise<ResolvedFirmMembership> {
  if (!isValidFirestoreId(uid)) {
    return { ...EMPTY_MEMBERSHIP };
  }

  // Forward the caller's verified ID token so Firestore Security Rules enforce access control.
  const userDoc = await getFirestoreDoc(`users/${uid}`, verifiedIdToken);
  const displayName = readString(userDoc, 'displayName');
  const activeFirmId = readString(userDoc, 'activeFirmId');
  const ownedFirmId = readString(userDoc, 'ownedFirmId');
  const rawFirmIds = readStringArray(userDoc, 'firmIds');

  const candidateFirmIds = Array.from(
    new Set(
      [activeFirmId, ownedFirmId, ...rawFirmIds].filter(
        (id): id is string => typeof id === 'string' && isValidFirestoreId(id)
      )
    )
  ).slice(0, 10);

  if (candidateFirmIds.length === 0) {
    return {
      ...EMPTY_MEMBERSHIP,
      displayName,
      ownedFirmId,
    };
  }

  const resolvedFirms: FirmSummary[] = [];

  for (const firmId of candidateFirmIds) {
    const memberDoc = await getFirestoreDoc(`firms/${firmId}/members/${uid}`, verifiedIdToken);
    if (!memberDoc?.fields) continue;

    const rawRole = readString(memberDoc, 'role');
    const role = isValidUserRole(rawRole) ? rawRole : null;
    const isActive = readBool(memberDoc, 'active') && role !== null;
    const rawClientId = readString(memberDoc, 'clientId');
    const clientId = rawClientId && isValidFirestoreId(rawClientId) ? rawClientId : null;

    if (!role) continue;

    const firmDoc = isActive
      ? await getFirestoreDoc(`firms/${firmId}`, verifiedIdToken)
      : null;

    resolvedFirms.push({
      firmId,
      firmName: readString(firmDoc, 'name') ?? firmId,
      registrationNo: readString(firmDoc, 'registrationNo') ?? '',
      financialYear: readString(firmDoc, 'financialYear') ?? '',
      officeSummary: readString(firmDoc, 'officeSummary') ?? '',
      role,
      clientId,
      active: isActive,
    });
  }

  const targetFirmId =
    activeFirmId && resolvedFirms.some((f) => f.firmId === activeFirmId)
      ? activeFirmId
      : resolvedFirms.find((f) => f.active)?.firmId ??
        resolvedFirms[0]?.firmId ??
        activeFirmId;

  const selected = targetFirmId
    ? resolvedFirms.find((f) => f.firmId === targetFirmId) ?? null
    : null;

  if (!selected) {
    return {
      ...EMPTY_MEMBERSHIP,
      displayName,
      firmId: activeFirmId,
      ownedFirmId,
      availableFirms: resolvedFirms,
    };
  }

  return {
    displayName,
    firmId: selected.firmId,
    firmName: selected.active ? selected.firmName : null,
    firmRegistrationNo: selected.active ? selected.registrationNo : null,
    firmFinancialYear: selected.active ? selected.financialYear : null,
    firmOfficeSummary: selected.active ? selected.officeSummary : null,
    ownedFirmId,
    role: selected.role,
    clientId: selected.clientId,
    active: selected.active,
    availableFirms: resolvedFirms.filter((f) => f.active),
  };
}
