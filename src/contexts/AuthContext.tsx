import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  clearPendingFirmDraft,
  fetchAuthenticatedProfile,
  loadPendingFirmDraft,
  logAuthDiagnostic,
  mapAuthErrorMessage,
  mapPasswordResetErrorMessage,
  mapVerificationErrorMessage,
  registerAuthAccount,
  reloadCurrentUser,
  sendResetEmail,
  sendVerificationEmail as sendFirebaseVerificationEmail,
  signInWithEmail,
  signOutUser,
} from '../services/authService';
import { apiRegisterFirm, apiSwitchFirm } from '../services/onboardingApi';
import type { AuthUserProfile, FirmSummary, Permission, UserRole } from '../types/auth';

export type VerificationRefreshResult =
  | { status: 'verified-active'; profile: AuthUserProfile }
  | { status: 'verified-inactive'; profile: AuthUserProfile }
  | { status: 'unverified'; profile: AuthUserProfile }
  | { status: 'signed-out'; profile: null }
  | { status: 'error'; profile: null; message: string };

export interface AuthContextValue {
  firebaseUser: User | null;
  profile: AuthUserProfile | null;
  isAuthenticated: boolean;
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  firmId: string | null;
  firmName: string | null;
  firmRegistrationNo: string | null;
  firmFinancialYear: string | null;
  firmOfficeSummary: string | null;
  ownedFirmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
  availableFirms: FirmSummary[];
  authReady: boolean;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<AuthUserProfile>;
  registerAccount: (email: string, password: string, displayName?: string) => Promise<User>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  refreshProfile: () => Promise<AuthUserProfile | null>;
  refreshVerificationStatus: () => Promise<VerificationRefreshResult>;
  switchFirm: (firmId: string) => Promise<AuthUserProfile | null>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  hasPermission: (permission: Permission) => boolean;
  hasRole: (...roles: UserRole[]) => boolean;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

function buildFallbackProfile(user: User, verifiedOverride?: boolean): AuthUserProfile {
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: verifiedOverride ?? user.emailVerified,
    displayName: user.displayName ?? user.email ?? 'FirmOS User',
    firmId: null,
    firmName: null,
    firmRegistrationNo: null,
    firmFinancialYear: null,
    firmOfficeSummary: null,
    ownedFirmId: null,
    role: null,
    clientId: null,
    active: false,
    permissions: [],
    availableFirms: [],
  };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthUserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const authMutationInFlightRef = useRef(false);

  const loadProfileForUser = useCallback(
    async (user: User, forceRefreshToken = false): Promise<AuthUserProfile> => {
      try {
        const serverProfile = await fetchAuthenticatedProfile(user, forceRefreshToken);
        setProfile({ ...serverProfile });
        return serverProfile;
      } catch (err) {
        const fallbackProfile = buildFallbackProfile(user);
        setProfile(fallbackProfile);
        throw err;
      }
    },
    []
  );

