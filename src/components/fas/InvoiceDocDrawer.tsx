import { useRef } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CloseRounded from '@mui/icons-material/CloseRounded';
import TextField from '@mui/material/TextField';
import type { FeeDefaults, Invoice } from '../../types/fas';
import { computePayable, formatMoney, invoiceGross } from '../../utils/payable';
import { StatusChip } from '../ui/StatusChip';
import { FittedPages, InvoiceDocument, PdfLoader } from './InvoiceDocument';
import { useActionButtonSx } from './DrawerFooter';
import { colors, radius, motion } from '../../theme/tokens';
import { polish, usePolish } from '../../theme/polish';
import { LATENCY, useSimulatedLoad } from '../../utils/simulate';
import { exportElementPdf } from '../../utils/reportExport';
import { useRole } from '../../state/auth';

type Props = {
  /** Invoice with its display number (I325123); undefined closes the panel. */
  invoice?: Invoice;
  franchiseName: string;
  companyName: string;
  onClose: () => void;
  canProcess: boolean;
  onProcess: () => void;
  /** Opens the bill made from this invoice, when there is one. */
  onOpenBill?: () => void;
  /** Layout E: the invoice fills the panel edge to edge and shows its taxes. */
  layoutE?: boolean;
  /**
   * "Other" invoices (no franchise): their own royalty, territory and service rates, editable until billed.
   * Absent for franchise invoices, which follow their franchise's rates.
   */
  onRatesChange?: (rates: FeeDefaults) => void;
  /** Layout E: records the customer's payment on an unpaid invoice (moves it from Open receivables to Open balance). */
  onMarkPaid?: () => void;
  /** View only (franchise owners): no Process bill or billing hint; a billed invoice still offers Open bill. */
  readOnly?: boolean;
  /** Franchise portal: the owner confirms the service was rendered; shown until the invoice is approved. */
  onApprove?: () => void;
};

const RATE_FIELDS: { key: keyof FeeDefaults; label: string }[] = [
  { key: 'royaltyPct', label: 'Royalty' },
  { key: 'feePct', label: 'Territory' },
];

/** "Other" invoices: royalty and territory as small % inputs, the franchise share they leave, and the payable. */
function InvoiceRates({ invoice, editable, onChange }: { invoice: Invoice; editable: boolean; onChange?: (rates: FeeDefaults) => void }) {
  // There is no service fee: the franchise keeps what royalty and territory leave.
  const rates: FeeDefaults = { royaltyPct: invoice.royaltyPct, feePct: invoice.feePct, serviceFeePct: 0 };
  const payable = computePayable(invoiceGross(invoice), rates.royaltyPct, rates.feePct, rates.serviceFeePct).payable;
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 2, flexWrap: 'wrap', mx: 3, py: 2, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}>
      {RATE_FIELDS.map((f) => (
        <Box key={f.key} sx={{ width: 104 }}>
          <Typography component="label" htmlFor={`rate-${f.key}`} sx={{ display: 'block', fontSize: 12, fontWeight: 500, color: colors.ink600, mb: 0.5 }}>
            {f.label}
          </Typography>
          <TextField
            id={`rate-${f.key}`}
            type="number"
            size="small"
            value={rates[f.key] ?? 0}
            disabled={!editable}
            onChange={(e) => {
              const v = Math.min(100, Math.max(0, Number(e.target.value) || 0));
              onChange?.({ ...rates, [f.key]: v });
            }}
            slotProps={{ htmlInput: { min: 0, max: 100, step: 0.5, 'aria-label': `${f.label} %` }, input: { endAdornment: <Typography sx={{ fontSize: 13, color: colors.ink600 }}>%</Typography> } }}
            sx={{ '& .MuiOutlinedInput-root': { height: 32, fontSize: 13, borderRadius: '6px', bgcolor: colors.paper }, '& fieldset': { borderColor: colors.line } }}
          />
        </Box>
      ))}
      <Box sx={{ width: 104 }}>
        <Typography component="label" htmlFor="rate-franchise" sx={{ display: 'block', fontSize: 12, fontWeight: 500, color: colors.ink600, mb: 0.5 }}>
          Payout
        </Typography>
        <TextField
          id="rate-franchise"
          size="small"
          disabled
          value={Math.round((100 - rates.royaltyPct - rates.feePct) * 100) / 100}
          slotProps={{ htmlInput: { 'aria-label': 'Payout %, worked out from royalty and territory' }, input: { endAdornment: <Typography sx={{ fontSize: 13, color: colors.ink600 }}>%</Typography> } }}
          sx={{ '& .MuiOutlinedInput-root': { height: 32, fontSize: 13, borderRadius: '6px' }, '& fieldset': { borderColor: colors.line } }}
        />
      </Box>
      <Box sx={{ ml: 'auto', textAlign: 'right' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 500, color: colors.ink600, mb: 0.5 }}>Payable</Typography>
        <Typography sx={{ fontSize: 18, fontWeight: 700, lineHeight: '32px', color: colors.greenText, fontVariantNumeric: 'tabular-nums' }}>{formatMoney(payable)}</Typography>
      </Box>
    </Box>
  );
}

