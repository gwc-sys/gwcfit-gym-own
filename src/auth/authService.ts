import { ownerApi, request as ownerRequest } from '../api.js';
import type { AuthScope, AuthSession, AuthenticatedUser, Tokens } from './types';

const API_BASE = (import.meta.env?.VITE_API_URL || '/api/v1').replace(/\/$/, '');
const REQUEST_TIMEOUT_MS = 20_000;

export const UNIFIED_SESSION_KEY = 'pulsefit.unified.session.v1';
const LEGACY_SESSION_KEYS = ['pulsefit.super-admin.session.v1', 'pulsefit.owner.session.v1'];

export class AuthApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

type SessionListenerHooks = {
  onSessionUpdated?: (session: AuthSession) => void;
  onSessionExpired?: (reason?: string) => void;
};

let hooks: SessionListenerHooks = {};
let inflightRefresh: Promise<AuthSession | null> | null = null;

export function setAuthHooks(nextHooks: SessionListenerHooks): void {
  hooks = nextHooks;
}

let inMemorySession: AuthSession | null = null;

export function readStoredAuthSession(): AuthSession | null {
  try {
    const parsed = inMemorySession;
    if (!parsed) return null;
    if (
      !parsed ||
      (parsed.scope !== 'app' && parsed.scope !== 'super_admin') ||
      !parsed.tokens?.access_token ||
      !parsed.user?.role
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeStoredAuthSession(session: AuthSession | null): void {
  inMemorySession = session;
  try {
    sessionStorage.removeItem(UNIFIED_SESSION_KEY);
    for (const legacy of LEGACY_SESSION_KEYS) {
      sessionStorage.removeItem(legacy);
    }
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

function extractErrorMessage(body: unknown, fallback = 'Unable to complete the request.'): string {
  if (!body || typeof body !== 'object') return fallback;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === 'string') return record.detail;
  if (Array.isArray(record.detail)) {
    const parts = record.detail
      .filter((item): item is { loc?: unknown[]; msg: string } => Boolean(item && typeof (item as { msg?: unknown }).msg === 'string'))
      .map((item) => {
        const field = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== 'body').join('.')
          : '';
        return field ? `${field}: ${item.msg}` : item.msg;
      });
    if (parts.length) return parts.join(' · ');
  }
  if (typeof record.message === 'string') return record.message;
  return fallback;
}

async function superAdminAuthFetch<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'omit',
      signal: init.signal ?? controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
    const text = await response.text();
    let body: unknown = {};
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        if (response.ok) {
          throw new AuthApiError('Server returned an unexpected response.', response.status);
        }
      }
    }
    if (!response.ok) {
      throw new AuthApiError(extractErrorMessage(body), response.status);
    }
    return body as T;
  } catch (error) {
    if (timedOut) throw new AuthApiError('Request timed out. Please try again.', 408);
    if (error instanceof TypeError) {
      throw new AuthApiError('Unable to reach the PulseFit API. Check your connection.', 0);
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function isWrongApplicationError(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return status === 403 && message.includes('designated pulsefit application');
}

async function loginAppScope(email: string, password: string): Promise<AuthSession> {
  const res = (await ownerApi.login(email, password)) as { user: AuthenticatedUser; tokens: Tokens };
  if (res.user.role === 'super_admin') {
    throw new AuthApiError('Super Admin accounts must authenticate via the Super Admin endpoint.', 403);
  }
  return { scope: 'app', user: res.user, tokens: res.tokens };
}

async function loginSuperAdminScope(email: string, password: string): Promise<AuthSession> {
  const res = await superAdminAuthFetch<{ user: AuthenticatedUser; tokens: Tokens }>('/auth/super-admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (res.user.role !== 'super_admin') {
    throw new AuthApiError('Super Admin access is required.', 403);
  }
  return { scope: 'super_admin', user: res.user, tokens: res.tokens };
}

/**
 * Authenticates against the existing PulseFit backend using a single login flow.
 * Respects backend auth_app isolation: gym roles use /auth/login and super_admin uses /auth/super-admin/login.
 */
export async function loginUnified(
  email: string,
  password: string,
  preferredScope: AuthScope = 'app',
): Promise<AuthSession> {
  const normalizedEmail = email.trim().toLowerCase();
  const primary = preferredScope === 'super_admin' ? loginSuperAdminScope : loginAppScope;
  const fallback = preferredScope === 'super_admin' ? loginAppScope : loginSuperAdminScope;

  try {
    const session = await primary(normalizedEmail, password);
    writeStoredAuthSession(session);
    return session;
  } catch (error) {
    if (isWrongApplicationError(error)) {
      const session = await fallback(normalizedEmail, password);
      writeStoredAuthSession(session);
      return session;
    }
    throw error;
  }
}

export async function refreshAuthSessionSingleFlight(expectedScope?: AuthScope): Promise<AuthSession | null> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    const stored = readStoredAuthSession();
    if (!stored?.tokens?.refresh_token) return null;
    if (expectedScope && stored.scope !== expectedScope) return null;

    try {
      let tokens: Tokens;
      if (stored.scope === 'super_admin') {
        tokens = await superAdminAuthFetch<Tokens>('/auth/super-admin/refresh', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: stored.tokens.refresh_token }),
        });
      } else {
        tokens = (await ownerRequest('/auth/refresh', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: stored.tokens.refresh_token }),
        })) as Tokens;
      }
      const next: AuthSession = { ...stored, tokens };
      writeStoredAuthSession(next);
      hooks.onSessionUpdated?.(next);
      return next;
    } catch {
      writeStoredAuthSession(null);
      hooks.onSessionExpired?.('Your session expired. Please sign in again.');
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

export async function verifyStoredSession(session: AuthSession): Promise<AuthSession> {
  const checkMe = async (accessToken: string): Promise<AuthenticatedUser> => {
    if (session.scope === 'super_admin') {
      return superAdminAuthFetch<AuthenticatedUser>('/auth/super-admin/me', {}, accessToken);
    }
    return (await ownerApi.me(accessToken)) as AuthenticatedUser;
  };

  let verifiedUser: AuthenticatedUser;
  let activeSession = session;

  try {
    verifiedUser = await checkMe(session.tokens.access_token);
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 401 && session.tokens.refresh_token) {
      const refreshed = await refreshAuthSessionSingleFlight(session.scope);
      if (!refreshed) {
        throw error;
      }
      activeSession = refreshed;
      verifiedUser = await checkMe(refreshed.tokens.access_token);
    } else {
      throw error;
    }
  }

  // Enforce authoritative role/scope consistency from backend.
  const isSuperAdmin = verifiedUser.role === 'super_admin';
  if ((activeSession.scope === 'super_admin') !== isSuperAdmin) {
    throw new AuthApiError('Session role verification failed.', 403);
  }

  const latest = readStoredAuthSession() ?? activeSession;
  const verifiedSession: AuthSession = { ...latest, user: verifiedUser };
  writeStoredAuthSession(verifiedSession);
  return verifiedSession;
}

export async function logoutUnified(session: AuthSession | null): Promise<void> {
  const token = session?.tokens?.access_token;
  const scope = session?.scope;
  writeStoredAuthSession(null);
  if (!token) return;
  try {
    if (scope === 'super_admin') {
      await superAdminAuthFetch<{ message: string }>('/auth/super-admin/logout', { method: 'POST' }, token);
    } else {
      await ownerApi.logout(token);
    }
  } catch {
    // Always succeed client logout even if the server token was already expired.
  }
}
