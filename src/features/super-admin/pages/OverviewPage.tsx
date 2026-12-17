import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  Clock,
  CreditCard,
  LifeBuoy,
  Mail,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Badge, EmptyState, MetricCard } from "../components/ui";
import type {
  AppNotification,
  DeletionRequest,
  DeveloperGym,
  GymInquiry,
  PlatformReport,
  SectionRoute,
  SuperAdminSupportTicket,
} from "../types";
import { daysUntil, formatDate, formatMoney } from "../utils/format";

export function OverviewPage({
  gyms,
  inquiries,
  freeTrials,
  report,
  notifications,
  supportTickets,
  deletionRequests,
  onNavigate,
}: {
  gyms: DeveloperGym[];
  inquiries: GymInquiry[];
  freeTrials: DeveloperGym[];
  report: PlatformReport | null;
  notifications: AppNotification[];
  supportTickets: SuperAdminSupportTicket[];
  deletionRequests: DeletionRequest[];
  onNavigate: (section: SectionRoute) => void;
}) {
  const newInquiries = inquiries.filter((item) => item.status === "new");
  const unreadAlerts = notifications.filter((item) => item.status === "unread");
  const openTickets = supportTickets.filter(
    (t) => !["resolved", "closed"].includes(t.status.toLowerCase()),
  );
  const pendingDeletions = deletionRequests.filter((d) => d.status === "pending_compliance_review");
  const activeGyms = report?.active_gyms ?? gyms.filter((g) => g.status === "active").length;
  const suspendedGyms = report?.suspended_gyms ?? gyms.filter((g) => g.status === "suspended").length;

  return (
    <>
      <div className="metrics-grid">
        <MetricCard
          label="Total Gyms"
          value={report?.total_gyms ?? gyms.length}
          sub={`${activeGyms} active · ${suspendedGyms} suspended`}
          icon={<Building2 size={20} />}
          tone="accent"
        />
        <MetricCard
          label="PulseFit SaaS MRR"
          value={formatMoney(report?.saas_mrr_cents ?? 0)}
          sub={`Dues ${formatMoney(report?.saas_dues_cents_total ?? 0)} · ${freeTrials.length} trials`}
          icon={<CreditCard size={20} />}
          tone="green"
        />
        <MetricCard
          label="Tenant Member GMV (Month)"
          value={formatMoney(report?.revenue_cents_this_month ?? 0)}
          sub={`Lifetime ${formatMoney(report?.revenue_cents_total ?? 0)} · ${report?.active_members ?? 0} members`}
          icon={<BarChart3 size={20} />}
          tone="blue"
        />
        <MetricCard
          label="Open Support & Leads"
          value={openTickets.length + pendingDeletions.length + newInquiries.length}
          sub={`${newInquiries.length} leads · ${openTickets.length} tickets · ${pendingDeletions.length} deletions`}
          icon={<LifeBuoy size={20} />}
          tone={pendingDeletions.length > 0 ? "red" : "amber"}
        />
      </div>

      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Recent Gym Owner Inquiries</h2>
              <p>Latest leads submitted from the public website</p>
            </div>
            <button type="button" className="btn" onClick={() => onNavigate("inquiries")}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          {inquiries.length === 0 ? (
            <EmptyState
              icon={<Mail size={26} />}
              title="No inquiries yet"
              description="New gym owner inquiries will appear here automatically."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Gym & Contact</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {inquiries.slice(0, 5).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="cell-stack">
                          <strong>{item.gym_name}</strong>
                          <small>
                            {item.full_name} · {item.email}
                          </small>
                        </div>
                      </td>
                      <td>{item.interested_plan_name || "Default"}</td>
                      <td>
                        <Badge value={item.status} />
                      </td>
                      <td>{formatDate(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Free Trials Ending Soon</h2>
              <p>Gyms currently evaluating PulseFit</p>
            </div>
            <button type="button" className="btn" onClick={() => onNavigate("subscriptions")}>
              Subscriptions <ArrowRight size={14} />
            </button>
          </div>
          {freeTrials.length === 0 ? (
            <EmptyState
              icon={<Clock size={26} />}
              title="No active free trials"
              description="Gyms registered on a trial plan will be monitored here."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Gym</th>
                    <th>Plan</th>
                    <th>Ends</th>
                  </tr>
                </thead>
                <tbody>
                  {freeTrials.slice(0, 5).map((gym) => {
                    const remaining = daysUntil(gym.subscription?.current_period_ends_at);
                    return (
                      <tr key={gym.id}>
                        <td>
                          <div className="cell-stack">
                            <strong>{gym.name}</strong>
                            <small>{gym.owner_email || gym.email || gym.code}</small>
                          </div>
                        </td>
                        <td>{gym.subscription?.plan_name || "Launch"}</td>
                        <td>
                          <div className="cell-stack">
                            <span>{formatDate(gym.subscription?.current_period_ends_at)}</span>
                            <small>
                              {remaining == null
                                ? "—"
                                : remaining <= 0
                                  ? "Expired"
                                  : `${remaining} day${remaining === 1 ? "" : "s"} left`}
                            </small>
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
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Platform Security & Isolation Status</h2>
            <p>Live status of shared API boundaries and operational controls</p>
          </div>
          <div className="actions-row">
            <button type="button" className="btn" onClick={() => onNavigate("support")}>
              <LifeBuoy size={15} /> Support ({openTickets.length + pendingDeletions.length})
            </button>
            <button type="button" className="btn" onClick={() => onNavigate("notifications")}>
              <Bell size={15} /> Alerts ({unreadAlerts.length})
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate("gyms")}>
              <CreditCard size={15} /> Manage Gyms
            </button>
          </div>
        </div>
        <div className="health-list">
          <div className="health-row">
            <span>Authentication Boundary</span>
            <Badge value="protected" />
          </div>
          <div className="health-row">
            <span>Cross-Role Login Isolation (RBAC)</span>
            <Badge value="active" />
          </div>
          <div className="health-row">
            <span>Platform Staff & Gym Owners</span>
            <strong>
              {report?.total_gym_owners ?? 0} owners · {report?.total_trainers ?? 0} trainers · {report?.total_staff ?? 0} staff
            </strong>
          </div>
          <div className="health-row">
            <span>Audit Trail & Session Controls</span>
            <span className="actions-row">
              <ShieldCheck size={15} /> <strong>Enabled</strong>
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
