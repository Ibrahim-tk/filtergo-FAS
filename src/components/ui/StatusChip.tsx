import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { SxProps, Theme } from '@mui/material/styles';
import { colors, motion, radius, transition } from '../../theme/tokens';
import { polish, usePolish } from '../../theme/polish';

export type StatusTone = 'success' | 'warning' | 'yellow' | 'error' | 'info' | 'neutral' | 'brand';

const tones: Record<StatusTone, { bg: string; fg: string }> = {
  success: { bg: colors.greenTextSoft, fg: colors.greenText },
  warning: { bg: colors.amberTint, fg: colors.amber },
  yellow: { bg: colors.yellowSoft, fg: colors.yellow },
  error: { bg: colors.redSoft, fg: colors.red },
  info: { bg: colors.blueSoft, fg: colors.blue },
  neutral: { bg: colors.surface, fg: colors.ink700 },
  brand: { bg: colors.greenSoft, fg: colors.greenText },
};

type Props = {
  label: React.ReactNode;
  tone?: StatusTone;
  /** Kept for API compatibility; dots are not rendered. */
  dot?: boolean;
  icon?: React.ReactNode;
  sx?: SxProps<Theme>;
};

/** Soft filled status tag — colored text + background, no status dot. */
export function StatusChip({ tone = 'neutral', label, icon, sx }: Props) {
  const t = tones[tone];
  // Layout D: the shared pill spec, 22px · 2px 8px · radius 16 · 12/500/18 (SoT §7).
  const polished = usePolish();
  return (
    <Box
      component="span"
      sx={[
        {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          height: polished ? 22 : 24,
          px: 1,
          borderRadius: `${polished ? polish.radius.pill : radius.sm}px`,
          bgcolor: t.bg,
          color: t.fg,
          // A status change (Pending → Approved) fades from the old colours to the new.
          transition: transition(['background-color', 'color'], motion.base),
          lineHeight: 1,
          verticalAlign: 'middle',
          whiteSpace: 'nowrap',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icon}
      <Typography
        component="span"
        sx={{
          fontSize: 12,
          fontWeight: 500,
          color: 'inherit',
          lineHeight: polished ? '18px' : 1.2,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}
