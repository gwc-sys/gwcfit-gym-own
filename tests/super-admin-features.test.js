import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  isPathAllowedForRole,
  parseSuperAdminGymId,
  parseSuperAdminSection,
  superAdminGymDetailPath,
  superAdminSectionToPath,
  SUPER_ADMIN_SECTIONS,
} from '../src/auth/routePolicy.js';
import { buildCsv, escapeCsvCell } from '../src/features/super-admin/utils/csv.ts';
import { daysUntil, errorMessage, formatMoney, roleLabel } from '../src/features/super-admin/utils/format.ts';
import { buildNotificationsWsUrl } from '../src/features/super-admin/hooks/useSuperAdminLiveNotifications.ts';
import { api } from '../src/features/super-admin/services/api.ts';
import { writeStoredAuthSession } from '../src/auth/authService.ts';

const root = path.resolve(import.meta.dirname, '..');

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

// =====================================================================
// 1. UNIT TESTS — CSV, FORMATTERS, ROUTING & WS URL SAFETY
// =====================================================================

test('CSV utility escapes quotes, commas, newlines and neutralizes formula injection', () => {
  assert.equal(escapeCsvCell('Alpha Gym'), 'Alpha Gym');
  assert.equal(escapeCsvCell('Alpha, "Pro" Gym'), '"Alpha, ""Pro"" Gym"');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(escapeCsvCell('-1+1'), "'-1+1");
  assert.equal(escapeCsvCell('@evil'), "'@evil");

  const csv = buildCsv(['Gym', 'MRR'], [
    ['Alpha, One', '3999.00'],
    ['=Injected', '0.00'],
  ]);
  assert.equal(csv, 'Gym,MRR\r\n"Alpha, One",3999.00\r\n\'=Injected,0.00');
});

test('format helpers format money, roles, error messages and remaining days accurately', () => {
  assert.equal(formatMoney(null), 'Custom');
  assert.match(formatMoney(399900, 'INR'), /3,999/);
  assert.equal(roleLabel('receptionist'), 'Receptionist');
  assert.equal(roleLabel('super_admin'), 'Super Admin');
  assert.equal(errorMessage(new Error('Boom')), 'Boom');
  assert.equal(errorMessage('unknown', 'Fallback'), 'Fallback');

  const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
  const remaining = daysUntil(future);
  assert.ok(remaining !== null && remaining >= 4 && remaining <= 6);
});

test('route policy exposes new support and reviews sections exclusively to super_admin', () => {
  assert.ok(SUPER_ADMIN_SECTIONS.includes('support'));
  assert.ok(SUPER_ADMIN_SECTIONS.includes('reviews'));

  assert.equal(parseSuperAdminSection('/super-admin/support'), 'support');
  assert.equal(parseSuperAdminSection('/super-admin/reviews'), 'reviews');
  assert.equal(superAdminSectionToPath('support'), '/super-admin/support');
  assert.equal(superAdminSectionToPath('reviews'), '/super-admin/reviews');

  assert.equal(isPathAllowedForRole('/super-admin/support', 'super_admin'), true);
  assert.equal(isPathAllowedForRole('/super-admin/reviews', 'super_admin'), true);
  assert.equal(isPathAllowedForRole('/super-admin/support', 'gym_owner'), false);
  assert.equal(isPathAllowedForRole('/super-admin/reviews', 'member'), false);
  assert.equal(isPathAllowedForRole('/super-admin/support', null), false);

  assert.equal(parseSuperAdminGymId('/super-admin/gyms/gym-123'), 'gym-123');
  assert.equal(parseSuperAdminGymId('/super-admin/gyms/gym-123/'), 'gym-123');
  assert.equal(parseSuperAdminGymId('/super-admin/gyms'), null);
  assert.equal(parseSuperAdminGymId('/super-admin/support'), null);
  assert.equal(parseSuperAdminSection('/super-admin/gyms/gym-123'), 'gyms');
  assert.equal(superAdminGymDetailPath('gym-123'), '/super-admin/gyms/gym-123');
  assert.equal(isPathAllowedForRole('/super-admin/gyms/gym-123', 'super_admin'), true);
  assert.equal(isPathAllowedForRole('/super-admin/gyms/gym-123', 'gym_owner'), false);
});

test('WebSocket URL builder uses wss on https and never leaks bearer tokens into query strings', () => {
  assert.equal(
    buildNotificationsWsUrl('/api/v1', { protocol: 'https:', host: 'admin.pulsefit.app' }),
    'wss://admin.pulsefit.app/api/v1/notifications/live',
  );
  assert.equal(
    buildNotificationsWsUrl('http://localhost:8000/api/v1'),
    'ws://localhost:8000/api/v1/notifications/live',
  );
  const wsSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'hooks', 'useSuperAdminLiveNotifications.ts'),
    'utf8',
  );
  assert.match(wsSource, /access_token:\s*token/);
  assert.doesNotMatch(wsSource, /\?token=/);
});

