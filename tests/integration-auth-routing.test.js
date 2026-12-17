import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  getDefaultRouteForRole,
  isPathAllowedForRole,
  parseSuperAdminSection,
  resolvePostLoginRedirect,
  sanitizeNextPath,
  superAdminSectionToPath,
} from '../src/auth/routePolicy.js';

const root = path.resolve(import.meta.dirname, '..');

test('role-based default dashboards route super_admin and gym_owner cleanly', () => {
  assert.equal(getDefaultRouteForRole('super_admin'), '/super-admin/dashboard');
  assert.equal(getDefaultRouteForRole('gym_owner'), '/owner/dashboard');
  assert.equal(getDefaultRouteForRole('trainer'), '/account');
  assert.equal(getDefaultRouteForRole('receptionist'), '/account');
  assert.equal(getDefaultRouteForRole('member'), '/account');
  assert.equal(getDefaultRouteForRole(null), '/');
});

test('role route access policy blocks cross-role access to Super Admin and Owner routes', () => {
  assert.equal(isPathAllowedForRole('/super-admin/dashboard', 'super_admin'), true);
  assert.equal(isPathAllowedForRole('/super-admin/gyms', 'super_admin'), true);
  assert.equal(isPathAllowedForRole('/super-admin/dashboard', 'gym_owner'), false);
  assert.equal(isPathAllowedForRole('/super-admin/gyms', 'trainer'), false);
  assert.equal(isPathAllowedForRole('/super-admin/dashboard', null), false);

  assert.equal(isPathAllowedForRole('/owner/dashboard', 'gym_owner'), true);
  assert.equal(isPathAllowedForRole('/owner/dashboard', 'super_admin'), false);
  assert.equal(isPathAllowedForRole('/owner/dashboard', 'member'), false);

  assert.equal(isPathAllowedForRole('/', null), true);
  assert.equal(isPathAllowedForRole('/gyms/abc-123', null), true);
});

test('post-login redirect honors safe intended routes and blocks open redirects or unauthorized targets', () => {
  assert.equal(sanitizeNextPath('//evil.example/steal'), null);
  assert.equal(sanitizeNextPath('https://evil.example'), null);
  assert.equal(sanitizeNextPath('/\\evil'), null);
  assert.equal(sanitizeNextPath('/login'), null);
  assert.equal(sanitizeNextPath('/super-admin/gyms'), '/super-admin/gyms');

  assert.equal(resolvePostLoginRedirect('super_admin', '/super-admin/gyms'), '/super-admin/gyms');
  assert.equal(resolvePostLoginRedirect('super_admin', '/owner/dashboard'), '/super-admin/dashboard');
  assert.equal(resolvePostLoginRedirect('gym_owner', '/super-admin/gyms'), '/owner/dashboard');
  assert.equal(resolvePostLoginRedirect('gym_owner', '/gyms/gym-1?edit=1'), '/gyms/gym-1?edit=1');
  assert.equal(resolvePostLoginRedirect('gym_owner', null), '/owner/dashboard');
});

test('super-admin section parsing maps canonical /super-admin/dashboard and sub-routes', () => {
  assert.equal(parseSuperAdminSection('/super-admin'), 'overview');
  assert.equal(parseSuperAdminSection('/super-admin/'), 'overview');
  assert.equal(parseSuperAdminSection('/super-admin/dashboard'), 'overview');
  assert.equal(parseSuperAdminSection('/super-admin/overview'), 'overview');
  assert.equal(parseSuperAdminSection('/super-admin/gyms'), 'gyms');
  assert.equal(parseSuperAdminSection('/super-admin/subscriptions'), 'subscriptions');
  assert.equal(parseSuperAdminSection('/super-admin/unknown-page'), 'overview');

  assert.equal(superAdminSectionToPath('overview'), '/super-admin/dashboard');
  assert.equal(superAdminSectionToPath('gyms'), '/super-admin/gyms');
  assert.equal(superAdminSectionToPath('settings'), '/super-admin/settings');
});

