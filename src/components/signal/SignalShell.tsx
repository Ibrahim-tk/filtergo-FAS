import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import { PolishProvider } from '../../theme/polish';
import { SignalHeader, type SignalNavItem } from './SignalHeader';
import { SignalBreadcrumbs, type SignalCrumb } from './SignalBreadcrumbs';
import { sg, sgSize } from './signalTokens';

/** Height of the sticky header + breadcrumb bar on wide screens. */
export const SIGNAL_CHROME_HEIGHT = sgSize.headerHeight + sgSize.breadcrumbHeight;

/**
 * Signal platform page frame: sticky header and filter breadcrumb, then an optional grey left panel beside the page.
 * The page scrolls as a whole; the left panel stays in place.
 */
export function SignalShell({ active, crumbs = [], side, menuExtra, children }: { active?: SignalNavItem; crumbs?: SignalCrumb[]; side?: ReactNode; menuExtra?: ReactNode; children: ReactNode }) {
  // Without breadcrumbs the bar is left out, and the left panel sits right under the header.
  const chrome = crumbs.length ? SIGNAL_CHROME_HEIGHT : sgSize.headerHeight;
  return (
    <PolishProvider on>
      {/* Wide screens: exactly the screen height; only the page's own table scrolls. */}
      <Box sx={{ minHeight: '100dvh', height: { md: '100dvh' }, display: 'flex', flexDirection: 'column', bgcolor: sg.paper, fontFamily: 'Inter, sans-serif' }}>
        <Box sx={{ position: 'sticky', top: 0, zIndex: 30 }}>
          <SignalHeader active={active} menuExtra={menuExtra} />
          {crumbs.length > 0 && <SignalBreadcrumbs crumbs={crumbs} />}
        </Box>
        <Box sx={{ flex: 1, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, minWidth: 0, minHeight: 0 }}>
          {side && (
            <Box
              component="aside"
              sx={{
                width: { md: sgSize.panelWidth },
                flexShrink: 0,
                bgcolor: sg.panel,
                borderRight: { md: `1px solid ${sg.line}` },
                borderBottom: { xs: `1px solid ${sg.line}`, md: 'none' },
                position: { md: 'sticky' },
                top: { md: chrome },
                alignSelf: { md: 'flex-start' },
                height: { md: `calc(100dvh - ${chrome}px)` },
                overflowY: { md: 'auto' },
              }}
            >
              {side}
            </Box>
          )}
          <Box component="main" sx={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflowY: { xs: 'visible', md: 'auto' } }}>
            {children}
          </Box>
        </Box>
      </Box>
    </PolishProvider>
  );
}
