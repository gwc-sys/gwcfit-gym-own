import { useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Building2,
  Edit3,
  Eye,
  Globe,
  Plus,
  Search,
  UserPlus,
} from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, Modal, Notice } from "../components/ui";
import type { DeveloperGym } from "../types";
import { daysUntil, errorMessage, formatDate } from "../utils/format";

type StatusFilter = "all" | "active" | "suspended" | "trialing" | "verified";

export function GymsPage({
  gyms,
  token,
  reload,
  onSelectGym,
  onOpenGymSite,
}: {
  gyms: DeveloperGym[];
  token: string;
  reload: () => Promise<void>;
  onSelectGym: (gymId: string) => void;
  onOpenGymSite: (gymId: string, edit?: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortDir, setSortDir] = useState<"newest" | "az" | "za">("newest");
  const [createMode, setCreateMode] = useState<null | "gym-admin" | "gym">(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = gyms.filter((gym) => {
      if (statusFilter === "active" && gym.status !== "active") return false;
      if (statusFilter === "suspended" && gym.status !== "suspended") return false;
      if (statusFilter === "trialing" && gym.subscription?.status !== "trialing") return false;
      if (statusFilter === "verified" && !gym.settings?.verified) return false;
      if (!q) return true;
      return `${gym.name} ${gym.code} ${gym.owner_name || ""} ${gym.owner_email || ""} ${gym.email || ""}`
        .toLowerCase()
        .includes(q);
    });
    if (sortDir === "az") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sortDir === "za") return [...list].sort((a, b) => b.name.localeCompare(a.name));
    return list;
  }, [gyms, search, statusFilter, sortDir]);

  const runAction = async (fn: () => Promise<unknown>, successMessage: string, closeCreateModal = false) => {
    setBusy(true);
    setNotice("");
    try {
      await fn();
      setNotice(successMessage);
      if (closeCreateModal) {
        setCreateMode(null);
      }
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGymAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      gym_name: String(form.get("gym_name") || "").trim(),
      gym_email: String(form.get("gym_email") || "").trim() || null,
      gym_phone: String(form.get("gym_phone") || "").trim() || null,
      gym_address: String(form.get("gym_address") || "").trim() || null,
      gym_timezone: String(form.get("gym_timezone") || "Asia/Kolkata").trim(),
      admin_full_name: String(form.get("admin_full_name") || "").trim(),
      admin_email: String(form.get("admin_email") || "").trim().toLowerCase(),
      admin_phone: String(form.get("admin_phone") || "").trim() || null,
      admin_password: String(form.get("admin_password") || ""),
    };
    await runAction(
      () => api.createGymAdmin(payload, token),
      `Gym "${payload.gym_name}" and owner account created.`,
      true,
    );
  };

  const handleCreateGym = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") || "").trim(),
      email: String(form.get("email") || "").trim() || null,
      phone: String(form.get("phone") || "").trim() || null,
      address: String(form.get("address") || "").trim() || null,
      timezone: String(form.get("timezone") || "Asia/Kolkata").trim(),
    };
    await runAction(() => api.createGym(payload, token), `Gym "${payload.name}" created.`, true);
  };

  const counts = useMemo(
    () => ({
      all: gyms.length,
      active: gyms.filter((g) => g.status === "active").length,
      suspended: gyms.filter((g) => g.status === "suspended").length,
      trialing: gyms.filter((g) => g.subscription?.status === "trialing").length,
      verified: gyms.filter((g) => Boolean(g.settings?.verified)).length,
    }),
    [gyms],
  );

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Gym Tenants & Activation</h2>
          <p>Provision gyms, verify public listings, inspect tenant health, activate plans, or suspend access</p>
        </div>
        <div className="actions-row">
          <button type="button" className="btn" onClick={() => setCreateMode("gym")}>
            <Plus size={15} /> Create Gym
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setCreateMode("gym-admin")}>
            <UserPlus size={15} /> Create Gym + Owner
          </button>
        </div>
      </div>

      <Notice message={notice} onDismiss={() => setNotice("")} />

      <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
        <div className="filter-pills">
          {(
            [
              ["all", `All (${counts.all})`],
              ["active", `Active (${counts.active})`],
              ["trialing", `Free Trial (${counts.trialing})`],
              ["verified", `Verified (${counts.verified})`],
              ["suspended", `Suspended (${counts.suspended})`],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`pill ${statusFilter === key ? "active" : ""}`}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="actions-row">
          <div className="search-box">
            <Search size={15} />
            <input
              placeholder="Search gym name, code, owner…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            aria-label="Sort gyms"
            className="sa-select"
            value={sortDir}
            onChange={(event) => setSortDir(event.target.value as "newest" | "az" | "za")}
          >
            <option value="newest">Newest first</option>
            <option value="az">Name A–Z</option>
            <option value="za">Name Z–A</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 size={28} />}
          title="No matching gyms"
          description="Try clearing your search or status filter, or provision a new gym tenant."
        />
      ) : (
        <div className="cards-grid">
          {filtered.map((gym) => {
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

            return (
              <article className="record-card" key={gym.id}>
                <div className="panel-head" style={{ marginBottom: 0 }}>
                  <div>
                    <small className="muted">{gym.code}</small>
                    <h3 style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {gym.name}
                      {isVerified ? (
                        <BadgeCheck size={15} style={{ color: "var(--info)" }} aria-label="Verified gym" />
                      ) : null}
                    </h3>
                  </div>
                  <div className="actions-row">
                    {isVerified ? <Badge value="verified" /> : null}
                    {gym.subscription ? <Badge value={gym.subscription.status} /> : null}
                    <Badge value={gym.status} />
                  </div>
                </div>

                <div className="record-meta">
                  <span>{gym.owner_name || "No owner assigned"}</span>
                  <small>{gym.owner_email || gym.email || "No email on file"}</small>
                </div>

                <dl className="stats-mini">
                  <div>
                    <dt>Members</dt>
                    <dd>{gym.member_count}</dd>
                  </div>
                  <div>
                    <dt>Trainers / Users</dt>
                    <dd>
                      {gym.trainer_count} / {gym.user_count}
                    </dd>
                  </div>
                  <div>
                    <dt>Platform Plan</dt>
                    <dd>{gym.subscription?.plan_name || "Unassigned"}</dd>
                  </div>
                </dl>

                {gym.subscription?.current_period_ends_at ? (
                  <small className="muted">
                    Period ends {formatDate(gym.subscription.current_period_ends_at)}
                    {endsIn != null ? ` (${endsIn <= 0 ? "expired" : `${endsIn}d left`})` : ""}
                  </small>
                ) : null}
                {graceEnd ? (
                  <small style={{ color: "var(--warning)" }}>
                    Payment grace active until {formatDate(graceEnd)}
                  </small>
                ) : null}
                {hasPendingDeletion ? (
                  <small style={{ color: "var(--danger)", fontWeight: 600 }}>
                    Deletion request pending compliance review
                  </small>
                ) : null}
                {isLiveSiteOffline ? (
                  <small style={{ color: "var(--danger)", fontWeight: 600 }}>
                    Live site offline — visitors automatically see suspended/expired error notice
                  </small>
                ) : null}

                <div className="actions-row">
                  <button type="button" className="btn btn-primary" onClick={() => onSelectGym(gym.id)}>
                    <Eye size={14} /> Manage & Inspect
                  </button>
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
                    <Globe size={14} /> {isLiveSiteOffline ? "Live Site (Offline)" : "Live Site"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    title="Edit public gym website"
                    onClick={() => onOpenGymSite(gym.id, true)}
                  >
                    <Edit3 size={14} /> Edit Site
                  </button>
                  {gym.status === "active" ? (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        void runAction(() => api.suspendGym(gym.id, "manual", token), `${gym.name} suspended.`)
                      }
                    >
                      Suspend
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Gym + Owner Modal */}
      {createMode === "gym-admin" ? (
        <Modal
          title="Create Gym & Owner Account"
          subtitle="Provisions a new tenant workspace and its primary Gym Owner simultaneously."
          onClose={() => setCreateMode(null)}
        >
          <form className="form-grid" onSubmit={handleCreateGymAdmin}>
            <div className="form-row-2">
              <label className="field">
                Gym name
                <input name="gym_name" minLength={2} required placeholder="PulseFit Downtown" />
              </label>
              <label className="field">
                Timezone
                <input name="gym_timezone" defaultValue="Asia/Kolkata" required />
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                Gym email
                <input name="gym_email" type="email" placeholder="frontdesk@gym.com" />
              </label>
              <label className="field">
                Gym phone
                <input name="gym_phone" placeholder="+91 9876543210" />
              </label>
            </div>
            <label className="field">
              Address
              <input name="gym_address" placeholder="Street, city, state" />
            </label>
            <div className="divider" />
            <div className="form-row-2">
              <label className="field">
                Owner full name
                <input name="admin_full_name" minLength={2} required placeholder="Aarav Sharma" />
              </label>
              <label className="field">
                Owner phone
                <input name="admin_phone" placeholder="+91 9876543210" />
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                Owner email
                <input name="admin_email" type="email" required placeholder="owner@gym.com" />
              </label>
              <label className="field">
                Initial password
                <input name="admin_password" type="password" minLength={8} required placeholder="Min 8 characters" />
              </label>
            </div>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setCreateMode(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Creating…" : "Create Gym & Owner"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* Create Standalone Gym Modal */}
      {createMode === "gym" ? (
        <Modal
          title="Create Standalone Gym"
          subtitle="Create a gym tenant first and assign staff or owners afterwards."
          onClose={() => setCreateMode(null)}
        >
          <form className="form-grid" onSubmit={handleCreateGym}>
            <label className="field">
              Gym name
              <input name="name" minLength={2} required placeholder="Iron Works Fitness" />
            </label>
            <div className="form-row-2">
              <label className="field">
                Business email
                <input name="email" type="email" placeholder="hello@gym.com" />
              </label>
              <label className="field">
                Phone
                <input name="phone" placeholder="+91 9876543210" />
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                Address
                <input name="address" placeholder="Address" />
              </label>
              <label className="field">
                Timezone
                <input name="timezone" defaultValue="Asia/Kolkata" required />
              </label>
            </div>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setCreateMode(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Creating…" : "Create Gym"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
