import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, LifeBuoy, MessageSquareReply, Search, ShieldAlert, XCircle } from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, MetricCard, Modal, Notice } from "../components/ui";
import type { DeletionRequest, SuperAdminSupportTicket, SupportTicketStatus } from "../types";
import { errorMessage, formatDateTime } from "../utils/format";

const TICKET_STATUSES: SupportTicketStatus[] = ["Pending", "In Progress", "Resolved", "Closed"];

export function SupportPage({
  tickets,
  deletionRequests,
  token,
  reload,
}: {
  tickets: SuperAdminSupportTicket[];
  deletionRequests: DeletionRequest[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"tickets" | "deletions">("tickets");
  const [ticketFilter, setTicketFilter] = useState<"all" | SupportTicketStatus>("all");
  const [deletionFilter, setDeletionFilter] = useState<"all" | "pending_compliance_review" | "approved" | "rejected">("all");
  const [search, setSearch] = useState("");
  const [activeTicket, setActiveTicket] = useState<SuperAdminSupportTicket | null>(null);
  const [reviewingDeletion, setReviewingDeletion] = useState<DeletionRequest | null>(null);
  const [deletionDecision, setDeletionDecision] = useState<"approve" | "reject">("reject");
  const [deletionNote, setDeletionNote] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const openTicketsCount = useMemo(
    () => tickets.filter((t) => !["resolved", "closed"].includes(t.status.toLowerCase())).length,
    [tickets],
  );
  const resolvedTicketsCount = useMemo(
    () => tickets.filter((t) => ["resolved", "closed"].includes(t.status.toLowerCase())).length,
    [tickets],
  );
  const pendingDeletionsCount = useMemo(
    () => deletionRequests.filter((d) => d.status === "pending_compliance_review").length,
    [deletionRequests],
  );

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter !== "all" && t.status.toLowerCase() !== ticketFilter.toLowerCase()) return false;
      if (!q) return true;
      return `${t.id} ${t.gym_name} ${t.owner_email || ""} ${t.category} ${t.summary} ${t.description}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, ticketFilter, search]);

  const filteredDeletions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deletionRequests.filter((d) => {
      if (deletionFilter !== "all" && d.status !== deletionFilter) return false;
      if (!q) return true;
      return `${d.gym_name} ${d.gym_code} ${d.owner_name || ""} ${d.owner_email || ""} ${d.reason}`
        .toLowerCase()
        .includes(q);
    });
  }, [deletionRequests, deletionFilter, search]);

  const handleUpdateTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeTicket) return;
    const form = new FormData(event.currentTarget);
    const status = String(form.get("status") || activeTicket.status);
    const adminReply = String(form.get("admin_reply") || "").trim();

    setBusy(true);
    setNotice("");
    try {
      await api.updateSupportTicket(
        activeTicket.gym_id,
        activeTicket.id,
        {
          status,
          ...(adminReply ? { admin_reply: adminReply } : {}),
        },
        token,
      );
      setNotice(`Ticket ${activeTicket.id} updated to ${status}.`);
      setActiveTicket(null);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReviewDeletion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reviewingDeletion) return;
    if (deletionDecision === "approve" && !confirmApprove) {
      setNotice("Error: Please confirm permanent workspace deactivation before approving.");
      return;
    }

    setBusy(true);
    setNotice("");
    try {
      await api.reviewDeletionRequest(
        reviewingDeletion.gym_id,
        { decision: deletionDecision, review_note: deletionNote.trim() },
        token,
      );
      setNotice(
        deletionDecision === "approve"
          ? `Deletion approved for ${reviewingDeletion.gym_name}. Workspace archived.`
          : `Deletion request declined for ${reviewingDeletion.gym_name}.`,
      );
      setReviewingDeletion(null);
      setDeletionNote("");
      setConfirmApprove(false);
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
          label="Open Support Tickets"
          value={openTicketsCount}
          sub={`${tickets.length} total tickets across gyms`}
          icon={<LifeBuoy size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Resolved Tickets"
          value={resolvedTicketsCount}
          sub="Completed support requests"
          icon={<CheckCircle2 size={20} />}
          tone="green"
        />
        <MetricCard
          label="Pending Deletion Reviews"
          value={pendingDeletionsCount}
          sub="Compliance approvals awaiting review"
          icon={<ShieldAlert size={20} />}
          tone={pendingDeletionsCount > 0 ? "red" : "amber"}
        />
        <MetricCard
          label="Total Compliance Requests"
          value={deletionRequests.length}
          sub="Audited workspace closure history"
          icon={<AlertTriangle size={20} />}
          tone="blue"
        />
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Support Tickets & Compliance Queue</h2>
            <p>Respond to gym owner support tickets and review workspace deletion requests</p>
          </div>
          <div className="filter-pills">
            <button
              type="button"
              className={`pill ${tab === "tickets" ? "active" : ""}`}
              onClick={() => setTab("tickets")}
            >
              Support Tickets ({openTicketsCount} open)
            </button>
            <button
              type="button"
              className={`pill ${tab === "deletions" ? "active" : ""}`}
              onClick={() => setTab("deletions")}
            >
              Deletion Requests ({pendingDeletionsCount} pending)
            </button>
          </div>
        </div>

        <Notice message={notice} onDismiss={() => setNotice("")} />

        <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
          {tab === "tickets" ? (
            <div className="filter-pills">
              <button
                type="button"
                className={`pill ${ticketFilter === "all" ? "active" : ""}`}
                onClick={() => setTicketFilter("all")}
              >
                All ({tickets.length})
              </button>
              {TICKET_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`pill ${ticketFilter === st ? "active" : ""}`}
                  onClick={() => setTicketFilter(st)}
                >
                  {st} ({tickets.filter((t) => t.status.toLowerCase() === st.toLowerCase()).length})
                </button>
              ))}
            </div>
          ) : (
            <div className="filter-pills">
              {(
                [
                  ["all", `All (${deletionRequests.length})`],
                  ["pending_compliance_review", `Pending (${pendingDeletionsCount})`],
                  ["approved", `Approved (${deletionRequests.filter((d) => d.status === "approved").length})`],
                  ["rejected", `Rejected (${deletionRequests.filter((d) => d.status === "rejected").length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`pill ${deletionFilter === key ? "active" : ""}`}
                  onClick={() => setDeletionFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="search-box">
            <Search size={15} />
            <input
              placeholder={tab === "tickets" ? "Search ticket ID, gym, subject…" : "Search gym, owner, reason…"}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {tab === "tickets" ? (
          filteredTickets.length === 0 ? (
            <EmptyState
              icon={<LifeBuoy size={28} />}
              title="No support tickets found"
              description="Tickets submitted by gym owners from the PulseFit app will appear here."
            />
          ) : (
            <div className="cards-grid">
              {filteredTickets.map((ticket) => (
                <article className="record-card" key={`${ticket.gym_id}-${ticket.id}`}>
                  <div className="panel-head" style={{ marginBottom: 0 }}>
                    <div>
                      <small className="muted">
                        {ticket.id} · {ticket.category} · {formatDateTime(ticket.created_at)}
                      </small>
                      <h3>{ticket.summary}</h3>
                    </div>
                    <Badge value={ticket.status.toLowerCase().replaceAll(" ", "_")} />
                  </div>
                  <div className="record-meta">
                    <strong>{ticket.gym_name}</strong>
                    <small>{ticket.owner_email || "No owner email"}</small>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>{ticket.description}</p>
                  {ticket.admin_reply ? (
                    <div className="reply-callout">
                      <strong>Platform Reply:</strong> {ticket.admin_reply}
                      {ticket.replied_at ? (
                        <div className="muted" style={{ marginTop: 4 }}>
                          Sent {formatDateTime(ticket.replied_at)}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="actions-row">
                    <button type="button" className="btn btn-primary" onClick={() => setActiveTicket(ticket)}>
                      <MessageSquareReply size={14} /> Reply & Update
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : filteredDeletions.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert size={28} />}
            title="No deletion requests"
            description="Gym workspace deletion requests submitted for compliance review appear here."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Gym & Owner</th>
                  <th>Reason</th>
                  <th>Requested</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeletions.map((req) => (
                  <tr key={req.gym_id}>
                    <td>
                      <div className="cell-stack">
                        <strong>
                          {req.gym_name} ({req.gym_code})
                        </strong>
                        <small>
                          {req.owner_name || "Owner"} · {req.owner_email || "—"}
                        </small>
                      </div>
                    </td>
                    <td style={{ maxWidth: 300 }}>
                      <div>{req.reason}</div>
                      {req.review_note ? (
                        <small className="muted">Review note: {req.review_note}</small>
                      ) : null}
                    </td>
                    <td>{formatDateTime(req.requested_at)}</td>
                    <td>
                      <Badge value={req.status === "pending_compliance_review" ? "pending" : req.status} />
                    </td>
                    <td>
                      {req.status === "pending_compliance_review" ? (
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn"
                            onClick={() => {
                              setReviewingDeletion(req);
                              setDeletionDecision("reject");
                              setDeletionNote("");
                              setConfirmApprove(false);
                            }}
                          >
                            <XCircle size={13} /> Decline
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => {
                              setReviewingDeletion(req);
                              setDeletionDecision("approve");
                              setDeletionNote("");
                              setConfirmApprove(false);
                            }}
                          >
                            <ShieldAlert size={13} /> Review & Approve
                          </button>
                        </div>
                      ) : (
                        <span className="muted">
                          Reviewed {req.reviewed_at ? formatDateTime(req.reviewed_at) : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeTicket ? (
        <Modal
          title={`Ticket ${activeTicket.id} — ${activeTicket.gym_name}`}
          subtitle={`${activeTicket.category} · Opened ${formatDateTime(activeTicket.created_at)}`}
          onClose={() => setActiveTicket(null)}
        >
          <form className="form-grid" onSubmit={handleUpdateTicket}>
            <div className="record-card">
              <strong>{activeTicket.summary}</strong>
              <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>{activeTicket.description}</p>
            </div>
            <label className="field">
              Status
              <select name="status" defaultValue={activeTicket.status}>
                {TICKET_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Reply to Gym Owner
              <textarea
                name="admin_reply"
                defaultValue={activeTicket.admin_reply || ""}
                maxLength={2000}
                placeholder="Write a clear response for the gym owner. They will receive an in-app notification."
              />
            </label>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setActiveTicket(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save Response"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {reviewingDeletion ? (
        <Modal
          title={`Compliance Review — ${reviewingDeletion.gym_name}`}
          subtitle={`Requested ${formatDateTime(reviewingDeletion.requested_at)}`}
          onClose={() => setReviewingDeletion(null)}
        >
          <form className="form-grid" onSubmit={handleReviewDeletion}>
            <div className="record-card">
              <small className="muted">Owner reason</small>
              <p style={{ margin: 0 }}>{reviewingDeletion.reason}</p>
            </div>
            <label className="field">
              Decision
              <select
                value={deletionDecision}
                onChange={(e) => {
                  setDeletionDecision(e.target.value as "approve" | "reject");
                  setConfirmApprove(false);
                }}
              >
                <option value="reject">Decline request (keep workspace active)</option>
                <option value="approve">Approve deletion (soft-delete & deactivate gym)</option>
              </select>
            </label>
            <label className="field">
              Compliance Review Note
              <textarea
                value={deletionNote}
                onChange={(e) => setDeletionNote(e.target.value)}
                maxLength={1000}
                placeholder="Document compliance outcome or explanation sent to the owner…"
              />
            </label>
            {deletionDecision === "approve" ? (
              <label className="check-row" style={{ color: "var(--danger)" }}>
                <input
                  type="checkbox"
                  checked={confirmApprove}
                  onChange={(e) => setConfirmApprove(e.target.checked)}
                />
                I confirm archiving and deactivating {reviewingDeletion.gym_name} (audit logs are preserved).
              </label>
            ) : null}
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setReviewingDeletion(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className={`btn ${deletionDecision === "approve" ? "btn-danger" : "btn-primary"}`}
                disabled={busy}
              >
                {busy
                  ? "Submitting…"
                  : deletionDecision === "approve"
                    ? "Approve & Soft-Delete Gym"
                    : "Decline Request"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
