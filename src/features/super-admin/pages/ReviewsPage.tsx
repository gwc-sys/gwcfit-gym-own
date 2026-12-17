import { useMemo, useState, type FormEvent } from "react";
import { Eye, EyeOff, MessageSquare, Search, Star, ShieldAlert } from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, MetricCard, Modal, Notice } from "../components/ui";
import type { DeveloperGym, PlatformReview } from "../types";
import { errorMessage, formatDateTime } from "../utils/format";

export function ReviewsPage({
  reviews,
  gyms,
  token,
  reload,
}: {
  reviews: PlatformReview[];
  gyms: DeveloperGym[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [gymFilter, setGymFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "gym" | "trainer">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden">("all");
  const [ratingFilter, setRatingFilter] = useState<"all" | "low">("all");
  const [moderating, setModerating] = useState<PlatformReview | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const activeReviews = useMemo(() => reviews.filter((r) => r.is_active), [reviews]);
  const hiddenReviews = useMemo(() => reviews.filter((r) => !r.is_active), [reviews]);
  const lowRatedCount = useMemo(() => activeReviews.filter((r) => r.rating <= 2).length, [activeReviews]);
  const avgRating = useMemo(() => {
    if (!activeReviews.length) return "0.0";
    const total = activeReviews.reduce((sum, r) => sum + r.rating, 0);
    return (total / activeReviews.length).toFixed(1);
  }, [activeReviews]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (gymFilter !== "all" && r.gym_id !== gymFilter) return false;
      if (typeFilter !== "all" && r.review_type !== typeFilter) return false;
      if (statusFilter === "active" && !r.is_active) return false;
      if (statusFilter === "hidden" && r.is_active) return false;
      if (ratingFilter === "low" && r.rating > 2) return false;
      if (!q) return true;
      return `${r.gym_name} ${r.member_name} ${r.trainer_name || ""} ${r.feedback || ""} ${r.owner_reply || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [reviews, gymFilter, typeFilter, statusFilter, ratingFilter, search]);

  const handleModerate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!moderating) return;
    const action = moderating.is_active ? "hide" : "restore";
    const trimmed = reason.trim();
    if (trimmed.length < 2) {
      setNotice("Error: Please enter a moderation reason for the audit log.");
      return;
    }

    setBusy(true);
    setNotice("");
    try {
      await api.moderateReview(moderating.review_type, moderating.id, { action, reason: trimmed }, token);
      setNotice(
        action === "hide"
          ? `Review hidden from public gym page and logged.`
          : `Review restored and logged.`,
      );
      setModerating(null);
      setReason("");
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
          label="Platform Average Rating"
          value={`${avgRating} ★`}
          sub={`Across ${activeReviews.length} visible reviews`}
          icon={<Star size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Total Feedback"
          value={reviews.length}
          sub={`${reviews.filter((r) => r.review_type === "gym").length} gym · ${reviews.filter((r) => r.review_type === "trainer").length} trainer`}
          icon={<MessageSquare size={20} />}
          tone="blue"
        />
        <MetricCard
          label="Low Ratings (≤ 2★)"
          value={lowRatedCount}
          sub="Active reviews needing attention"
          icon={<ShieldAlert size={20} />}
          tone={lowRatedCount > 0 ? "amber" : "green"}
        />
        <MetricCard
          label="Hidden / Moderated"
          value={hiddenReviews.length}
          sub="Removed from public listings"
          icon={<EyeOff size={20} />}
          tone="red"
        />
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Ratings & Review Moderation</h2>
            <p>Monitor member sentiment across all gyms and moderate abusive or spam public reviews</p>
          </div>
          <span className="muted">{filtered.length} matching reviews</span>
        </div>

        <Notice message={notice} onDismiss={() => setNotice("")} />

        <div className="toolbar" style={{ marginTop: notice ? 14 : 0 }}>
          <div className="filter-pills">
            {(
              [
                ["all", "All Types"],
                ["gym", "Gym Public"],
                ["trainer", "Trainers"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`pill ${typeFilter === key ? "active" : ""}`}
                onClick={() => setTypeFilter(key)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className={`pill ${ratingFilter === "low" ? "active" : ""}`}
              onClick={() => setRatingFilter((cur) => (cur === "low" ? "all" : "low"))}
            >
              ≤ 2★ Only
            </button>
            <button
              type="button"
              className={`pill ${statusFilter === "hidden" ? "active" : ""}`}
              onClick={() => setStatusFilter((cur) => (cur === "hidden" ? "all" : "hidden"))}
            >
              Hidden ({hiddenReviews.length})
            </button>
          </div>

          <div className="actions-row">
            <select
              aria-label="Filter reviews by gym"
              className="sa-select"
              value={gymFilter}
              onChange={(e) => setGymFilter(e.target.value)}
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
                placeholder="Search member, gym, feedback…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Star size={28} />}
            title="No reviews match these filters"
            description="Member ratings for gyms and trainers will appear here once submitted."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Gym & Target</th>
                  <th>Member</th>
                  <th>Rating & Feedback</th>
                  <th>Visibility</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={`${item.review_type}-${item.id}`}>
                    <td>
                      <div className="cell-stack">
                        <strong>{item.gym_name}</strong>
                        <small>
                          {item.review_type === "gym"
                            ? "Gym Public Review"
                            : `Trainer: ${item.trainer_name || "Trainer"}`}
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span>{item.member_name}</span>
                        <small>{formatDateTime(item.created_at)}</small>
                      </div>
                    </td>
                    <td style={{ maxWidth: 340 }}>
                      <div>
                        <strong>{"★".repeat(item.rating)}{"☆".repeat(Math.max(0, 5 - item.rating))}</strong>{" "}
                        <small className="muted">({item.rating}/5)</small>
                      </div>
                      <div style={{ fontSize: 13, marginTop: 4 }}>
                        {item.feedback || <span className="muted">No written comment</span>}
                      </div>
                      {item.owner_reply ? (
                        <small className="muted" style={{ display: "block", marginTop: 4 }}>
                          Owner reply: {item.owner_reply}
                        </small>
                      ) : null}
                    </td>
                    <td>
                      <Badge value={item.is_active ? "active" : "inactive"} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`btn ${item.is_active ? "btn-danger" : ""}`}
                        onClick={() => {
                          setModerating(item);
                          setReason("");
                        }}
                      >
                        {item.is_active ? <EyeOff size={13} /> : <Eye size={13} />}
                        {item.is_active ? "Hide" : "Restore"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {moderating ? (
        <Modal
          title={moderating.is_active ? "Hide Public Review" : "Restore Moderated Review"}
          subtitle={`${moderating.gym_name} · ${moderating.member_name} (${moderating.rating}★)`}
          onClose={() => setModerating(null)}
        >
          <form className="form-grid" onSubmit={handleModerate}>
            <div className="record-card">
              <p style={{ margin: 0, fontSize: 13 }}>
                {moderating.feedback || "Rating submitted without written comment."}
              </p>
            </div>
            <label className="field">
              Moderation Reason (recorded in Audit Log)
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={2}
                maxLength={500}
                placeholder="e.g., Abusive language / spam review / verified restore after appeal…"
              />
            </label>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setModerating(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className={`btn ${moderating.is_active ? "btn-danger" : "btn-primary"}`}
                disabled={busy}
              >
                {busy ? "Saving…" : moderating.is_active ? "Confirm Hide Review" : "Confirm Restore Review"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