// =====================================================================
// 2. INTEGRATION TESTS — SUPER ADMIN API CLIENT CONTRACTS & FLOWS
// =====================================================================

test('Super Admin API client calls all new endpoints with Bearer auth and credentials omit', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({
      url: String(url),
      method: init?.method || 'GET',
      credentials: init?.credentials,
      auth: init?.headers?.Authorization,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });

  const tok = 'sa-live-token';
  const gymId = 'gym-123';
  const userId = 'user-456';

  await api.updateGym(gymId, { name: 'Updated Gym', verified: true }, tok);
  await api.gymHealth(gymId, tok);
  await api.gymTrainers(gymId, tok);
  await api.supportTickets(tok, { status: 'Pending' });
  await api.updateSupportTicket(gymId, 'TKT-1001', { status: 'Resolved', admin_reply: 'Fixed' }, tok);
  await api.deletionRequests(tok, 'pending_compliance_review');
  await api.reviewDeletionRequest(gymId, { decision: 'reject', review_note: 'Paused instead' }, tok);
  await api.gymInvoices(gymId, tok);
  await api.createGymInvoice(gymId, { period: 'Nov 2026', amount_cents: 399900, status: 'unpaid' }, tok);
  await api.updateGymInvoice(gymId, 'INV-PF-1', { status: 'paid' }, tok);
  await api.userPermissions(userId, tok);
  await api.updateUserPermissions(userId, [{ permission: 'manage_members', allowed: true }], tok);
  await api.revokeUserSessions(userId, tok);
  await api.verifyUserEmail(userId, tok);
  await api.reviews(tok, { review_type: 'gym', max_rating: 2 });
  await api.moderateReview('gym', 'rev-1', { action: 'hide', reason: 'Spam' }, tok);
  await api.report(tok, 12);
  await api.notificationPreferences(tok);
  await api.updateNotificationPreference({ category: 'support', channel: 'email', enabled: true, consent_version: 'v1' }, tok);
  await api.broadcastNotification({ title: 'Update', body: 'Hello owners', audience: 'all_owners' }, tok);
  await api.platformSettings(tok);
  await api.updatePlatformSettings(
    {
      default_trial_days: 14,
      default_payment_grace_days: 7,
      maintenance_mode: false,
      maintenance_message: '',
      support_email: 'help@pulsefit.app',
      support_phone: null,
      enable_public_directory: true,
      enable_upi_checkout: true,
      enable_ai_workout: true,
    },
    tok,
  );

  assert.equal(calls.length, 22);
  for (const call of calls) {
    assert.equal(call.credentials, 'omit', `Expected credentials omit on ${call.url}`);
    assert.equal(call.auth, `Bearer ${tok}`, `Expected Bearer header on ${call.url}`);
  }

  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].url, '/api/v1/gyms/gym-123');
  assert.equal(calls[1].url, '/api/v1/developer/gyms/gym-123/health');
  assert.equal(calls[2].url, '/api/v1/trainers?gym_id=gym-123&limit=100');
  assert.equal(calls[3].url, '/api/v1/developer/support-tickets?status=Pending');
  assert.equal(calls[4].method, 'PATCH');
  assert.equal(calls[4].url, '/api/v1/developer/gyms/gym-123/support-tickets/TKT-1001');
  assert.equal(calls[6].method, 'POST');
  assert.equal(calls[6].url, '/api/v1/developer/gyms/gym-123/deletion-request/review');
  assert.equal(calls[8].method, 'POST');
  assert.equal(calls[8].url, '/api/v1/developer/gyms/gym-123/invoices');
  assert.equal(calls[11].method, 'PUT');
  assert.equal(calls[11].url, '/api/v1/users/user-456/permissions');
  assert.equal(calls[15].method, 'PATCH');
  assert.equal(calls[15].url, '/api/v1/developer/reviews/gym/rev-1/moderate');
  assert.equal(calls[16].url, '/api/v1/reports/platform?months=12');
  assert.equal(calls[19].url, '/api/v1/notifications/broadcast');
  assert.equal(calls[21].method, 'PUT');
  assert.equal(calls[21].url, '/api/v1/developer/platform-settings');
});

