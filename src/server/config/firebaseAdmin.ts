import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { AppError } from '../utils/errors.ts';

export interface FirebaseProjectMetadata {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedMeta: FirebaseProjectMetadata | null = null;
let cachedApp: App | null = null;

export function getFirebaseProjectMetadata(): FirebaseProjectMetadata {
  if (cachedMeta) return cachedMeta;

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<FirebaseProjectMetadata>;
    const projectId = parsed.projectId?.trim();
    const firestoreDatabaseId = parsed.firestoreDatabaseId?.trim();

    if (
      !projectId ||
      !firestoreDatabaseId ||
      projectId === 'remixed-project-id' ||
      firestoreDatabaseId === 'remixed-firestore-database-id'
    ) {
      throw new AppError(
        'Firebase project configuration is incomplete or contains placeholder values.',
        503,
        'AUTH_CONFIG_INVALID'
      );
    }

    cachedMeta = { projectId, firestoreDatabaseId };
    return cachedMeta;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      'Unable to load Firebase project configuration on the server.',
      503,
      'AUTH_CONFIG_UNAVAILABLE'
    );
  }
}

export function getFirebaseAdminApp(): App {
  if (cachedApp) return cachedApp;

  const { projectId } = getFirebaseProjectMetadata();
  // Initialize with projectId only so cryptographic ID token verification requires no IAM credentials.
  cachedApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return cachedApp;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  if (!idToken || idToken.trim().length < 20) {
    throw new AppError('Authentication token is missing or malformed.', 401, 'AUTH_TOKEN_MISSING');
  }

  try {
    const adminApp = getFirebaseAdminApp();
    return await getAuth(adminApp).verifyIdToken(idToken.trim());
  } catch (error) {
    const errCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';

    if (errCode === 'auth/id-token-expired') {
      throw new AppError('Your session has expired. Please sign in again.', 401, 'AUTH_TOKEN_EXPIRED');
    }

    throw new AppError('Invalid or unauthorized authentication token.', 401, 'AUTH_TOKEN_INVALID');
  }
}
