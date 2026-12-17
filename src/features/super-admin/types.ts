export type UserRole =
  | "super_admin"
  | "gym_owner"
  | "trainer"
  | "receptionist"
  | "member";

export type User = {
  id: string;
  gym_id: string | null;
  gym_name?: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  permissions: string[];
  phone?: string | null;
  is_email_verified?: boolean;
};

export type Tokens = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

export type Session = {
  user: User;
  tokens: Tokens;
};

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "cancelled" | "expired";

export type GymSubscription = {
  id: string;
  platform_plan_id: string | null;
  plan_name: string;
  status: SubscriptionStatus;
  amount_cents: number;
  currency: string;
  trial_started_at: string | null;
  current_period_ends_at: string | null;
};

export type DeveloperGym = {
  id: string;
  name: string;
  code: string;
  status: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  timezone: string;
  settings: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  user_count: number;
  member_count: number;
  trainer_count: number;
  subscription: GymSubscription | null;
};

export type InquiryStatus = "new" | "contacted" | "invited" | "converted" | "closed";

export type GymInquiry = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  gym_name: string;
  active_members_range: string;
  interested_plan_id: string | null;
  interested_plan_name: string | null;
  status: InquiryStatus;
  invitation_id: string | null;
  gym_id: string | null;
  notes: string | null;
  source: string;
  created_at: string;
  updated_at: string;
};

export type InvitationStatus = "active" | "used" | "expired" | "revoked";

export type Invitation = {
  id: string;
  gym_id: string | null;
  gym_name: string | null;
  role: UserRole;
  email: string | null;
  status: InvitationStatus;
  expires_at: string;
  use_count: number;
  max_uses: number;
  created_at: string;
  used_at: string | null;
};

export type InvitationCreated = Invitation & {
  token: string;
};

export type PlatformPlan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number | null;
  currency: string;
  billing_period: "month" | "year" | null;
  member_limit: string;
  features: string[];
  cta_label: string;
  trial_days: number;
  display_order: number;
  is_popular: boolean;
  is_active: boolean;
};

export type ManagedUser = {
  id: string;
  gym_id: string | null;
  gym_name?: string | null;
  full_name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  status: "active" | "inactive";
  is_active?: boolean;
  is_email_verified?: boolean;
  created_at?: string;
};

export type PermissionOverrideItem = {
  permission: string;
  allowed: boolean;
};

export type UserPermissionsResponse = {
  user_id: string;
  role: UserRole;
  default_permissions: string[];
  overrides: PermissionOverrideItem[];
  effective_permissions: string[];
  assignable_permissions: string[];
};

export type UserRoleCounts = {
  total: number;
  gym_owner: number;
  trainer: number;
  receptionist: number;
  member: number;
};

export type PlatformReport = {
  total_gyms: number;
  active_gyms: number;
  suspended_gyms: number;
  free_trial_gyms: number;
  total_members: number;
  active_members: number;
  total_gym_owners: number;
  total_trainers: number;
  total_staff: number;
  revenue_cents_total: number;
  revenue_cents_this_month: number;
  saas_mrr_cents?: number;
  saas_collected_cents_total?: number;
  saas_dues_cents_total?: number;
  trial_conversion_rate?: number;
  expiring_soon_gyms?: number;
  average_platform_rating?: number;
  total_reviews?: number;
  revenue_by_month: Array<{ period: string; revenue_cents: number }>;
  gyms: Array<{
    gym_id: string;
    gym_name: string;
    status: string;
    members: number;
    revenue_cents: number;
    saas_plan_name?: string | null;
    subscription_status?: string | null;
    saas_amount_cents?: number;
    average_rating?: number;
    review_count?: number;
  }>;
};

export type LoginEvent = {
  id: string;
  user_id: string | null;
  email: string;
  role: string | null;
  success: boolean;
  failure_reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

export type AuditLogEntry = {
  id: string;
  gym_id: string | null;
  gym_name: string | null;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  extra_data: Record<string, unknown>;
  created_at: string;
};

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  channel: string;
  status: "read" | "unread";
  read_at: string | null;
  created_at: string;
  gym_name: string | null;
  category: string;
  important: boolean;
  route: string | null;
  resource_id: string | null;
};

export type DeliveryReviewItem = {
  id: string;
  notification_id: string;
  reason: string;
  created_at: string;
  reviewed: boolean;
};

export type GymMember = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  status: string;
  membership_ends_at: string | null;
};

export type GymPayment = {
  id: string;
  amount_cents: number;
  currency: string;
  method: string;
  status: string;
  paid_at: string | null;
  member_name?: string | null;
};

export type GymMembershipPlan = {
  id: string;
  name: string;
  price_cents: number;
  currency: string;
  duration_days: number;
  is_active: boolean;
};

export type GymTrainer = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  specialties: string[];
  average_rating?: number;
  total_reviews?: number;
  is_active: boolean;
};

export type GymHealthSummary = {
  gym_id: string;
  verified: boolean;
  trial_available: boolean;
  qr_payments_enabled: boolean;
  qr_payee_name: string | null;
  pending_qr_reviews: number;
  pending_member_claims: number;
  open_member_inquiries: number;
  open_gym_support_tickets: number;
  open_member_support_tickets: number;
  average_rating: number;
  total_reviews: number;
  deletion_request: Record<string, unknown> | null;
};

export type SupportTicketStatus = "Pending" | "In Progress" | "Resolved" | "Closed";

export type SuperAdminSupportTicket = {
  id: string;
  gym_id: string;
  gym_name: string;
  owner_email: string | null;
  category: string;
  summary: string;
  description: string;
  status: string;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

export type DeletionRequest = {
  gym_id: string;
  gym_name: string;
  gym_code: string;
  gym_status: string;
  owner_name: string | null;
  owner_email: string | null;
  reason: string;
  status: string;
  requested_at: string | null;
  reviewed_at: string | null;
  review_note: string | null;
};

export type GymInvoice = {
  invoice_number: string;
  period: string;
  issued_at: string;
  amount_cents: number;
  currency: string;
  status: "paid" | "unpaid" | "void" | string;
  due_date?: string | null;
  paid_at?: string | null;
  notes?: string | null;
  pdf_url?: string | null;
};

export type PlatformReview = {
  id: string;
  review_type: "gym" | "trainer";
  gym_id: string;
  gym_name: string;
  member_id: string;
  member_name: string;
  trainer_id: string | null;
  trainer_name: string | null;
  rating: number;
  feedback: string | null;
  owner_reply: string | null;
  is_active: boolean;
  created_at: string;
};

export type PlatformSettings = {
  default_trial_days: number;
  default_payment_grace_days: number;
  maintenance_mode: boolean;
  maintenance_message: string;
  support_email: string | null;
  support_phone: string | null;
  enable_public_directory: boolean;
  enable_upi_checkout: boolean;
  enable_ai_workout: boolean;
  updated_at?: string | null;
};

export type NotificationPreference = {
  category: string;
  channel: "in_app" | "push" | "email" | "sms" | "whatsapp";
  enabled: boolean;
  consent_at?: string | null;
  consent_version?: string | null;
  quiet_start?: string | null;
  quiet_end?: string | null;
  timezone?: string | null;
};

export type SectionRoute =
  | "overview"
  | "gyms"
  | "inquiries"
  | "invitations"
  | "subscriptions"
  | "staff"
  | "support"
  | "reviews"
  | "reports"
  | "notifications"
  | "settings"
  | "profile";
