import {
  applyActionCode,
  browserLocalPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from '../lib/firebase';
import type {
  AuthUserProfile,
  FirmSummary,
  PendingFirmRegistrationDraft,
  Permission,
  UserRole,
} from '../types/auth';

export const VERIFICATION_RESEND_COOLDOWN_MS = 60_000;
export const PASSWORD_RESET_COOLDOWN_MS = 60_000;

interface ServerAuthMeResponse {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  firmId: string | null;
  firmName?: string | null;
  firmRegistrationNo?: string | null;
  firmFinancialYear?: string | null;
  firmOfficeSummary?: string | null;
  ownedFirmId?: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
  availableFirms?: FirmSummary[];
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

export function extractAuthErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.length > 0) {
      return code;
    }
  }
  return 'unknown';
}

export function logAuthDiagnostic(context: string, error: unknown): void {
  const code = extractAuthErrorCode(error);
  // Safe diagnostic metadata only: never log emails, passwords, tokens, or raw error objects.
  console.warn('[FirmOS Auth]', {
    context,
    code,
    projectId: firebaseConfig.projectId,
    authDomain: firebaseConfig.authDomain,
  });
}

export function mapAuthErrorMessage(error: unknown): string {
  const code = extractAuthErrorCode(error);

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Contact your firm administrator if you need access.';
    case 'auth/email-already-in-use':
      return 'An account already exists for this email address. Please sign in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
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
    case 'auth/configuration-not-found':
    case 'auth/invalid-api-key':
      return 'Firebase authentication configuration is invalid. Please contact your firm administrator.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Firebase Authentication. Add it in Firebase Console under Authentication > Settings > Authorized domains.';
    case 'auth/internal-error':
      return 'The authentication service encountered an internal error. Please try again.';
    case 'auth/missing-email':
      return 'Please enter your email address first.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Authentication failed. Please try again.';
  }
}

export function mapVerificationErrorMessage(error: unknown): string {
  const code = extractAuthErrorCode(error);

  switch (code) {
    case 'auth/too-many-requests':
      return 'Too many verification emails were requested recently. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Unable to reach Firebase Authentication. Check your internet connection and try again.';
    case 'auth/user-token-expired':
    case 'auth/requires-recent-login':
    case 'auth/user-mismatch':
      return 'Your session needs to be refreshed. Please sign out and sign in again to resend the verification email.';
    case 'auth/user-disabled':
      return 'This account has been deactivated. Contact your firm administrator.';
    case 'auth/operation-not-allowed':
      return 'Email verification delivery is not enabled in Firebase Console. Contact your firm administrator.';
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
    case 'auth/missing-continue-uri':
    case 'auth/unauthorized-domain':
      return 'The verification link domain is not authorized in Firebase Console. Contact your firm administrator.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This verification link is invalid or has expired. Sign in to FirmOS and request a new verification email.';
    case 'auth/configuration-not-found':
    case 'auth/invalid-api-key':
      return 'Firebase authentication configuration is invalid. Contact your firm administrator.';
    case 'auth/internal-error':
      return 'The authentication service encountered a temporary error. Please try again.';
    default:
      if (error instanceof Error && error.message && code === 'unknown') {
        return error.message;
      }
      return 'Unable to send or verify your email right now. Please try again in a moment.';
  }
}

export function mapPasswordResetErrorMessage(error: unknown): string {
  const code = extractAuthErrorCode(error);

  switch (code) {
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many reset requests were sent recently. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Unable to reach the authentication service. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Password reset is not enabled in Firebase Console. Contact your firm administrator.';
    case 'auth/unauthorized-domain':
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
      return 'Password reset links are not authorized for this domain yet. Contact your firm administrator.';
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return 'This password reset link is invalid or has expired. Please request a new reset link.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/configuration-not-found':
    case 'auth/invalid-api-key':
      return 'Firebase authentication configuration is invalid. Contact your firm administrator.';
    case 'auth/internal-error':
      return 'The authentication service encountered an internal error. Please try again.';
    default:
      return 'Unable to process your password reset request right now. Please try again.';
  }
}

export function isBasicValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  await ensureAuthPersistence();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function registerAuthAccount(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  await ensureAuthPersistence();
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName?.trim()) {
    await updateProfile(credential.user, { displayName: displayName.trim().slice(0, 120) });
  }
  return credential.user;
}

export async function sendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function reloadCurrentUser(): Promise<User | null> {
  const current = auth.currentUser;
  if (!current) return null;
  await current.reload();
  return auth.currentUser;
}

export async function sendResetEmail(email: string): Promise<void> {
  const trimmed = email.trim();
  try {
    await sendPasswordResetEmail(auth, trimmed);
  } catch (error) {
    if (extractAuthErrorCode(error) === 'auth/user-not-found') {
      return;
    }
    throw error;
  }
}

export async function applyEmailVerificationCode(oobCode: string): Promise<void> {
  await applyActionCode(auth, oobCode);
}

export async function verifyResetCodeEmail(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function confirmResetPassword(oobCode: string, newPassword: string): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchAuthenticatedProfile(
  user: User,
  forceRefreshToken = false
): Promise<AuthUserProfile> {
  const idToken = await user.getIdToken(forceRefreshToken);
  const response = await fetch('/api/v1/auth/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ServerErrorPayload;
    const message = payload.error?.message ?? 'Unable to verify your session with the server.';
    const err = new Error(message) as Error & { code?: string };
    err.code = payload.error?.code ?? `http/${response.status}`;
    throw err;
  }

  const data = (await response.json()) as ServerAuthMeResponse;
  return {
    uid: data.uid,
    email: data.email,
    emailVerified: data.emailVerified,
    displayName: data.displayName,
    firmId: data.firmId,
    firmName: data.firmName ?? null,
    firmRegistrationNo: data.firmRegistrationNo ?? null,
    firmFinancialYear: data.firmFinancialYear ?? null,
    firmOfficeSummary: data.firmOfficeSummary ?? null,
    ownedFirmId: data.ownedFirmId ?? null,
    role: data.role,
    clientId: data.clientId,
    active: data.active,
    permissions: data.permissions,
    availableFirms: Array.isArray(data.availableFirms) ? data.availableFirms : [],
  };
}

// Password-free draft storage so firm details survive the email-verification round trip.
function pendingDraftKey(uid: string): string {
  return `firmos:pending-firm-draft:${uid}`;
}

export function savePendingFirmDraft(uid: string, draft: PendingFirmRegistrationDraft): void {
  try {
    window.localStorage.setItem(pendingDraftKey(uid), JSON.stringify(draft));
  } catch {
    // Ignore storage quota/access errors.
  }
}

export function loadPendingFirmDraft(uid: string | null): PendingFirmRegistrationDraft | null {
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(pendingDraftKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingFirmRegistrationDraft;
    if (!parsed?.firmName || !parsed?.firmEmail || !parsed?.partnerName) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingFirmDraft(uid: string | null): void {
  if (!uid) return;
  try {
    window.localStorage.removeItem(pendingDraftKey(uid));
  } catch {
    // Ignore storage access errors.
  }
}
