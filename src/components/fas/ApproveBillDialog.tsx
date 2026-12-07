import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import type { Bill } from '../../types/fas';
import { billInvoiceIds } from '../../utils/bills';
import { formatMoney } from '../../utils/payable';
import { billBreakdown } from './BillSources';
import { useActionButtonSx } from './DrawerFooter';
import { colors, radius } from '../../theme/tokens';
import { LATENCY, useBusy } from '../../utils/simulate';

type Props = {
  bill: Bill | null;
  /** Bill number as the table shows it. */
  displayId: string;
  franchiseName: (id: string) => string;
  invoiceNumber: (invoiceId: string) => string;
  /** Customer on an invoice. */
  invoiceCompany: (invoiceId: string) => string;
  /** Invoice gross, listed per invoice for combined bills. */
  invoiceGross: (invoiceId: string) => number;
  onConfirm: (bill: Bill) => void;
  onClose: () => void;
};

const num = { fontVariantNumeric: 'tabular-nums' } as const;

/** Line item in the payment breakdown. */
function Item({ label, value, total }: { label: string; value: string; total?: boolean }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, py: total ? 1 : 0.5 }}>
      <Typography sx={{ fontSize: total ? 14 : 13, fontWeight: total ? 600 : 400, color: total ? colors.ink : colors.ink700 }}>{label}</Typography>
      <Typography sx={{ fontSize: total ? 18 : 13, fontWeight: total ? 700 : 500, color: colors.ink, ...num }}>{value}</Typography>
    </Box>
  );
}

/** Confirms a bill approval with a short bill summary: number, what it covers, and the amounts. */
export function ApproveBillDialog({ bill, displayId, invoiceNumber, onConfirm, onClose }: Props) {
  const { busy, run } = useBusy();
  const btn = useActionButtonSx();
  const calc = bill ? billBreakdown(bill) : null;
  const ids = bill ? billInvoiceIds(bill) : [];
  const rule = '1px solid rgba(45, 165, 81, 0.2)';

  return (
    <Dialog open={!!bill} onClose={onClose} maxWidth="xs" fullWidth>
      {bill && calc && (
        <>
          <DialogTitle sx={{ pb: 0.5 }}>Approve bill?</DialogTitle>
          <DialogContent>
            <Typography sx={{ fontSize: 13, color: colors.ink600, mb: 2 }}>Review the bill summary before you approve it.</Typography>

            {/* Bill summary only: number, what it covers, then the amounts. No franchise or customer details. */}
            <Box sx={{ bgcolor: colors.greenSoft, borderRadius: `${radius.lg}px`, px: 2, py: 1.75 }}>
              <Typography sx={{ fontSize: 17, fontWeight: 500, color: colors.ink, overflowWrap: 'anywhere' }}>{displayId}</Typography>
              <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.25 }}>
                {ids.length > 1
                  ? `Combined bill · ${ids.length} invoices`
                  : `${invoiceNumber(ids[0])} · ${bill.installment ? `Bill ${bill.installment.index}/${bill.installment.count}` : 'Full amount'}`}
              </Typography>

              <Box sx={{ mt: 1.25, pt: 0.75, borderTop: rule }}>
                <Item label="Invoice total" value={formatMoney(calc.breakdown.gross)} />
                <Item label={`Royalty (${calc.royaltyPct}%)`} value={`− ${formatMoney(calc.breakdown.royalty)}`} />
                {calc.breakdown.fees > 0 && <Item label={`Territory fee (${calc.feePct}%)`} value={`− ${formatMoney(calc.breakdown.fees)}`} />}
                {calc.breakdown.service > 0 && <Item label="Service fee" value={`− ${formatMoney(calc.breakdown.service)}`} />}
                <Box sx={{ borderTop: rule, mt: 0.5 }}>
                  <Item label="Bill total" value={formatMoney(calc.breakdown.payable)} total />
                </Box>
              </Box>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" color="secondary" onClick={onClose} sx={{ ...btn.action, ...btn.cancel }}>
              Cancel
            </Button>
            <Button
              variant="contained"
              sx={btn.action}
              loading={busy === 'approve'}
              onClick={() =>
                run('approve', LATENCY.approve, () => {
                  onConfirm(bill);
                  onClose();
                })
              }
            >
              Approve
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