  // If a verified user still has a saved firm registration draft and no firm membership yet,
  // auto-provision the firm + Partner membership atomically on the server.
  const maybeProvisionPendingFirm = useCallback(
    async (user: User, currentProfile: AuthUserProfile): Promise<AuthUserProfile> => {
      if (!currentProfile.emailVerified || currentProfile.active || currentProfile.ownedFirmId) {
        if (currentProfile.ownedFirmId || currentProfile.active) {
          clearPendingFirmDraft(user.uid);
        }
        return currentProfile;
      }

      const draft = loadPendingFirmDraft(user.uid);
      if (!draft) return currentProfile;

      await apiRegisterFirm({
        firmName: draft.firmName,
        registrationNo: draft.registrationNo,
        firmEmail: draft.firmEmail,
        contactPhone: draft.contactPhone,
        officeAddress: draft.officeAddress,
        partnerName: draft.partnerName,
        partnerPhone: draft.partnerPhone,
      });

      clearPendingFirmDraft(user.uid);
      return loadProfileForUser(user, true);
    },
    [loadProfileForUser]
  );

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!isMounted) return;
      setFirebaseUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setError(null);
        setAuthReady(true);
        return;
      }

      if (authMutationInFlightRef.current) {
        return;
      }

      try {
        const loaded = await loadProfileForUser(nextUser, false);
        if (loaded.emailVerified && !loaded.active) {
          await maybeProvisionPendingFirm(nextUser, loaded).catch((err) => {
            logAuthDiagnostic('auto-provision-firm', err);
          });
        }
        if (isMounted) setError(null);
      } catch (err) {
        logAuthDiagnostic('session-profile-load', err);
        if (isMounted) setError(mapAuthErrorMessage(err));
      } finally {
        if (isMounted) setAuthReady(true);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [loadProfileForUser, maybeProvisionPendingFirm]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUserProfile> => {
      setLoading(true);
      setError(null);
      authMutationInFlightRef.current = true;
      try {
        const user = await signInWithEmail(email, password);
        setFirebaseUser(user);
        let loadedProfile = await loadProfileForUser(user, false);
        if (loadedProfile.emailVerified && !loadedProfile.active) {
          loadedProfile = await maybeProvisionPendingFirm(user, loadedProfile).catch((err) => {
            logAuthDiagnostic('login-provision-firm', err);
            return loadedProfile;
          });
        }
        setAuthReady(true);
        return loadedProfile;
      } catch (err) {
        logAuthDiagnostic('sign-in', err);
        const message = mapAuthErrorMessage(err);
        setError(message);
        throw new Error(message);
      } finally {
        authMutationInFlightRef.current = false;
        setLoading(false);
      }
    },
    [loadProfileForUser, maybeProvisionPendingFirm]
  );

  const registerAccount = useCallback(
    async (email: string, password: string, displayName?: string): Promise<User> => {
      setLoading(true);
      setError(null);
      authMutationInFlightRef.current = true;
      try {
        const user = await registerAuthAccount(email, password, displayName);
        setFirebaseUser(user);
        setProfile(buildFallbackProfile(user, false));
        setAuthReady(true);
        return user;
      } catch (err) {
        logAuthDiagnostic('register-account', err);
        const message = mapAuthErrorMessage(err);
        setError(message);
        throw new Error(message);
      } finally {
        authMutationInFlightRef.current = false;
        setLoading(false);
      }
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      await signOutUser();
      setFirebaseUser(null);
      setProfile(null);
    } catch (err) {
      logAuthDiagnostic('sign-out', err);
      const message = mapAuthErrorMessage(err);
      setError(message);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      await sendResetEmail(email);
    } catch (err) {
      logAuthDiagnostic('password-reset', err);
      const message = mapPasswordResetErrorMessage(err);
      setError(message);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const sendVerificationEmail = useCallback(async (): Promise<void> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      const message = 'Your session has expired. Please sign in again to send a verification email.';
      setError(message);
      throw new Error(message);
    }

    setLoading(true);
    setError(null);
    try {
      await sendFirebaseVerificationEmail(currentUser);
    } catch (err) {
      logAuthDiagnostic('send-verification-email', err);
      const message = mapVerificationErrorMessage(err);
      setError(message);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<VerificationRefreshResult> => {
    if (!auth.currentUser) {
      setFirebaseUser(null);
      setProfile(null);
      return { status: 'signed-out', profile: null };
    }

    setLoading(true);
    setError(null);
    try {
      const refreshedUser = await reloadCurrentUser();
      if (!refreshedUser) {
        setFirebaseUser(null);
        setProfile(null);
        return { status: 'signed-out', profile: null };
      }

      setFirebaseUser(refreshedUser);
      await refreshedUser.getIdToken(true);

      let updatedProfile = await loadProfileForUser(refreshedUser, false);
      setAuthReady(true);

      if (!refreshedUser.emailVerified || !updatedProfile.emailVerified) {
        return { status: 'unverified', profile: updatedProfile };
      }

      if (!updatedProfile.active || !updatedProfile.role || !updatedProfile.firmId) {
        const draft = loadPendingFirmDraft(refreshedUser.uid);
        if (draft) {
          updatedProfile = await maybeProvisionPendingFirm(refreshedUser, updatedProfile);
        }
      }

      if (!updatedProfile.active || !updatedProfile.role || !updatedProfile.firmId) {
        return { status: 'verified-inactive', profile: updatedProfile };
      }

      return { status: 'verified-active', profile: updatedProfile };
    } catch (err) {
      logAuthDiagnostic('refresh-verification-status', err);
      const message = mapVerificationErrorMessage(err);
      setError(message);
      return { status: 'error', profile: null, message };
    } finally {
      setLoading(false);
    }
  }, [loadProfileForUser, maybeProvisionPendingFirm]);

  const refreshProfile = useCallback(async (): Promise<AuthUserProfile | null> => {
    const result = await refreshVerificationStatus();
    return result.profile;
  }, [refreshVerificationStatus]);

  const switchFirm = useCallback(
    async (firmId: string): Promise<AuthUserProfile | null> => {
      if (!auth.currentUser) return null;
      setLoading(true);
      setError(null);
      try {
        await apiSwitchFirm(firmId);
        return await loadProfileForUser(auth.currentUser, true);
      } catch (err) {
        logAuthDiagnostic('switch-firm', err);
        const message = err instanceof Error ? err.message : 'Unable to switch firm workspace.';
        setError(message);
        throw new Error(message);
      } finally {
        setLoading(false);
      }
    },
    [loadProfileForUser]
  );

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken(forceRefresh);
  }, []);

  const hasPermission = useCallback(
    (permission: Permission): boolean => {
      if (!profile?.emailVerified || !profile.active || !profile.role) return false;
      return profile.permissions.includes(permission);
    },
    [profile]
  );

  const hasRole = useCallback(
    (...roles: UserRole[]): boolean => {
      if (!profile?.emailVerified || !profile.active || !profile.role) return false;
      return roles.includes(profile.role);
    },
    [profile]
  );

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      isAuthenticated: Boolean(firebaseUser),
      uid: profile?.uid ?? firebaseUser?.uid ?? null,
      email: profile?.email ?? firebaseUser?.email ?? null,
      emailVerified: profile?.emailVerified ?? firebaseUser?.emailVerified ?? false,
      displayName: profile?.displayName ?? firebaseUser?.displayName ?? firebaseUser?.email ?? 'FirmOS User',
      firmId: profile?.firmId ?? null,
      firmName: profile?.firmName ?? null,
      firmRegistrationNo: profile?.firmRegistrationNo ?? null,
      firmFinancialYear: profile?.firmFinancialYear ?? null,
      firmOfficeSummary: profile?.firmOfficeSummary ?? null,
      ownedFirmId: profile?.ownedFirmId ?? null,
      role: profile?.role ?? null,
      clientId: profile?.clientId ?? null,
      active: profile?.active ?? false,
      permissions: profile?.permissions ?? [],
      availableFirms: profile?.availableFirms ?? [],
      authReady,
      loading,
      error,
      login,
      registerAccount,
      logout,
      resetPassword,
      sendVerificationEmail,
      refreshProfile,
      refreshVerificationStatus,
      switchFirm,
      getIdToken,
      hasPermission,
      hasRole,
      clearError,
    }),
    [
      firebaseUser,
      profile,
      authReady,
      loading,
      error,
      login,
      registerAccount,
      logout,
      resetPassword,
      sendVerificationEmail,
      refreshProfile,
      refreshVerificationStatus,
      switchFirm,
      getIdToken,
      hasPermission,
      hasRole,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
