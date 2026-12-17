import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  LogOut,
  Plus,
  Search,
  Shield,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, MetricCard, Modal, Notice } from "../components/ui";
import type {
  DeveloperGym,
  ManagedUser,
  PermissionOverrideItem,
  UserPermissionsResponse,
  UserRole,
  UserRoleCounts,
} from "../types";
import { errorMessage, roleLabel } from "../utils/format";

const MANAGED_ROLES: Exclude<UserRole, "super_admin">[] = [
  "gym_owner",
  "receptionist",
  "trainer",
  "member",
];

export function StaffPage({
  users,
  userCounts,
  gyms,
  token,
  reload,
}: {
  users: ManagedUser[];
  userCounts: UserRoleCounts | null;
  gyms: DeveloperGym[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [gymFilter, setGymFilter] = useState<string>("all");
  const [editing, setEditing] = useState<ManagedUser | "new" | null>(null);
  const [permUser, setPermUser] = useState<ManagedUser | null>(null);
  const [permData, setPermData] = useState<UserPermissionsResponse | null>(null);
  const [permDraft, setPermDraft] = useState<Record<string, boolean>>({});
  const [permLoading, setPermLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const activeGyms = useMemo(() => gyms.filter((g) => g.status === "active" && g.is_active), [gyms]);

  useEffect(() => {
    if (!permUser) {
      setPermData(null);
      setPermDraft({});
      return;
    }
    let mounted = true;
    setPermLoading(true);
    api
      .userPermissions(permUser.id, token)
      .then((res) => {
        if (!mounted) return;
        setPermData(res);
        const effectiveSet = new Set(res.effective_permissions);
        const nextDraft: Record<string, boolean> = {};
        for (const code of res.assignable_permissions) {
          nextDraft[code] = effectiveSet.has(code);
        }
        setPermDraft(nextDraft);
      })
      .catch((error) => {
        if (mounted) setNotice(`Error: ${errorMessage(error, "Unable to load permissions.")}`);
      })
      .finally(() => {
        if (mounted) setPermLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [permUser?.id, token]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (gymFilter !== "all" && u.gym_id !== gymFilter) return false;
      if (!q) return true;
      return `${u.full_name} ${u.email} ${u.phone || ""} ${u.gym_name || ""}`.toLowerCase().includes(q);
    });
  }, [users, roleFilter, gymFilter, search]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {
      full_name: String(form.get("full_name") || "").trim(),
      email: String(form.get("email") || "").trim().toLowerCase(),
      phone: String(form.get("phone") || "").trim() || null,
      role: String(form.get("role")),
      gym_id: String(form.get("gym_id")),
      status: String(form.get("status")),
    };
    const password = String(form.get("password") || "");
    if (password) payload.password = password;

    setBusy(true);
    setNotice("");
    try {
      if (editing === "new") {
        await api.createUser(payload, token);
        setNotice(`Account created for ${payload.full_name}.`);
      } else {
        await api.updateUser(editing.id, payload, token);
        setNotice(`Account updated for ${payload.full_name}.`);
      }
      setEditing(null);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePermissions = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!permUser || !permData) return;
    const defaultSet = new Set(permData.default_permissions);
    const overrides: PermissionOverrideItem[] = [];
    for (const code of permData.assignable_permissions) {
      const wanted = Boolean(permDraft[code]);
      const isDefault = defaultSet.has(code);
      if (wanted !== isDefault) {
        overrides.push({ permission: code, allowed: wanted });
      }
    }

    setBusy(true);
    setNotice("");
    try {
      await api.updateUserPermissions(permUser.id, overrides, token);
      setNotice(`RBAC permission overrides saved for ${permUser.full_name}.`);
      setPermUser(null);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (target: ManagedUser) => {
    setBusy(true);
    setNotice("");
    try {
      if (target.status === "active") {
        await api.deactivateUser(target.id, token);
        setNotice(`${target.full_name} deactivated.`);
      } else {
        await api.updateUser(target.id, { status: "active" }, token);
        setNotice(`${target.full_name} reactivated.`);
      }
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSessions = async (target: ManagedUser) => {
    setBusy(true);
    setNotice("");
    try {
      const res = await api.revokeUserSessions(target.id, token);
      setNotice(res.message || `Sessions revoked for ${target.email}.`);
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async (target: ManagedUser) => {
    setBusy(true);
    setNotice("");
    try {
      await api.verifyUserEmail(target.id, token);
      setNotice(`Email verified for ${target.email}.`);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="metrics-grid">
        <MetricCard
          label="Total Platform Accounts"
          value={userCounts?.total ?? users.length}
          sub="Managed non-Super-Admin users"
          icon={<Users size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Gym Owners"
          value={userCounts?.gym_owner ?? users.filter((u) => u.role === "gym_owner").length}
          icon={<Shield size={20} />}
          tone="blue"
        />
        <MetricCard
          label="Trainers & Staff"
          value={
            (userCounts?.trainer ?? 0) +
            (userCounts?.receptionist ?? 0)
          }
          sub={`${userCounts?.trainer ?? 0} trainers · ${userCounts?.receptionist ?? 0} receptionists`}
          icon={<UserCheck size={20} />}
          tone="green"
        />
        <MetricCard
          label="Members"
          value={userCounts?.member ?? users.filter((u) => u.role === "member").length}
          icon={<Users size={20} />}
          tone="amber"
        />
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Platform Staff & Users</h2>
            <p>Manage accounts, RBAC permission overrides, email verification, and session security across gyms</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={activeGyms.length === 0}
            onClick={() => setEditing("new")}
          >
            <Plus size={15} /> Add User
          </button>
        </div>

        <Notice message={notice} onDismiss={() => setNotice("")} />

        <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
          <div className="filter-pills">
            <button
              type="button"
              className={`pill ${roleFilter === "all" ? "active" : ""}`}
              onClick={() => setRoleFilter("all")}
            >
              All Roles
            </button>
            {MANAGED_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                className={`pill ${roleFilter === role ? "active" : ""}`}
                onClick={() => setRoleFilter(role)}
              >
                {roleLabel(role)}
              </button>
            ))}
          </div>

          <div className="actions-row">
            <select
              aria-label="Filter by gym"
              className="sa-select"
              value={gymFilter}
              onChange={(event) => setGymFilter(event.target.value)}
            >
              <option value="all">All Gyms</option>
              {gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <div className="search-box">
              <Search size={15} />
              <input
                placeholder="Search name, email, phone…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users size={28} />}
            title="No users match your filters"
            description="Adjust the role, gym, or search filter, or create a new user."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Gym</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => {
                  const isProtected = user.role === "super_admin";
                  return (
                    <tr key={user.id}>
                      <td>
                        <div className="cell-stack">
                          <strong>{user.full_name}</strong>
                          <small>
                            {user.email}
                            {user.phone ? ` · ${user.phone}` : ""}
                          </small>
                        </div>
                      </td>
                      <td>{user.gym_name || (isProtected ? "Platform Root" : "—")}</td>
                      <td>
                        <Badge value={user.role} />
                      </td>
                      <td>
                        <div className="actions-row">
                          <Badge value={user.status} />
                          {!isProtected ? (
                            <Badge value={user.is_email_verified ? "verified" : "pending"} />
                          ) : null}
                        </div>
                      </td>
                      <td>
                        {isProtected ? (
                          <Badge value="protected" />
                        ) : (
                          <div className="actions-row">
                            <button type="button" className="btn" onClick={() => setEditing(user)}>
                              <Edit3 size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn"
                              title="Manage RBAC permission overrides"
                              onClick={() => setPermUser(user)}
                            >
                              <KeyRound size={13} /> Permissions
                            </button>
                            {!user.is_email_verified ? (
                              <button
                                type="button"
                                className="btn"
                                title="Manually verify user email"
                                disabled={busy}
                                onClick={() => void handleVerifyEmail(user)}
                              >
                                <CheckCircle2 size={13} /> Verify
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="btn"
                              title="Revoke active refresh sessions"
                              disabled={busy}
                              onClick={() => void handleRevokeSessions(user)}
                            >
                              <LogOut size={13} /> Force Logout
                            </button>
                            <button
                              type="button"
                              className={`btn ${user.status === "active" ? "btn-danger" : ""}`}
                              disabled={busy}
                              onClick={() => void handleToggleActive(user)}
                            >
                              {user.status === "active" ? <UserX size={13} /> : <UserCheck size={13} />}
                              {user.status === "active" ? "Deactivate" : "Reactivate"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing ? (
        <Modal
          title={editing === "new" ? "Create Platform User" : `Edit ${editing.full_name}`}
          subtitle="All changes are audited and enforce gym tenant scoping."
          onClose={() => setEditing(null)}
        >
          <form className="form-grid" onSubmit={handleSubmit}>
            <div className="form-row-2">
              <label className="field">
                Full Name
                <input
                  name="full_name"
                  defaultValue={editing === "new" ? "" : editing.full_name}
                  minLength={2}
                  required
                />
              </label>
              <label className="field">
                Phone
                <input name="phone" defaultValue={editing === "new" ? "" : editing.phone || ""} />
              </label>
            </div>
            <label className="field">
              Email Address
              <input name="email" type="email" defaultValue={editing === "new" ? "" : editing.email} required />
            </label>
            <div className="form-row-2">
              <label className="field">
                Assigned Gym
                <select
                  name="gym_id"
                  defaultValue={editing === "new" ? activeGyms[0]?.id || "" : editing.gym_id || ""}
                  required
                >
                  {activeGyms.map((gym) => (
                    <option key={gym.id} value={gym.id}>
                      {gym.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Role
                <select name="role" defaultValue={editing === "new" ? "gym_owner" : editing.role}>
                  {MANAGED_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {roleLabel(role)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                Status
                <select name="status" defaultValue={editing === "new" ? "active" : editing.status}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              <label className="field">
                {editing === "new" ? "Password" : "Reset Password (optional)"}
                <input name="password" type="password" minLength={8} required={editing === "new"} />
              </label>
            </div>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save User"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* RBAC Permission Overrides Modal */}
      {permUser ? (
        <Modal
          title={`RBAC Permissions — ${permUser.full_name}`}
          subtitle={`Role: ${roleLabel(permUser.role)} · Toggle gym-scoped permissions (differences from role default are saved as overrides)`}
          wide
          onClose={() => setPermUser(null)}
        >
          {permLoading || !permData ? (
            <p className="muted">Loading effective permissions…</p>
          ) : (
            <form className="form-grid" onSubmit={handleSavePermissions}>
              <div className="cards-grid">
                {permData.assignable_permissions.map((code) => {
                  const isDefault = permData.default_permissions.includes(code);
                  const checked = Boolean(permDraft[code]);
                  const isOverridden = checked !== isDefault;
                  return (
                    <label
                      key={code}
                      className="record-card check-row"
                      style={{ justifyContent: "space-between", padding: "12px 14px" }}
                    >
                      <div>
                        <strong style={{ display: "block", fontSize: 13 }}>{code.replaceAll("_", " ")}</strong>
                        <small className="muted">
                          {isDefault ? "Role default" : "Not in role default"}
                          {isOverridden ? " · Custom override" : ""}
                        </small>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setPermDraft((prev) => ({
                            ...prev,
                            [code]: e.target.checked,
                          }))
                        }
                      />
                    </label>
                  );
                })}
              </div>
              <div className="actions-row" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="btn" onClick={() => setPermUser(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Saving…" : "Save Permission Overrides"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      ) : null}
    </>
  );
}
