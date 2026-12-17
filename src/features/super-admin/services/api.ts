import { refreshAuthSessionSingleFlight } from "../../../auth/authService.ts";
import type {
  AppNotification,
  AuditLogEntry,
  DeletionRequest,
  DeliveryReviewItem,
  DeveloperGym,
  GymHealthSummary,
  GymInquiry,
  GymInvoice,
  GymMember,
  GymMembershipPlan,
  GymPayment,
  GymTrainer,
  Invitation,
  InvitationCreated,
  LoginEvent,
  ManagedUser,
  NotificationPreference,
  PermissionOverrideItem,
  PlatformPlan,
  PlatformReport,
  PlatformReview,
  PlatformSettings,
  Session,
  SuperAdminSupportTicket,
  Tokens,
  User,
  UserPermissionsResponse,
  UserRoleCounts,
} from "../types";

const BASE = (import.meta.env?.VITE_API_URL || "/api/v1").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

function parseErrorMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "Request failed.";
  const record = body as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  if (Array.isArray(record.detail)) {
    const parts = record.detail
      .filter((item): item is { loc?: unknown[]; msg: string } =>
        Boolean(item && typeof (item as { msg?: unknown }).msg === "string"),
      )
      .map((item) => {
        const field = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== "body").join(".")
          : "";
        return field ? `${field}: ${item.msg}` : item.msg;
      });
    if (parts.length) return parts.join(" · ");
  }
  if (typeof record.message === "string") return record.message;
  return "Unable to complete the request.";
}

