import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { RequireAuth, useRole } from './state/auth';
import { navAllowed, usePermissions } from './state/permissions';
import { AppShell } from './components/layout/AppShell';
import { navItems } from './components/layout/navConfig';
import { EmptyState, PageContainer } from './components/ui/blocks';
import ComponentsPage from './pages/ComponentsPage';
import DashboardPage from './pages/DashboardPage';
import InvoicesPage from './pages/InvoicesPage';
import BillsPage from './pages/BillsPage';
import ReportsPage from './pages/ReportsPage';
import FranchiseReportDetailPage from './pages/FranchiseReportDetailPage';
import SettingsPage from './pages/SettingsPage';
import LoginPage from './pages/LoginPage';

/** Placeholder for unknown routes. */
function ComingSoon() {
  const { pathname } = useLocation();
  const item = navItems.find((n) => n.path !== '/' && pathname.startsWith(n.path));
  return (
    <AppShell crumbs={[{ label: item?.label ?? 'Page' }]}>
      <PageContainer>
        <EmptyState
          title={`${item?.label ?? 'This page'} isn't designed yet`}
          description="Baseline shell only. Build this screen from the component set."
        />
      </PageContainer>
    </AppShell>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<RequireAuth><Allowed page="dashboard"><DashboardPage /></Allowed></RequireAuth>} />
      <Route path="/invoices" element={<RequireAuth><Allowed page="invoices"><InvoicesPage /></Allowed></RequireAuth>} />
      <Route path="/bills" element={<RequireAuth><NotForAccountant><Allowed page="bills"><BillsPage /></Allowed></NotForAccountant></RequireAuth>} />
      <Route path="/reports" element={<RequireAuth><Allowed page="reports"><ReportsPage /></Allowed></RequireAuth>} />
      <Route path="/reports/:franchiseId" element={<RequireAuth><Allowed page="reports"><FranchiseReportDetailPage /></Allowed></RequireAuth>} />
      <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
      <Route path="/components" element={<RequireAuth><ComponentsPage /></RequireAuth>} />
      <Route path="*" element={<RequireAuth><ComingSoon /></RequireAuth>} />
    </Routes>
  );
}

/**
 * Opens a page only when the role's permissions allow it (Settings → Roles & permissions); otherwise goes to the
 * first page the role can open, or says there is none.
 */
function Allowed({ page, children }: { page: string; children: ReactNode }) {
  const { can } = usePermissions();
  if (navAllowed(page, can)) return <>{children}</>;
  const first = navItems.find((n) => n.id !== 'settings' && navAllowed(n.id, can));
  if (first) return <Navigate to={first.path} replace />;
  return (
    <AppShell crumbs={[{ label: 'No access' }]}>
      <PageContainer>
        <EmptyState title="No access" description="Your role has no pages open to it. Ask an administrator to update your permissions." />
      </PageContainer>
    </AppShell>
  );
}

/** The accountant's bills live in FAS (payments view), so pages built for bill sync send him there. */
function NotForAccountant({ children }: { children: ReactNode }) {
  return useRole() === 'accountant' ? <Navigate to="/invoices" replace /> : <>{children}</>;
}
