import { request } from '../../../api';
import { refreshAuthSessionSingleFlight } from '../../../auth/authService';

export type OwnerGymRead = {
  id: string;
  name: string;
  code: string;
  status: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  timezone: string;
  is_active: boolean;
  created_at: string;
};

export type OwnerSubscriptionRead = {
  id: string | null;
  plan_name: string;
  tier_slug: string;
  status: string;
  amount_cents: number;
  currency: string;
  billing_period: string;
  trial_started_at: string | null;
  current_period_ends_at: string | null;
  dues_cents: number;
};

export type OwnerDashboardStats = {
  active_members: number;
  trainers: number;
  checkins_today: number;
  revenue_cents_this_month: number;
};

async function authenticatedAppRequest<T>(path: string, token: string): Promise<T> {
  try {
    return (await request(path, {
      headers: { Authorization: `Bearer ${token}` },
    })) as T;
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 401) {
      const refreshed = await refreshAuthSessionSingleFlight('app');
      if (refreshed?.tokens?.access_token) {
        return (await request(path, {
          headers: { Authorization: `Bearer ${refreshed.tokens.access_token}` },
        })) as T;
      }
    }
    throw error;
  }
}

export const ownerPortalApi = {
  myGym: (token: string) => authenticatedAppRequest<OwnerGymRead>('/gyms/me', token),
  mySubscription: (token: string) => authenticatedAppRequest<OwnerSubscriptionRead>('/gyms/me/subscription', token),
  dashboardStats: (token: string) => authenticatedAppRequest<OwnerDashboardStats>('/reports/dashboard', token),
};
