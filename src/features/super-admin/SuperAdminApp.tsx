import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import {
  parseSuperAdminGymId,
  parseSuperAdminSection,
  superAdminGymDetailPath,
  superAdminSectionToPath,
} from "../../auth/routePolicy";
import { useNavigation } from "../../routes/router";
import { useTheme } from "../../shared/theme";
import { Notice } from "./components/ui";
import { useSuperAdminLiveNotifications } from "./hooks/useSuperAdminLiveNotifications";
import { buildNavGroups, SECTION_TITLES, SuperAdminLayout } from "./layouts/SuperAdminLayout";
import { GymDetailPage } from "./pages/GymDetailPage";
import { GymsPage } from "./pages/GymsPage";
import { InquiriesPage } from "./pages/InquiriesPage";
import { InvitationsPage } from "./pages/InvitationsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ReportsPage } from "./pages/ReportsPage";
import { ReviewsPage } from "./pages/ReviewsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StaffPage } from "./pages/StaffPage";
import { SubscriptionsPage } from "./pages/SubscriptionsPage";
import { SupportPage } from "./pages/SupportPage";
import { api } from "./services/api";
import "./styles/super-admin.css";
import type {
  AppNotification,
  AuditLogEntry,
  DeletionRequest,
  DeliveryReviewItem,
  DeveloperGym,
  GymInquiry,
  Invitation,
  LoginEvent,
  ManagedUser,
  NotificationPreference,
  PlatformPlan,
  PlatformReport,
  PlatformReview,
  PlatformSettings,
  SectionRoute,
  SuperAdminSupportTicket,
  UserRoleCounts,
} from "./types";
import { errorMessage } from "./utils/format";

type PlatformData = {
  gyms: DeveloperGym[];
  freeTrials: DeveloperGym[];
  inquiries: GymInquiry[];
  invitations: Invitation[];
  plans: PlatformPlan[];
  users: ManagedUser[];
  userCounts: UserRoleCounts | null;
  report: PlatformReport | null;
  loginEvents: LoginEvent[];
  auditLogs: AuditLogEntry[];
  notifications: AppNotification[];
  notificationPreferences: NotificationPreference[];
  deliveries: DeliveryReviewItem[];
  supportTickets: SuperAdminSupportTicket[];
  deletionRequests: DeletionRequest[];
  reviews: PlatformReview[];
  platformSettings: PlatformSettings | null;
};

const emptyData: PlatformData = {
  gyms: [],
  freeTrials: [],
  inquiries: [],
  invitations: [],
  plans: [],
  users: [],
  userCounts: null,
  report: null,
  loginEvents: [],
  auditLogs: [],
  notifications: [],
  notificationPreferences: [],
  deliveries: [],
  supportTickets: [],
  deletionRequests: [],
  reviews: [],
  platformSettings: null,
};