test('Super Admin API automatically refreshes expired access token via /auth/super-admin/refresh and retries', async (t) => {
  installMemorySessionStorage(t);
  writeStoredAuthSession({
    scope: 'super_admin',
    user: { id: 'sa1', gym_id: null, email: 'sa@pulsefit.app', full_name: 'Admin', role: 'super_admin', permissions: [] },
    tokens: { access_token: 'expired-tok', refresh_token: 'sa-refresh-tok', token_type: 'bearer' },
  });

  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const auth = init?.headers?.Authorization;
    calls.push({ url: String(url), auth });
    if (String(url) === '/api/v1/developer/support-tickets' && auth === 'Bearer expired-tok') {
      return new Response(JSON.stringify({ detail: 'Token expired' }), { status: 401 });
    }
    if (String(url) === '/api/v1/auth/super-admin/refresh') {
      return new Response(
        JSON.stringify({ access_token: 'fresh-tok', refresh_token: 'fresh-ref', token_type: 'bearer' }),
        { status: 200 },
      );
    }
    if (String(url) === '/api/v1/developer/support-tickets' && auth === 'Bearer fresh-tok') {
      return new Response(JSON.stringify([{ id: 'TKT-99', summary: 'Help' }]), { status: 200 });
    }
    return new Response(JSON.stringify({ detail: 'Unexpected' }), { status: 500 });
  });

  const tickets = await api.supportTickets('expired-tok');
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].id, 'TKT-99');
  assert.deepEqual(
    calls.map((c) => c.url),
    [
      '/api/v1/developer/support-tickets',
      '/api/v1/auth/super-admin/refresh',
      '/api/v1/developer/support-tickets',
    ],
  );
});

// =====================================================================
// 3. STRUCTURAL & SECURITY BOUNDARY REGRESSION CHECKS
// =====================================================================

test('Super Admin UI wires SupportPage, ReviewsPage, Live Notifications, and protects super_admin rows', () => {
  const appSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'SuperAdminApp.tsx'),
    'utf8',
  );
  assert.match(appSource, /SupportPage/);
  assert.match(appSource, /ReviewsPage/);
  assert.match(appSource, /useSuperAdminLiveNotifications/);

  const staffSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'pages', 'StaffPage.tsx'),
    'utf8',
  );
  assert.match(staffSource, /const isProtected = user\.role === "super_admin"/);
  assert.match(staffSource, /Permissions/);
  assert.match(staffSource, /Force Logout/);

  // Gym Manage & Inspect must render as a dedicated normal page (not a popup Modal)
  assert.match(appSource, /GymDetailPage/);
  assert.match(appSource, /parseSuperAdminGymId/);

  const gymsSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'pages', 'GymsPage.tsx'),
    'utf8',
  );
  assert.match(gymsSource, /onSelectGym\(gym\.id\)/);
  assert.doesNotMatch(gymsSource, /Operational Health & Support Queues/);

  const gymDetailSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'pages', 'GymDetailPage.tsx'),
    'utf8',
  );
  assert.doesNotMatch(gymDetailSource, /<Modal\b/);
  assert.match(gymDetailSource, /Back to Gyms/);
  assert.match(gymDetailSource, /Controls & Health/);
  assert.match(gymDetailSource, /Edit Profile & Verification/);
  assert.match(gymDetailSource, /Inspector \(Read-Only\)/);
  assert.match(gymDetailSource, /Operational Health & Support Queues/);
});

test('Super Admin implements Apple Liquid Glass & Glassmorphism consistently across shell, pages, and themes', () => {
  const css = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'styles', 'super-admin.css'),
    'utf8',
  );
  assert.match(css, /--glass-blur-heavy:\s*blur\(/);
  assert.match(css, /--glass-sheen:/);
  assert.match(css, /--specular-top:/);
  assert.match(css, /backdrop-filter:\s*var\(--glass-blur-heavy\)/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media \(prefers-reduced-transparency:\s*reduce\)/);
  assert.match(css, /@supports not \(\(backdrop-filter:/);
  assert.match(css, /\.sa-root \.sa-ambient-canvas/);
  assert.match(css, /\.sa-root \.sa-select/);

  const layoutSource = fs.readFileSync(
    path.join(root, 'src', 'features', 'super-admin', 'layouts', 'SuperAdminLayout.tsx'),
    'utf8',
  );
  assert.match(layoutSource, /sa-ambient-canvas/);
  assert.match(layoutSource, /sa-ambient-orb-1/);

  for (const pageFile of ['GymsPage.tsx', 'StaffPage.tsx', 'ReviewsPage.tsx', 'ReportsPage.tsx']) {
    const src = fs.readFileSync(
      path.join(root, 'src', 'features', 'super-admin', 'pages', pageFile),
      'utf8',
    );
    assert.match(src, /className="sa-select"/, `Expected unified Liquid Glass .sa-select in ${pageFile}`);
  }
});
