import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CalendarCheck,
  CircleDollarSign,
  CreditCard,
  Dumbbell,
  Edit3,
  Globe,
  Home,
  LoaderCircle,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../../../auth/AuthContext';
import { useNavigation } from '../../../routes/router';
import { useTheme } from '../../../shared/theme';
import {
  ownerPortalApi,
  type OwnerDashboardStats,
  type OwnerGymRead,
  type OwnerSubscriptionRead,
} from '../services/ownerPortalApi';

function formatMoney(cents?: number | null, currency = 'INR'): string {
  if (cents == null) return '—';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(0)}`;
  }
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(parsed);
}

export function OwnerDashboard() {
  const { session, logout } = useAuth();
  const { navigate } = useNavigation();
  const { resolvedTheme, toggleLightDark } = useTheme();

  const [gym, setGym] = useState<OwnerGymRead | null>(null);
  const [subscription, setSubscription] = useState<OwnerSubscriptionRead | null>(null);
  const [stats, setStats] = useState<OwnerDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const token = session?.tokens.access_token || '';
  const appUrl = import.meta.env.VITE_APP_URL || 'http://localhost:8081';

  const loadWorkspace = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [gymRes, subRes, statsRes] = await Promise.all([
        ownerPortalApi.myGym(token),
        ownerPortalApi.mySubscription(token).catch(() => null),
        ownerPortalApi.dashboardStats(token).catch(() => null),
      ]);
      setGym(gymRes);
      setSubscription(subRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your gym workspace.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const originalTitle = document.title;
    document.title = 'Gym Owner Dashboard | PulseFit';
    return () => {
      document.title = originalTitle;
    };
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const gymId = gym?.id || session?.user.gym_id;

  return (
    <div className="pf-owner-shell">
      <header className="pf-owner-header">
        <div className="pf-owner-header-inner">
          <div className="pf-owner-brand-group">
            <button type="button" className="pf-auth-brand pf-owner-brand-btn" onClick={() => navigate('/')}>
              <span className="pf-auth-logo-mark">
                <img src="/pulsefit-logo.png" alt="PulseFit" width="22" height="22" />
              </span>
              <span>
                Pulse<strong style={{ color: '#FC235E' }}>Fit</strong>
              </span>
            </button>
            <span className="pf-owner-badge">Gym Owner Workspace</span>
          </div>

          <div className="pf-owner-header-actions">
            <button type="button" className="pf-owner-icon-btn" onClick={() => navigate('/')} title="Public website">
              <Home size={16} />
              <span>Website</span>
            </button>
            <button
              type="button"
              className="pf-owner-icon-btn"
              onClick={() => void loadWorkspace()}
              disabled={loading}
              aria-label="Refresh workspace"
            >
              <RefreshCw size={16} className={loading ? 'spin' : ''} />
            </button>
            <button
              type="button"
              className="pf-owner-icon-btn"
              onClick={toggleLightDark}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {resolvedTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              className="pf-owner-icon-btn pf-owner-logout-btn"
              onClick={() => {
                void logout().then(() => navigate('/', { replace: true }));
              }}
            >
              <LogOut size={16} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="pf-owner-main">
        <section className="pf-owner-hero-card">
          <div>
            <p className="pf-auth-eyebrow">WELCOME BACK</p>
            <h1>{gym?.name || session?.user.gym_name || session?.user.full_name}</h1>
            <p className="pf-owner-sub">
              Signed in as <strong>{session?.user.full_name}</strong> ({session?.user.email})
              {gym?.code ? ` · Gym code ${gym.code}` : ''}
            </p>
          </div>
          <div className="pf-owner-hero-actions">
            {gymId ? (
              <>
                <button
                  type="button"
                  className="pf-auth-btn pf-auth-btn-primary"
                  onClick={() => navigate(`/gyms/${encodeURIComponent(gymId)}?edit=1`)}
                >
                  <Edit3 size={16} /> Edit Public Gym Website
                </button>
                <button
                  type="button"
                  className="pf-auth-btn pf-auth-btn-secondary"
                  onClick={() => navigate(`/gyms/${encodeURIComponent(gymId)}`)}
                >
                  <Globe size={16} /> View Live Page
                </button>
              </>
            ) : null}
            <a className="pf-auth-btn pf-auth-btn-secondary" href={appUrl} target="_blank" rel="noreferrer">
              Open Full PulseFit App <ArrowUpRight size={16} />
            </a>
          </div>
        </section>

        {error ? (
          <div className="pf-auth-error" role="alert">
            {error}
          </div>
        ) : null}

        {loading && !gym ? (
          <div className="pf-owner-loading">
            <LoaderCircle className="spin" size={24} />
            <span>Loading your gym metrics…</span>
          </div>
        ) : (
          <>
            <section className="pf-owner-kpi-grid" aria-label="Gym performance metrics">
              <article className="pf-owner-kpi">
                <span className="pf-owner-kpi-icon">
                  <Users size={19} />
                </span>
                <div>
                  <small>Active Members</small>
                  <strong>{stats?.active_members ?? '—'}</strong>
                </div>
              </article>

              <article className="pf-owner-kpi">
                <span className="pf-owner-kpi-icon">
                  <Dumbbell size={19} />
                </span>
                <div>
                  <small>Trainers</small>
                  <strong>{stats?.trainers ?? '—'}</strong>
                </div>
              </article>

              <article className="pf-owner-kpi">
                <span className="pf-owner-kpi-icon">
                  <CalendarCheck size={19} />
                </span>
                <div>
                  <small>Check-ins Today</small>
                  <strong>{stats?.checkins_today ?? '—'}</strong>
                </div>
              </article>

              <article className="pf-owner-kpi">
                <span className="pf-owner-kpi-icon">
                  <CircleDollarSign size={19} />
                </span>
                <div>
                  <small>Monthly Revenue</small>
                  <strong>{stats ? formatMoney(stats.revenue_cents_this_month) : '—'}</strong>
                </div>
              </article>
            </section>

            <div className="pf-owner-two-col">
              <section className="pf-owner-panel">
                <div className="pf-owner-panel-head">
                  <h2>
                    <Building2 size={18} /> Gym Profile
                  </h2>
                  {gym?.status ? <span className={`pf-owner-pill ${gym.status}`}>{gym.status}</span> : null}
                </div>
                <dl className="pf-owner-dl">
                  <div>
                    <dt>Gym Name</dt>
                    <dd>{gym?.name || '—'}</dd>
                  </div>
                  <div>
                    <dt>Business Email</dt>
                    <dd>{gym?.email || '—'}</dd>
                  </div>
                  <div>
                    <dt>Phone</dt>
                    <dd>{gym?.phone || '—'}</dd>
                  </div>
                  <div>
                    <dt>Address</dt>
                    <dd>{gym?.address || 'Add your address in the website editor'}</dd>
                  </div>
                  <div>
                    <dt>Timezone</dt>
                    <dd>{gym?.timezone || 'Asia/Kolkata'}</dd>
                  </div>
                </dl>
              </section>

              <section className="pf-owner-panel">
                <div className="pf-owner-panel-head">
                  <h2>
                    <CreditCard size={18} /> Platform Subscription
                  </h2>
                  {subscription?.status ? (
                    <span className={`pf-owner-pill ${subscription.status}`}>{subscription.status}</span>
                  ) : null}
                </div>
                <dl className="pf-owner-dl">
                  <div>
                    <dt>Current Plan</dt>
                    <dd>{subscription?.plan_name || 'Standard'}</dd>
                  </div>
                  <div>
                    <dt>Billing Rate</dt>
                    <dd>
                      {subscription
                        ? `${formatMoney(subscription.amount_cents, subscription.currency)} / ${subscription.billing_period}`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>Current Period Ends</dt>
                    <dd>{formatDate(subscription?.current_period_ends_at)}</dd>
                  </div>
                  <div>
                    <dt>Account Email</dt>
                    <dd>{session?.user.email}</dd>
                  </div>
                </dl>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default OwnerDashboard;
