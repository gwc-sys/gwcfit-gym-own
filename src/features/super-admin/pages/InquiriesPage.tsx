import { useMemo, useState, type FormEvent } from "react";
import { Edit3, Mail, Search, Send } from "lucide-react";
import { api } from "../services/api";
import { Badge, CopyCodeBox, EmptyState, Modal, Notice } from "../components/ui";
import type { GymInquiry, InquiryStatus, InvitationCreated, PlatformPlan } from "../types";
import { errorMessage, formatDate } from "../utils/format";

const STATUSES: InquiryStatus[] = ["new", "contacted", "invited", "converted", "closed"];

export function InquiriesPage({
  inquiries,
  plans,
  token,
  reload,
}: {
  inquiries: GymInquiry[];
  plans: PlatformPlan[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<"all" | InquiryStatus>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<GymInquiry | null>(null);
  const [issuedInvite, setIssuedInvite] = useState<{
    inquiry: GymInquiry;
    created: InvitationCreated;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!q) return true;
      return `${item.gym_name} ${item.full_name} ${item.email} ${item.phone} ${item.notes || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [inquiries, filter, search]);

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const interestedPlanId = String(form.get("interested_plan_id") || "").trim();
    setBusy(true);
    setNotice("");
    try {
      await api.updateInquiry(
        editing.id,
        {
          status: String(form.get("status")),
          notes: String(form.get("notes") || "").trim() || null,
          interested_plan_id: interestedPlanId || null,
        },
        token,
      );
      setNotice(`Updated inquiry for ${editing.gym_name}.`);
      setEditing(null);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleIssueInvite = async (inquiry: GymInquiry) => {
    setBusy(true);
    setNotice("");
    try {
      const created = await api.inviteInquiry(inquiry.id, token);
      setIssuedInvite({ inquiry, created });
      setNotice(`Owner invitation generated for ${inquiry.email}.`);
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
          <h2>Gym Owner Inquiries</h2>
          <p>Triage inbound leads from the public website, add notes, and issue one-time owner invitations</p>
        </div>
        <span className="muted">{inquiries.length} total leads</span>
      </div>

      <Notice message={notice} onDismiss={() => setNotice("")} />

      <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
        <div className="filter-pills">
          <button
            type="button"
            className={`pill ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            All ({inquiries.length})
          </button>
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              className={`pill ${filter === st ? "active" : ""}`}
              onClick={() => setFilter(st)}
            >
              {st} ({inquiries.filter((i) => i.status === st).length})
            </button>
          ))}
        </div>

        <div className="search-box">
          <Search size={15} />
          <input
            placeholder="Search gym, contact, email, phone…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Mail size={28} />}
          title="No inquiries match this view"
          description="New submissions from the public owner portal will appear here."
        />
      ) : (
        <div className="cards-grid">
          {filtered.map((inquiry) => (
            <article className="record-card" key={inquiry.id}>
              <div className="panel-head" style={{ marginBottom: 0 }}>
                <div>
                  <small className="muted">
                    {formatDate(inquiry.created_at)} · Source: {inquiry.source}
                  </small>
                  <h3>{inquiry.gym_name}</h3>
                </div>
                <Badge value={inquiry.status} />
              </div>

              <div className="record-meta">
                <strong>{inquiry.full_name}</strong>
                <small>
                  {inquiry.email} · {inquiry.phone}
                </small>
              </div>

              <dl className="stats-mini">
                <div>
                  <dt>Members Range</dt>
                  <dd>{inquiry.active_members_range}</dd>
                </div>
                <div>
                  <dt>Interested Plan</dt>
                  <dd>{inquiry.interested_plan_name || "Default"}</dd>
                </div>
                <div>
                  <dt>Invitation</dt>
                  <dd>{inquiry.invitation_id ? "Issued" : "Pending"}</dd>
                </div>
              </dl>

              {inquiry.notes ? (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  Notes: {inquiry.notes}
                </p>
              ) : null}

              <div className="actions-row">
                <button type="button" className="btn" onClick={() => setEditing(inquiry)}>
                  <Edit3 size={14} /> Edit & Notes
                </button>
                {inquiry.status !== "converted" ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void handleIssueInvite(inquiry)}
                  >
                    <Send size={14} />
                    {inquiry.invitation_id ? "Replace Invitation" : "Invite Gym Owner"}
                  </button>
                ) : (
                  <Badge value="converted" />
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {editing ? (
        <Modal
          title={`Update Inquiry — ${editing.gym_name}`}
          subtitle={`${editing.full_name} · ${editing.email}`}
          onClose={() => setEditing(null)}
        >
          <form className="form-grid" onSubmit={handleSaveEdit}>
            <div className="form-row-2">
              <label className="field">
                Status
                <select name="status" defaultValue={editing.status}>
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Interested Platform Plan
                <select name="interested_plan_id" defaultValue={editing.interested_plan_id || ""}>
                  <option value="">None / Default Launch</option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              Internal Notes
              <textarea
                name="notes"
                defaultValue={editing.notes || ""}
                maxLength={2000}
                placeholder="Call outcome, custom pricing notes, follow-up date…"
              />
            </label>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save Inquiry"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {issuedInvite ? (
        <Modal
          title="Gym Owner Invitation Ready"
          subtitle={`Issued for ${issuedInvite.inquiry.gym_name} (${issuedInvite.inquiry.email})`}
          onClose={() => setIssuedInvite(null)}
        >
          <CopyCodeBox
            code={issuedInvite.created.token}
            recipientEmail={issuedInvite.inquiry.email}
            gymName={issuedInvite.inquiry.gym_name}
            onDone={() => setIssuedInvite(null)}
          />
        </Modal>
      ) : null}
    </section>
  );
}
