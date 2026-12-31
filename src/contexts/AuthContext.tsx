import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  fetchAuthenticatedProfile,
  mapAuthErrorMessage,
  sendResetEmail,
  signInWithEmail,
  signOutUser,
} from '../services/authService';
import type { AuthUserProfile, Permission, UserRole } from '../types/auth';

export interface AuthContextValue {
  firebaseUser: User | null;
  profile: AuthUserProfile | null;
  isAuthenticated: boolean;
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  firmId: string | null;
  role: UserRole | null;
  clientId: string | null;
  active: boolean;
  permissions: Permission[];
  authReady: boolean;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<AuthUserProfile>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<AuthUserProfile | null>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  hasPermission: (permission: Permission) => boolean;
  hasRole: (...roles: UserRole[]) => boolean;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthUserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfileForUser = useCallback(async (user: User): Promise<AuthUserProfile> => {
    try {
      const serverProfile = await fetchAuthenticatedProfile(user);
      setProfile(serverProfile);
      return serverProfile;
    } catch (err) {
      const fallbackProfile: AuthUserProfile = {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        displayName: user.displayName ?? user.email ?? 'FirmOS User',
        firmId: null,
        role: null,
        clientId: null,
        active: false,
        permissions: [],
      };
      setProfile(fallbackProfile);
      throw err;
    }
  }, []);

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

      try {
        await loadProfileForUser(nextUser);
        if (isMounted) setError(null);
      } catch (err) {
        if (isMounted) setError(mapAuthErrorMessage(err));
      } finally {
        if (isMounted) setAuthReady(true);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [loadProfileForUser]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUserProfile> => {
      setLoading(true);
      setError(null);
      try {
        const user = await signInWithEmail(email, password);
        setFirebaseUser(user);
        const loadedProfile = await loadProfileForUser(user);
        return loadedProfile;
      } catch (err) {
        const message = mapAuthErrorMessage(err);
        setError(message);
        throw new Error(message);
      } finally {
        setLoading(false);
      }
    },
    [loadProfileForUser]
  );

  const logout = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      await signOutUser();
      setFirebaseUser(null);
      setProfile(null);
    } catch (err) {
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
      const message = mapAuthErrorMessage(err);
      setError(message);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<AuthUserProfile | null> => {
    if (!auth.currentUser) {
      setProfile(null);
      return null;
    }
    setLoading(true);
    setError(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      return await loadProfileForUser(auth.currentUser);
    } catch (err) {
      const message = mapAuthErrorMessage(err);
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [loadProfileForUser]);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken(forceRefresh);
  }, []);

  const hasPermission = useCallback(
    (permission: Permission): boolean => {
      if (!profile?.active) return false;
      return profile.permissions.includes(permission);
    },
    [profile]
  );

  const hasRole = useCallback(
    (...roles: UserRole[]): boolean => {
      if (!profile?.active || !profile.role) return false;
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
      role: profile?.role ?? null,
      clientId: profile?.clientId ?? null,
      active: profile?.active ?? false,
      permissions: profile?.permissions ?? [],
      authReady,
      loading,
      error,
      login,
      logout,
      resetPassword,
      refreshProfile,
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
      logout,
      resetPassword,
      refreshProfile,
      getIdToken,
      hasPermission,
      hasRole,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
