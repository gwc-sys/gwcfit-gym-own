import { useEffect, useMemo, useState, type FormEvent } from "react";
import { KeyRound, Moon, Save, Search, Settings, Shield, Sun } from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, Notice } from "../components/ui";
import type { AuditLogEntry, LoginEvent, PlatformSettings } from "../types";
import { errorMessage, formatDateTime, roleLabel } from "../utils/format";

const DEFAULT_SETTINGS: PlatformSettings = {
  default_trial_days: 30,
  default_payment_grace_days: 7,
  maintenance_mode: false,
  maintenance_message: "",
  support_email: null,
  support_phone: null,
  enable_public_directory: true,
  enable_upi_checkout: true,
  enable_ai_workout: true,
};

export function SettingsPage({
  dark,
  onToggleTheme,
  platformSettings,
  loginEvents,
  auditLogs,
  token,
  reload,
}: {
  dark: boolean;
  onToggleTheme: () => void;
  platformSettings: PlatformSettings | null;
  loginEvents: LoginEvent[];
  auditLogs: AuditLogEntry[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [logTab, setLogTab] = useState<"audit" | "logins">("audit");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [draft, setDraft] = useState<PlatformSettings>(platformSettings ?? DEFAULT_SETTINGS);

  useEffect(() => {
    if (platformSettings) setDraft(platformSettings);
  }, [platformSettings]);

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((entry) =>
      `${entry.action} ${entry.resource_type} ${entry.actor_email || ""} ${entry.gym_name || ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [auditLogs, search]);

  const filteredLogins = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return loginEvents;
    return loginEvents.filter((event) =>
      `${event.email} ${event.role || ""} ${event.failure_reason || ""} ${event.ip_address || ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [loginEvents, search]);

  const handleRevokeSessions = async () => {
    setBusy(true);
    setNotice("");
    try {
      const res = await api.revokeOtherSessions(token);
      setNotice(res.message || "Other active sessions signed out.");
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlatformSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      await api.updatePlatformSettings(
        {
          default_trial_days: Math.max(0, Math.min(365, Math.round(Number(draft.default_trial_days || 0)))),
          default_payment_grace_days: Math.max(
            1,
            Math.min(30, Math.round(Number(draft.default_payment_grace_days || 7))),
          ),
          maintenance_mode: Boolean(draft.maintenance_mode),
          maintenance_message: (draft.maintenance_message || "").trim(),
          support_email: (draft.support_email || "").trim() || null,
          support_phone: (draft.support_phone || "").trim() || null,
          enable_public_directory: Boolean(draft.enable_public_directory),
          enable_upi_checkout: Boolean(draft.enable_upi_checkout),
          enable_ai_workout: Boolean(draft.enable_ai_workout),
        },
        token,
      );
      setNotice("Global platform settings saved and audited.");
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Notice message={notice} onDismiss={() => setNotice("")} />

      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Appearance</h2>
              <p>Switch between Apple Liquid Glass Light and Dark themes</p>
            </div>
          </div>
          <div className="health-row" style={{ borderTop: 0, paddingTop: 0 }}>
            <div>
              <strong>Interface Theme</strong>
              <p className="muted" style={{ margin: "2px 0 0", fontSize: 12 }}>
                Currently using {dark ? "Dark" : "Light"} mode
              </p>
            </div>
            <button type="button" className="btn" onClick={onToggleTheme}>
              {dark ? <Sun size={15} /> : <Moon size={15} />}
              Switch to {dark ? "Light" : "Dark"}
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Session Security</h2>
              <p>Super Admin credentials are codebase-protected and cannot be mutated via UI</p>
            </div>
          </div>
          <div className="health-row" style={{ borderTop: 0, paddingTop: 0 }}>
            <div>
              <strong>Revoke Refresh Tokens</strong>
              <p className="muted" style={{ margin: "2px 0 0", fontSize: 12 }}>
                Invalidate all refresh tokens for this Super Admin account across devices
              </p>
            </div>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void handleRevokeSessions()}>
              <KeyRound size={14} /> Revoke Sessions
            </button>
          </div>
        </section>
      </div>

      {/* Global Platform Settings (MANAGE_PLATFORM_SETTINGS) */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>
              <Settings size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
              Global Platform Settings & Feature Flags
            </h2>
            <p>Configure SaaS defaults, platform support contact details, maintenance notice, and global modules</p>
          </div>
          {platformSettings?.updated_at ? (
            <small className="muted">Last updated {formatDateTime(platformSettings.updated_at)}</small>
          ) : null}
        </div>

        <form className="form-grid" onSubmit={handleSavePlatformSettings}>
          <div className="form-row-2">
            <label className="field">
              Default Free Trial Days (0–365)
              <input
                type="number"
                min={0}
                max={365}
                value={draft.default_trial_days}
                onChange={(e) => setDraft((cur) => ({ ...cur, default_trial_days: Number(e.target.value) }))}
              />
            </label>
            <label className="field">
              Default Payment Grace Days (1–30)
              <input
                type="number"
                min={1}
                max={30}
                value={draft.default_payment_grace_days}
                onChange={(e) => setDraft((cur) => ({ ...cur, default_payment_grace_days: Number(e.target.value) }))}
              />
            </label>
          </div>

          <div className="form-row-2">
            <label className="field">
              Platform Support Email
              <input
                type="email"
                value={draft.support_email || ""}
                onChange={(e) => setDraft((cur) => ({ ...cur, support_email: e.target.value }))}
                placeholder="support@pulsefit.app"
              />
            </label>
            <label className="field">
              Platform Support Phone
              <input
                value={draft.support_phone || ""}
                onChange={(e) => setDraft((cur) => ({ ...cur, support_phone: e.target.value }))}
                placeholder="+91 9876543210"
              />
            </label>
          </div>

          <div className="actions-row" style={{ gap: 22 }}>
            <label className="check-row">
              <input
                type="checkbox"
                checked={draft.enable_public_directory}
                onChange={(e) => setDraft((cur) => ({ ...cur, enable_public_directory: e.target.checked }))}
              />
              Enable Public Gym Directory
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={draft.enable_upi_checkout}
                onChange={(e) => setDraft((cur) => ({ ...cur, enable_upi_checkout: e.target.checked }))}
              />
              Enable Member UPI QR Checkout
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={draft.enable_ai_workout}
                onChange={(e) => setDraft((cur) => ({ ...cur, enable_ai_workout: e.target.checked }))}
              />
              Enable AI Workout Coach
            </label>
            <label className="check-row" style={{ color: draft.maintenance_mode ? "var(--danger)" : undefined }}>
              <input
                type="checkbox"
                checked={draft.maintenance_mode}
                onChange={(e) => setDraft((cur) => ({ ...cur, maintenance_mode: e.target.checked }))}
              />
              Maintenance Mode Banner
            </label>
          </div>

          {draft.maintenance_mode ? (
            <label className="field">
              Maintenance Banner Message
              <input
                maxLength={500}
                value={draft.maintenance_message}
                onChange={(e) => setDraft((cur) => ({ ...cur, maintenance_message: e.target.value }))}
                placeholder="PulseFit is undergoing brief scheduled maintenance…"
              />
            </label>
          ) : null}

          <div className="actions-row" style={{ justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Save size={14} /> {busy ? "Saving…" : "Save Platform Settings"}
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>
              <Shield size={16} style={{ verticalAlign: "middle", marginRight: 6 }} />
              Security & Audit Trail
            </h2>
            <p>Immutable platform mutation audit logs and cross-application authentication events</p>
          </div>
          <div className="actions-row">
            <div className="filter-pills">
              <button
                type="button"
                className={`pill ${logTab === "audit" ? "active" : ""}`}
                onClick={() => setLogTab("audit")}
              >
                Audit Logs ({auditLogs.length})
              </button>
              <button
                type="button"
                className={`pill ${logTab === "logins" ? "active" : ""}`}
                onClick={() => setLogTab("logins")}
              >
                Login Events ({loginEvents.length})
              </button>
            </div>
            <div className="search-box">
              <Search size={15} />
              <input
                placeholder="Filter logs…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
        </div>

        {logTab === "audit" ? (
          filteredAudit.length === 0 ? (
            <EmptyState title="No audit logs found" description="Administrative actions are recorded automatically." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Scope / Gym</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudit.map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDateTime(entry.created_at)}</td>
                      <td>
                        <Badge value="info" />{" "}
                        <strong style={{ marginLeft: 4 }}>{entry.action}</strong>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>{entry.actor_name || "System"}</span>
                          <small>{entry.actor_email || "—"}</small>
                        </div>
                      </td>
                      <td>{entry.gym_name || "Platform"}</td>
                      <td style={{ fontSize: 12, color: "var(--muted)", maxWidth: 280 }}>
                        {Object.keys(entry.extra_data || {}).length
                          ? JSON.stringify(entry.extra_data)
                          : entry.resource_type}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredLogins.length === 0 ? (
          <EmptyState title="No login events recorded" description="Sign-in attempts across PulseFit apps appear here." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Account</th>
                  <th>Role</th>
                  <th>Outcome</th>
                  <th>Reason</th>
                  <th>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogins.map((ev) => (
                  <tr key={ev.id}>
                    <td>{formatDateTime(ev.created_at)}</td>
                    <td>
                      <strong>{ev.email}</strong>
                    </td>
                    <td>{roleLabel(ev.role)}</td>
                    <td>
                      <Badge value={ev.success ? "success" : "failed"} />
                    </td>
                    <td>{ev.failure_reason ? ev.failure_reason.replaceAll("_", " ") : "—"}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{ev.ip_address || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
