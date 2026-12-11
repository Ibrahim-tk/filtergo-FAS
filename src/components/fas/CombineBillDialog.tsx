import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import type { Invoice } from '../../types/fas';
import { formatMoney, round2 } from '../../utils/payable';
import { itemize } from './BillInvoiceItems';
import { StatusChip } from '../ui/StatusChip';
import { useActionButtonSx } from './DrawerFooter';
import { colors } from '../../theme/tokens';

type Props = {
  open: boolean;
  /** Selected invoices that can be billed (paid, not yet billed). */
  invoices: Invoice[];
  /** Selected invoices left out (unpaid or already billed). */
  skipped: number;
  /** Number the new bill will get (FG-00012-008). */
  billNumber: string;
  onConfirm: () => void;
  onClose: () => void;
};

const num = { fontVariantNumeric: 'tabular-nums' } as const;

/** The standard status tag, white on the grey totals box (the bill panel's on-grey look). */
const pctTagSx = { bgcolor: colors.paper, boxShadow: `inset 0 0 0 1px ${colors.line}` } as const;

function Row({ label, tag, value, total }: { label: string; tag?: string; value: string; total?: boolean }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, py: total ? 1.25 : 0.75 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Typography sx={{ fontSize: 13, fontWeight: total ? 600 : 500, color: total ? colors.ink : colors.ink700 }}>{label}</Typography>
        {tag && <StatusChip tone="neutral" label={tag} sx={pctTagSx} />}
      </Box>
      <Typography sx={{ fontSize: total ? 18 : 13, fontWeight: total ? 700 : 500, color: total ? colors.greenText : colors.ink700, ...num }}>
        {value}
      </Typography>
    </Box>
  );
}

/** Layout E: confirms creating one bill from the selected invoices, with its totals, before it is created. */
export function CombineBillDialog({ open, invoices, skipped, onConfirm, onClose }: Props) {
  const btn = useActionButtonSx();
  const { totals } = itemize(invoices);
  const kept = round2(totals.gross - totals.payable);
  const pct = totals.gross ? `${Math.round((kept / totals.gross) * 1000) / 10}%` : undefined;
  const n = invoices.length;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ pb: 0.5 }}>Create Bill</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 13, lineHeight: '20px', color: colors.ink600, mb: 2 }}>
          {n
            ? `${n === 1 ? '1 invoice will be added to a new bill' : `${n} invoices will be combined into one bill`}${skipped > 0 ? ` · ${skipped} skipped` : ''}`
            : 'No paid, unbilled invoices selected.'}
        </Typography>

        {n > 0 && (
          <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '8px', px: 2, py: 0.75, bgcolor: colors.surfaceAlt }}>
            <Row label="Invoice total" value={formatMoney(totals.gross)} />
            <Row label="Fees" tag={pct} value={`−${formatMoney(kept)}`} />
            <Box sx={{ borderTop: `1px solid ${colors.line}`, mt: 0.75 }}>
              <Row label="Payout" value={formatMoney(totals.payable)} total />
            </Box>
          </Box>
        )}

      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="secondary" onClick={onClose} sx={{ ...btn.action, ...btn.cancel }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!n}
          sx={btn.action}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          Create bill
        </Button>
      </DialogActions>
    </Dialog>
  );
}
