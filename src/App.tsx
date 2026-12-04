import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { RequireAuth, useRole } from './state/auth';
import { AppShell } from './components/layout/AppShell';
import { navItems } from './components/layout/navConfig';
import { EmptyState, PageContainer } from './components/ui/blocks';
import ComponentsPage from './pages/ComponentsPage';
import DashboardPage from './pages/DashboardPage';
import InvoicesPage from './pages/InvoicesPage';
import BillsPage from './pages/BillsPage';
import ReportsPage from './pages/ReportsPage';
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
      <Route path="/" element={<RequireAuth><DashboardPage /></RequireAuth>} />
      <Route path="/invoices" element={<RequireAuth><InvoicesPage /></RequireAuth>} />
      <Route path="/bills" element={<RequireAuth><NotForAccountant><BillsPage /></NotForAccountant></RequireAuth>} />
      <Route path="/reports" element={<RequireAuth><ReportsPage /></RequireAuth>} />
      <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
      <Route path="/components" element={<RequireAuth><ComponentsPage /></RequireAuth>} />
      <Route path="*" element={<RequireAuth><ComingSoon /></RequireAuth>} />
    </Routes>
  );
}

/** The accountant's bills live in FAS (payments view), so pages built for bill sync send him there. */
function NotForAccountant({ children }: { children: ReactNode }) {
  return useRole() === 'accountant' ? <Navigate to="/invoices" replace /> : <>{children}</>;
}
