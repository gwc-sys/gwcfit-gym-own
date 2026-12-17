import React, { lazy, Suspense } from 'react';
import { LoaderCircle } from 'lucide-react';
import App from '../App';
import GymWebsite from '../GymWebsite';
import { LoginPage } from '../auth/LoginPage';
import { isAccountPath, isOwnerPath, isSuperAdminPath } from '../auth/routePolicy';
import { ProtectedRoute } from './ProtectedRoute';
import { useNavigation } from './router';

const SuperAdminApp = lazy(() => import('../features/super-admin/SuperAdminApp'));
const OwnerDashboard = lazy(() => import('../features/owner/pages/OwnerDashboard'));
const RoleAccountPage = lazy(() => import('../features/owner/pages/RoleAccountPage'));

function RouteLoadingFallback({ label }: { label: string }) {
  return (
    <main className="pf-auth-shell" aria-busy="true">
      <div className="pf-auth-loading">
        <LoaderCircle className="spin" size={28} />
        <span>{label}</span>
      </div>
    </main>
  );
}

export function AppRouter() {
  const { pathname } = useNavigation();

  if (pathname === '/login' || pathname === '/login/') {
    return <LoginPage />;
  }

  if (isSuperAdminPath(pathname)) {
    return (
      <ProtectedRoute allowedRoles={['super_admin']} requiredScope="super_admin">
        <Suspense fallback={<RouteLoadingFallback label="Loading Super Admin Control Center…" />}>
          <SuperAdminApp />
        </Suspense>
      </ProtectedRoute>
    );
  }

  if (isOwnerPath(pathname)) {
    return (
      <ProtectedRoute allowedRoles={['gym_owner']} requiredScope="app">
        <Suspense fallback={<RouteLoadingFallback label="Loading Gym Owner Workspace…" />}>
          <OwnerDashboard />
        </Suspense>
      </ProtectedRoute>
    );
  }

  if (isAccountPath(pathname)) {
    return (
      <ProtectedRoute allowedRoles={['trainer', 'receptionist', 'member']} requiredScope="app">
        <Suspense fallback={<RouteLoadingFallback label="Loading your account…" />}>
          <RoleAccountPage />
        </Suspense>
      </ProtectedRoute>
    );
  }

  const gymRoute = pathname.match(/^\/gyms\/([^/]+)\/?$/);
  if (gymRoute) {
    return <GymWebsite gymId={decodeURIComponent(gymRoute[1])} />;
  }

  return <App />;
}
