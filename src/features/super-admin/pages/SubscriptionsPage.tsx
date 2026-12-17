import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Building2, CheckCircle2, Clock, CreditCard, Edit3, FileText, Plus, Trash2 } from "lucide-react";
import { api } from "../services/api";
import { Badge, EmptyState, MetricCard, Modal, Notice } from "../components/ui";
import type { DeveloperGym, GymInvoice, PlatformPlan, SubscriptionStatus } from "../types";
import { daysUntil, errorMessage, formatDate, formatMoney } from "../utils/format";

export function SubscriptionsPage({
  plans,
  gyms,
  freeTrials,
  token,
  reload,
}: {
  plans: PlatformPlan[];
  gyms: DeveloperGym[];
  freeTrials: DeveloperGym[];
  token: string;
  reload: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"plans" | "subscriptions">("plans");
  const [editingPlan, setEditingPlan] = useState<PlatformPlan | "new" | null>(null);
  const [editingSubGym, setEditingSubGym] = useState<DeveloperGym | null>(null);
  const [invoiceGym, setInvoiceGym] = useState<DeveloperGym | null>(null);
  const [invoices, setInvoices] = useState<GymInvoice[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const activePaidGyms = useMemo(
    () => gyms.filter((g) => g.subscription?.status === "active"),
    [gyms],
  );
  const activeMrrCents = useMemo(
    () => activePaidGyms.reduce((sum, g) => sum + (g.subscription?.amount_cents ?? 0), 0),
    [activePaidGyms],
  );

  const loadGymInvoices = async (gymId: string) => {
    setInvoicesLoading(true);
    try {
      const list = await api.gymInvoices(gymId, token);
      setInvoices(list);
    } catch (error) {
      setNotice(`Error: ${errorMessage(error, "Unable to load gym invoices.")}`);
      setInvoices([]);
    } finally {
      setInvoicesLoading(false);
    }
  };

  useEffect(() => {
    if (!invoiceGym) {
      setInvoices([]);
      return;
    }
    void loadGymInvoices(invoiceGym.id);
  }, [invoiceGym?.id, token]);

  const handleSavePlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingPlan) return;
    const form = new FormData(event.currentTarget);
    const rawPrice = String(form.get("price") || "").trim();
    const billing = String(form.get("billing_period") || "").trim();
    const features = String(form.get("features") || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const commonPayload = {
      name: String(form.get("name") || "").trim(),
      description: String(form.get("description") || "").trim(),
      price_cents: rawPrice === "" ? null : Math.round(Number(rawPrice) * 100),
      currency: String(form.get("currency") || "INR").trim().toUpperCase(),
      billing_period: billing === "" ? null : billing,
      member_limit: String(form.get("member_limit") || "").trim(),
      features,
      cta_label: String(form.get("cta_label") || "Start 1 month free").trim(),
      trial_days: Math.max(0, Math.round(Number(form.get("trial_days") || 0))),
      display_order: Math.max(0, Math.round(Number(form.get("display_order") || 0))),
      is_popular: form.get("is_popular") === "on",
      is_active: form.get("is_active") === "on",
    };

    setBusy(true);
    setNotice("");
    try {
      if (editingPlan === "new") {
        const slug = String(form.get("slug") || "")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "");
        await api.createPlan({ slug, ...commonPayload }, token);
        setNotice(`Platform plan "${commonPayload.name}" created.`);
      } else {
        await api.updatePlan(editingPlan.id, commonPayload, token);
        setNotice(`Platform plan "${commonPayload.name}" saved.`);
      }
      setEditingPlan(null);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivatePlan = async (plan: PlatformPlan) => {
    setBusy(true);
    setNotice("");
    try {
      await api.deletePlan(plan.id, token);
      setNotice(`Platform plan "${plan.name}" removed from public pricing.`);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSubscription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingSubGym) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNotice("");
    try {
      await api.setSubscription(
        editingSubGym.id,
        {
          platform_plan_id: String(form.get("platform_plan_id")),
          status: String(form.get("status")) as SubscriptionStatus,
        },
        token,
      );
      setNotice(`Subscription updated for ${editingSubGym.name}.`);
      setEditingSubGym(null);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!invoiceGym) return;
    const form = new FormData(event.currentTarget);
    const amountRaw = Number(form.get("amount") || 0);
    if (!Number.isFinite(amountRaw) || amountRaw < 0) {
      setNotice("Error: Enter a valid invoice amount.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const created = await api.createGymInvoice(
        invoiceGym.id,
        {
          period: String(form.get("period") || "").trim(),
          amount_cents: Math.round(amountRaw * 100),
          currency: String(form.get("currency") || "INR").trim().toUpperCase(),
          status: String(form.get("status") || "unpaid") as "paid" | "unpaid" | "void",
          due_date: String(form.get("due_date") || "").trim() || null,
          notes: String(form.get("notes") || "").trim() || null,
        },
        token,
      );
      event.currentTarget.reset();
      setNotice(`Invoice ${created.invoice_number} created for ${invoiceGym.name}.`);
      await loadGymInvoices(invoiceGym.id);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateInvoiceStatus = async (invoiceNumber: string, status: "paid" | "unpaid" | "void") => {
    if (!invoiceGym) return;
    setBusy(true);
    setNotice("");
    try {
      await api.updateGymInvoice(invoiceGym.id, invoiceNumber, { status }, token);
      setNotice(`Invoice ${invoiceNumber} marked ${status}.`);
      await loadGymInvoices(invoiceGym.id);
      await reload();
    } catch (error) {
      setNotice(`Error: ${errorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const unpaidDuesCents = useMemo(
    () => invoices.filter((i) => i.status === "unpaid").reduce((sum, i) => sum + i.amount_cents, 0),
    [invoices],
  );

  return (
    <>
      <div className="metrics-grid">
        <MetricCard
          label="Active SaaS Subscriptions"
          value={activePaidGyms.length}
          sub="Paying tenant workspaces"
          icon={<CreditCard size={20} />}
          tone="green"
        />
        <MetricCard
          label="Active SaaS MRR Run Rate"
          value={formatMoney(activeMrrCents)}
          sub="Across active subscribed gyms"
          icon={<CheckCircle2 size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Active Free Trials"
          value={freeTrials.length}
          sub="Gyms in evaluation period"
          icon={<Clock size={20} />}
          tone="amber"
        />
        <MetricCard
          label="Public Platform Plans"
          value={plans.filter((p) => p.is_active).length}
          sub={`${plans.length} total plans configured`}
          icon={<Building2 size={20} />}
          tone="blue"
        />
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Subscriptions, Platform Pricing & SaaS Invoices</h2>
            <p>Manage public SaaS plans, assign gym subscriptions, and track software invoices & dues</p>
          </div>
          <div className="actions-row">
            <div className="filter-pills">
              <button
                type="button"
                className={`pill ${tab === "plans" ? "active" : ""}`}
                onClick={() => setTab("plans")}
              >
                Platform Plans ({plans.length})
              </button>
              <button
                type="button"
                className={`pill ${tab === "subscriptions" ? "active" : ""}`}
                onClick={() => setTab("subscriptions")}
              >
                Gym Subscriptions & Invoices ({gyms.length})
              </button>
            </div>
            {tab === "plans" ? (
              <button type="button" className="btn btn-primary" onClick={() => setEditingPlan("new")}>
                <Plus size={15} /> New Platform Plan
              </button>
            ) : null}
          </div>
        </div>

        <Notice message={notice} onDismiss={() => setNotice("")} />

        {tab === "plans" ? (
          plans.length === 0 ? (
            <EmptyState
              icon={<CreditCard size={28} />}
              title="No platform plans yet"
              description="Create your first SaaS pricing tier to publish on the owner portal."
            />
          ) : (
            <div className="cards-grid-3" style={{ marginTop: notice ? 14 : 0 }}>
              {plans.map((plan) => (
                <article className="record-card" key={plan.id}>
                  <div className="panel-head" style={{ marginBottom: 0 }}>
                    <div>
                      <small className="muted">{plan.slug}</small>
                      <h3>{plan.name}</h3>
                    </div>
                    <div className="actions-row">
                      {plan.is_popular ? <Badge value="info" /> : null}
                      <Badge value={plan.is_active ? "active" : "inactive"} />
                    </div>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {formatMoney(plan.price_cents, plan.currency)}
                    {plan.price_cents != null && plan.billing_period ? (
                      <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>
                        {" "}
                        / {plan.billing_period}
                      </span>
                    ) : null}
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    {plan.description}
                  </p>
                  <div className="record-meta">
                    <small>Limit: {plan.member_limit || "Unlimited"}</small>
                    <small>
                      Trial: {plan.trial_days} days · Order: {plan.display_order}
                    </small>
                  </div>
                  {plan.features.length > 0 ? (
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "var(--ink-secondary)" }}>
                      {plan.features.slice(0, 5).map((feat, idx) => (
                        <li key={idx}>{feat}</li>
                      ))}
                      {plan.features.length > 5 ? <li>+{plan.features.length - 5} more</li> : null}
                    </ul>
                  ) : null}
                  <div className="actions-row">
                    <button type="button" className="btn btn-primary" onClick={() => setEditingPlan(plan)}>
                      <Edit3 size={14} /> Edit Plan
                    </button>
                    {plan.is_active ? (
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busy}
                        onClick={() => void handleDeactivatePlan(plan)}
                      >
                        <Trash2 size={14} /> Hide
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )
        ) : (
          <div className="table-wrap" style={{ marginTop: notice ? 14 : 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Gym</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Amount</th>
                  <th>Period Ends</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {gyms.map((gym) => {
                  const left = daysUntil(gym.subscription?.current_period_ends_at);
                  const rawInvoices = Array.isArray(gym.settings?.software_invoices)
                    ? (gym.settings.software_invoices as Array<{ status?: string; amount_cents?: number }>)
                    : [];
                  const gymDues = rawInvoices
                    .filter((inv) => inv.status === "unpaid")
                    .reduce((sum, inv) => sum + Number(inv.amount_cents || 0), 0);
                  return (
                    <tr key={gym.id}>
                      <td>
                        <div className="cell-stack">
                          <strong>{gym.name}</strong>
                          <small>{gym.owner_email || gym.code}</small>
                        </div>
                      </td>
                      <td>{gym.subscription?.plan_name || "Unassigned"}</td>
                      <td>
                        <Badge value={gym.subscription?.status || "inactive"} />
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>
                            {gym.subscription
                              ? formatMoney(gym.subscription.amount_cents, gym.subscription.currency)
                              : "—"}
                          </span>
                          {gymDues > 0 ? (
                            <small style={{ color: "var(--danger)" }}>Due: {formatMoney(gymDues)}</small>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>{formatDate(gym.subscription?.current_period_ends_at)}</span>
                          {left != null ? (
                            <small>{left <= 0 ? "Expired" : `${left} days remaining`}</small>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <div className="actions-row">
                          <button type="button" className="btn" onClick={() => setEditingSubGym(gym)}>
                            Change Plan
                          </button>
                          <button type="button" className="btn" onClick={() => setInvoiceGym(gym)}>
                            <FileText size={13} /> Invoices
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Plan Create / Edit Modal */}
      {editingPlan ? (
        <Modal
          title={editingPlan === "new" ? "Create Platform Plan" : `Edit ${editingPlan.name}`}
          subtitle="Changes immediately reflect on the PulseFit public pricing page."
          wide
          onClose={() => setEditingPlan(null)}
        >
          <form className="form-grid" onSubmit={handleSavePlan}>
            <div className="form-row-2">
              <label className="field">
                Plan Name
                <input
                  name="name"
                  defaultValue={editingPlan === "new" ? "" : editingPlan.name}
                  required
                  placeholder="Grow"
                />
              </label>
              {editingPlan === "new" ? (
                <label className="field">
                  Slug (URL key)
                  <input name="slug" required placeholder="grow" />
                </label>
              ) : (
                <label className="field">
                  Slug (immutable)
                  <input value={editingPlan.slug} disabled />
                </label>
              )}
            </div>
            <label className="field">
              Description
              <input
                name="description"
                defaultValue={editingPlan === "new" ? "" : editingPlan.description}
                required
                placeholder="For growing gyms that want full automation"
              />
            </label>
            <div className="form-row-2">
              <label className="field">
                Price (leave blank for Custom)
                <input
                  name="price"
                  type="number"
                  step="0.01"
                  min={0}
                  defaultValue={
                    editingPlan === "new" || editingPlan.price_cents == null
                      ? ""
                      : String(editingPlan.price_cents / 100)
                  }
                  placeholder="3999"
                />
              </label>
              <label className="field">
                Currency
                <input
                  name="currency"
                  maxLength={3}
                  defaultValue={editingPlan === "new" ? "INR" : editingPlan.currency}
                  required
                />
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                Billing Period
                <select
                  name="billing_period"
                  defaultValue={editingPlan === "new" ? "month" : editingPlan.billing_period || ""}
                >
                  <option value="month">Monthly (month)</option>
                  <option value="year">Yearly (year)</option>
                  <option value="">Custom / Enterprise</option>
                </select>
              </label>
              <label className="field">
                Member Limit Label
                <input
                  name="member_limit"
                  defaultValue={editingPlan === "new" ? "" : editingPlan.member_limit}
                  required
                  placeholder="Up to 500 members"
                />
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                CTA Button Label
                <input
                  name="cta_label"
                  defaultValue={editingPlan === "new" ? "Start 1 month free" : editingPlan.cta_label}
                  required
                />
              </label>
              <div className="form-row-2">
                <label className="field">
                  Trial Days
                  <input
                    name="trial_days"
                    type="number"
                    min={0}
                    max={365}
                    defaultValue={editingPlan === "new" ? 30 : editingPlan.trial_days}
                  />
                </label>
                <label className="field">
                  Display Order
                  <input
                    name="display_order"
                    type="number"
                    min={0}
                    defaultValue={editingPlan === "new" ? 0 : editingPlan.display_order}
                  />
                </label>
              </div>
            </div>
            <label className="field">
              Features (one per line)
              <textarea
                name="features"
                defaultValue={editingPlan === "new" ? "" : editingPlan.features.join("\n")}
                placeholder={"Owner + staff dashboard\nMember management\nQR attendance"}
              />
            </label>
            <div className="actions-row" style={{ gap: 20 }}>
              <label className="check-row">
                <input
                  type="checkbox"
                  name="is_popular"
                  defaultChecked={editingPlan === "new" ? false : editingPlan.is_popular}
                />
                Highlight as Most Popular
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  name="is_active"
                  defaultChecked={editingPlan === "new" ? true : editingPlan.is_active}
                />
                Publicly Active
              </label>
            </div>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setEditingPlan(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Save Platform Plan"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* Subscription Assignment Modal */}
      {editingSubGym ? (
        <Modal
          title={`Subscription — ${editingSubGym.name}`}
          subtitle="Assign or update the gym's SaaS subscription tier."
          onClose={() => setEditingSubGym(null)}
        >
          <form className="form-grid" onSubmit={handleSaveSubscription}>
            <label className="field">
              Platform Plan
              <select
                name="platform_plan_id"
                defaultValue={editingSubGym.subscription?.platform_plan_id || plans[0]?.id || ""}
                required
              >
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} ({formatMoney(plan.price_cents, plan.currency)})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Status
              <select name="status" defaultValue={editingSubGym.subscription?.status || "active"}>
                {(["trialing", "active", "past_due", "cancelled", "expired"] as const).map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={() => setEditingSubGym(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Updating…" : "Update Subscription"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {/* SaaS Software Invoices Modal */}
      {invoiceGym ? (
        <Modal
          title={`SaaS Billing & Invoices — ${invoiceGym.name}`}
          subtitle={`Unpaid dues: ${formatMoney(unpaidDuesCents)} · Visible immediately to the gym owner in Settings`}
          wide
          onClose={() => setInvoiceGym(null)}
        >
          <div className="form-grid">
            <form className="record-card form-grid" onSubmit={handleCreateInvoice}>
              <h3>Issue New SaaS Invoice</h3>
              <div className="form-row-2">
                <label className="field">
                  Billing Period
                  <input name="period" required placeholder="Nov 2026 – Dec 2026" />
                </label>
                <label className="field">
                  Amount ({invoiceGym.subscription?.currency || "INR"})
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    defaultValue={
                      invoiceGym.subscription?.amount_cents
                        ? String(invoiceGym.subscription.amount_cents / 100)
                        : ""
                    }
                    placeholder="3999"
                  />
                </label>
              </div>
              <div className="form-row-2">
                <label className="field">
                  Initial Status
                  <select name="status" defaultValue="unpaid">
                    <option value="unpaid">Unpaid (Due)</option>
                    <option value="paid">Paid</option>
                  </select>
                </label>
                <label className="field">
                  Due Date (optional)
                  <input name="due_date" type="date" />
                </label>
              </div>
              <label className="field">
                Notes (optional)
                <input name="notes" placeholder="UPI / Bank transfer reference or billing note" />
              </label>
              <input type="hidden" name="currency" value={invoiceGym.subscription?.currency || "INR"} />
              <div className="actions-row" style={{ justifyContent: "flex-end" }}>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <Plus size={14} /> {busy ? "Issuing…" : "Create Invoice"}
                </button>
              </div>
            </form>

            {invoicesLoading ? (
              <p className="muted">Loading software invoices…</p>
            ) : invoices.length === 0 ? (
              <EmptyState
                icon={<FileText size={24} />}
                title="No software invoices issued"
                description="Create an invoice above to track SaaS billing and dues for this gym."
              />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Period</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Issued</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => (
                      <tr key={inv.invoice_number}>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>{inv.invoice_number}</td>
                        <td>
                          <div className="cell-stack">
                            <strong>{inv.period}</strong>
                            {inv.notes ? <small>{inv.notes}</small> : null}
                          </div>
                        </td>
                        <td>
                          <strong>{formatMoney(inv.amount_cents, inv.currency)}</strong>
                        </td>
                        <td>
                          <Badge value={inv.status} />
                        </td>
                        <td>{formatDate(inv.issued_at)}</td>
                        <td>
                          <div className="actions-row">
                            {inv.status !== "paid" ? (
                              <button
                                type="button"
                                className="btn"
                                disabled={busy}
                                onClick={() => void handleUpdateInvoiceStatus(inv.invoice_number, "paid")}
                              >
                                <CheckCircle2 size={13} /> Mark Paid
                              </button>
                            ) : null}
                            {inv.status !== "void" ? (
                              <button
                                type="button"
                                className="btn btn-danger"
                                disabled={busy}
                                onClick={() => void handleUpdateInvoiceStatus(inv.invoice_number, "void")}
                              >
                                Void
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
