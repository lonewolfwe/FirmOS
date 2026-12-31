import { serverConfig } from '../config/env.ts';
import { getFirebaseProjectMetadata } from '../config/firebaseAdmin.ts';
import { isValidUserRole, type UserRole } from '../config/permissions.ts';
import { logger } from '../utils/logger.ts';

interface FirestoreStringValue {
  stringValue?: string;
}

interface FirestoreBooleanValue {
  booleanValue?: boolean;
}

type FirestoreFieldValue = FirestoreStringValue & FirestoreBooleanValue;

interface FirestoreDocumentResponse {
  fields?: Record<string, FirestoreFieldValue>;
}

export interface ResolvedFirmMembership {
  displayName: string | null;
  firmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
}

function isValidFirestoreId(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(value);
}

async function fetchFirestoreDocument(
  documentPath: string,
  bearerToken: string
): Promise<FirestoreDocumentResponse | null> {
  const { projectId, firestoreDatabaseId } = getFirebaseProjectMetadata();
  const safePath = documentPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const url =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${safePath}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
      signal: AbortSignal.timeout(serverConfig.dbCheckTimeoutMs),
    });

    if (response.status === 404 || response.status === 403) {
      return null;
    }

    if (!response.ok) {
      logger.warn('Unexpected status fetching Firestore membership document', {
        status: response.status,
      });
      return null;
    }

    return (await response.json()) as FirestoreDocumentResponse;
  } catch (error) {
    logger.warn('Failed to fetch Firestore membership document', {
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
    return null;
  }
}

export async function resolveMembershipForVerifiedUser(
  uid: string,
  verifiedIdToken: string
): Promise<ResolvedFirmMembership> {
  if (!isValidFirestoreId(uid)) {
    return {
      displayName: null,
      firmId: null,
      role: null,
      clientId: null,
      active: false,
    };
  }

  // Forward the caller's verified ID token so Firestore Security Rules enforce access control.
  const userDoc = await fetchFirestoreDocument(`users/${uid}`, verifiedIdToken);
  const displayName = userDoc?.fields?.displayName?.stringValue ?? null;
  const activeFirmId = userDoc?.fields?.activeFirmId?.stringValue ?? null;

  if (!activeFirmId || !isValidFirestoreId(activeFirmId)) {
    return {
      displayName,
      firmId: null,
      role: null,
      clientId: null,
      active: false,
    };
  }

  const memberDoc = await fetchFirestoreDocument(
    `firms/${activeFirmId}/members/${uid}`,
    verifiedIdToken
  );

  if (!memberDoc?.fields) {
    return {
      displayName,
      firmId: activeFirmId,
      role: null,
      clientId: null,
      active: false,
    };
  }

  const rawRole = memberDoc.fields.role?.stringValue;
  const role = isValidUserRole(rawRole) ? rawRole : null;
  const active = memberDoc.fields.active?.booleanValue === true;
  const rawClientId = memberDoc.fields.clientId?.stringValue ?? null;
  const clientId = rawClientId && isValidFirestoreId(rawClientId) ? rawClientId : null;

  return {
    displayName,
    firmId: activeFirmId,
    role,
    clientId,
    active: active && role !== null,
  };
}
