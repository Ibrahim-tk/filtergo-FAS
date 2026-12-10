import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import { colors } from '../../theme/tokens';
import { chipTones, type StatusTone } from './StatusChip';

/** Icon tile fills: the 100 shade with a 600 glyph, a step stronger than the chip fills so the glyph still reads. */
const tileTones: Partial<Record<StatusTone, { bg: string; fg: string }>> = {
  amber: { bg: colors.amberIconSoft, fg: colors.amberIcon },
  brand: { bg: colors.greenSoft, fg: colors.green },
  error: { bg: '#FEE4E2', fg: '#D92D20' },
  info: { bg: '#D1E9FF', fg: '#1570EF' },
  success: { bg: '#DCFAE6', fg: '#079455' },
  purple: { bg: '#EBE9FE', fg: '#6938EF' },
};

/** A 32px rounded square holding one icon, in a chip tone (e.g. the amber alert tile). */
export function IconTile({ tone = 'amber', icon, size = 32, sx }: { tone?: StatusTone; icon: React.ReactNode; /** Tile edge in px (glyph scales with it). */ size?: number; sx?: SxProps<Theme> }) {
  const t = tileTones[tone] ?? chipTones[tone];
  return (
    <Box
      component="span"
      sx={[
        { width: size, height: size, flexShrink: 0, borderRadius: `${Math.round(size / 4)}px`, display: 'inline-grid', placeItems: 'center', bgcolor: t.bg, color: t.fg, '& svg': { fontSize: Math.round(size * 0.6) } },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icon}
    </Box>
  );
}
