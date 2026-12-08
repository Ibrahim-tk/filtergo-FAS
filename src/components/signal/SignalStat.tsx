import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { InfoTip } from '../fas/FranchiseDetailHeader';
import { sg } from './signalTokens';

/** Signal stat: a 28px grey icon tile, the label beside it and the bold value under the label (a shimmer while loading). */
export function SignalStat({ icon, label, value, info, loading = false, valueColor }: { icon: ReactNode; label: string; value: string; info?: string; loading?: boolean; valueColor?: string }) {
  return (
    <Box sx={{ minWidth: 0, display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', columnGap: '10px', rowGap: '7px', alignItems: 'start' }}>
      <Box sx={{ width: 28, height: 28, display: 'grid', placeItems: 'center', borderRadius: '4px', bgcolor: sg.tile, color: '#868688', '& svg': { fontSize: 15 } }}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0, fontFamily: 'inherit', fontSize: 15, fontWeight: 400, lineHeight: '20px', mt: '1px', color: sg.label }} noWrap>
          {label}
          {info && <InfoTip text={info} label={label} />}
        </Typography>
        {loading ? (
          <Skeleton animation="wave" variant="rounded" width="45%" height={14} sx={{ mt: '9px', mb: '3px', borderRadius: '4px' }} />
        ) : (
          <Typography sx={{ fontFamily: 'inherit', fontSize: 15, fontWeight: 600, lineHeight: '20px', mt: '6px', color: valueColor ?? sg.ink, fontVariantNumeric: 'tabular-nums' }} noWrap>
            {value}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
