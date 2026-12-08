import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { InfoTip } from '../fas/FranchiseDetailHeader';
import { sg } from './signalTokens';

/**
 * Paid vs unpaid, as a small chart in a stat cell. Colours checked with the dataviz validator (CVD ΔE 13.5): paid
 * green, unpaid the same orange as the Unpaid amount. The legend carries the counts, so the colour is never alone.
 */
const PAID = '#17B26A';
const UNPAID = '#B54708';
const TRACK = '#EDEDEE';

type Split = { paid: number; unpaid: number };

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

function Legend({ paid, unpaid }: Split) {
  const item = (color: string, label: string, n: number) => (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
      <Box component="span" aria-hidden sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: color }} />
      <Box component="span" sx={{ color: sg.label }}>{label}</Box>
      <Box component="span" sx={{ color: sg.ink, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{n.toLocaleString()}</Box>
    </Box>
  );
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: '14px', rowGap: '2px', fontFamily: 'inherit', fontSize: 13, lineHeight: '18px' }}>
      {item(PAID, 'Paid', paid)}
      {item(UNPAID, 'Unpaid', unpaid)}
    </Box>
  );
}

/** A ring: paid and unpaid arcs with a 2px gap between them; each arc says its count on hover. */
function Ring({ paid, unpaid, size = 44 }: Split & { size?: number }) {
  const total = paid + unpaid;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = total && paid && unpaid ? 2 : 0;
  const paidLen = total ? (paid / total) * c : 0;
  const arc = (len: number, offset: number, color: string, tip: string) =>
    len > 0 && (
      <Tooltip title={tip} placement="top">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
          strokeDashoffset={-offset}
          style={{ cursor: 'default' }}
        />
      </Tooltip>
    );
  return (
    <Box component="svg" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Paid ${paid}, unpaid ${unpaid}`} sx={{ flexShrink: 0, transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TRACK} strokeWidth={stroke} />
      {arc(paidLen, 0, PAID, `Paid: ${paid.toLocaleString()} (${pct(paid, total)}%)`)}
      {arc(c - paidLen, paidLen, UNPAID, `Unpaid: ${unpaid.toLocaleString()} (${pct(unpaid, total)}%)`)}
    </Box>
  );
}

/** A bar split into paid and unpaid, 2px apart, with rounded ends; each part says its count on hover. */
function Bar({ paid, unpaid }: Split) {
  const total = paid + unpaid;
  const part = (n: number, color: string, tip: string) =>
    n > 0 && (
      <Tooltip title={tip} placement="top">
        <Box sx={{ flexGrow: n, flexBasis: 0, minWidth: 4, height: '100%', bgcolor: color, borderRadius: '4px' }} />
      </Tooltip>
    );
  return (
    <Box role="img" aria-label={`Paid ${paid}, unpaid ${unpaid}`} sx={{ display: 'flex', gap: '2px', height: 8, width: '100%', borderRadius: '4px', bgcolor: total ? 'transparent' : TRACK }}>
      {part(paid, PAID, `Paid: ${paid.toLocaleString()} (${pct(paid, total)}%)`)}
      {part(unpaid, UNPAID, `Unpaid: ${unpaid.toLocaleString()} (${pct(unpaid, total)}%)`)}
    </Box>
  );
}

/** A stat cell with a title, the paid/unpaid chart (ring or bar) and a legend with the counts. */
export function SignalSplitChart({ title, info, paid, unpaid, form, loading = false }: Split & { title: string; info?: string; form: 'ring' | 'bar'; loading?: boolean }) {
  const heading = (
    <Typography sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontFamily: 'inherit', fontSize: 15, lineHeight: '20px', color: sg.label }} noWrap>
      {title}
      {info && <InfoTip text={info} label={title} />}
    </Typography>
  );
  if (loading)
    return (
      <Box sx={{ display: 'grid', gap: '10px' }}>
        {heading}
        <Skeleton animation="wave" variant="rounded" width="70%" height={14} sx={{ borderRadius: '4px' }} />
      </Box>
    );
  // Ring: the title and counts first, the ring on the right of the cell.
  if (form === 'ring')
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', minWidth: 0 }}>
        <Box sx={{ display: 'grid', gap: '6px', minWidth: 0 }}>
          {heading}
          <Legend paid={paid} unpaid={unpaid} />
        </Box>
        <Ring paid={paid} unpaid={unpaid} />
      </Box>
    );
  return (
    <Box sx={{ display: 'grid', gap: '10px', minWidth: 0 }}>
      {heading}
      <Bar paid={paid} unpaid={unpaid} />
      <Legend paid={paid} unpaid={unpaid} />
    </Box>
  );
}
