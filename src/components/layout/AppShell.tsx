import { useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar, type Platform } from './Sidebar';
import { TopBar, type Crumb } from './TopBar';
import { navItems } from './navConfig';
import { isPolishedLayout, useLayoutVariant } from './LayoutVariantToggle';
import { PolishProvider } from '../../theme/polish';
import { useRole } from '../../state/auth';
import { navAllowed, usePermissions } from '../../state/permissions';

type AppShellProps = {
  crumbs: Crumb[];
  /** Override which sidebar item is highlighted (defaults to the current route). */
  activeNavId?: string;
  topBarActions?: ReactNode;
  children: ReactNode;
};

/** Sidebar + TopBar + scrollable content. Every FAS page renders inside this. */
export function AppShell({ crumbs, activeNavId, topBarActions, children }: AppShellProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [platform, setPlatform] = useState<Platform>('web');
  // Franchise accounts see only FAS in the rail.
  // Roles & permissions decide which pages show; franchise accounts never get Settings in the rail.
  const { can } = usePermissions();
  const role = useRole();
  const items = navItems.filter((n) => navAllowed(n.id, can) && (role !== 'franchise' || n.id === 'invoices'));

  const routeMatch = [...navItems]
    .sort((a, b) => b.path.length - a.path.length)
    .find((n) => (n.path === '/' ? pathname === '/' : pathname.startsWith(n.path)));
  const active = navItems.find((n) => n.id === (activeNavId ?? routeMatch?.id));
  // Design-audit theme: Invoices layouts D and E, Bills, Reports, Settings and the Dashboard.
  const [layout] = useLayoutVariant();
  const polished = (isPolishedLayout(layout) && pathname.startsWith('/invoices')) || ['/bills', '/reports', '/settings'].some((p) => pathname.startsWith(p)) || pathname === '/';

  return (
    <PolishProvider on={polished}>
    <Box sx={{ display: 'flex', height: '100dvh', overflow: 'hidden', bgcolor: 'background.default' }}>
      <Sidebar
        items={items}
        activeId={active?.id}
        onNavigate={(item) => navigate(item.path)}
        platform={platform}
        onPlatformChange={setPlatform}
      />
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <TopBar icon={active?.icon} crumbs={crumbs} actions={topBarActions} hasNotifications />
        <Box component="main" sx={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
          <Box
            sx={
              platform === 'mob'
                ? { maxWidth: 390, mx: 'auto', minHeight: '100%', width: '100%', borderInline: 1, borderColor: 'divider', display: 'flex', flexDirection: 'column', flex: 1 }
                : { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }
            }
          >
            {children}
          </Box>
        </Box>
      </Box>
    </Box>
    </PolishProvider>
  );
}
