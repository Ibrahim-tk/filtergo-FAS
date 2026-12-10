import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { sg, sgSize } from './signalTokens';

/** One detail: an optional icon, its label (grey), and the value on the right (dark). */
export type SignalDetail = { label: string; value: ReactNode; icon?: ReactNode };

/** Signal left panel: a title, then each detail as a small label over its value (values shimmer while loading). */
export function SignalSidePanel({ title, rows, loading = false }: { title: string; rows: (SignalDetail | [string, string])[]; loading?: boolean }) {
  const bar = (width: number | string, height = 12) => <Skeleton animation="wave" variant="rounded" width={width} height={height} sx={{ borderRadius: '4px' }} />;
  const px = { xs: '16px', md: `${sgSize.gutter}px` };
  const details: SignalDetail[] = rows.map((r) => (Array.isArray(r) ? { label: r[0], value: r[1] } : r));
  return (
    <Box sx={{ px, pt: '24px', pb: '20px' }}>
      <Typography component="h2" sx={{ fontFamily: 'inherit', fontSize: 18, fontWeight: 700, lineHeight: '26px', color: sg.ink, mb: '14px' }}>
        {loading ? bar(120, 18) : title}
      </Typography>
      <Box component="dl" sx={{ m: 0, display: 'grid', rowGap: '16px' }}>
        {details.map((d) => (
          // Stacked: the small grey label, the value under it (no icons).
          <Box key={d.label} sx={{ display: 'grid', rowGap: '4px' }}>
            <Typography component="dt" sx={{ fontFamily: 'inherit', fontSize: 12, fontWeight: 400, lineHeight: '16px', color: sg.label, whiteSpace: 'nowrap' }}>
              {d.label}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontFamily: 'inherit', fontSize: 14, fontWeight: 500, lineHeight: '20px', color: sg.ink, overflowWrap: 'break-word', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {loading ? bar(80) : d.value}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