test('migrated Super Admin API client enforces isolated super-admin auth endpoints and credentials omit', () => {
  const apiSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'services', 'api.ts'),
    'utf8',
  );
  assert.match(apiSource, /\/auth\/super-admin\/login/);
  assert.match(apiSource, /\/auth\/super-admin\/refresh/);
  assert.match(apiSource, /\/auth\/super-admin\/me/);
  assert.match(apiSource, /\/auth\/super-admin\/logout/);
  assert.match(apiSource, /credentials:\s*"omit"/);
  assert.doesNotMatch(apiSource, /["']\/auth\/login["']/);
  assert.doesNotMatch(apiSource, /["']\/auth\/refresh["']/);

  for (const endpoint of [
    '/super-admin/gym-admin',
    '/gyms/${gymId}/reactivate',
    '/gyms/${gymId}/payment-grace',
    '/gyms/${gymId}/suspend',
    '/developer/inquiries',
    '/developer/gyms',
    '/developer/audit-logs',
    '/developer/login-events',
    '/platform-plans',
    '/reports/platform',
    '/notifications',
    '/users',
  ]) {
    assert.ok(apiSource.includes(endpoint), `Expected endpoint ${endpoint} in migrated Super Admin api.ts`);
  }
});

test('migrated Super Admin invitations page uses active status (not pending) for revoke', () => {
  const invSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'pages', 'InvitationsPage.tsx'),
    'utf8',
  );
  assert.match(invSource, /inv\.status === "active"/);
  assert.doesNotMatch(invSource, /status === "pending"/);
});

test('migrated Super Admin stylesheet is strictly isolated under .sa-root (no global :root or body leakage)', () => {
  const css = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'styles', 'super-admin.css'),
    'utf8',
  );
  assert.doesNotMatch(css, /^:root\s*\{/m);
  assert.doesNotMatch(css, /^body\s*\{/m);
  assert.match(css, /^\.sa-root\s*\{/m);
  assert.match(css, /\.sa-root \.metric-card::after\s*\{\s*content:\s*none;/m);
});

test('global owner-site stylesheet implements Apple Liquid Glass & Glassmorphism in light and dark themes without leaking into .sa-root', () => {
  const globalCss = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');
  assert.match(globalCss, /--lg-blur-heavy:\s*blur\(/);
  assert.match(globalCss, /--lg-sheen:/);
  assert.match(globalCss, /--lg-specular-top:/);
  assert.match(globalCss, /--lg-canvas:/);
  assert.match(globalCss, /:root\[data-theme='dark'\]\s*\{[\s\S]*--lg-canvas:/);
  assert.match(globalCss, /\.pf-auth-card\s*\{[\s\S]*backdrop-filter:\s*var\(--lg-blur-heavy\)/);
  assert.match(globalCss, /\.pf-owner-header\s*\{[\s\S]*backdrop-filter:\s*var\(--lg-blur-heavy\)/);
  assert.match(globalCss, /\.pf-owner-hero-card[\s\S]*backdrop-filter:\s*var\(--lg-blur-heavy\)/);
  assert.match(globalCss, /\.gym-site-header[\s\S]*backdrop-filter:\s*var\(--lg-blur-heavy\)/);
  assert.match(globalCss, /@media \(prefers-reduced-transparency:\s*reduce\)/);
  assert.match(globalCss, /@supports not \(\(backdrop-filter:/);
});

test('unified Vite app has one entry point, header Login navigation, and lazy-loaded Super Admin route', () => {
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(indexHtml, /src="\/src\/main\.jsx"/);

  const mainSource = fs.readFileSync(path.join(root, 'src', 'main.jsx'), 'utf8');
  assert.match(mainSource, /AuthProvider/);
  assert.match(mainSource, /NavigationProvider/);
  assert.match(mainSource, /AppRouter/);

  const appSource = fs.readFileSync(path.join(root, 'src', 'App.jsx'), 'utf8');
  assert.match(appSource, /nav-login-btn/);
  assert.match(appSource, /'Login'/);

  const routerSource = fs.readFileSync(path.join(root, 'src', 'routes', 'AppRouter.tsx'), 'utf8');
  assert.match(routerSource, /lazy\(\(\) => import\('\.\.\/features\/super-admin\/SuperAdminApp'\)\)/);
  assert.match(routerSource, /ProtectedRoute/);
});


// Behavioral tests for unified authService (Node 24 native TS execution)
import {
  loginUnified,
  logoutUnified,
  readStoredAuthSession,
  refreshAuthSessionSingleFlight,
  UNIFIED_SESSION_KEY,
  verifyStoredSession,
  writeStoredAuthSession,
} from '../src/auth/authService.ts';

function installMemorySessionStorage(t) {
  const store = new Map();
  const previous = globalThis.sessionStorage;
  globalThis.sessionStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = previous;
  });
  return store;
}

test('loginUnified authenticates Gym Owner via /auth/login and stores app scope session', async (t) => {
  const store = installMemorySessionStorage(t);
  writeStoredAuthSession(null);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(String(url));
    return new Response(
      JSON.stringify({
        user: { id: 'u1', gym_id: 'g1', email: 'owner@gym.com', full_name: 'Owner', role: 'gym_owner', permissions: [] },
        tokens: { access_token: 'owner-access', refresh_token: 'owner-refresh', token_type: 'bearer' },
      }),
      { status: 200 },
    );
  });

  const session = await loginUnified('Owner@Gym.com', 'password123');
  assert.deepEqual(calls, ['/api/v1/auth/login']);
  assert.equal(session.scope, 'app');
  assert.equal(session.user.role, 'gym_owner');
  assert.equal(readStoredAuthSession()?.user.role, 'gym_owner');
  assert.equal(store.has(UNIFIED_SESSION_KEY), false, 'bearer tokens must not be persisted in Web Storage');
});

test('loginUnified routes Super Admin automatically to /auth/super-admin/login on backend 403 wrong_application', async (t) => {
  installMemorySessionStorage(t);
  writeStoredAuthSession(null);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), credentials: init?.credentials });
    if (String(url) === '/api/v1/auth/login') {
      return new Response(
        JSON.stringify({ detail: 'This account must use its designated PulseFit application.' }),
        { status: 403 },
      );
    }
    if (String(url) === '/api/v1/auth/super-admin/login') {
      return new Response(
        JSON.stringify({
          user: { id: 'sa1', gym_id: null, email: 'sa@pulsefit.app', full_name: 'Platform Admin', role: 'super_admin', permissions: ['manage_gyms'] },
          tokens: { access_token: 'sa-access', refresh_token: 'sa-refresh', token_type: 'bearer' },
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  });

  const session = await loginUnified('sa@pulsefit.app', 'secret-pass');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, '/api/v1/auth/login');
  assert.equal(calls[1].url, '/api/v1/auth/super-admin/login');
  assert.equal(calls[1].credentials, 'omit');
  assert.equal(session.scope, 'super_admin');
  assert.equal(session.user.role, 'super_admin');
});

test('loginUnified does NOT fallback on 401 invalid credentials', async (t) => {
  installMemorySessionStorage(t);
  writeStoredAuthSession(null);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ detail: 'Invalid email or password.' }), { status: 401 });
  });

  await assert.rejects(loginUnified('bad@example.com', 'wrong'), /Invalid email or password/);
  assert.deepEqual(calls, ['/api/v1/auth/login']);
  assert.equal(readStoredAuthSession(), null);
});

