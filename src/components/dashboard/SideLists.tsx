import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { colors } from '../../theme/tokens';
import type { ReadyToBillRow } from '../../utils/dashboard';
import { formatDate, formatMoney } from '../../utils/payable';
import { CardHeading, tabular } from './HairlineGrid';

const rowSx = (last: boolean) =>
  ({
    display: 'flex',
    alignItems: 'center',
    gap: 1.5,
    width: '100%',
    py: 1.25,
    fontFamily: 'inherit',
    textAlign: 'left',
    color: 'inherit',
    textDecoration: 'none',
    borderBottom: last ? 'none' : `1px solid ${colors.line}`,
    borderRadius: 0,
    '&:hover .row-label': { color: colors.ink },
    '&:hover .row-chevron': { color: colors.ink },
  }) as const;

export type AttentionItem = { label: string; value: number; to: string };

/** Exceptions to clear (Edge "Live Operations"): label · value, red when non-zero. */
export function AttentionList({ items }: { items: AttentionItem[] }) {
  const open = items.filter((i) => i.value > 0).length;
  return (
    <Box>
      <CardHeading title="Needs attention" dot={open ? '#E43F32' : colors.green} sub={open ? `${open} to clear` : 'Nothing to clear'} />
      <Box>
        {items.map((it, i) => (
          <ButtonBase key={it.label} component={RouterLink} to={it.to} sx={rowSx(i === items.length - 1)}>
            <Typography className="row-label" sx={{ flex: 1, fontSize: 14, color: colors.ink700 }}>
              {it.label}
            </Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: it.value ? colors.red : colors.ink, ...tabular }}>{it.value}</Typography>
            <ChevronRightRounded className="row-chevron" sx={{ fontSize: 18, color: colors.ink500 }} />
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
}

const VISIBLE = 6;

/** Paid invoices waiting to become bills, per franchise; each row opens Invoices D on that franchise. */
export function ReadyToBillList({
  rows,
  upToDate,
  franchiseName,
  title = 'Ready to bill',
  sub = 'Paid invoices not processed into bills',
  noun = ['invoice', 'invoices'],
  oldestLabel = 'oldest',
  emptyText = 'Every paid invoice has a bill.',
  upToDateLabel = 'up to date',
  linkTo = (id) => `/invoices?layout=d&tab=invoices&franchise=${encodeURIComponent(id)}`,
}: {
  rows: ReadyToBillRow[];
  upToDate: number;
  franchiseName: (id: string) => string;
  /** The accountant's "Unpaid by franchise" list reuses this with its own wording and links. */
  title?: string;
  sub?: string;
  noun?: [string, string];
  oldestLabel?: string;
  emptyText?: string;
  upToDateLabel?: string;
  linkTo?: (franchiseId: string) => string;
}) {
  const shown = rows.slice(0, VISIBLE);
  return (
    <Box>
      <CardHeading title={title} sub={sub} />
      {rows.length === 0 ? (
        <Typography sx={{ fontSize: 13, color: colors.ink700, py: 1 }}>{emptyText}</Typography>
      ) : (
        <Box>
          {shown.map((r, i) => (
            <ButtonBase
              key={r.franchiseId}
              component={RouterLink}
              to={linkTo(r.franchiseId)}
              sx={rowSx(i === shown.length - 1)}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography className="row-label" sx={{ fontSize: 14, fontWeight: 500, color: colors.ink }} noWrap>
                  {franchiseName(r.franchiseId)}
                </Typography>
                <Typography sx={{ fontSize: 12, color: colors.ink600, ...tabular }} noWrap>
                  {r.count} {r.count === 1 ? noun[0] : noun[1]} · {oldestLabel} {formatDate(r.oldest)}
                </Typography>
              </Box>
              <Typography sx={{ fontSize: 14, fontWeight: 600, color: colors.ink, ...tabular }}>{formatMoney(r.gross)}</Typography>
              <ChevronRightRounded className="row-chevron" sx={{ fontSize: 18, color: colors.ink500 }} />
            </ButtonBase>
          ))}
        </Box>
      )}
      <Typography sx={{ mt: 1.5, pt: 1.5, borderTop: `1px solid ${colors.line}`, fontSize: 13, color: colors.ink600 }}>
        {rows.length > VISIBLE ? `${rows.length - VISIBLE} more franchises · ` : ''}
        {upToDate} {upToDate === 1 ? 'franchise' : 'franchises'} {upToDateLabel}
      </Typography>
    </Box>
  );
}
