import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import type { SxProps, Theme } from '@mui/material/styles';
import { colors } from '../../theme/tokens';

/**
 * Hairline dashboard grid (payment-portal DashboardGrid): white cells with 32/24 padding,
 * separated by #E6E6E7 rules instead of floating cards.
 */
export function GridRow({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Box
      sx={[
        { display: 'flex', flexDirection: { xs: 'column', md: 'row' }, borderBottom: `1px solid ${colors.line}` },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

export function GridCell({ children, flex = 1, last, sx }: { children: ReactNode; flex?: number; last?: boolean; sx?: SxProps<Theme> }) {
  return (
    <Box
      sx={[
        {
          flex,
          minWidth: 0,
          px: 4,
          py: 3,
          borderRight: { md: last ? 'none' : `1px solid ${colors.line}` },
          borderBottom: { xs: last ? 'none' : `1px solid ${colors.line}`, md: 'none' },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

/** Panel title (16/700) with an optional count, sub line and actions on the right. */
export function CardHeading({ title, sub, actions, dot }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; dot?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, mb: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {dot && <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: dot, flexShrink: 0 }} />}
          <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            {title}
          </Typography>
        </Box>
        {sub && <Typography sx={{ fontSize: 13, lineHeight: '18px', color: colors.ink700, mt: 0.25 }}>{sub}</Typography>}
      </Box>
      {actions && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0 }}>{actions}</Box>}
    </Box>
  );
}

/** 10px dot inside a 24px halo at 16% of the dot colour (Edge key metrics, PP stats row). */
export function HaloDot({ color }: { color: string }) {
  return (
    <Box
      sx={{
        width: 24,
        height: 24,
        borderRadius: '50%',
        bgcolor: `color-mix(in srgb, ${color} 16%, transparent)`,
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
    >
      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color }} />
    </Box>
  );
}

/** Brand-green text link used for "View all" and inline row actions. */
export function TextAction({ children, to, onClick, ariaLabel }: { children: ReactNode; to?: string; onClick?: () => void; ariaLabel?: string }) {
  const sx = {
    fontFamily: 'inherit',
    fontSize: 14,
    fontWeight: 600,
    lineHeight: '20px',
    color: colors.green,
    borderRadius: '6px',
    px: 0.5,
    mx: -0.5,
    textDecoration: 'none',
    '&:hover': { color: colors.greenText, textDecoration: 'underline' },
  } as const;
  return to ? (
    <ButtonBase component={RouterLink} to={to} aria-label={ariaLabel} sx={sx}>
      {children}
    </ButtonBase>
  ) : (
    <ButtonBase onClick={onClick} aria-label={ariaLabel} sx={sx}>
      {children}
    </ButtonBase>
  );
}

export const tabular = { fontVariantNumeric: 'tabular-nums' } as const;