test('verifyStoredSession revalidates Super Admin session against /auth/super-admin/me and rejects tampered role', async (t) => {
  installMemorySessionStorage(t);
  const stored = {
    scope: 'super_admin',
    user: { id: 'u9', gym_id: null, email: 'fake@gym.com', full_name: 'Tampered', role: 'super_admin', permissions: [] },
    tokens: { access_token: 'tok', refresh_token: 'ref', token_type: 'bearer' },
  };
  writeStoredAuthSession(stored);

  // Backend authoritatively says this user is actually gym_owner -> must reject!
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), '/api/v1/auth/super-admin/me');
    return new Response(
      JSON.stringify({ id: 'u9', gym_id: 'g1', email: 'fake@gym.com', full_name: 'Tampered', role: 'gym_owner', permissions: [] }),
      { status: 200 },
    );
  });

  await assert.rejects(verifyStoredSession(stored), /role verification failed/i);
});

test('refreshAuthSessionSingleFlight refreshes Super Admin tokens via /auth/super-admin/refresh and logout clears storage', async (t) => {
  const store = installMemorySessionStorage(t);
  const stored = {
    scope: 'super_admin',
    user: { id: 'sa1', gym_id: null, email: 'sa@pulsefit.app', full_name: 'Admin', role: 'super_admin', permissions: [] },
    tokens: { access_token: 'old-sa', refresh_token: 'ref-sa', token_type: 'bearer' },
  };
  writeStoredAuthSession(stored);

  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(String(url));
    if (String(url) === '/api/v1/auth/super-admin/refresh') {
      return new Response(
        JSON.stringify({ access_token: 'new-sa', refresh_token: 'new-ref-sa', token_type: 'bearer' }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ message: 'Super Admin session logged out.' }), { status: 200 });
  });

  const refreshed = await refreshAuthSessionSingleFlight('super_admin');
  assert.equal(refreshed?.tokens.access_token, 'new-sa');
  assert.equal(readStoredAuthSession()?.tokens.access_token, 'new-sa');

  await logoutUnified(refreshed);
  assert.equal(readStoredAuthSession(), null);
  assert.equal(store.size, 0);
  assert.deepEqual(calls, ['/api/v1/auth/super-admin/refresh', '/api/v1/auth/super-admin/logout']);
});
