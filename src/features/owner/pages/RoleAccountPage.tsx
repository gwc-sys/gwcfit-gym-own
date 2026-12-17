import React from 'react';
import { ArrowLeft, ArrowUpRight, LogOut, UserCheck } from 'lucide-react';
import { useAuth } from '../../../auth/AuthContext';
import { useNavigation } from '../../../routes/router';

export function RoleAccountPage() {
  const { session, logout } = useAuth();
  const { navigate } = useNavigation();
  const appUrl = import.meta.env.VITE_APP_URL || 'http://localhost:8081';

  return (
    <main className="pf-auth-shell">
      <section className="pf-auth-card">
        <div className="pf-auth-icon">
          <UserCheck size={26} />
        </div>
        <p className="pf-auth-eyebrow">AUTHENTICATED PULSEFIT ACCOUNT</p>
        <h1>Welcome, {session?.user.full_name}</h1>
        <p className="pf-auth-copy">
          Your account ({session?.user.email}) is assigned the{' '}
          <strong>{session?.user.role.replaceAll('_', ' ')}</strong> role
          {session?.user.gym_name ? ` at ${session.user.gym_name}` : ''}. Open the PulseFit App to access your
          day-to-day workspace.
        </p>

        <div className="pf-auth-actions-row">
          <a className="pf-auth-btn pf-auth-btn-primary" href={appUrl} target="_blank" rel="noreferrer">
            Open PulseFit App <ArrowUpRight size={16} />
          </a>
          {session?.user.gym_id ? (
            <button
              type="button"
              className="pf-auth-btn pf-auth-btn-secondary"
              onClick={() => navigate(`/gyms/${encodeURIComponent(session.user.gym_id!)}`)}
            >
              View Gym Page
            </button>
          ) : null}
          <button type="button" className="pf-auth-btn pf-auth-btn-secondary" onClick={() => navigate('/')}>
            <ArrowLeft size={16} /> Home
          </button>
          <button
            type="button"
            className="pf-auth-btn pf-auth-btn-ghost"
            onClick={() => {
              void logout().then(() => navigate('/', { replace: true }));
            }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </section>
    </main>
  );
}

export default RoleAccountPage;
