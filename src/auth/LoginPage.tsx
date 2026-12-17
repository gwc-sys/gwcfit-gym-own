import React, { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, LoaderCircle, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from './AuthContext';
import { isSuperAdminPath, resolvePostLoginRedirect, sanitizeNextPath } from './routePolicy';
import { useNavigation } from '../routes/router';
import { useTheme } from '../shared/theme';

export function LoginPage() {
  const { session, checking, authError, clearAuthError, login } = useAuth();
  const { search, navigate } = useNavigation();
  const { resolvedTheme, toggleLightDark } = useTheme();

  const nextParam = useMemo(() => {
    const params = new URLSearchParams(search);
    return sanitizeNextPath(params.get('next'));
  }, [search]);

  const preferredScope = nextParam && isSuperAdminPath(nextParam) ? 'super_admin' : 'app';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(authError);

  useEffect(() => {
    if (authError) setError(authError);
  }, [authError]);

  useEffect(() => {
    const originalTitle = document.title;
    document.title = 'Sign In | PulseFit';
    return () => {
      document.title = originalTitle;
    };
  }, []);

  useEffect(() => {
    if (checking || !session) return;
    const destination = resolvePostLoginRedirect(session.user.role, nextParam);
    navigate(destination, { replace: true });
  }, [checking, session, nextParam, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    clearAuthError();
    try {
      const authenticated = await login(email, password, preferredScope);
      const destination = resolvePostLoginRedirect(authenticated.user.role, nextParam);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your credentials and try again.');
    } finally {
      setPending(false);
    }
  };

  if (checking) {
    return (
      <main className="pf-auth-shell" aria-busy="true">
        <div className="pf-auth-loading">
          <LoaderCircle className="spin" size={28} />
          <span>Checking active session…</span>
        </div>
      </main>
    );
  }

  return (
    <main className="pf-auth-shell">
      <div className="pf-auth-topbar">
        <button type="button" className="pf-auth-back" onClick={() => navigate('/')}>
          <ArrowLeft size={16} /> Back to PulseFit
        </button>
        <button
          type="button"
          className="pf-auth-theme-btn"
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
          onClick={toggleLightDark}
        >
          {resolvedTheme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          <span>{resolvedTheme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </div>

      <section className="pf-auth-card" aria-labelledby="pf-login-heading">
        <div className="pf-auth-brand">
          <span className="pf-auth-logo-mark">
            <img src="/pulsefit-logo.png" alt="PulseFit" width="24" height="24" />
          </span>
          <span>
            Pulse<strong style={{ color: '#FC235E' }}>Fit</strong>
          </span>
        </div>

        <p className="pf-auth-eyebrow">SECURE PORTAL SIGN IN</p>
        <h1 id="pf-login-heading">Sign in to PulseFit</h1>
        <p className="pf-auth-copy">
          Use your PulseFit account credentials. You will be routed automatically to your authorized workspace.
        </p>

        <form className="pf-auth-form" onSubmit={handleSubmit}>
          <label className="pf-auth-field">
            <span>Email address</span>
            <input
              type="email"
              name="email"
              autoComplete="username"
              placeholder="you@yourgym.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={pending}
              required
              autoFocus
            />
          </label>

          <label className="pf-auth-field">
            <span>Password</span>
            <div className="pf-auth-password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={pending}
                required
              />
              <button
                type="button"
                className="pf-auth-password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          {error ? (
            <div className="pf-auth-error" role="alert">
              {error}
            </div>
          ) : null}

          <button type="submit" className="pf-auth-btn pf-auth-btn-primary pf-auth-submit" disabled={pending}>
            {pending ? <LoaderCircle className="spin" size={17} /> : <ShieldCheck size={17} />}
            {pending ? 'Verifying credentials…' : 'Sign in'}
          </button>
        </form>

        <div className="pf-auth-note">
          <Lock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Role access is verified by the PulseFit backend. Super Admins open the Platform Control Center and Gym
            Owners open the Owner Workspace.
          </span>
        </div>
      </section>
    </main>
  );
}
