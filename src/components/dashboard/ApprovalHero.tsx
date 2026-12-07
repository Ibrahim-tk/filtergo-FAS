import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { colors } from '../../theme/tokens';
import type { ApprovalGroup } from '../../utils/dashboard';
import { formatDate, formatMoney, round2 } from '../../utils/payable';
import { CardHeading, TextAction, tabular } from './HairlineGrid';

const VISIBLE = 6;

type Props = {
  groups: ApprovalGroup[];
  age: { fresh: number; aging: number; stale: number };
  franchiseName: (id: string) => string;
  lastApprovedOn?: string;
  /** Left out when the role can't approve bills: no approve buttons. */
  onApprove?: (billIds: string[]) => void;
  /** Where "View all" goes; the accountant stays on his own FAS layout. */
  viewAllTo?: string;
};

const AGE = [
  { key: 'fresh', label: 'Under 7 days', color: colors.green },
  { key: 'aging', label: '7–14 days', color: '#FFAC0D' },
  { key: 'stale', label: 'Over 14 days', color: '#E43F32' },
] as const;

/**
 * Bills waiting for the officer's approval: payable total, an age bar, then one row per franchise
 * (oldest first) with an inline Approve. Mirrors payment-portal's Outstanding panel.
 */
export function ApprovalHero({ groups, age, franchiseName, lastApprovedOn, onApprove, viewAllTo = '/invoices?layout=d&tab=bills' }: Props) {
  const total = round2(groups.reduce((s, g) => s + g.payable, 0));
  const billCount = groups.reduce((s, g) => s + g.bills.length, 0);
  const allIds = groups.flatMap((g) => g.bills.map((b) => b.id));

  return (
    <Box id="approvals" sx={{ scrollMarginTop: 16 }}>
      <CardHeading
        title="Bills to approve"
        sub={billCount ? `${billCount} ${billCount === 1 ? 'bill' : 'bills'} across ${groups.length} ${groups.length === 1 ? 'franchise' : 'franchises'}` : undefined}
        actions={
          billCount > 0 && (
            <>
              <TextAction to={viewAllTo}>View all</TextAction>
              {onApprove && (
                <Button variant="contained" onClick={() => onApprove(allIds)}>
                  Approve all
                </Button>
              )}
            </>
          )
        }
      />

      {billCount === 0 ? (
        <Box sx={{ minHeight: 280, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 1 }}>
          <Box sx={{ width: 48, height: 48, borderRadius: '50%', bgcolor: colors.greenTextSoft, color: colors.greenText, display: 'grid', placeItems: 'center' }}>
            <CheckRounded />
          </Box>
          <Typography sx={{ fontSize: 15, fontWeight: 600, color: colors.ink, mt: 1 }}>You're all caught up</Typography>
          <Typography sx={{ fontSize: 13, color: colors.ink700 }}>Every bill is approved or already paid out.</Typography>
          {lastApprovedOn && (
            <Box sx={{ mt: 1, px: 1.5, py: 0.75, borderRadius: '999px', bgcolor: colors.greenTextSoft, color: colors.greenText, fontSize: 12, fontWeight: 500 }}>
              Last approval {formatDate(lastApprovedOn)}
            </Box>
          )}
        </Box>
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 3, flexWrap: 'wrap' }}>
            <Box>
              <Typography sx={{ fontSize: 13, color: colors.ink600 }}>Payable awaiting approval</Typography>
              <Typography sx={{ fontSize: 30, fontWeight: 700, lineHeight: '38px', letterSpacing: '-0.02em', color: colors.ink, ...tabular }}>
                {formatMoney(total)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              {AGE.map((a) => (
                <Box key={a.key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: a.color }} />
                  <Typography sx={{ fontSize: 12, color: colors.ink600, ...tabular }}>
                    {a.label} · {formatMoney(age[a.key])}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>

          {/* Age bar: share of the payable by how long it has waited */}
          <Box role="img" aria-label="Payable by bill age" sx={{ display: 'flex', gap: '3px', height: 10, mt: 1.5, borderRadius: '999px', overflow: 'hidden', bgcolor: colors.line }}>
            {AGE.map((a) =>
              age[a.key] > 0 ? (
                <Tooltip key={a.key} title={`${a.label}: ${formatMoney(age[a.key])}`}>
                  <Box sx={{ flexGrow: age[a.key], flexBasis: 0, bgcolor: a.color }} />
                </Tooltip>
              ) : null,
            )}
          </Box>

          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, mt: 2.25 }}>
            {groups.slice(0, VISIBLE).map((g, i, arr) => (
              <Box
                component="li"
                key={g.franchiseId}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  py: 1.25,
                  borderBottom: i === arr.length - 1 ? 'none' : `1px solid ${colors.line}`,
                }}
              >
                <Tooltip title={g.hasFailed ? 'Has a failed QuickBooks sync' : 'Synced or pending sync'}>
                  <Box sx={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, bgcolor: g.hasFailed ? '#E43F32' : colors.purple }} />
                </Tooltip>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 500, color: colors.ink }} noWrap>
                    {franchiseName(g.franchiseId)}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: colors.ink600, ...tabular }} noWrap>
                    {g.bills.length} {g.bills.length === 1 ? 'bill' : 'bills'} · oldest {formatDate(g.oldest)}
                    {g.hasFailed && <Box component="span" sx={{ color: colors.red }}> · sync failed</Box>}
                  </Typography>
                </Box>
                <Typography sx={{ width: 96, textAlign: 'right', fontSize: 14, fontWeight: 600, color: colors.ink, ...tabular }}>
                  {formatMoney(g.payable)}
                </Typography>
                <Box sx={{ width: 72, textAlign: 'right' }}>
                  {onApprove && (
                    <TextAction onClick={() => onApprove(g.bills.map((b) => b.id))} ariaLabel={`Approve ${franchiseName(g.franchiseId)} bills`}>
                      Approve
                    </TextAction>
                  )}
                </Box>
              </Box>
            ))}
          </Box>
          {groups.length > VISIBLE && (
            <Box sx={{ pt: 1.5, borderTop: `1px solid ${colors.line}` }}>
              <TextAction to={viewAllTo}>View all {groups.length} franchises</TextAction>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
