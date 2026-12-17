import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Building2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, MetricCard, Notice } from "../components/ui";
import type {
  DeveloperGym,
  GymHealthSummary,
  GymMember,
  GymMembershipPlan,
  GymPayment,
  GymTrainer,
  PlatformPlan,
} from "../types";
import { daysUntil, errorMessage, formatDate, formatMoney } from "../utils/format";

type DetailTab = "controls" | "profile" | "inspector";
type InspectorTab = "members" | "trainers" | "plans" | "payments";

export function GymDetailPage({
  gymId,
  gym,
  loadingGyms,
  plans,
  token,
  reload,
  onBack,
  onOpenGymSite,
}: {
  gymId: string;
  gym: DeveloperGym | null;
  loadingGyms: boolean;
  plans: PlatformPlan[];
  token: string;
  reload: () => Promise<void>;
  onBack: () => void;
  onOpenGymSite: (gymId: string, edit?: boolean) => void;
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>("controls");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("members");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Live gym detail records
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailHealth, setDetailHealth] = useState<GymHealthSummary | null>(null);
  const [detailMembers, setDetailMembers] = useState<GymMember[]>([]);
  const [detailTrainers, setDetailTrainers] = useState<GymTrainer[]>([]);
  const [detailPlans, setDetailPlans] = useState<GymMembershipPlan[]>([]);
  const [detailPayments, setDetailPayments] = useState<GymPayment[]>([]);

  // Activation / subscription / grace controls
  const [planId, setPlanId] = useState("");
  const [subStatus, setSubStatus] = useState("active");
  const [activationType, setActivationType] = useState<"paid" | "free">("paid");
  const [graceDays, setGraceDays] = useState("7");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activePlans = useMemo(() => plans.filter((p) => p.is_active), [plans]);
  const activatablePlans = useMemo(
    () => activePlans.filter((p) => p.billing_period === "month" || p.billing_period === "year"),
    [activePlans],
  );

  // Reset tab & detail state when navigating between gyms
  useEffect(() => {
    setActiveTab("controls");
    setInspectorTab("members");
    setNotice("");
    setConfirmDelete(false);
    setPlanId("");
    setDetailHealth(null);
    setDetailMembers([]);
    setDetailTrainers([]);
    setDetailPlans([]);
    setDetailPayments([]);
  }, [gymId]);

  // Sync form defaults when gym or plans load/update
  useEffect(() => {
    if (!gym) return;
    setPlanId(
      (current) =>
        gym.subscription?.platform_plan_id ||
        current ||
        activatablePlans[0]?.id ||
        activePlans[0]?.id ||
        "",
    );
    setSubStatus(gym.subscription?.status || "active");
    setGraceDays(String(gym.settings?.payment_grace_days ?? 7));
  }, [
    gym?.id,
    gym?.subscription?.platform_plan_id,
    gym?.subscription?.status,
    gym?.settings?.payment_grace_days,
    activatablePlans,
    activePlans,
  ]);

  const activatePlanId = activatablePlans.some((p) => p.id === planId)
    ? planId
    : activatablePlans[0]?.id || "";
  const overridePlanId = activePlans.some((p) => p.id === planId)
    ? planId
    : activePlans[0]?.id || "";

  const loadGymDetails = useCallback(
    async (targetGymId: string) => {
      setDetailLoading(true);
      try {
        const [health, members, trainers, gymPlans, payments] = await Promise.all([
          api.gymHealth(targetGymId, token).catch(() => null),
          api.gymMembers(targetGymId, token).catch(() => []),
          api.gymTrainers(targetGymId, token).catch(() => []),
          api.gymPlans(targetGymId, token).catch(() => []),
          api.gymPayments(targetGymId, token).catch(() => []),
        ]);
        setDetailHealth(health);
        setDetailMembers(members);
        setDetailTrainers(trainers);
        setDetailPlans(gymPlans);
        setDetailPayments(payments);
      } finally {
        setDetailLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!gym) return;
    let active = true;
    setDetailLoading(true);
    Promise.all([
      api.gymHealth(gym.id, token).catch(() => null),
      api.gymMembers(gym.id, token).catch(() => []),
      api.gymTrainers(gym.id, token).catch(() => []),
      api.gymPlans(gym.id, token).catch(() => []),
      api.gymPayments(gym.id, token).catch(() => []),
    ])
      .then(([health, members, trainers, gymPlans, payments]) => {
        if (!active) return;
        setDetailHealth(health);
        setDetailMembers(members);
        setDetailTrainers(trainers);
        setDetailPlans(gymPlans);
        setDetailPayments(payments);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [gym?.id, token]);

  const runAction = async (fn: () => Promise<unknown>, successMessage: string, navigateBack = false) => {
    setBusy(true);
    setNotice("");
    try {
      await fn();
      setNotice(successMessage);
      await reload();
      if (navigateBack) {
        onBack();
        return;
      }
      if (gym) {
        await loadGymDetails(gym.id);
      }
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateGymProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!gym) return;
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") || "").trim(),
      email: String(form.get("email") || "").trim() || null,
      phone: String(form.get("phone") || "").trim() || null,
      address: String(form.get("address") || "").trim() || null,
      timezone: String(form.get("timezone") || "Asia/Kolkata").trim(),
      verified: form.get("verified") === "on",
      trial_available: form.get("trial_available") === "on",
    };
    await runAction(
      () => api.updateGym(gym.id, payload, token),
      `${payload.name} profile and verification settings updated.`,
    );
  };

  if (!gym) {
    if (loadingGyms) {
      return (
        <section className="panel">
          <div className="detail-back-row">
            <button type="button" className="btn" onClick={onBack}>
              <ArrowLeft size={15} /> Back to Gyms
            </button>
          </div>
          <EmptyState
            icon={<Building2 size={28} />}
            title="Loading gym workspace…"
            description="Fetching tenant details, subscription state, and operational health."
          />
        </section>
      );
    }
    return (
      <section className="panel">
        <div className="detail-back-row">
          <button type="button" className="btn" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Gyms
          </button>
        </div>
        <EmptyState
          icon={<Building2 size={28} />}
          title="Gym not found"
          description="This gym tenant could not be found or may have been deactivated."
          action={
            <button type="button" className="btn btn-primary" onClick={onBack}>
              <ArrowLeft size={15} /> Return to Gyms
            </button>
          }
        />
      </section>
    );
  }

  const endsIn = daysUntil(gym.subscription?.current_period_ends_at);
  const graceEnd =
    typeof gym.settings?.payment_grace_ends_at === "string"
      ? gym.settings.payment_grace_ends_at
      : null;
  const isVerified = Boolean(gym.settings?.verified);
  const hasPendingDeletion =
    (gym.settings?.deletion_request as { status?: string } | undefined)?.status ===
    "pending_compliance_review";
  const graceActive = graceEnd ? new Date(graceEnd).getTime() > Date.now() : false;
  const subBlocked =
    gym.subscription?.status === "expired" ||
    gym.subscription?.status === "cancelled" ||
    gym.subscription?.status === "past_due" ||
    (endsIn != null && endsIn <= 0);
  const isLiveSiteOffline =
    !gym.is_active || gym.status !== "active" || (subBlocked && !graceActive);

  const paidPaymentsCents = detailPayments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amount_cents, 0);

  return (
    <>
      {/* Gym Page Header & Actions */}
      <section className="panel">
        <div className="detail-back-row">
          <div className="actions-row">
            <button type="button" className="btn" onClick={onBack}>
              <ArrowLeft size={15} /> Back to Gyms
            </button>
            <span className="detail-breadcrumb muted">
              Gyms / <strong>{gym.code}</strong>
            </span>
          </div>
          <div className="actions-row">
            <button
              type="button"
              className="btn"
              title={
                isLiveSiteOffline
                  ? "Preview public gym website (currently offline with error notice)"
                  : "View public gym website"
              }
              onClick={() => onOpenGymSite(gym.id, false)}
            >
              <ExternalLink size={14} /> {isLiveSiteOffline ? "Live Site (Offline)" : "Live Site"}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onOpenGymSite(gym.id, true)}>
              <Edit3 size={14} /> Edit Website
            </button>
          </div>
        </div>

        <div className="detail-identity">
          <div>
            <h2 className="detail-gym-title">
              {gym.name}
              {isVerified ? (
                <BadgeCheck size={18} style={{ color: "var(--info)" }} aria-label="Verified gym" />
              ) : null}
            </h2>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
              {gym.code} · Created {formatDate(gym.created_at)}
              {gym.timezone ? ` · ${gym.timezone}` : ""}
            </p>
          </div>
          <div className="actions-row">
            <Badge value={gym.status} />
            {gym.subscription ? <Badge value={gym.subscription.status} /> : <Badge value="inactive" />}
            {isVerified ? <Badge value="verified" /> : null}
            <span className="muted" style={{ fontSize: 13 }}>
              Owner: <strong>{gym.owner_name || "Unassigned"}</strong> ({gym.owner_email || "—"})
            </span>
          </div>
        </div>

        {isLiveSiteOffline || graceEnd || hasPendingDeletion ? (
          <div className="detail-alerts">
            {isLiveSiteOffline ? (
              <div className="detail-alert danger">
                Live site offline — visitors automatically see suspended/expired error notice
              </div>
            ) : null}
            {graceEnd ? (
              <div className="detail-alert warning">
                Payment grace active until {formatDate(graceEnd)}
              </div>
            ) : null}
            {hasPendingDeletion ? (
              <div className="detail-alert danger">
                Deletion request pending compliance review
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <Notice message={notice} onDismiss={() => setNotice("")} />

      {/* Top KPI Cards — matching other Super Admin pages */}
      <div className="metrics-grid">
        <MetricCard
          label="Members"
          value={detailLoading ? "…" : detailMembers.length}
          sub={`${gym.user_count} total tenant users`}
          icon={<Users size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Trainers / Plans"
          value={detailLoading ? "…" : `${detailTrainers.length} / ${detailPlans.length}`}
          sub="Registered trainers & member plans"
          icon={<Building2 size={20} />}
          tone="blue"
        />
        <MetricCard
          label="Recorded Payments"
          value={detailLoading ? "…" : formatMoney(paidPaymentsCents)}
          sub={`${detailPayments.length} payment record${detailPayments.length === 1 ? "" : "s"}`}
          icon={<CreditCard size={20} />}
          tone="green"
        />
        <MetricCard
          label="Platform Plan"
          value={gym.subscription?.plan_name || "Unassigned"}
          sub={
            gym.subscription?.current_period_ends_at
              ? `Ends ${formatDate(gym.subscription.current_period_ends_at)}${
                  endsIn != null ? ` (${endsIn <= 0 ? "expired" : `${endsIn}d left`})` : ""
                }`
              : "No active billing period"
          }
          icon={<ShieldCheck size={20} />}
          tone={
            gym.status === "suspended"
              ? "red"
              : gym.subscription?.status === "trialing"
                ? "amber"
                : "green"
          }
        />
      </div>

      {/* Main Tabbed Workspace Panel */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>
              {activeTab === "controls"
                ? "Controls & Operational Health"
                : activeTab === "profile"
                  ? "Gym Profile & Public Verification"
                  : "Tenant Records Inspector (Read-Only)"}
            </h2>
            <p>
              {activeTab === "controls"
                ? "Inspect support queues, activate or override platform subscriptions, grant payment grace, or suspend access"
                : activeTab === "profile"
                  ? "Update gym contact details, timezone, public directory verification badge, and trial availability"
                  : "Browse read-only tenant members, trainers, membership plans, and recorded member payments"}
            </p>
          </div>
          <div className="filter-pills">
            <button
              type="button"
              className={`pill ${activeTab === "controls" ? "active" : ""}`}
              onClick={() => setActiveTab("controls")}
            >
              Controls & Health
            </button>
            <button
              type="button"
              className={`pill ${activeTab === "profile" ? "active" : ""}`}
              onClick={() => setActiveTab("profile")}
            >
              Edit Profile & Verification
            </button>
            <button
              type="button"
              className={`pill ${activeTab === "inspector" ? "active" : ""}`}
              onClick={() => setActiveTab("inspector")}
            >
              Inspector (Read-Only)
            </button>
          </div>
        </div>

        {activeTab === "controls" ? (
          <div className="form-grid" style={{ gap: 16 }}>
            {/* Operational Health & Queue Counters (Read-Only Support View) */}
            {detailHealth || detailLoading ? (
              <div className="record-card">
                <h3>
                  <Activity size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Operational Health & Support Queues (Read-Only)
                </h3>
                <dl className="stats-mini">
                  <div>
                    <dt>UPI QR Checkout</dt>
                    <dd>
                      {detailHealth
                        ? detailHealth.qr_payments_enabled
                          ? "Enabled"
                          : "Disabled"
                        : "…"}
                    </dd>
                  </div>
                  <div>
                    <dt>Pending UPI Reviews</dt>
                    <dd>{detailHealth ? detailHealth.pending_qr_reviews : "…"}</dd>
                  </div>
                  <div>
                    <dt>Pending Member Claims</dt>
                    <dd>{detailHealth ? detailHealth.pending_member_claims : "…"}</dd>
                  </div>
                  <div>
                    <dt>Open Member Leads</dt>
                    <dd>{detailHealth ? detailHealth.open_member_inquiries : "…"}</dd>
                  </div>
                  <div>
                    <dt>Open Tickets (Gym / Member)</dt>
                    <dd>
                      {detailHealth
                        ? `${detailHealth.open_gym_support_tickets} / ${detailHealth.open_member_support_tickets}`
                        : "…"}
                    </dd>
                  </div>
                  <div>
                    <dt>Public Rating</dt>
                    <dd>
                      {detailHealth
                        ? detailHealth.average_rating > 0
                          ? `${detailHealth.average_rating.toFixed(1)}★ (${detailHealth.total_reviews})`
                          : "No reviews"
                        : "…"}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}

            {/* 1. Activate / Reactivate Gym */}
            <div className="record-card">
              <div className="panel-head" style={{ marginBottom: 0 }}>
                <div>
                  <h3>
                    <ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Activate / Reactivate Gym Plan
                  </h3>
                  <p className="muted" style={{ fontSize: 12, margin: "2px 0 0" }}>
                    Activates the selected monthly/yearly Platform Plan, clears suspension & payment grace, and sets a
                    new billing period.
                  </p>
                </div>
              </div>
              <div className="form-row-2">
                <label className="field">
                  Platform Plan
                  <select value={activatePlanId} onChange={(e) => setPlanId(e.target.value)}>
                    {activatablePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} ({formatMoney(plan.price_cents, plan.currency)} / {plan.billing_period})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Activation Type
                  <select
                    value={activationType}
                    onChange={(e) => setActivationType(e.target.value as "paid" | "free")}
                  >
                    <option value="paid">Paid (confirmed by Super Admin)</option>
                    <option value="free">Complimentary (free activation)</option>
                  </select>
                </label>
              </div>
              <div className="actions-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !activatePlanId}
                  onClick={() =>
                    void runAction(
                      () =>
                        api.reactivateGym(
                          gym.id,
                          { platform_plan_id: activatePlanId, activation_type: activationType },
                          token,
                        ),
                      `${gym.name} activated (${activationType}).`,
                    )
                  }
                >
                  Activate Gym Access
                </button>
              </div>
            </div>

            {/* 2. Direct Subscription Status Update & Payment Grace */}
            <div className="two-col">
              <div className="record-card">
                <h3>Subscription Override</h3>
                <label className="field">
                  Plan
                  <select value={overridePlanId} onChange={(e) => setPlanId(e.target.value)}>
                    {activePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Subscription Status
                  <select value={subStatus} onChange={(e) => setSubStatus(e.target.value)}>
                    {(["trialing", "active", "past_due", "cancelled", "expired"] as const).map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="actions-row">
                  <button
                    type="button"
                    className="btn"
                    disabled={busy || !overridePlanId}
                    onClick={() =>
                      void runAction(
                        () =>
                          api.setSubscription(
                            gym.id,
                            { platform_plan_id: overridePlanId, status: subStatus },
                            token,
                          ),
                        `Subscription updated to ${subStatus}.`,
                      )
                    }
                  >
                    Save Subscription
                  </button>
                </div>
              </div>

              <div className="record-card">
                <h3>
                  <Clock size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Payment Grace Period
                </h3>
                <p className="muted" style={{ fontSize: 12, margin: 0 }}>
                  Temporarily restore access for 1–30 days while awaiting platform subscription payment.
                </p>
                <label className="field">
                  Grace days (1–30)
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={graceDays}
                    onChange={(e) => setGraceDays(e.target.value)}
                  />
                </label>
                <div className="actions-row">
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                      const days = Number(graceDays);
                      if (!Number.isInteger(days) || days < 1 || days > 30) {
                        setNotice("Error: Enter an integer between 1 and 30 days.");
                        return;
                      }
                      void runAction(
                        () => api.grantPaymentGrace(gym.id, days, token),
                        `Granted ${days}-day payment grace to ${gym.name}.`,
                      );
                    }}
                  >
                    Grant Payment Grace
                  </button>
                </div>
              </div>
            </div>

            {/* 3. Danger Zone: Suspend & Soft Delete */}
            <div className="record-card">
              <h3>
                <ShieldAlert size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                Suspension & Deactivation
              </h3>
              <div className="actions-row">
                <button
                  type="button"
                  className="btn"
                  disabled={busy || gym.status === "suspended"}
                  onClick={() =>
                    void runAction(
                      () => api.suspendGym(gym.id, "manual", token),
                      `${gym.name} suspended (manual).`,
                    )
                  }
                >
                  Suspend (Manual)
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy || gym.status === "suspended"}
                  onClick={() =>
                    void runAction(
                      () => api.suspendGym(gym.id, "platform_unpaid", token),
                      `${gym.name} suspended (unpaid plan).`,
                    )
                  }
                >
                  Suspend (Unpaid Plan)
                </button>
                {confirmDelete ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          () => api.deleteGym(gym.id, token),
                          `${gym.name} deleted.`,
                          true,
                        )
                      }
                    >
                      <Trash2 size={14} /> Confirm Permanent Soft Delete
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy || !gym.is_active}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={14} /> Delete Gym
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {activeTab === "profile" ? (
          <form className="form-grid" onSubmit={handleUpdateGymProfile} key={`edit-${gym.id}`}>
            <div className="form-row-2">
              <label className="field">
                Gym Name
                <input name="name" defaultValue={gym.name} minLength={2} required />
              </label>
              <label className="field">
                Timezone
                <input name="timezone" defaultValue={gym.timezone || "Asia/Kolkata"} required />
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                Business Email
                <input name="email" type="email" defaultValue={gym.email || ""} />
              </label>
              <label className="field">
                Phone
                <input name="phone" defaultValue={gym.phone || ""} />
              </label>
            </div>
            <label className="field">
              Address
              <input name="address" defaultValue={gym.address || ""} />
            </label>
            <div className="actions-row" style={{ gap: 20 }}>
              <label className="check-row">
                <input
                  type="checkbox"
                  name="verified"
                  defaultChecked={Boolean(gym.settings?.verified)}
                />
                PulseFit Verified Badge (Public Directory)
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  name="trial_available"
                  defaultChecked={Boolean(gym.settings?.trial_available)}
                />
                Free Trial Available on Public Listing
              </label>
            </div>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save Gym Profile & Verification"}
              </button>
            </div>
          </form>
        ) : null}

        {activeTab === "inspector" ? (
          <div className="form-grid">
            <div className="filter-pills">
              <button
                type="button"
                className={`pill ${inspectorTab === "members" ? "active" : ""}`}
                onClick={() => setInspectorTab("members")}
              >
                Members ({detailMembers.length})
              </button>
              <button
                type="button"
                className={`pill ${inspectorTab === "trainers" ? "active" : ""}`}
                onClick={() => setInspectorTab("trainers")}
              >
                Trainers ({detailTrainers.length})
              </button>
              <button
                type="button"
                className={`pill ${inspectorTab === "plans" ? "active" : ""}`}
                onClick={() => setInspectorTab("plans")}
              >
                Membership Plans ({detailPlans.length})
              </button>
              <button
                type="button"
                className={`pill ${inspectorTab === "payments" ? "active" : ""}`}
                onClick={() => setInspectorTab("payments")}
              >
                Payments ({detailPayments.length})
              </button>
            </div>

            {detailLoading ? (
              <p className="muted">Loading tenant records…</p>
            ) : inspectorTab === "members" ? (
              detailMembers.length === 0 ? (
                <EmptyState title="No members yet" description="This gym has no active members." />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th>Contact</th>
                        <th>Status</th>
                        <th>Membership Ends</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailMembers.slice(0, 50).map((m) => (
                        <tr key={m.id}>
                          <td>
                            <strong>
                              {m.first_name} {m.last_name}
                            </strong>
                          </td>
                          <td>
                            <small>{m.email || m.phone || "—"}</small>
                          </td>
                          <td>
                            <Badge value={m.status} />
                          </td>
                          <td>{formatDate(m.membership_ends_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : inspectorTab === "trainers" ? (
              detailTrainers.length === 0 ? (
                <EmptyState title="No trainers yet" description="This gym has no trainers registered." />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Trainer</th>
                        <th>Specialties</th>
                        <th>Rating</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailTrainers.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <div className="cell-stack">
                              <strong>{t.full_name}</strong>
                              <small>{t.email || t.phone || "—"}</small>
                            </div>
                          </td>
                          <td>{(t.specialties || []).join(", ") || "—"}</td>
                          <td>
                            {t.average_rating ? `${t.average_rating.toFixed(1)}★ (${t.total_reviews || 0})` : "—"}
                          </td>
                          <td>
                            <Badge value={t.is_active ? "active" : "inactive"} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : inspectorTab === "plans" ? (
              detailPlans.length === 0 ? (
                <EmptyState title="No membership plans" description="This gym has not configured member plans yet." />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Plan Name</th>
                        <th>Price</th>
                        <th>Duration</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailPlans.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <strong>{p.name}</strong>
                          </td>
                          <td>{formatMoney(p.price_cents, p.currency)}</td>
                          <td>{p.duration_days} days</td>
                          <td>
                            <Badge value={p.is_active ? "active" : "inactive"} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : detailPayments.length === 0 ? (
              <EmptyState title="No payments recorded" description="This gym has no member payment records yet." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Status</th>
                      <th>Paid At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailPayments.slice(0, 50).map((pay) => (
                      <tr key={pay.id}>
                        <td>{pay.member_name || "Member"}</td>
                        <td>
                          <strong>{formatMoney(pay.amount_cents, pay.currency)}</strong>
                        </td>
                        <td>{pay.method}</td>
                        <td>
                          <Badge value={pay.status} />
                        </td>
                        <td>{formatDate(pay.paid_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </section>
    </>
  );
}
