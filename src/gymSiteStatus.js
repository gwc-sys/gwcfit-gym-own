/**
 * Classifies an HTTP 403 response from `/gyms/public/{gym_id}/website` into
 * structured UI messaging so visitors see the exact reason a live gym website
 * is offline (plan expired, payment overdue, suspended, or deactivated).
 */
export function classifyGymSiteUnavailable(message = '') {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  if (lower.includes('deactivated') || lower.includes('deleted')) {
    return {
      kind: 'deactivated',
      badge: 'Account Deactivated',
      title: 'Gym Website Unavailable',
      message:
        text ||
        "This gym's live website is currently unavailable because the gym account has been deactivated.",
      hint: 'This gym is no longer listed on PulseFit. Explore other active gyms nearby.',
    };
  }

  if (lower.includes('overdue') || lower.includes('unpaid') || lower.includes('balance')) {
    return {
      kind: 'unpaid',
      badge: 'Payment Overdue',
      title: 'Live Website Temporarily Paused',
      message:
        text ||
        "This gym's live website is temporarily offline because its PulseFit platform subscription payment is overdue.",
      hint: 'Gym owner: settle your PulseFit subscription payment to restore your live website automatically.',
    };
  }

  if (lower.includes('expired') || lower.includes('renew')) {
    return {
      kind: 'expired',
      badge: 'Plan Expired',
      title: 'Gym Subscription Plan Expired',
      message:
        text ||
        "This gym's live website is temporarily offline because its PulseFit platform plan has expired.",
      hint: 'Gym owner: renew your PulseFit subscription plan to bring your live website back online.',
    };
  }

  return {
    kind: 'suspended',
    badge: 'Website Suspended',
    title: 'Gym Website Temporarily Suspended',
    message:
      text ||
      "This gym's live website has been temporarily suspended by PulseFit administration.",
    hint: 'Public access to this gym website has been paused. Please check back later or contact the gym directly.',
  };
}

export const LIVE_SITE_RECHECK_INTERVAL_MS = 30_000;
