import React, { useEffect, type ReactNode } from 'react';
import { ArrowLeft, LoaderCircle, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getDefaultRouteForRole } from '../auth/routePolicy';
import type { AuthScope, UserRole } from '../auth/types';
import { useNavigation } from './router';

export function ProtectedRoute({
  allowedRoles,
  requiredScope,
  children,
}: {
  allowedRoles: UserRole[];
  requiredScope?: AuthScope;
  children: ReactNode;
}) {
  const { session, checking, logout } = useAuth();
  const { pathname, search, navigate } = useNavigation();

  useEffect(() => {
    if (checking) return;
    if (!session) {
      const target = `${pathname}${search}`;
      const nextQuery = target && target !== '/' ? `?next=${encodeURIComponent(target)}` : '';
      navigate(`/login${nextQuery}`, { replace: true });
    }
  }, [checking, session, pathname, search, navigate]);

  if (checking || !session) {
    return (
      <main className="pf-auth-shell" aria-busy="true">
        <div className="pf-auth-loading">
          <LoaderCircle className="spin" size={28} />
          <span>Verifying your session…</span>
        </div>
      </main>
    );
  }

  const roleAllowed = allowedRoles.includes(session.user.role);
  const scopeAllowed = !requiredScope || session.scope === requiredScope;

  if (!roleAllowed || !scopeAllowed) {
    const fallbackRoute = getDefaultRouteForRole(session.user.role);
    return (
      <main className="pf-auth-shell">
        <section className="pf-auth-card pf-denied-card" role="alert">
          <div className="pf-auth-icon pf-auth-icon-danger">
            <ShieldAlert size={26} />
          </div>
          <p className="pf-auth-eyebrow">ACCESS DENIED</p>
          <h1>You do not have permission to view this area.</h1>
          <p className="pf-auth-copy">
            Signed in as <strong>{session.user.email}</strong> ({session.user.role.replaceAll('_', ' ')}). This page
            requires a different authorized role.
          </p>
          <div className="pf-auth-actions-row">
            <button
              type="button"
              className="pf-auth-btn pf-auth-btn-primary"
              onClick={() => navigate(fallbackRoute, { replace: true })}
            >
              Go to my dashboard
            </button>
            <button
              type="button"
              className="pf-auth-btn pf-auth-btn-secondary"
              onClick={() => navigate('/')}
            >
              <ArrowLeft size={16} /> Back to home
            </button>
            <button
              type="button"
              className="pf-auth-btn pf-auth-btn-ghost"
              onClick={() => {
                void logout().then(() => navigate('/login', { replace: true }));
              }}
            >
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
