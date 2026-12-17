import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  loginUnified,
  logoutUnified,
  readStoredAuthSession,
  setAuthHooks,
  verifyStoredSession,
  writeStoredAuthSession,
} from './authService';
import type { AuthScope, AuthSession } from './types';

type AuthContextValue = {
  session: AuthSession | null;
  checking: boolean;
  authError: string;
  clearAuthError: () => void;
  login: (email: string, password: string, preferredScope?: AuthScope) => Promise<AuthSession>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthSession | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState('');

  const clearSessionState = useCallback(() => {
    writeStoredAuthSession(null);
    setSession(null);
  }, []);

  useEffect(() => {
    setAuthHooks({
      onSessionUpdated: (updated) => {
        setSession(updated);
      },
      onSessionExpired: (reason) => {
        clearSessionState();
        setAuthError(reason || 'Your session expired. Please sign in again.');
      },
    });
    return () => setAuthHooks({});
  }, [clearSessionState]);

  useEffect(() => {
    const onExpired = () => {
      clearSessionState();
      setAuthError('Your session expired. Please sign in again.');
    };
    window.addEventListener('pulsefit:session-expired', onExpired);
    return () => window.removeEventListener('pulsefit:session-expired', onExpired);
  }, [clearSessionState]);

  // Authoritative session revalidation on initial mount / page refresh.
  useEffect(() => {
    let active = true;
    const stored = readStoredAuthSession();
    if (!stored) {
      setChecking(false);
      return;
    }
    verifyStoredSession(stored)
      .then((verified) => {
        if (!active) return;
        setSession(verified);
        setAuthError('');
      })
      .catch(() => {
        if (!active) return;
        clearSessionState();
        setAuthError('Your secure session expired. Please sign in again.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [clearSessionState]);

  const login = useCallback(async (email: string, password: string, preferredScope: AuthScope = 'app') => {
    const next = await loginUnified(email, password, preferredScope);
    setSession(next);
    setAuthError('');
    return next;
  }, []);

  const logout = useCallback(async () => {
    const current = session ?? readStoredAuthSession();
    setSession(null);
    setAuthError('');
    await logoutUnified(current);
  }, [session]);

  const refreshUser = useCallback(async () => {
    const current = session ?? readStoredAuthSession();
    if (!current) return null;
    try {
      const verified = await verifyStoredSession(current);
      setSession(verified);
      return verified;
    } catch {
      clearSessionState();
      return null;
    }
  }, [session, clearSessionState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      checking,
      authError,
      clearAuthError: () => setAuthError(''),
      login,
      logout,
      refreshUser,
    }),
    [session, checking, authError, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
