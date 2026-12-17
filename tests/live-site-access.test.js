import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ownerApi } from '../src/api.js';
import {
  classifyGymSiteUnavailable,
  LIVE_SITE_RECHECK_INTERVAL_MS,
} from '../src/gymSiteStatus.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('classifyGymSiteUnavailable distinguishes expired, unpaid, suspended, and deactivated errors', () => {
  const expired = classifyGymSiteUnavailable(
    "This gym's live website is temporarily offline because its PulseFit platform plan has expired."
  );
  assert.equal(expired.kind, 'expired');
  assert.equal(expired.badge, 'Plan Expired');
  assert.match(expired.title, /Expired/i);
  assert.match(expired.message, /plan has expired/i);

  const unpaid = classifyGymSiteUnavailable(
    "This gym's live website is temporarily offline because its PulseFit platform subscription payment is overdue."
  );
  assert.equal(unpaid.kind, 'unpaid');
  assert.equal(unpaid.badge, 'Payment Overdue');
  assert.match(unpaid.title, /Paused/i);
  assert.match(unpaid.message, /payment is overdue/i);

  const suspended = classifyGymSiteUnavailable(
    "This gym's live website has been temporarily suspended by PulseFit administration."
  );
  assert.equal(suspended.kind, 'suspended');
  assert.equal(suspended.badge, 'Website Suspended');
  assert.match(suspended.title, /Suspended/i);
  assert.match(suspended.message, /suspended by PulseFit/i);

  const deactivated = classifyGymSiteUnavailable(
    "This gym's live website is currently unavailable because the gym account has been deactivated."
  );
  assert.equal(deactivated.kind, 'deactivated');
  assert.equal(deactivated.badge, 'Account Deactivated');
  assert.match(deactivated.title, /Unavailable/i);
});

test('ownerApi.publicGymWebsite surfaces HTTP 403 and exact suspension/expiry detail message', async (t) => {
  const expectedMessage =
    "This gym's live website is temporarily offline because its PulseFit platform plan has expired.";
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/api/v1/gyms/public/gym-expired-1/website');
    return new Response(JSON.stringify({ detail: expectedMessage }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  await assert.rejects(
    ownerApi.publicGymWebsite('gym-expired-1'),
    (error) => error.status === 403 && error.message === expectedMessage
  );
});

test('ownerApi.submitGymWebsiteInquiry preserves HTTP 403 when gym is suspended while page is open', async (t) => {
  const expectedMessage =
    "This gym's live website has been temporarily suspended by PulseFit administration.";
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/api/v1/gyms/public/gym-susp-1/inquiries');
    return new Response(JSON.stringify({ detail: expectedMessage }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  await assert.rejects(
    ownerApi.submitGymWebsiteInquiry('gym-susp-1', { full_name: 'Test User' }),
    (error) => error.status === 403 && error.message === expectedMessage
  );
});

test('GymWebsite automatically switches to unavailable error screen on 403, heartbeat, focus, visibility, and inquiry 403', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src/GymWebsite.jsx'), 'utf8');
  assert.ok(LIVE_SITE_RECHECK_INTERVAL_MS >= 10_000 && LIVE_SITE_RECHECK_INTERVAL_MS <= 60_000);
  assert.match(source, /err\.status === 403/);
  assert.match(source, /setStatus\('unavailable'\)/);
  assert.match(source, /classifyGymSiteUnavailable/);
  assert.match(source, /role="alert"/);
  assert.match(source, /addEventListener\('focus'/);
  assert.match(source, /addEventListener\('visibilitychange'/);
  assert.match(source, /LIVE_SITE_RECHECK_INTERVAL_MS/);
  assert.match(source, /error\.status === 403 && onSiteUnavailable/);
});

test('Super Admin GymsPage clearly surfaces offline live-site indicator for suspended or expired gyms', () => {
  const source = fs.readFileSync(
    path.join(ROOT, 'src/features/super-admin/pages/GymsPage.tsx'),
    'utf8'
  );
  assert.match(source, /isLiveSiteOffline/);
  assert.match(source, /Live site offline/);
  assert.match(source, /Live Site \(Offline\)/);
});