export function SuperAdminApp() {
  const { session, logout } = useAuth();
  const { pathname, navigate } = useNavigation();
  const { resolvedTheme, toggleLightDark } = useTheme();

  const activeSection = useMemo(() => parseSuperAdminSection(pathname), [pathname]);
  const selectedGymId = useMemo(() => parseSuperAdminGymId(pathname), [pathname]);
  const dark = resolvedTheme === "dark";

  const [data, setData] = useState<PlatformData>(emptyData);
  const [reportMonths, setReportMonths] = useState<number>(6);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const token = session?.tokens.access_token || "";
  const selectedGym = useMemo(
    () => (selectedGymId ? data.gyms.find((item) => item.id === selectedGymId) ?? null : null),
    [data.gyms, selectedGymId],
  );

  // Canonicalize /super-admin or /super-admin/overview -> /super-admin/dashboard (preserving /super-admin/gyms/:id)
  useEffect(() => {
    const canonicalPath = selectedGymId
      ? superAdminGymDetailPath(selectedGymId)
      : superAdminSectionToPath(activeSection);
    if (pathname !== canonicalPath) {
      navigate(canonicalPath, { replace: true, scroll: false });
    }
  }, [activeSection, selectedGymId, pathname, navigate]);

  useEffect(() => {
    const originalTitle = document.title;
    const titlePrefix = selectedGymId
      ? selectedGym?.name || "Gym Tenant Details"
      : SECTION_TITLES[activeSection];
    document.title = `${titlePrefix} | PulseFit Super Admin`;
    return () => {
      document.title = originalTitle;
    };
  }, [activeSection, selectedGymId, selectedGym?.name]);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError("");
    try {
      const [
        gyms,
        freeTrials,
        inquiries,
        invitations,
        plans,
        users,
        userCounts,
        report,
        loginEvents,
        auditLogs,
        notifications,
        notificationPreferences,
        deliveries,
        supportTickets,
        deletionRequests,
        reviews,
        platformSettings,
      ] = await Promise.all([
        api.gyms(token),
        api.freeTrials(token).catch(() => []),
        api.inquiries(token),
        api.invitations(token),
        api.plans(token),
        api.users(token),
        api.userCounts(token).catch(() => null),
        api.report(token, reportMonths),
        api.loginEvents(token).catch(() => []),
        api.auditLogs(token).catch(() => []),
        api.notifications(token).catch(() => []),
        api.notificationPreferences(token).catch(() => []),
        api.deliveryReview(token).catch(() => []),
        api.supportTickets(token).catch(() => []),
        api.deletionRequests(token).catch(() => []),
        api.reviews(token).catch(() => []),
        api.platformSettings(token).catch(() => null),
      ]);
      setData({
        gyms,
        freeTrials,
        inquiries,
        invitations,
        plans,
        users,
        userCounts,
        report,
        loginEvents,
        auditLogs,
        notifications,
        notificationPreferences,
        deliveries,
        supportTickets,
        deletionRequests,
        reviews,
        platformSettings,
      });
    } catch (err) {
      setLoadError(`Error: ${errorMessage(err, "Unable to load platform data.")}`);
    } finally {
      setLoading(false);
    }
  }, [token, reportMonths]);

  const refreshNotificationsOnly = useCallback(() => {
    if (!token) return;
    void Promise.all([
      api.notifications(token).catch(() => null),
      api.supportTickets(token).catch(() => null),
      api.deletionRequests(token).catch(() => null),
    ]).then(([notifications, supportTickets, deletionRequests]) => {
      setData((prev) => ({
        ...prev,
        ...(notifications ? { notifications } : {}),
        ...(supportTickets ? { supportTickets } : {}),
        ...(deletionRequests ? { deletionRequests } : {}),
      }));
    });
  }, [token]);

  useSuperAdminLiveNotifications(token, refreshNotificationsOnly);

  useEffect(() => {
    if (token) {
      void loadAll();
    } else {
      setData(emptyData);
    }
  }, [token, loadAll]);

  const initials = useMemo(() => {
    if (!session) return "SA";
    return (
      session.user.full_name
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase() || "SA"
    );
  }, [session]);

  const unreadCount = useMemo(
    () => data.notifications.filter((n) => n.status === "unread").length,
    [data.notifications],
  );

  const openSupportCount = useMemo(() => {
    const openTickets = data.supportTickets.filter(
      (t) => !["resolved", "closed"].includes(t.status.toLowerCase()),
    ).length;
    const pendingDeletions = data.deletionRequests.filter(
      (d) => d.status === "pending_compliance_review",
    ).length;
    return openTickets + pendingDeletions;
  }, [data.supportTickets, data.deletionRequests]);

  const navGroups = useMemo(
    () =>
      buildNavGroups({
        gymsCount: data.gyms.length,
        newInquiriesCount: data.inquiries.filter((q) => q.status === "new").length,
        openSupportCount,
        unreadNotificationsCount: unreadCount,
      }),
    [data.gyms.length, data.inquiries, openSupportCount, unreadCount],
  );

  const handleNav = useCallback(
    (section: SectionRoute) => {
      navigate(superAdminSectionToPath(section));
      setMobileMenuOpen(false);
    },
    [navigate],
  );

  const handleOpenGymSite = useCallback(
    (gymId: string, edit = false) => {
      navigate(`/gyms/${encodeURIComponent(gymId)}${edit ? "?edit=1" : ""}`);
    },
    [navigate],
  );

  const handleSelectGym = useCallback(
    (gymId: string) => {
      navigate(superAdminGymDetailPath(gymId));
      setMobileMenuOpen(false);
    },
    [navigate],
  );

  const handleLogout = useCallback(() => {
    setData(emptyData);
    void logout().then(() => {
      navigate("/login", { replace: true });
    });
  }, [logout, navigate]);

  if (!session || session.user.role !== "super_admin") {
    return null;
  }

  return (
    <SuperAdminLayout
      user={session.user}
      initials={initials}
      activeSection={activeSection}
      pageEyebrow={selectedGymId ? "GYMS & TENANT ACTIVATION" : undefined}
      pageTitle={selectedGymId ? selectedGym?.name || "Gym Tenant Details" : undefined}
      navGroups={navGroups}
      unreadCount={unreadCount}
      dark={dark}
      loading={loading}
      mobileMenuOpen={mobileMenuOpen}
      onSetMobileMenuOpen={setMobileMenuOpen}
      onNavigate={handleNav}
      onToggleTheme={toggleLightDark}
      onRefresh={() => void loadAll()}
      onOpenPublicSite={() => navigate("/")}
      onLogout={handleLogout}
    >
      <Notice message={loadError} onDismiss={() => setLoadError("")} />

      {activeSection === "overview" ? (
        <OverviewPage
          gyms={data.gyms}
          inquiries={data.inquiries}
          freeTrials={data.freeTrials}
          report={data.report}
          notifications={data.notifications}
          supportTickets={data.supportTickets}
          deletionRequests={data.deletionRequests}
          onNavigate={handleNav}
        />
      ) : null}

      {activeSection === "gyms" ? (
        selectedGymId ? (
          <GymDetailPage
            gymId={selectedGymId}
            gym={selectedGym}
            loadingGyms={loading}
            plans={data.plans}
            token={token}
            reload={loadAll}
            onBack={() => handleNav("gyms")}
            onOpenGymSite={handleOpenGymSite}
          />
        ) : (
          <GymsPage
            gyms={data.gyms}
            token={token}
            reload={loadAll}
            onSelectGym={handleSelectGym}
            onOpenGymSite={handleOpenGymSite}
          />
        )
      ) : null}

      {activeSection === "inquiries" ? (
        <InquiriesPage inquiries={data.inquiries} plans={data.plans} token={token} reload={loadAll} />
      ) : null}

      {activeSection === "invitations" ? (
        <InvitationsPage invitations={data.invitations} token={token} reload={loadAll} />
      ) : null}

      {activeSection === "subscriptions" ? (
        <SubscriptionsPage
          plans={data.plans}
          gyms={data.gyms}
          freeTrials={data.freeTrials}
          token={token}
          reload={loadAll}
        />
      ) : null}

      {activeSection === "staff" ? (
        <StaffPage
          users={data.users}
          userCounts={data.userCounts}
          gyms={data.gyms}
          token={token}
          reload={loadAll}
        />
      ) : null}

      {activeSection === "support" ? (
        <SupportPage
          tickets={data.supportTickets}
          deletionRequests={data.deletionRequests}
          token={token}
          reload={loadAll}
        />
      ) : null}

      {activeSection === "reviews" ? (
        <ReviewsPage reviews={data.reviews} gyms={data.gyms} token={token} reload={loadAll} />
      ) : null}

      {activeSection === "reports" ? (
        <ReportsPage report={data.report} months={reportMonths} onChangeMonths={setReportMonths} />
      ) : null}

      {activeSection === "notifications" ? (
        <NotificationsPage
          notifications={data.notifications}
          deliveries={data.deliveries}
          preferences={data.notificationPreferences}
          gyms={data.gyms}
          token={token}
          reload={loadAll}
          onNavigate={handleNav}
        />
      ) : null}

      {activeSection === "settings" ? (
        <SettingsPage
          dark={dark}
          onToggleTheme={toggleLightDark}
          platformSettings={data.platformSettings}
          loginEvents={data.loginEvents}
          auditLogs={data.auditLogs}
          token={token}
          reload={loadAll}
        />
      ) : null}

      {activeSection === "profile" ? <ProfilePage user={session.user} /> : null}
    </SuperAdminLayout>
  );
}

export default SuperAdminApp;
