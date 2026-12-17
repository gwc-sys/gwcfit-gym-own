import { useMemo, useState, type FormEvent } from "react";
import { Ban, Plus, Search, ShieldCheck } from "lucide-react";
import { api } from "../services/api";
import { Badge, CopyCodeBox, EmptyState, Modal, Notice } from "../components/ui";
import type { Invitation, InvitationCreated, InvitationStatus } from "../types";
import { errorMessage, formatDate, formatDateTime, roleLabel } from "../utils/format";

export function InvitationsPage({
  invitations,
  token,
  reload,
}: {
  invitations: Invitation[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<"all" | InvitationStatus>("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<InvitationCreated | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invitations.filter((inv) => {
      if (statusFilter !== "all" && inv.status !== statusFilter) return false;
      if (!q) return true;
      return `${inv.email || ""} ${inv.gym_name || ""} ${inv.role} ${inv.status}`.toLowerCase().includes(q);
    });
  }, [invitations, statusFilter, search]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const hours = Number(form.get("hours") || 168);
    setBusy(true);
    setNotice("");
    try {
      const created = await api.createInvitation(
        {
          role: "gym_owner",
          expires_in_hours: hours,
          ...(email ? { email } : {}),
        },
        token,
      );
      setCreatedInvite(created);
      setCreateOpen(false);
      setNotice("Gym owner invitation created.");
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (invitation: Invitation) => {
    setBusy(true);
    setNotice("");
    try {
      await api.revokeInvitation(invitation.id, token);
      setNotice(`Invitation for ${invitation.email || "open slot"} revoked.`);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Platform Invitations</h2>
          <p>Issue secure one-time onboarding invitations for new Gym Owners and revoke unused codes</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          <Plus size={15} /> Invite Gym Owner
        </button>
      </div>

      <Notice message={notice} onDismiss={() => setNotice("")} />

      {createdInvite ? (
        <div style={{ marginTop: 14, marginBottom: 16 }}>
          <CopyCodeBox
            code={createdInvite.token}
            recipientEmail={createdInvite.email}
            onDone={() => setCreatedInvite(null)}
          />
        </div>
      ) : null}

      <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
        <div className="filter-pills">
          {(["all", "active", "used", "expired", "revoked"] as const).map((status) => (
            <button
              key={status}
              type="button"
              className={`pill ${statusFilter === status ? "active" : ""}`}
              onClick={() => setStatusFilter(status)}
            >
              {status === "all"
                ? `All (${invitations.length})`
                : `${status} (${invitations.filter((i) => i.status === status).length})`}
            </button>
          ))}
        </div>

        <div className="search-box">
          <Search size={15} />
          <input
            placeholder="Search email, gym, role…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={28} />}
          title="No invitations found"
          description="Create a gym owner invitation to onboard a new tenant."
        />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Role & Gym</th>
                <th>Status</th>
                <th>Created</th>
                <th>Expires</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <div className="cell-stack">
                      <strong>{inv.email || "Open invitation"}</strong>
                      <small>
                        Uses: {inv.use_count} / {inv.max_uses}
                      </small>
                    </div>
                  </td>
                  <td>
                    <div className="cell-stack">
                      <span>{roleLabel(inv.role)}</span>
                      <small>{inv.gym_name || "New gym onboarding"}</small>
                    </div>
                  </td>
                  <td>
                    <Badge value={inv.status} />
                  </td>
                  <td>{formatDateTime(inv.created_at)}</td>
                  <td>{formatDate(inv.expires_at)}</td>
                  <td>
                    {inv.status === "active" ? (
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busy}
                        onClick={() => void handleRevoke(inv)}
                      >
                        <Ban size={13} /> Revoke
                      </button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {createOpen ? (
        <Modal
          title="Create Gym Owner Invitation"
          subtitle="Generate a single-use token to onboard a new gym owner."
          onClose={() => setCreateOpen(false)}
        >
          <form className="form-grid" onSubmit={handleCreate}>
            <label className="field">
              Owner email (recommended — locks invite to this email)
              <input name="email" type="email" placeholder="owner@newgym.com" />
            </label>
            <label className="field">
              Expires in
              <select name="hours" defaultValue="168">
                <option value="24">24 hours</option>
                <option value="72">3 days</option>
                <option value="168">7 days</option>
                <option value="720">30 days</option>
              </select>
            </label>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Generating…" : "Generate Invitation"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
