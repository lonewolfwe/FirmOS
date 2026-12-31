import {
  browserLocalPersistence,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import type { AuthUserProfile, Permission, UserRole } from '../types/auth';

interface ServerAuthMeResponse {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  firmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
}

interface ServerErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

let persistenceInitialized = false;

async function ensureAuthPersistence(): Promise<void> {
  if (persistenceInitialized) return;
  await setPersistence(auth, browserLocalPersistence);
  persistenceInitialized = true;
}

export function mapAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Contact your firm administrator if you need access.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been deactivated. Contact your firm administrator.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Unable to reach the authentication service. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is not enabled yet in Firebase Console. Enable it under Authentication > Sign-in method.';
    case 'auth/missing-email':
      return 'Please enter your email address first.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Authentication failed. Please try again.';
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  await ensureAuthPersistence();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function sendResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchAuthenticatedProfile(user: User): Promise<AuthUserProfile> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/v1/auth/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ServerErrorPayload;
    throw new Error(payload.error?.message ?? 'Unable to verify your session with the server.');
  }

  const data = (await response.json()) as ServerAuthMeResponse;
  return {
    uid: data.uid,
    email: data.email,
    emailVerified: data.emailVerified,
    displayName: data.displayName,
    firmId: data.firmId,
    role: data.role,
    clientId: data.clientId,
    active: data.active,
    permissions: data.permissions,
  };
}
