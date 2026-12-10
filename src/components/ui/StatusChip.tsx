import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import { colors, motion, transition } from '../../theme/tokens';

export type StatusTone = 'success' | 'warning' | 'amber' | 'yellow' | 'error' | 'info' | 'purple' | 'neutral' | 'brand';

/** The colour variations: a soft fill with darker text of the same hue. */
export const chipTones: Record<StatusTone, { bg: string; fg: string }> = {
  success: { bg: colors.greenTextSoft, fg: colors.greenText },
  warning: { bg: colors.amberTint, fg: colors.amber },
  amber: { bg: colors.amberIconSoft, fg: colors.amberIcon },
  yellow: { bg: colors.yellowSoft, fg: colors.yellow },
  error: { bg: colors.redSoft, fg: colors.red },
  info: { bg: colors.blueSoft, fg: colors.blue },
  purple: { bg: colors.purpleSoft, fg: colors.purple },
  neutral: { bg: colors.surface, fg: colors.chipNeutral },
  brand: { bg: colors.greenSoft, fg: colors.greenText },
};

/** The one chip shape: 20px tall, 8px sides, fully round, 12/500 text. */
export const chipSx = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  height: 20,
  px: 1,
  borderRadius: '999px',
  fontSize: 12,
  fontWeight: 500,
  lineHeight: '18px',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
  flexShrink: 0,
  fontVariantNumeric: 'tabular-nums',
} as const;

/** Shape plus a tone's colours, for chips that must be another element (a button or link). */
export const chipToneSx = (tone: StatusTone = 'neutral') => ({ ...chipSx, bgcolor: chipTones[tone].bg, color: chipTones[tone].fg });

type Props = {
  label: React.ReactNode;
  tone?: StatusTone;
  /** Kept for API compatibility; dots are not rendered. */
  dot?: boolean;
  icon?: React.ReactNode;
  sx?: SxProps<Theme>;
};

/** The platform's chip (tag, pill): soft fill and coloured text, no dot. */
export function StatusChip({ tone = 'neutral', label, icon, sx }: Props) {
  return (
    <Box
      component="span"
      sx={[
        {
          ...chipToneSx(tone),
          // A status change (Pending → Approved) fades from the old colours to the new.
          transition: transition(['background-color', 'color'], motion.base),
          '& svg': { fontSize: 14 },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icon}
      {label}
    </Box>
  );
}
