import type { ReactNode } from "react";
import {
  BarChart3,
  Bell,
  Building2,
  CreditCard,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Star,
  Sun,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import type { SectionRoute, User } from "../types";

export type NavGroup = {
  heading: string;
  items: Array<{
    route: SectionRoute;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }>;
};

export const SECTION_TITLES: Record<SectionRoute, string> = {
  overview: "Platform Overview",
  gyms: "Gyms & Tenant Activation",
  inquiries: "Gym Owner Inquiries",
  invitations: "Platform Invitations",
  subscriptions: "Subscriptions & Platform Plans",
  staff: "Staff & Platform Users",
  support: "Support & Compliance",
  reviews: "Ratings & Moderation",
  reports: "Analytics & Reports",
  notifications: "Notifications & Alerts",
  settings: "Settings, Security & Audit",
  profile: "Super Admin Profile",
};

export function buildNavGroups(counts: {
  gymsCount: number;
  newInquiriesCount: number;
  openSupportCount: number;
  unreadNotificationsCount: number;
}): NavGroup[] {
  return [
    {
      heading: "Platform",
      items: [
        { route: "overview", label: "Overview", icon: LayoutDashboard },
        { route: "gyms", label: "Gyms", icon: Building2, badge: counts.gymsCount || undefined },
        {
          route: "inquiries",
          label: "Inquiries",
          icon: Mail,
          badge: counts.newInquiriesCount || undefined,
        },
        { route: "invitations", label: "Invitations", icon: ShieldCheck },
      ],
    },
    {
      heading: "Operations",
      items: [
        { route: "subscriptions", label: "Subscriptions & Plans", icon: CreditCard },
        { route: "staff", label: "Staff & Users", icon: Users },
        {
          route: "support",
          label: "Support & Compliance",
          icon: LifeBuoy,
          badge: counts.openSupportCount || undefined,
        },
        { route: "reviews", label: "Ratings & Moderation", icon: Star },
        { route: "reports", label: "Reports", icon: BarChart3 },
      ],
    },
    {
      heading: "Administration",
      items: [
        {
          route: "notifications",
          label: "Notifications",
          icon: Bell,
          badge: counts.unreadNotificationsCount || undefined,
        },
        { route: "settings", label: "Settings & Audit", icon: Settings },
        { route: "profile", label: "Profile", icon: UserCircle },
      ],
    },
  ];
}

export function SuperAdminLayout({
  user,
  initials,
  activeSection,
  pageTitle,
  pageEyebrow,
  navGroups,
  unreadCount,
  dark,
  loading,
  mobileMenuOpen,
  onSetMobileMenuOpen,
  onNavigate,
  onToggleTheme,
  onRefresh,
  onOpenPublicSite,
  onLogout,
  children,
}: {
  user: User;
  initials: string;
  activeSection: SectionRoute;
  pageTitle?: string;
  pageEyebrow?: string;
  navGroups: NavGroup[];
  unreadCount: number;
  dark: boolean;
  loading: boolean;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (open: boolean) => void;
  onNavigate: (section: SectionRoute) => void;
  onToggleTheme: () => void;
  onRefresh: () => void;
  onOpenPublicSite: () => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  return (
    <div className="sa-root" data-sa-theme={dark ? "dark" : "light"}>
      <div className="sa-ambient-canvas" aria-hidden="true">
        <span className="sa-ambient-orb sa-ambient-orb-1" />
        <span className="sa-ambient-orb sa-ambient-orb-2" />
        <span className="sa-ambient-orb sa-ambient-orb-3" />
      </div>
      <div className="app-shell">
        <div
          className={`sidebar-backdrop ${mobileMenuOpen ? "open" : ""}`}
          onClick={() => onSetMobileMenuOpen(false)}
        />

        <aside className={`sidebar ${mobileMenuOpen ? "open" : ""}`} aria-label="Super Admin navigation">
          <div className="sidebar-brand">
            <div className="sidebar-brand-left">
              <span className="logo-badge">PF</span>
              <div>
                <b>PulseFit</b>
                <small>SUPER ADMIN</small>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              aria-label="Close navigation"
              onClick={() => onSetMobileMenuOpen(false)}
            >
              <X size={18} />
            </button>
          </div>

          <nav>
            {navGroups.map((group) => (
              <div key={group.heading}>
                <div className="nav-group-label">{group.heading}</div>
                <div className="nav-list">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.route;
                    return (
                      <button
                        key={item.route}
                        type="button"
                        className={`nav-item ${active ? "active" : ""}`}
                        aria-current={active ? "page" : undefined}
                        onClick={() => onNavigate(item.route)}
                      >
                        <span className="nav-item-main">
                          <Icon size={17} />
                          {item.label}
                        </span>
                        {item.badge ? <span className="nav-pill">{item.badge}</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="sidebar-footer">
            <button type="button" className="nav-item" onClick={onOpenPublicSite}>
              <span className="nav-item-main">
                <Globe size={17} />
                Public Website
              </span>
            </button>
            <button type="button" className="nav-item" onClick={onLogout}>
              <span className="nav-item-main">
                <LogOut size={17} />
                Sign out
              </span>
            </button>
          </div>
        </aside>

        <div className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="btn btn-icon mobile-menu-btn"
                aria-label="Open navigation"
                onClick={() => onSetMobileMenuOpen(true)}
              >
                <Menu size={18} />
              </button>
              <div>
                <p className="eyebrow">{pageEyebrow || "PULSEFIT CONTROL CENTER"}</p>
                <h1>{pageTitle || SECTION_TITLES[activeSection]}</h1>
              </div>
            </div>

            <div className="topbar-actions">
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Notifications"
                onClick={() => onNavigate("notifications")}
              >
                <Bell size={17} />
                {unreadCount > 0 ? <span className="icon-dot">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
              </button>
              <button
                type="button"
                className="btn btn-icon"
                aria-label={`Switch to ${dark ? "light" : "dark"} mode`}
                onClick={onToggleTheme}
              >
                {dark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Refresh data"
                disabled={loading}
                onClick={onRefresh}
              >
                <RefreshCw size={17} className={loading ? "spin" : ""} />
              </button>
              <button
                type="button"
                className="account-chip"
                onClick={() => onNavigate("profile")}
                aria-label="Super Admin profile"
              >
                <span className="account-avatar">{initials}</span>
                <span className="account-meta">
                  <b>{user.full_name}</b>
                  <small>{user.email}</small>
                </span>
              </button>
            </div>
          </header>

          <main className="page-body">{children}</main>
        </div>
      </div>
    </div>
  );
}
