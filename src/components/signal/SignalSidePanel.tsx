import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { sg, sgSize } from './signalTokens';

/** One detail: an optional icon, its label (grey), and the value on the right (dark). */
export type SignalDetail = { label: string; value: ReactNode; icon?: ReactNode };

/** Signal left panel: a title, then icon · label · value rows (values shimmer while loading). */
export function SignalSidePanel({ title, rows, loading = false }: { title: string; rows: (SignalDetail | [string, string])[]; loading?: boolean }) {
  const bar = (width: number | string, height = 12) => <Skeleton animation="wave" variant="rounded" width={width} height={height} sx={{ borderRadius: '4px' }} />;
  const px = { xs: '16px', md: `${sgSize.gutter}px` };
  const details: SignalDetail[] = rows.map((r) => (Array.isArray(r) ? { label: r[0], value: r[1] } : r));
  return (
    <Box sx={{ px, pt: '24px', pb: '20px' }}>
      <Typography component="h2" sx={{ fontFamily: 'inherit', fontSize: 18, fontWeight: 700, lineHeight: '26px', color: sg.ink, mb: '14px' }}>
        {loading ? bar(120, 18) : title}
      </Typography>
      <Box component="dl" sx={{ m: 0, display: 'grid', rowGap: '14px' }}>
        {details.map((d) => {
          // A long value (a legal name) goes on its own line under the label instead of squeezing beside it.
          const stack = typeof d.value === 'string' && d.value.length > 22;
          return (
          <Box key={d.label} sx={{ display: 'grid', gridTemplateColumns: stack ? 'minmax(0, 1fr)' : 'auto minmax(0, 1fr)', alignItems: 'start', columnGap: '16px', rowGap: '2px' }}>
            <Typography component="dt" sx={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'inherit', fontSize: 14, fontWeight: 400, lineHeight: '20px', color: sg.label, whiteSpace: 'nowrap', '& svg': { fontSize: 18, color: sg.value } }}>
              {d.icon}
              {d.label}
            </Typography>
            <Typography component="dd" sx={{ m: 0, fontFamily: 'inherit', fontSize: 14, fontWeight: 500, lineHeight: '20px', color: sg.ink, textAlign: stack ? 'left' : 'right', overflowWrap: 'break-word', display: 'flex', alignItems: 'center', justifyContent: stack ? 'flex-start' : 'flex-end', gap: '8px', ...(stack && d.icon ? { pl: '26px' } : {}) }}>
              {loading ? bar(80) : d.value}
            </Typography>
          </Box>
          );
        })}
      </Box>
    </Box>
  );
}
