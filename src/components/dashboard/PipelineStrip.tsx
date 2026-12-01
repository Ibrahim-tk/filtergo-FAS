import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { colors } from '../../theme/tokens';
import type { Pipeline } from '../../utils/dashboard';
import { formatMoney } from '../../utils/payable';
import { HaloDot, tabular } from './HairlineGrid';

type Cell = {
  key: keyof Omit<Pipeline, 'rangeLabel'>;
  label: string;
  dot: string;
  noun: [string, string];
  scope: 'period' | 'open';
  to?: string;
  onClick?: () => void;
};

/**
 * The money's path left to right: collected from customers, waiting to be billed, waiting for
 * approval, approved but not paid to the franchise, paid out. Open work is all-time; the ends follow the period.
 */
export function PipelineStrip({ data, periodLabel, onShowApprovals }: { data: Pipeline; periodLabel: string; onShowApprovals: () => void }) {
  const cells: Cell[] = [
    { key: 'collected', label: 'Collected', dot: colors.blue, noun: ['invoice', 'invoices'], scope: 'period' },
    {
      key: 'readyToBill',
      label: 'Ready to bill',
      dot: colors.amber,
      noun: ['invoice', 'invoices'],
      scope: 'open',
      to: '/invoices?layout=d&tab=invoices',
    },
    { key: 'awaitingApproval', label: 'Awaiting approval', dot: colors.purple, noun: ['bill', 'bills'], scope: 'open', onClick: onShowApprovals },
    {
      key: 'approvedUnpaid',
      label: 'Approved, not paid out',
      dot: colors.green,
      noun: ['bill', 'bills'],
      scope: 'open',
      to: '/invoices?layout=d&tab=bills',
    },
    { key: 'paidOut', label: 'Paid to franchises', dot: colors.ink500, noun: ['bill', 'bills'], scope: 'period' },
  ];

  return (
    <Box
      component="section"
      aria-label="Reconciliation pipeline"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' },
        borderBottom: `1px solid ${colors.line}`,
      }}
    >
      {cells.map((c, i) => {
        const v = data[c.key];
        const interactive = Boolean(c.to || c.onClick);
        const body = (
          <>
            <HaloDot color={c.dot} />
            <Box sx={{ minWidth: 0, textAlign: 'left' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600 }} noWrap>
                {c.label}
              </Typography>
              <Typography sx={{ mt: 0.5, fontSize: 22, fontWeight: 700, lineHeight: '30px', color: colors.ink, ...tabular }} noWrap>
                {formatMoney(v.amount)}
              </Typography>
              <Typography title={c.scope === 'period' ? data.rangeLabel : undefined} sx={{ fontSize: 13, lineHeight: '18px', color: colors.ink600, ...tabular }} noWrap>
                {v.count} {v.count === 1 ? c.noun[0] : c.noun[1]}
                {c.scope === 'period' ? ` · ${periodLabel}` : ' · open'}
              </Typography>
            </Box>
          </>
        );
        const cellSx = {
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'flex-start',
          gap: 1.5,
          px: 4,
          py: 3,
          minWidth: 0,
          fontFamily: 'inherit',
          borderRight: { md: i === cells.length - 1 ? 'none' : `1px solid ${colors.line}` },
          borderBottom: { xs: `1px solid ${colors.line}`, md: 'none' },
          transition: 'background-color 120ms ease',
          ...(interactive && { cursor: 'pointer', '&:hover': { bgcolor: colors.surface } }),
        } as const;
        if (c.to)
          return (
            <ButtonBase key={c.key} component={RouterLink} to={c.to} sx={cellSx}>
              {body}
            </ButtonBase>
          );
        if (c.onClick)
          return (
            <ButtonBase key={c.key} onClick={c.onClick} sx={cellSx}>
              {body}
            </ButtonBase>
          );
        return (
          <Box key={c.key} sx={cellSx}>
            {body}
          </Box>
        );
      })}
    </Box>
  );
}