/** Same width as the bill panel's details, so moving between the two panels doesn't jump. */
const PANEL_W = 760;

/** Layout C invoice panel: the invoice itself, as the customer received it, with its one action. */
export function InvoiceDocDrawer({ invoice, franchiseName, companyName, onClose, canProcess, onProcess, onOpenBill, layoutE = false, onRatesChange, onMarkPaid, readOnly = false, onApprove }: Props) {
  const btn = useActionButtonSx();
  // Layout D: a 24px header gutter and an 8px-radius close button (SoT §8, §5).
  const polished = usePolish();
  const scrollRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<HTMLDivElement>(null);
  const role = useRole();
  /** Opening an invoice: its PDF loads briefly (simulated) behind a page-shaped skeleton. */
  const pdfLoading = useSimulatedLoad(invoice?.id, LATENCY.pdf);
  const processed = invoice?.status === 'processed';
  const paid = invoice?.paidStatus === 'paid';
  const approved = !!invoice?.ownerApprovedOn;
  const canApprove = !!onApprove && !approved;

  return (
    <Drawer
      anchor="right"
      open={!!invoice}
      onClose={onClose}
      slotProps={{ backdrop: { sx: { backgroundColor: 'rgba(38, 37, 39, 0.28)' } } }}
      PaperProps={{ sx: { width: { xs: '100%', md: PANEL_W }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)' } }}
    >
      {invoice && (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: polished ? 3 : 2, height: 60, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}>
            <Box sx={{ minWidth: 0, mr: 0.5 }}>
              <Typography noWrap sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                Invoice {invoice.number}
              </Typography>
            </Box>
            {/* Layout E: the same tags and colours as the invoice table (Paid green / Unpaid yellow; Billed blue / Unbilled amber). */}
            <StatusChip tone={paid ? 'success' : layoutE ? 'yellow' : 'warning'} label={paid ? 'Paid' : 'Unpaid'} />
            {layoutE ? (
              <StatusChip tone={processed ? 'info' : 'warning'} label={processed ? 'Billed' : 'Unbilled'} />
            ) : (
              <StatusChip tone={processed ? 'success' : 'neutral'} label={processed ? 'Billed' : 'Not billed'} />
            )}
            {onApprove && <StatusChip tone={approved ? 'success' : 'neutral'} label={approved ? 'Approved' : 'Needs approval'} />}
            <Tooltip title="Close">
              <IconButton onClick={onClose} aria-label="Close" size="small" sx={{ ml: 'auto', width: 32, height: 32, borderRadius: `${polished ? polish.radius.md : radius.sm}px`, color: colors.ink700 }}>
                <CloseRounded fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>

          {onRatesChange && <InvoiceRates invoice={invoice} editable={!processed} onChange={onRatesChange} />}

          {/* The PDF loads as one file: a spinner until it's ready, then the document fades in. */}
          {pdfLoading ? (
            <PdfLoader bare={layoutE} />
          ) : (
            <FittedPages scrollRef={scrollRef} bare={layoutE}>
              <Box ref={docRef} sx={{ animation: `fadeIn ${motion.panel}ms ${motion.ease}` }}>
                <InvoiceDocument invoice={invoice} from={franchiseName} billTo={companyName} bare={layoutE} showTax={layoutE} />
              </Box>
            </FittedPages>
          )}

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mx: 3, py: 2, borderTop: `1px solid ${colors.line}`, flexShrink: 0 }}>
            {role === 'franchise' && (
              <Button
                variant="outlined"
                color="secondary"
                disabled={pdfLoading}
                onClick={() => docRef.current && exportElementPdf(docRef.current, `Invoice ${invoice.number}`)}
                sx={{ ...btn.action, ...btn.cancel }}
              >
                Download
              </Button>
            )}
            {!readOnly && !processed && !paid && (
              <Typography sx={{ fontSize: 13, color: colors.ink600 }}>Can be billed once the customer has paid.</Typography>
            )}
            <Box sx={{ flex: 1 }} />
            {!processed && !paid && onMarkPaid && (
              <Button variant="outlined" color="secondary" onClick={onMarkPaid} sx={{ ...btn.action, ...btn.cancel }}>
                Mark as paid
              </Button>
            )}
            {processed ? (
              onOpenBill && (
                <Button variant={canApprove ? 'outlined' : 'contained'} color={canApprove ? 'secondary' : 'primary'} onClick={onOpenBill} sx={canApprove ? { ...btn.action, ...btn.cancel } : btn.action}>
                  View bill
                </Button>
              )
            ) : (
              !readOnly && (
                <Button variant="contained" disabled={!canProcess} onClick={onProcess} sx={btn.action}>
                  Create bill
                </Button>
              )
            )}
            {canApprove && (
              <Button variant="contained" onClick={onApprove} sx={btn.action}>
                Approve
              </Button>
            )}
          </Box>
        </Box>
      )}
    </Drawer>
  );
}
