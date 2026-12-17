import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ExternalLink,
  Megaphone,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, Modal, Notice } from "../components/ui";
import type {
  AppNotification,
  DeliveryReviewItem,
  DeveloperGym,
  NotificationPreference,
  SectionRoute,
} from "../types";
import { errorMessage, formatDateTime } from "../utils/format";

const PREF_CATEGORIES = [
  { key: "enquiry", label: "New Gym Inquiries" },
  { key: "support", label: "Gym Support Tickets" },
  { key: "deletion", label: "Deletion Requests" },
  { key: "subscription", label: "Subscription & Expiry Alerts" },
  { key: "security", label: "Security & Failed Logins" },
] as const;

export function NotificationsPage({
  notifications,
  deliveries,
  preferences,
  gyms,
  token,
  reload,
  onNavigate,
}: {
  notifications: AppNotification[];
  deliveries: DeliveryReviewItem[];
  preferences: NotificationPreference[];
  gyms: DeveloperGym[];
  token: string;
  reload: () => Promise<void>;
  onNavigate: (section: SectionRoute) => void;
}) {
  const [filter, setFilter] = useState<"all" | "unread" | "important">("all");
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [audience, setAudience] = useState<"all_owners" | "active_owners" | "trial_owners" | "gym">("all_owners");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const unreadCount = useMemo(() => notifications.filter((n) => n.status === "unread").length, [notifications]);
  const importantCount = useMemo(() => notifications.filter((n) => n.important).length, [notifications]);

  const visible = useMemo(() => {
    if (filter === "unread") return notifications.filter((n) => n.status === "unread");
    if (filter === "important") return notifications.filter((n) => n.important);
    return notifications;
  }, [notifications, filter]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setNotice("");
    try {
      await fn();
      setNotice(ok);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const openRelated = (item: AppNotification) => {
    if (item.category === "support" || item.category === "deletion" || item.route === "Support") {
      onNavigate("support");
    } else if (item.category === "reviews" || item.route === "Reviews") {
      onNavigate("reviews");
    } else if (item.category === "enquiry" || item.route === "Invitations") {
      onNavigate("inquiries");
    } else if (item.route === "ManageGyms" || item.category === "gym") {
      onNavigate("gyms");
    } else if (item.route === "Payments" || item.category === "subscription") {
      onNavigate("subscriptions");
    }
  };

  const isPrefEnabled = (category: string, channel: "in_app" | "email"): boolean => {
    const match = preferences.find((p) => p.category === category && p.channel === channel);
    if (match) return match.enabled;
    return channel === "in_app";
  };

  const handleTogglePref = async (category: string, channel: "in_app" | "email") => {
    const nextEnabled = !isPrefEnabled(category, channel);
    await run(
      () =>
        api.updateNotificationPreference(
          {
            category,
            channel,
            enabled: nextEnabled,
            ...(nextEnabled && channel === "email" ? { consent_version: "v1" } : {}),
          },
          token,
        ),
      `Preference updated for ${category} (${channel}).`,
    );
  };

  const handleSendBroadcast = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();
    const body = String(form.get("body") || "").trim();
    const gymId = String(form.get("gym_id") || "").trim();
    const includeStaff = form.get("include_staff") === "on";
    const important = form.get("important") === "on";

    setBusy(true);
    setNotice("");
    try {
      const res = await api.broadcastNotification(
        {
          title,
          body,
          audience,
          ...(audience === "gym" ? { gym_id: gymId } : {}),
          include_staff: includeStaff,
          important,
        },
        token,
      );
      setBroadcastOpen(false);
      setNotice(res.message);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Platform Notifications & Announcements</h2>
            <p>Live WebSocket alerts for inquiries, support tickets, deletions, subscriptions, and owner broadcasts</p>
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={() => setBroadcastOpen(true)}>
              <Megaphone size={14} /> Send Announcement
            </button>
            <button type="button" className="btn" onClick={() => setPrefsOpen((v) => !v)}>
              <SlidersHorizontal size={14} /> Preferences
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || notifications.every((n) => n.status === "read")}
              onClick={() => void run(() => api.markAllNotificationsRead(token), "All notifications marked read.")}
            >
              <CheckCheck size={14} /> Mark All Read
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy || notifications.length === 0}
              onClick={() => void run(() => api.clearAllNotifications(token), "Notifications cleared.")}
            >
              <Trash2 size={14} /> Clear All
            </button>
          </div>
        </div>

        <Notice message={notice} onDismiss={() => setNotice("")} />

        {prefsOpen ? (
          <div className="record-card" style={{ marginTop: 14, marginBottom: 14 }}>
            <div className="panel-head" style={{ marginBottom: 0 }}>
              <div>
                <h3>Super Admin Notification Preferences</h3>
                <p className="muted" style={{ fontSize: 12, margin: "2px 0 0" }}>
                  Configure which alert channels are active (in-app security alerts stay enabled by policy)
                </p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>In-App Alert</th>
                    <th>Email Digest</th>
                  </tr>
                </thead>
                <tbody>
                  {PREF_CATEGORIES.map((cat) => {
                    const inApp = isPrefEnabled(cat.key, "in_app");
                    const email = isPrefEnabled(cat.key, "email");
                    const lockedInApp = cat.key === "security";
                    return (
                      <tr key={cat.key}>
                        <td>
                          <strong>{cat.label}</strong>
                        </td>
                        <td>
                          <label className="check-row">
                            <input
                              type="checkbox"
                              checked={inApp}
                              disabled={busy || lockedInApp}
                              onChange={() => void handleTogglePref(cat.key, "in_app")}
                            />
                            {lockedInApp ? "Required" : inApp ? "Enabled" : "Off"}
                          </label>
                        </td>
                        <td>
                          <label className="check-row">
                            <input
                              type="checkbox"
                              checked={email}
                              disabled={busy}
                              onChange={() => void handleTogglePref(cat.key, "email")}
                            />
                            {email ? "Enabled" : "Off"}
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
          <div className="filter-pills">
            <button
              type="button"
              className={`pill ${filter === "all" ? "active" : ""}`}
              onClick={() => setFilter("all")}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={`pill ${filter === "unread" ? "active" : ""}`}
              onClick={() => setFilter("unread")}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              className={`pill ${filter === "important" ? "active" : ""}`}
              onClick={() => setFilter("important")}
            >
              Important ({importantCount})
            </button>
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Bell size={28} />}
            title="All caught up"
            description="No platform notifications match this filter."
          />
        ) : (
          <div className="form-grid">
            {visible.map((item) => (
              <article className={`notif-item ${item.status === "unread" ? "unread" : ""}`} key={item.id}>
                <div style={{ display: "grid", gap: 4 }}>
                  <div className="actions-row">
                    <strong>{item.title}</strong>
                    <Badge value={item.category || "info"} />
                    {item.important ? <Badge value="pending" /> : null}
                  </div>
                  <p style={{ margin: 0, color: "var(--ink-secondary)" }}>{item.body}</p>
                  <small className="muted">
                    {formatDateTime(item.created_at)}
                    {item.gym_name ? ` · ${item.gym_name}` : ""}
                  </small>
                </div>
                <div className="actions-row" style={{ flexShrink: 0 }}>
                  {item.route ? (
                    <button type="button" className="btn" onClick={() => openRelated(item)}>
                      <ExternalLink size={13} /> Open
                    </button>
                  ) : null}
                  {item.status === "unread" ? (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => void run(() => api.markNotificationRead(item.id, token), "Marked as read.")}
                    >
                      <Check size={13} /> Read
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label="Dismiss notification"
                    disabled={busy}
                    onClick={() => void run(() => api.dismissNotification(item.id, token), "Notification dismissed.")}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {deliveries.length > 0 ? (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>
                <AlertTriangle size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
                Uncertain Push Delivery Queue
              </h2>
              <p>Terminal push delivery errors awaiting Super Admin review</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Delivery ID</th>
                  <th>Reason</th>
                  <th>Timestamp</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{item.id.slice(0, 12)}…</td>
                    <td>{item.reason}</td>
                    <td>{formatDateTime(item.created_at)}</td>
                    <td>
                      <Badge value={item.reviewed ? "verified" : "pending"} />
                    </td>
                    <td>
                      {item.reviewed ? (
                        <span className="muted">Reviewed</span>
                      ) : (
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => api.reviewDelivery(item.id, "Reviewed in Super Admin console", token),
                              "Delivery marked as reviewed.",
                            )
                          }
                        >
                          Mark Reviewed
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {broadcastOpen ? (
        <Modal
          title="Send Platform Announcement"
          subtitle="Deliver an in-app notification directly to Gym Owners (and optionally gym staff)."
          onClose={() => setBroadcastOpen(false)}
        >
          <form className="form-grid" onSubmit={handleSendBroadcast}>
            <label className="field">
              Target Audience
              <select
                value={audience}
                onChange={(e) =>
                  setAudience(e.target.value as "all_owners" | "active_owners" | "trial_owners" | "gym")
                }
              >
                <option value="all_owners">All Gym Owners</option>
                <option value="active_owners">Active Gym Owners Only</option>
                <option value="trial_owners">Free Trial Gym Owners</option>
                <option value="gym">Single Specific Gym</option>
              </select>
            </label>
            {audience === "gym" ? (
              <label className="field">
                Target Gym
                <select name="gym_id" required>
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.code})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="field">
              Announcement Title
              <input name="title" minLength={2} maxLength={180} required placeholder="Scheduled Maintenance Window" />
            </label>
            <label className="field">
              Message Body
              <textarea
                name="body"
                minLength={4}
                maxLength={1200}
                required
                placeholder="Share release updates, billing reminders, or maintenance notices…"
              />
            </label>
            <div className="actions-row" style={{ gap: 20 }}>
              <label className="check-row">
                <input type="checkbox" name="include_staff" />
                Also include Receptionists & Trainers
              </label>
              <label className="check-row">
                <input type="checkbox" name="important" />
                Mark as Important
              </label>
            </div>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setBroadcastOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Megaphone size={14} /> {busy ? "Sending…" : "Send Broadcast"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