async function rawRequest<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
  allowRefresh = true,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${BASE}${path}`, {
      ...init,
      credentials: "omit",
      signal: init.signal ?? controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });

    const text = await response.text();
    let body: unknown = {};
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        if (response.ok) {
          throw new ApiError("Server returned an unexpected response.", response.status);
        }
      }
    }

    if (response.status === 401 && token && allowRefresh) {
      const refreshed = await refreshAuthSessionSingleFlight("super_admin");
      if (refreshed?.tokens?.access_token) {
        return rawRequest<T>(path, init, refreshed.tokens.access_token, false);
      }
    }

    if (!response.ok) {
      throw new ApiError(parseErrorMessage(body), response.status);
    }
    return body as T;
  } catch (error) {
    if (timedOut) {
      throw new ApiError("Request timed out. Please try again.", 408);
    }
    if (error instanceof TypeError) {
      throw new ApiError("Unable to reach the PulseFit API. Check your connection.", 0);
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

export const api = {
  // Isolated Super Admin Authentication
  login: (email: string, password: string) =>
    rawRequest<Session>("/auth/super-admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  refresh: (refreshToken: string) =>
    rawRequest<Tokens>(
      "/auth/super-admin/refresh",
      { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) },
      undefined,
      false,
    ),
  me: (token: string) => rawRequest<User>("/auth/super-admin/me", {}, token),
  logout: (token: string) =>
    rawRequest<{ message: string }>("/auth/super-admin/logout", { method: "POST" }, token, false),
  revokeOtherSessions: (token: string) =>
    rawRequest<{ message: string }>("/auth/revoke-other-sessions", { method: "POST" }, token),

  // Gyms & Activation
  gyms: (token: string) => rawRequest<DeveloperGym[]>("/developer/gyms?limit=500", {}, token),
  freeTrials: (token: string) => rawRequest<DeveloperGym[]>("/developer/free-trials?limit=200", {}, token),
  getGym: (gymId: string, token: string) => rawRequest<DeveloperGym>(`/gyms/${gymId}`, {}, token),
  createGym: (payload: Record<string, unknown>, token: string) =>
    rawRequest<DeveloperGym>("/gyms", { method: "POST", body: JSON.stringify(payload) }, token),
  createGymAdmin: (payload: Record<string, unknown>, token: string) =>
    rawRequest<{ gym: DeveloperGym; gym_admin: ManagedUser }>(
      "/super-admin/gym-admin",
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),
  setSubscription: (gymId: string, payload: Record<string, unknown>, token: string) =>
    rawRequest<unknown>(
      `/developer/gyms/${gymId}/subscription`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),
  reactivateGym: (
    gymId: string,
    payload: { platform_plan_id: string; activation_type: "paid" | "free" },
    token: string,
  ) =>
    rawRequest<DeveloperGym>(
      `/gyms/${gymId}/reactivate`,
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),
  grantPaymentGrace: (gymId: string, days: number, token: string) =>
    rawRequest<DeveloperGym>(
      `/gyms/${gymId}/payment-grace`,
      { method: "POST", body: JSON.stringify({ days }) },
      token,
    ),
  suspendGym: (gymId: string, reason: "manual" | "platform_unpaid", token: string) =>
    rawRequest<DeveloperGym>(
      `/gyms/${gymId}/suspend?reason=${encodeURIComponent(reason)}`,
      { method: "POST" },
      token,
    ),
  deleteGym: (gymId: string, token: string) =>
    rawRequest<{ message: string }>(`/gyms/${gymId}`, { method: "DELETE" }, token),
  updateGym: (gymId: string, payload: Record<string, unknown>, token: string) =>
    rawRequest<DeveloperGym>(
      `/gyms/${gymId}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),
  gymHealth: (gymId: string, token: string) =>
    rawRequest<GymHealthSummary>(`/developer/gyms/${gymId}/health`, {}, token),
  gymMembers: (gymId: string, token: string) =>
    rawRequest<GymMember[]>(`/members?gym_id=${encodeURIComponent(gymId)}&limit=100`, {}, token),
  gymTrainers: (gymId: string, token: string) =>
    rawRequest<GymTrainer[]>(`/trainers?gym_id=${encodeURIComponent(gymId)}&limit=100`, {}, token),
  gymPlans: (gymId: string, token: string) =>
    rawRequest<GymMembershipPlan[]>(`/membership-plans?gym_id=${encodeURIComponent(gymId)}&limit=100`, {}, token),
  gymPayments: (gymId: string, token: string) =>
    rawRequest<GymPayment[]>(`/payments?gym_id=${encodeURIComponent(gymId)}&limit=100`, {}, token),

  // Support Tickets & Deletion Compliance
  supportTickets: (token: string, params?: { status?: string; gym_id?: string }) => {
    const query = new URLSearchParams();
    if (params?.status && params.status !== "all") query.set("status", params.status);
    if (params?.gym_id) query.set("gym_id", params.gym_id);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return rawRequest<SuperAdminSupportTicket[]>(`/developer/support-tickets${suffix}`, {}, token);
  },
  updateSupportTicket: (
    gymId: string,
    ticketId: string,
    payload: { status?: string; admin_reply?: string },
    token: string,
  ) =>
    rawRequest<SuperAdminSupportTicket>(
      `/developer/gyms/${gymId}/support-tickets/${encodeURIComponent(ticketId)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),
  deletionRequests: (token: string, status?: string) => {
    const suffix = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    return rawRequest<DeletionRequest[]>(`/developer/deletion-requests${suffix}`, {}, token);
  },
  reviewDeletionRequest: (
    gymId: string,
    payload: { decision: "approve" | "reject"; review_note?: string },
    token: string,
  ) =>
    rawRequest<DeletionRequest>(
      `/developer/gyms/${gymId}/deletion-request/review`,
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),

  // SaaS Software Invoices
  gymInvoices: (gymId: string, token: string) =>
    rawRequest<GymInvoice[]>(`/developer/gyms/${gymId}/invoices`, {}, token),
  createGymInvoice: (
    gymId: string,
    payload: {
      period: string;
      amount_cents: number;
      currency?: string;
      status?: "paid" | "unpaid" | "void";
      due_date?: string | null;
      notes?: string | null;
      pdf_url?: string | null;
    },
    token: string,
  ) =>
    rawRequest<GymInvoice>(
      `/developer/gyms/${gymId}/invoices`,
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),
  updateGymInvoice: (
    gymId: string,
    invoiceNumber: string,
    payload: { status?: "paid" | "unpaid" | "void"; notes?: string | null; pdf_url?: string | null },
    token: string,
  ) =>
    rawRequest<GymInvoice>(
      `/developer/gyms/${gymId}/invoices/${encodeURIComponent(invoiceNumber)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),

  // Gym Owner Inquiries
  inquiries: (token: string) => rawRequest<GymInquiry[]>("/developer/inquiries?limit=500", {}, token),
  updateInquiry: (id: string, payload: Record<string, unknown>, token: string) =>
    rawRequest<GymInquiry>(
      `/developer/inquiries/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),
  inviteInquiry: (id: string, token: string) =>
    rawRequest<InvitationCreated>(`/developer/inquiries/${id}/invite`, { method: "POST" }, token),

  // Invitations
  invitations: (token: string) => rawRequest<Invitation[]>("/invitations?limit=200", {}, token),
  createInvitation: (payload: Record<string, unknown>, token: string) =>
    rawRequest<InvitationCreated>("/invitations", { method: "POST", body: JSON.stringify(payload) }, token),
  revokeInvitation: (id: string, token: string) =>
    rawRequest<Invitation>(`/invitations/${id}/revoke`, { method: "POST" }, token),

  // Platform Plans
  plans: (token: string) => rawRequest<PlatformPlan[]>("/platform-plans?limit=100", {}, token),
  createPlan: (payload: Record<string, unknown>, token: string) =>
    rawRequest<PlatformPlan>("/platform-plans", { method: "POST", body: JSON.stringify(payload) }, token),
  updatePlan: (id: string, payload: Record<string, unknown>, token: string) =>
    rawRequest<PlatformPlan>(
      `/platform-plans/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),
  deletePlan: (id: string, token: string) =>
    rawRequest<{ message: string }>(`/platform-plans/${id}`, { method: "DELETE" }, token),

  // Staff & Platform Users
  users: (token: string, params?: { q?: string; role?: string; gym_id?: string }) => {
    const query = new URLSearchParams({ limit: "200" });
    if (params?.q?.trim()) query.set("q", params.q.trim());
    if (params?.role) query.set("role", params.role);
    if (params?.gym_id) query.set("gym_id", params.gym_id);
    return rawRequest<ManagedUser[]>(`/users?${query.toString()}`, {}, token);
  },
  userCounts: (token: string) => rawRequest<UserRoleCounts>("/users/counts", {}, token),
  createUser: (payload: Record<string, unknown>, token: string) =>
    rawRequest<ManagedUser>("/users", { method: "POST", body: JSON.stringify(payload) }, token),
  updateUser: (id: string, payload: Record<string, unknown>, token: string) =>
    rawRequest<ManagedUser>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }, token),
  deactivateUser: (id: string, token: string) =>
    rawRequest<{ message: string }>(`/users/${id}`, { method: "DELETE" }, token),
  userPermissions: (id: string, token: string) =>
    rawRequest<UserPermissionsResponse>(`/users/${id}/permissions`, {}, token),
  updateUserPermissions: (id: string, overrides: PermissionOverrideItem[], token: string) =>
    rawRequest<UserPermissionsResponse>(
      `/users/${id}/permissions`,
      { method: "PUT", body: JSON.stringify({ overrides }) },
      token,
    ),
  revokeUserSessions: (id: string, token: string) =>
    rawRequest<{ message: string }>(`/users/${id}/revoke-sessions`, { method: "POST" }, token),
  verifyUserEmail: (id: string, token: string) =>
    rawRequest<ManagedUser>(`/users/${id}/verify-email`, { method: "POST" }, token),

  // Reviews & Moderation
  reviews: (
    token: string,
    params?: { gym_id?: string; review_type?: string; max_rating?: number; status?: string },
  ) => {
    const query = new URLSearchParams({ limit: "250" });
    if (params?.gym_id && params.gym_id !== "all") query.set("gym_id", params.gym_id);
    if (params?.review_type && params.review_type !== "all") query.set("review_type", params.review_type);
    if (params?.max_rating) query.set("max_rating", String(params.max_rating));
    if (params?.status && params.status !== "all") query.set("status", params.status);
    return rawRequest<PlatformReview[]>(`/developer/reviews?${query.toString()}`, {}, token);
  },
  moderateReview: (
    reviewType: "gym" | "trainer",
    reviewId: string,
    payload: { action: "hide" | "restore"; reason: string },
    token: string,
  ) =>
    rawRequest<PlatformReview>(
      `/developer/reviews/${reviewType}/${reviewId}/moderate`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token,
    ),

  // Reports
  report: (token: string, months = 6) =>
    rawRequest<PlatformReport>(`/reports/platform?months=${encodeURIComponent(String(months))}`, {}, token),

  // Notifications, Preferences, Broadcast & Delivery Review
  notifications: (token: string) => rawRequest<AppNotification[]>("/notifications?limit=100", {}, token),
  unreadNotificationsCount: (token: string) =>
    rawRequest<{ count: number }>("/notifications/unread-count", {}, token),
  markNotificationRead: (id: string, token: string) =>
    rawRequest<AppNotification>(`/notifications/${id}/read`, { method: "PATCH" }, token),
  markAllNotificationsRead: (token: string) =>
    rawRequest<AppNotification[]>("/notifications/read-all", { method: "PATCH" }, token),
  dismissNotification: (id: string, token: string) =>
    rawRequest<{ status: string }>(`/notifications/${id}`, { method: "DELETE" }, token),
  clearAllNotifications: (token: string) =>
    rawRequest<{ status: string }>("/notifications/clear-all", { method: "POST" }, token),
  notificationPreferences: (token: string) =>
    rawRequest<NotificationPreference[]>("/notifications/preferences", {}, token),
  updateNotificationPreference: (
    payload: {
      category: string;
      channel: "in_app" | "push" | "email" | "sms" | "whatsapp";
      enabled: boolean;
      consent_version?: string | null;
    },
    token: string,
  ) =>
    rawRequest<NotificationPreference>(
      "/notifications/preferences",
      { method: "PUT", body: JSON.stringify(payload) },
      token,
    ),
  broadcastNotification: (
    payload: {
      title: string;
      body: string;
      audience: "all_owners" | "active_owners" | "trial_owners" | "gym";
      gym_id?: string | null;
      include_staff?: boolean;
      important?: boolean;
    },
    token: string,
  ) =>
    rawRequest<{ recipients_count: number; message: string }>(
      "/notifications/broadcast",
      { method: "POST", body: JSON.stringify(payload) },
      token,
    ),
  deliveryReview: (token: string) =>
    rawRequest<DeliveryReviewItem[]>("/notifications/delivery-review?limit=50", {}, token),
  reviewDelivery: (id: string, note: string, token: string) =>
    rawRequest<{ id: string; reviewed: boolean }>(
      `/notifications/delivery-review/${id}`,
      { method: "POST", body: JSON.stringify({ note }) },
      token,
    ),

  // Platform Settings, Security & Audit
  platformSettings: (token: string) =>
    rawRequest<PlatformSettings>("/developer/platform-settings", {}, token),
  updatePlatformSettings: (payload: Omit<PlatformSettings, "updated_at">, token: string) =>
    rawRequest<PlatformSettings>(
      "/developer/platform-settings",
      { method: "PUT", body: JSON.stringify(payload) },
      token,
    ),
  loginEvents: (token: string) => rawRequest<LoginEvent[]>("/developer/login-events?limit=100", {}, token),
  auditLogs: (token: string, action?: string) => {
    const query = new URLSearchParams({ limit: "150" });
    if (action?.trim()) query.set("action", action.trim());
    return rawRequest<AuditLogEntry[]>(`/developer/audit-logs?${query.toString()}`, {}, token);
  },
};
