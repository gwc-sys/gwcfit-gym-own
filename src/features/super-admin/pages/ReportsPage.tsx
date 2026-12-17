import { useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  Clock,
  CreditCard,
  Download,
  Search,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge, EmptyState, MetricCard } from "../components/ui";
import type { PlatformReport } from "../types";
import { buildCsv, downloadCsvFile } from "../utils/csv";
import { formatMoney } from "../utils/format";

export function ReportsPage({
  report,
  months,
  onChangeMonths,
}: {
  report: PlatformReport | null;
  months: number;
  onChangeMonths: (nextMonths: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"revenue" | "saas" | "members" | "rating" | "name">("revenue");

  const sortedGyms = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    const filtered = report.gyms.filter((g) => !q || g.gym_name.toLowerCase().includes(q));
    return [...filtered].sort((a, b) => {
      if (sortBy === "revenue") return b.revenue_cents - a.revenue_cents;
      if (sortBy === "saas") return (b.saas_amount_cents ?? 0) - (a.saas_amount_cents ?? 0);
      if (sortBy === "members") return b.members - a.members;
      if (sortBy === "rating") return (b.average_rating ?? 0) - (a.average_rating ?? 0);
      return a.gym_name.localeCompare(b.gym_name);
    });
  }, [report, search, sortBy]);

  if (!report) {
    return (
      <section className="panel">
        <EmptyState
          icon={<BarChart3 size={28} />}
          title="No analytics available yet"
          description="Platform analytics will appear once data loads from the backend."
        />
      </section>
    );
  }

  const maxMonthly = Math.max(...report.revenue_by_month.map((item) => item.revenue_cents), 1);
  const maxGymRev = Math.max(...report.gyms.map((item) => item.revenue_cents), 1);

  const handleExportCsv = () => {
    const csv = buildCsv(
      [
        "Gym Name",
        "Status",
        "SaaS Plan",
        "Subscription Status",
        "SaaS Plan Rate (INR)",
        "Members",
        "Tenant Member GMV (INR)",
        "Avg Rating",
        "Reviews",
      ],
      sortedGyms.map((row) => [
        row.gym_name,
        row.status,
        row.saas_plan_name || "Unassigned",
        row.subscription_status || "inactive",
        ((row.saas_amount_cents ?? 0) / 100).toFixed(2),
        row.members,
        (row.revenue_cents / 100).toFixed(2),
        row.average_rating ?? 0,
        row.review_count ?? 0,
      ]),
    );
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`pulsefit-platform-report-${stamp}.csv`, csv);
  };

  return (
    <>
      {/* PulseFit SaaS Revenue & Growth KPIs */}
      <div className="metrics-grid">
        <MetricCard
          label="PulseFit SaaS MRR"
          value={formatMoney(report.saas_mrr_cents ?? 0)}
          sub={`Collected ${formatMoney(report.saas_collected_cents_total ?? 0)} · Dues ${formatMoney(report.saas_dues_cents_total ?? 0)}`}
          icon={<TrendingUp size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Tenant Member GMV"
          value={formatMoney(report.revenue_cents_total)}
          sub={`This month across gyms: ${formatMoney(report.revenue_cents_this_month)}`}
          icon={<CreditCard size={20} />}
          tone="green"
        />
        <MetricCard
          label="Trial Conversion Rate"
          value={`${(report.trial_conversion_rate ?? 0).toFixed(1)}%`}
          sub={`${report.free_trial_gyms} active trials · ${report.expiring_soon_gyms ?? 0} expiring in 7d`}
          icon={<TrendingUp size={20} />}
          tone="blue"
        />
        <MetricCard
          label="Platform Rating & Footprint"
          value={
            report.total_reviews
              ? `${(report.average_platform_rating ?? 0).toFixed(1)} ★`
              : `${report.total_gyms} Gyms`
          }
          sub={`${report.total_reviews ?? 0} reviews · ${report.active_gyms} active gyms · ${report.total_members} members`}
          icon={report.total_reviews ? <Star size={20} /> : <Building2 size={20} />}
          tone="amber"
        />
      </div>

      {/* Secondary operational breakdown */}
      <div className="metrics-grid">
        <MetricCard
          label="Gyms Breakdown"
          value={report.total_gyms}
          sub={`${report.active_gyms} active · ${report.free_trial_gyms} trial · ${report.suspended_gyms} suspended`}
          icon={<Building2 size={20} />}
          tone="accent"
        />
        <MetricCard
          label="Owners & Staff"
          value={report.total_gym_owners + report.total_trainers + report.total_staff}
          sub={`${report.total_gym_owners} owners · ${report.total_trainers} trainers · ${report.total_staff} staff`}
          icon={<Users size={20} />}
          tone="blue"
        />
        <MetricCard
          label="Expiring Within 7 Days"
          value={report.expiring_soon_gyms ?? 0}
          sub="Trials or paid renewals approaching"
          icon={<Clock size={20} />}
          tone={(report.expiring_soon_gyms ?? 0) > 0 ? "red" : "green"}
        />
        <MetricCard
          label="Unpaid SaaS Dues"
          value={formatMoney(report.saas_dues_cents_total ?? 0)}
          sub="Open software invoices across gyms"
          icon={<CreditCard size={20} />}
          tone={(report.saas_dues_cents_total ?? 0) > 0 ? "red" : "green"}
        />
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Monthly Tenant Member GMV ({months} Months)</h2>
            <p>Paid member membership payments aggregated across all PulseFit gyms</p>
          </div>
          <div className="actions-row">
            <div className="filter-pills">
              {[3, 6, 12].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`pill ${months === option ? "active" : ""}`}
                  onClick={() => onChangeMonths(option)}
                >
                  {option}M
                </button>
              ))}
            </div>
            <strong>{formatMoney(report.revenue_cents_this_month)} this month</strong>
          </div>
        </div>

        {report.revenue_by_month.length === 0 ? (
          <EmptyState title="No monthly revenue data yet" description="Paid transactions will populate this chart." />
        ) : (
          <div className="chart">
            {report.revenue_by_month.map((point) => (
              <div className="chart-col" key={point.period}>
                <b>{formatMoney(point.revenue_cents)}</b>
                <span
                  className="chart-bar"
                  style={{ height: `${Math.max(8, (point.revenue_cents / maxMonthly) * 165)}px` }}
                />
                <small>{point.period}</small>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Tenant Gym Performance (SaaS & Member GMV)</h2>
            <p>Compare SaaS tier, membership volume, member GMV, and public ratings per gym</p>
          </div>
          <div className="actions-row">
            <div className="search-box">
              <Search size={15} />
              <input
                placeholder="Filter gyms…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <select
              aria-label="Sort report"
              className="sa-select"
              value={sortBy}
              onChange={(event) =>
                setSortBy(event.target.value as "revenue" | "saas" | "members" | "rating" | "name")
              }
            >
              <option value="revenue">Highest Member GMV</option>
              <option value="saas">Highest SaaS Plan</option>
              <option value="members">Most Members</option>
              <option value="rating">Highest Rating</option>
              <option value="name">Name A–Z</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        {sortedGyms.length === 0 ? (
          <EmptyState title="No gyms in report" description="Try clearing the search filter." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Gym</th>
                  <th>Status</th>
                  <th>SaaS Plan</th>
                  <th>Members</th>
                  <th>Rating</th>
                  <th>Member GMV</th>
                  <th style={{ width: 160 }}>GMV Share</th>
                </tr>
              </thead>
              <tbody>
                {sortedGyms.map((row) => (
                  <tr key={row.gym_id}>
                    <td>
                      <strong>{row.gym_name}</strong>
                    </td>
                    <td>
                      <Badge value={row.status} />
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span>{row.saas_plan_name || "Unassigned"}</span>
                        <small>{formatMoney(row.saas_amount_cents ?? 0)}</small>
                      </div>
                    </td>
                    <td>{row.members}</td>
                    <td>
                      {row.review_count ? `${(row.average_rating ?? 0).toFixed(1)}★ (${row.review_count})` : "—"}
                    </td>
                    <td>
                      <strong>{formatMoney(row.revenue_cents)}</strong>
                    </td>
                    <td>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${Math.round((row.revenue_cents / maxGymRev) * 100)}%` }}
                        />
                      </div>
                    </td>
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
