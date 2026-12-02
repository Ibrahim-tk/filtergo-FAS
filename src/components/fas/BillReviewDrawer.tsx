import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import type { Bill, Franchise, Invoice, PayableBreakdown } from '../../types/fas';
import { usePolish } from '../../theme/polish';
import { StatusChip } from '../ui/StatusChip';
import { billCompanyLabel, billInvoiceIds, isCombinedBill } from '../../utils/bills';
import { computePayable, formatDate, formatMoney, invoiceGross, lineItemTotal } from '../../utils/payable';
import { billBreakdown } from './BillSources';
import { CellLink } from './CellLink';
import { FittedPages, InvoiceDocument } from './InvoiceDocument';
import { APPROVAL_META_E, PAYOUT_META, PAYOUT_META_E, approvalOf } from './sheetFormat';
import { billDueDate, billLines, billMemo, billPayWithin, invoiceDigits, vendorName } from '../../utils/qboBill';
import { colors, radius } from '../../theme/tokens';

/** Width of the bill details pane, the same whether or not the source invoice is open. */
const DETAILS_W = 760;

type Props = {
  bill?: Bill;
  /** Bill number as shown in the table (B325123-3). */
  displayId: string;
  onClose: () => void;
  franchiseName: (id: string) => string;
  companyName: (id: string) => string;
  /** Returns invoices with display numbers (I325123). */
  getInvoice: (id: string) => Invoice | undefined;
  onOpenInvoice: (invoiceId: string) => void;
  onApprove: (bill: Bill) => void;
  onDelete: (bill: Bill) => void;
  /** Step through the franchise's bills; undefined at either end. */
  onPrev?: () => void;
  onNext?: () => void;
  /** e.g. "3 of 24". */
  position?: string;
  /**
   * Layout E: bill details plus a grouped line-items table (QuickBooks account lines per invoice, totals below);
   * one-word statuses; Delete sits beside Close in the header; Prev / position / Next move to the bottom bar.
   */
  layoutE?: boolean;
  /** Layout E: the bill's franchise, for the vendor, terms, due date and account lines. */
  franchise?: Franchise;
};

const iconBtnSx = { width: 32, height: 32, borderRadius: `${radius.sm}px`, color: colors.ink700 } as const;

/** Grey label over a dark value, laid out in a grid like a printed statement header. */
function Field({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 12, color: colors.ink600, lineHeight: '18px' }}>{label}</Typography>
      <Typography
        component="div"
        sx={{ fontSize: 14, fontWeight: strong ? 700 : 500, color: colors.ink, mt: 0.25, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}
      >
        {value}
      </Typography>
    </Box>
  );
}

function Section({ title, children, aside, last }: { title: string; children: ReactNode; aside?: ReactNode; last?: boolean }) {
  return (
    <Box sx={{ mx: 3, py: 2.5, borderBottom: last ? 'none' : `1px solid ${colors.line}` }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1.75 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 600, color: colors.ink }}>{title}</Typography>
        {aside}
      </Box>
      {children}
    </Box>
  );
}

const grid3 = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', columnGap: 3, rowGap: 2 } as const;

/** Table styles shared by the invoice document and the bill's line items, so both read as the same statement. */
const docCell = { py: 1, px: 1.25, fontSize: 13, borderBottom: `1px solid ${colors.lineSoft}`, fontVariantNumeric: 'tabular-nums' } as const;
const docHead = {
  ...docCell,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: colors.ink600,
  bgcolor: colors.surfaceAlt,
  borderBottom: `1px solid ${colors.line}`,
  whiteSpace: 'nowrap',
} as const;

function TotalLine({ label, value, total }: { label: string; value: string; total?: boolean }) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 3,
        ...(total && { pt: 1, mt: 0.25, borderTop: `1px solid ${colors.ink}`, fontWeight: 700, fontSize: 15 }),
      }}
    >
      <span>{label}</span>
      <span>{value}</span>
    </Box>
  );
}

/**
 * The bill's items laid out like the invoice document, with royalty and fees already worked out per
 * item. An installment bill shows each item's share of this installment.
 */
function BillItemsTable({ bill, invoices, breakdown, royaltyPct, feePct }: { bill: Bill; invoices: Invoice[]; breakdown: PayableBreakdown; royaltyPct: number; feePct: number }) {
  const invoiceTotal = invoices.reduce((s, inv) => s + invoiceGross(inv), 0);
  // An installment pays a slice of the invoice; regular and combined bills pay all of it.
  const share = invoiceTotal > 0 ? bill.gross / invoiceTotal : 1;
  const multi = invoices.length > 1;
  const rows = invoices.flatMap((inv) =>
    inv.lineItems.map((li) => ({ key: `${inv.id}:${li.id}`, inv, li, ...computePayable(lineItemTotal(li) * share, inv.royaltyPct, inv.feePct, inv.serviceFeePct) })),
  );
  const showFee = breakdown.fees > 0;
  const showService = breakdown.service > 0;
  const servicePct = invoices[0]?.serviceFeePct ?? 0;
  const right = { ...docCell, textAlign: 'right' } as const;
  return (
    <Box>
      {bill.installment && (
        <Typography sx={{ fontSize: 12, color: colors.ink600, mb: 1.25 }}>
          Bill {bill.installment.index}/{bill.installment.count} · {Math.round(share * 1000) / 10}% of invoice total {formatMoney(invoiceTotal)}
        </Typography>
      )}
      <Box sx={{ overflowX: 'auto' }}>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <Box component="th" sx={{ ...docHead, textAlign: 'left' }}>Item</Box>
              <Box component="th" sx={{ ...docHead, textAlign: 'right' }}>Qty</Box>
              <Box component="th" sx={{ ...docHead, textAlign: 'right' }}>Gross</Box>
              <Box component="th" sx={{ ...docHead, textAlign: 'right' }}>Royalty</Box>
              {showFee && <Box component="th" sx={{ ...docHead, textAlign: 'right' }}>Territory</Box>}
              {showService && <Box component="th" sx={{ ...docHead, textAlign: 'right' }}>Service</Box>}
              <Box component="th" sx={{ ...docHead, textAlign: 'right' }}>Payable</Box>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <Box component="td" sx={docCell}>
                  {r.li.description}
                  {multi && <Box sx={{ fontSize: 12, color: colors.ink600, mt: 0.25 }}>{r.inv.number}</Box>}
                </Box>
                <Box component="td" sx={right}>{r.li.quantity}</Box>
                <Box component="td" sx={right}>{formatMoney(r.gross)}</Box>
                <Box component="td" sx={{ ...right, color: colors.ink700 }}>− {formatMoney(r.royalty)}</Box>
                {showFee && <Box component="td" sx={{ ...right, color: colors.ink700 }}>− {formatMoney(r.fees)}</Box>}
                {showService && <Box component="td" sx={{ ...right, color: colors.ink700 }}>− {formatMoney(r.service)}</Box>}
                <Box component="td" sx={{ ...right, fontWeight: 600 }}>{formatMoney(r.payable)}</Box>
              </tr>
            ))}
          </tbody>
        </Box>
      </Box>
      {/* Totals come from the bill itself, so they match the register to the cent. */}
      <Box sx={{ ml: 'auto', width: 280, mt: 2, fontSize: 13, display: 'grid', rowGap: 0.75, fontVariantNumeric: 'tabular-nums' }}>
        <TotalLine label="Gross" value={formatMoney(breakdown.gross)} />
        <TotalLine label={`Royalty (${royaltyPct}%)`} value={`− ${formatMoney(breakdown.royalty)}`} />
        {showFee && <TotalLine label={`Territory fee (${feePct}%)`} value={`− ${formatMoney(breakdown.fees)}`} />}
        {showService && <TotalLine label={`Service fee${servicePct ? ` (${servicePct}%)` : ''}`} value={`− ${formatMoney(breakdown.service)}`} />}
        <TotalLine label="Payable to franchise" value={formatMoney(breakdown.payable)} total />
      </Box>
    </Box>
  );
}

/**
 * Layout C bill review: the source invoice document on the left, the bill's details on the right,
 * with Prev / Next to walk the register and Approve in the header.
 */
/** Traditional waste bin: lid with handle, tapered can, two ribs (layout E's delete). */
function BinIcon() {
  return (
    <Box
      component="svg"
      viewBox="0 0 24 24"
      aria-hidden
      sx={{ width: 18, height: 18, display: 'block', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}
    >
      <path d="M3.5 6.5h17" />
      <path d="M9 6.5V4.8c0-.7.6-1.3 1.3-1.3h3.4c.7 0 1.3.6 1.3 1.3v1.7" />
      <path d="M5.5 6.5l1.1 12.6c.1 1 .9 1.9 2 1.9h6.8c1.1 0 1.9-.9 2-1.9l1.1-12.6" />
      <path d="M10 10.5v6.5M14 10.5v6.5" />
    </Box>
  );
}

/* ---------- Layout E: bill panel (bill details, then the line items with totals) ---------- */
/*
 * Flat, in the app's own language rather than cards: full-width sections split by #E6E6E7 hairlines,
 * 24px gutters, 16/700 section titles, 13px grey labels over 14/500 values (SoT §1, §3, §8).
 */

function SectionE({ title, children, last, boxed }: { title: ReactNode; children: ReactNode; last?: boolean; boxed?: boolean }) {
  // Boxed: the section sits in a soft grey rounded container instead of between hairlines.
  if (boxed)
    return (
      <Box component="section" sx={{ px: 3, pt: 3 }}>
        <Box sx={{ bgcolor: colors.surface, borderRadius: '12px', px: 2.5, py: 2.25 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink, mb: 2 }}>
            {title}
          </Typography>
          {children}
        </Box>
        {/* Divider inside the 24px gutters, so it doesn't run edge to edge. */}
        {!last && <Box aria-hidden sx={{ mt: 3, borderTop: `1px solid ${colors.line}` }} />}
      </Box>
    );
  return (
    <Box component="section" sx={{ px: 3, py: 3, borderBottom: last ? 'none' : `1px solid ${colors.line}` }}>
      <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink, mb: 2 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

/** Label over value, two per row. */
function Pair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 13, color: colors.ink600, lineHeight: '18px' }}>{label}</Typography>
      <Box sx={{ mt: 0.5, fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
        {children}
      </Box>
    </Box>
  );
}



/** Shown for a QuickBooks field the bill leaves empty. */
const EMPTY = '—';

/** "−$27.00" with a true minus sign. */
const signedMoney = (v: number) => (v < 0 ? `−${formatMoney(Math.abs(v))}` : formatMoney(v));

/* ---------- View B: an accounting statement (header block, ledger with debit / credit, balanced totals) ---------- */

/**
 * View B reads like a printed vendor bill: a statement header (vendor on the left, the bill's reference
 * facts on the right), one quiet line for status and fees, then a ledger of the account lines with Debit and
 * Credit columns, grouped under each invoice, and the totals underneath. No colour, icons or charts; every
 * number lines up in tabular figures.
 */
function BillCardsB({
  bill,
  invoices,
  franchise,
  franchiseName,
  companyName,
  onOpenInvoice,
}: {
  bill: Bill;
  invoices: Invoice[];
  franchise?: Franchise;
  franchiseName: (id: string) => string;
  companyName: (id: string) => string;
  onOpenInvoice: (invoiceId: string) => void;
}) {
  const f = franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' };
  const { groups, totals } = billLines(bill, invoices, f);
  const approval = APPROVAL_META_E[approvalOf(bill)];
  const payout = PAYOUT_META_E[bill.paidOn ? 'paid' : 'unpaid'];
  const keptPct = totals.gross ? Math.round((totals.retained / totals.gross) * 1000) / 10 : 0;
  const lineCount = groups.reduce((t, g) => t + g.lines.length, 0);
  const [listOpen, setListOpen] = useState(true);

  // Type scale: 12px grey for section and field labels, 13–14px ink for values, 16px+ for the vendor and totals.
  // Section labels in sentence case: small grey text, a step below the values.
  const caps = { fontSize: 12, fontWeight: 500, color: colors.ink600, lineHeight: '16px' } as const;
  const num = { fontVariantNumeric: 'tabular-nums', textAlign: 'right', whiteSpace: 'nowrap' } as const;
  const th = { py: 1, px: 1, fontSize: 12, fontWeight: 600, color: colors.ink600, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 1, px: 1, fontSize: 13, lineHeight: '20px', color: colors.ink, verticalAlign: 'top' } as const;
  const ref = (label: string, value: ReactNode, strong?: boolean) => (
    <Box sx={{ display: 'contents' }}>
      <Typography sx={{ fontSize: 12, color: colors.ink600, lineHeight: '32px' }}>{label}</Typography>
      <Typography component="div" sx={{ fontSize: 13, fontWeight: strong ? 600 : 500, color: colors.ink, lineHeight: '20px', minHeight: 32, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
    </Box>
  );
  const sumRow = (label: string, value: string, opts: { strong?: boolean; big?: boolean; tag?: string } = {}) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, px: opts.big ? 0 : 1.5, py: opts.big ? 1.25 : 0.9 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, alignSelf: 'center' }}>
        <Typography sx={{ fontSize: opts.big ? 14 : 13, fontWeight: opts.strong ? 700 : 400, color: opts.strong ? colors.ink : colors.ink700 }}>{label}</Typography>
        {opts.tag && <StatusChip tone="neutral" label={opts.tag} />}
      </Box>
      <Typography sx={{ fontSize: opts.big ? 22 : 13, fontWeight: opts.strong ? 700 : 400, color: opts.big ? colors.greenText : colors.ink, fontVariantNumeric: 'tabular-nums', letterSpacing: opts.big ? '-0.01em' : 0 }}>{value}</Typography>
    </Box>
  );

  return (
    <Box sx={{ px: 3, py: 3 }}>
      {/* Statement header on a grey card: who is paid on the left, the bill's references on the right. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 250px', columnGap: 4, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, py: 2.25 }}>
        <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <Typography sx={caps}>Vendor</Typography>
          <Typography sx={{ mt: 0.75, fontSize: 17, fontWeight: 700, lineHeight: '24px', letterSpacing: '-0.01em', color: colors.ink, overflowWrap: 'anywhere' }}>
            {vendorName(f)}
          </Typography>
          <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>{invoices[0]?.territory ?? f.territory ?? EMPTY}</Typography>
          <Typography sx={{ ...caps, mt: 2.5 }}>Memo</Typography>
          <Box sx={{ mt: 0.75, fontSize: 14, color: colors.ink, overflowWrap: 'anywhere' }}>
            <MemoTags bill={bill} invoices={invoices} />
          </Box>
          {/* What the franchise receives, pinned to the card's bottom-left beside the references. */}
          <Box sx={{ mt: 'auto', pt: 2.5 }}>
            <Typography sx={caps}>Payable to franchise</Typography>
            <Typography sx={{ mt: 0.5, fontSize: 24, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.01em', color: colors.greenText, fontVariantNumeric: 'tabular-nums' }}>
              {formatMoney(totals.payable)}
            </Typography>
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 2, alignContent: 'start' }}>
          {ref('Bill date', formatDate(bill.billDate))}
          {ref('Due date', formatDate(billDueDate(bill, franchise)), true)}
          {ref('Payment due', billPayWithin(bill, franchise))}
          {ref('Type', 'Category Details')}
          {ref('Approval', <StatusChip tone={approval.tone} label={approval.label} />)}
          {ref(
            'Payout',
            <>
              <StatusChip tone={payout.tone} label={payout.label} />
              {bill.paidOn && formatDate(bill.paidOn)}
            </>,
          )}
        </Box>
      </Box>

      {/* Line items heading: line count, and one toggle that shows or hides the ledger (open by default). */}
      <Box sx={{ mt: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            Line items
          </Typography>
          <Tooltip title={`${lineCount} ${lineCount === 1 ? 'line' : 'lines'} across ${groups.length} ${groups.length === 1 ? 'invoice' : 'invoices'}`}>
            <span>
              <StatusChip tone="neutral" label={lineCount} />
            </span>
          </Tooltip>
        </Box>
        <Tooltip title={listOpen ? 'Hide line items' : 'Show line items'}>
          <IconButton
            size="small"
            onClick={() => setListOpen((v) => !v)}
            aria-expanded={listOpen}
            aria-label={listOpen ? 'Hide line items' : 'Show line items'}
            sx={{ width: 28, height: 28, border: `1px solid ${colors.line}`, borderRadius: '6px', color: colors.ink700 }}
          >
            <KeyboardArrowDownRounded sx={{ fontSize: 20, transition: 'transform 150ms ease', transform: listOpen ? 'rotate(180deg)' : 'none' }} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Ledger: Invoice is its own column (shown once per invoice); debits and credits in their own columns. */}
      <Collapse in={listOpen} timeout={160} unmountOnExit>
      <Box component="table" sx={{ mt: 1.5, width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <Box component="th" sx={{ ...th, width: 120 }}>Invoice</Box>
            <Box component="th" sx={th}>Account</Box>
            <Box component="th" sx={th}>Description</Box>
            <Box component="th" sx={{ ...th, ...num, width: 96 }}>Amount</Box>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) =>
            g.lines.map((l, i) => {
              const last = i === g.lines.length - 1;
              const rule = last ? `1px solid ${colors.line}` : 'none';
              return (
                <tr key={`${g.invoice.id}-${l.kind}-${i}`}>
                  <Box component="td" sx={{ ...td, borderBottom: rule }}>
                    {i === 0 && (
                      <Tooltip title={`${companyName(g.invoice.companyId)} · invoice ${formatMoney(g.gross)}`} placement="top-start">
                        <span>
                          <CellLink pill color={colors.gray900} label={`Open invoice ${g.invoice.number}`} onClick={() => onOpenInvoice(g.invoice.id)}>
                            {g.invoice.number}
                          </CellLink>
                        </span>
                      </Tooltip>
                    )}
                  </Box>
                  <Box component="td" sx={{ ...td, borderBottom: rule, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    <Tooltip title={l.account.name} placement="top-start">
                      <span>
                        {l.account.code}{' '}
                        <Box component="span" sx={{ color: colors.ink700 }}>
                          {l.account.short}
                        </Box>
                      </span>
                    </Tooltip>
                  </Box>
                  <Box component="td" sx={{ ...td, borderBottom: rule, color: colors.ink700 }}>{l.qboDescription}</Box>
                  <Box component="td" sx={{ ...td, ...num, borderBottom: rule }}>{signedMoney(l.amount)}</Box>
                </tr>
              );
            }),
          )}
        </tbody>
      </Box>
      </Collapse>

      {/* Summary: invoice total, minus royalty & fees, equals the bill. */}
      <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
        <Box sx={{ width: { xs: '100%', sm: 300 } }}>
          {sumRow('Invoice total', formatMoney(totals.gross))}
          <Box sx={{ mx: 1.5, borderTop: `1px solid ${colors.line}` }} />
          {sumRow('Royalty & fees', signedMoney(-totals.retained), { tag: `${keptPct}%` })}
          <Box sx={{ borderTop: `1px solid ${colors.line}` }} />
          {sumRow('Bill total', formatMoney(totals.payable), { strong: true, big: true })}
        </Box>
      </Box>
    </Box>
  );
}

/* ---------- View A: the earlier bill panel (status, money summary, invoice-grouped lines with totals) ---------- */

/** "25%", or "15–25%" when the bill's invoices carry different rates. */
function rateText(pcts: number[]): string {
  const uniq = [...new Set(pcts.map((p) => Math.round(p * 100) / 100))].sort((a, b) => a - b);
  if (!uniq.length) return '0%';
  return uniq.length === 1 ? `${uniq[0]}%` : `${uniq[0]}–${uniq[uniq.length - 1]}%`;
}

/** View A: the fee rates on this bill's invoices as coloured tags; a fee at 0% gets a grey tag. */
function FeeRatesLine({ invoices, onGrey }: { invoices: Invoice[]; /** On a grey container, 0% tags get a white fill and border. */ onGrey?: boolean }) {
  const rows: { fee: string; rate: string; tone: React.ComponentProps<typeof StatusChip>['tone'] }[] = [
    { fee: 'Royalty', rate: rateText(invoices.map((i) => i.royaltyPct)), tone: 'info' },
    { fee: 'Territory', rate: rateText(invoices.map((i) => i.feePct)), tone: 'warning' },
    { fee: 'Service', rate: rateText(invoices.map((i) => i.serviceFeePct ?? 0)), tone: 'brand' },
  ];
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
      {rows.map((r) => (
        <StatusChip
          key={r.fee}
          tone={r.rate === '0%' ? 'neutral' : r.tone}
          label={`${r.fee} ${r.rate}`}
          sx={onGrey && r.rate === '0%' ? ON_GREY_TAG : undefined}
        />
      ))}
    </Box>
  );
}

/** On the grey details card, neutral tags get a white fill and a hairline border. */
const ON_GREY_TAG = { bgcolor: colors.paper, boxShadow: `inset 0 0 0 1px ${colors.line}` } as const;

/** Memo as tags: the first invoice number, then "+N" for the rest (all listed on hover). A typed memo shows as text. */
function MemoTags({ bill, invoices }: { bill: Bill; invoices: Invoice[] }) {
  const numberOf = (id: string) => invoices.find((i) => i.id === id)?.number ?? id;
  const ids = bill.invoiceIds?.length ? bill.invoiceIds : [bill.invoiceId];
  const auto = billMemo({ invoiceId: bill.invoiceId, invoiceIds: bill.invoiceIds }, numberOf);
  const memo = billMemo(bill, numberOf);
  if (memo !== auto) return <>{memo || EMPTY}</>;
  const nums = ids.map((id) => invoiceDigits(numberOf(id)));
  const rest = nums.slice(1);
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
      <StatusChip tone="neutral" label={`Invoice ${nums[0]}`} sx={ON_GREY_TAG} />
      {rest.length > 0 && (
        <Tooltip title={rest.join(', ')}>
          <span>
            <StatusChip tone="neutral" label={`+${rest.length}`} sx={ON_GREY_TAG} />
          </span>
        </Tooltip>
      )}
    </Box>
  );
}

function BillCardsA({
  bill,
  invoices,
  franchise,
  franchiseName,
  companyName,
  onOpenInvoice,
}: {
  bill: Bill;
  invoices: Invoice[];
  franchise?: Franchise;
  franchiseName: (id: string) => string;
  companyName: (id: string) => string;
  onOpenInvoice: (invoiceId: string) => void;
}) {
  const approval = APPROVAL_META_E[approvalOf(bill)];
  const payout = PAYOUT_META_E[bill.paidOn ? 'paid' : 'unpaid'];
  const f = franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' };
  const pairGrid = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 4, rowGap: 2 } as const;
  const lineCount = billLines(bill, invoices, f).groups.reduce((t, g) => t + g.lines.length, 0);
  /** The heading's dropdown: line items start open; it hides or shows them all at once. */
  const [listOpen, setListOpen] = useState(true);

  return (
    <Box>
      {/* The two status tags ride beside the heading, which frees two fields in the grid. */}
      <SectionE
        boxed
        title={
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
            Bill details
            <Box component="span" sx={{ display: 'inline-flex', gap: 0.75, ml: 'auto' }}>
              <Tooltip title={`Approval: ${approval.label}`}>
                <span>
                  <StatusChip tone={approval.tone} label={approval.label} />
                </span>
              </Tooltip>
              <Tooltip title={`Payout: ${payout.label}`}>
                <span>
                  <StatusChip tone={payout.tone} label={payout.label} />
                </span>
              </Tooltip>
            </Box>
          </Box>
        }
      >
        <Box sx={pairGrid}>
          <Pair label="Vendor">{vendorName(f)}</Pair>
          <Pair label="Territory">{invoices[0]?.territory ?? f.territory ?? EMPTY}</Pair>
          <Pair label="Bill date">{formatDate(bill.billDate)}</Pair>
          <Pair label={`Due date (${billPayWithin(bill, franchise).toLowerCase()})`}>{formatDate(billDueDate(bill, franchise))}</Pair>
          <Pair label="Balance due">
            <Box component="span" sx={{ fontWeight: 700 }}>{formatMoney(bill.paidOn ? 0 : bill.amount)}</Box>
          </Pair>
          {/* Memo as tags: the first invoice, then +N for the rest (listed on hover). */}
          <Pair label="Memo">
            <MemoTags bill={bill} invoices={invoices} />
          </Pair>
          {bill.paidOn && <Pair label="Paid on">{formatDate(bill.paidOn)}</Pair>}
          {/* Fee rates in one line instead of a table: zero rates read grey. */}
          <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Pair label="Fees">
              <FeeRatesLine invoices={invoices} onGrey />
            </Pair>
          </Box>
        </Box>
      </SectionE>

      <SectionE
        title={
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
              Line items
              <Tooltip title={`${lineCount} ${lineCount === 1 ? 'line' : 'lines'} across ${invoices.length} ${invoices.length === 1 ? 'invoice' : 'invoices'}`}>
                <span>
                  <StatusChip tone="neutral" label={lineCount} />
                </span>
              </Tooltip>
            </Box>
            {/* The only toggle: it shows or hides every invoice's lines together. */}
            <Tooltip title={listOpen ? 'Hide line items' : 'Show line items'}>
              <IconButton
                size="small"
                onClick={() => setListOpen((v) => !v)}
                aria-expanded={listOpen}
                aria-label={listOpen ? 'Hide line items' : 'Show line items'}
                sx={{ width: 28, height: 28, border: `1px solid ${colors.line}`, borderRadius: '6px', color: colors.ink700 }}
              >
                <KeyboardArrowDownRounded sx={{ fontSize: 20, transition: 'transform 150ms ease', transform: listOpen ? 'rotate(180deg)' : 'none' }} />
              </IconButton>
            </Tooltip>
          </Box>
        }
        last
      >
        <Collapse in={listOpen} timeout={160} unmountOnExit>
          <BillLinesTableA bill={bill} invoices={invoices} franchise={f} companyName={companyName} onOpenInvoice={onOpenInvoice} />
        </Collapse>
      </SectionE>
    </Box>
  );
}

/** View A lines: numbered invoice rows, each followed by its account lines (no per-row folding). */
function BillLinesTableA({
  bill,
  invoices,
  franchise,
  companyName,
  onOpenInvoice,
}: {
  bill: Bill;
  invoices: Invoice[];
  franchise: Pick<Franchise, 'id' | 'name'>;
  companyName: (id: string) => string;
  onOpenInvoice: (invoiceId: string) => void;
}) {
  const { groups } = billLines(bill, invoices, franchise);

  const th = { py: 1.25, px: 1, fontSize: 13, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 1.25, px: 1, fontSize: 13, lineHeight: '20px', color: colors.ink800, verticalAlign: 'middle' } as const;
  const num = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;

  return (
    <Box>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <Box component="th" sx={{ ...th, width: 28, borderBottom: 'none' }}>#</Box>
            {/* Description takes the spare width, so Account sits close to Amount. */}
            <Box component="th" sx={{ ...th, width: '52%' }}>Description</Box>
            <Box component="th" sx={th}>Account</Box>
            <Box component="th" sx={{ ...th, width: 96, textAlign: 'right' }}>Amount</Box>
          </tr>
        </thead>
        <tbody>
          {groups.map((g, gi) => {
            const last = gi === groups.length - 1;
            const rule = last ? 'none' : `1px solid ${colors.line}`;
            return (
              <Fragment key={g.invoice.id}>
                <tr>
                  <Box component="td" sx={{ ...td, color: colors.ink600, borderBottom: 'none', verticalAlign: 'top', pt: 1.75 }}>
                    {gi + 1}.
                  </Box>
                  <Box component="td" colSpan={2} sx={{ ...td, borderBottom: 'none', pt: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <CellLink pill color={colors.gray900} label={`Open invoice ${g.invoice.number}`} onClick={() => onOpenInvoice(g.invoice.id)}>
                        {g.invoice.number}
                      </CellLink>
                      <Typography noWrap sx={{ fontSize: 13, color: colors.ink800, minWidth: 0 }}>
                        <Box component="span" aria-hidden sx={{ color: colors.ink500, mr: 1 }}>
                          ·
                        </Box>
                        {companyName(g.invoice.companyId)}
                      </Typography>
                    </Box>
                  </Box>
                  <Box component="td" sx={{ ...num, fontWeight: 600, color: colors.ink, borderBottom: 'none', pt: 1.5 }}>
                    {formatMoney(g.gross)}
                  </Box>
                </tr>
                {g.lines.map((l, i) => {
                    const end = i === g.lines.length - 1;
                    const b = end ? rule : 'none';
                    return (
                      <tr key={`${l.kind}-${i}`}>
                        <Box component="td" sx={{ ...td, borderBottom: b }} />
                        <Box component="td" sx={{ ...td, pl: 1, py: 0.75, pb: end ? 1.5 : 0.75, borderBottom: b, color: colors.ink600 }}>
                          {l.label}
                        </Box>
                        <Box component="td" sx={{ ...td, py: 0.75, pb: end ? 1.5 : 0.75, borderBottom: b, color: colors.ink600, whiteSpace: 'nowrap' }}>
                          <Tooltip title={`${l.account.code} ${l.account.name}`}>
                            <span>
                              {l.account.code} · {l.account.short}
                            </span>
                          </Tooltip>
                        </Box>
                        <Box component="td" sx={{ ...num, py: 0.75, pb: end ? 1.5 : 0.75, borderBottom: b, color: colors.ink800, fontWeight: 400 }}>
                          {signedMoney(l.amount)}
                        </Box>
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </Box>

    </Box>
  );
}

/**
 * View A summary: a strip pinned just above the action bar (it stays put while the details scroll), three equal
 * cells split by hairlines: Invoice total, Royalty & fees, and Bill total in green.
 */
function SummaryStripA({ bill, invoices, franchise }: { bill: Bill; invoices: Invoice[]; franchise: Pick<Franchise, 'id' | 'name'> }) {
  const { totals } = billLines(bill, invoices, franchise);
  const pct = totals.gross ? `${Math.round((totals.retained / totals.gross) * 1000) / 10}%` : '';
  const cells = [
    { label: 'Invoice total', value: formatMoney(totals.gross), tone: colors.ink },
    { label: 'Royalty & fees', tag: pct, value: signedMoney(-totals.retained), tone: colors.ink },
    { label: 'Bill total', value: formatMoney(totals.payable), tone: colors.greenText },
  ];
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        bgcolor: colors.surfaceAlt,
        borderTop: `1px solid ${colors.line}`,
        flexShrink: 0,
      }}
    >
      {cells.map((c, i) => (
        <Box key={c.label} sx={{ px: 3, py: 1.5, minWidth: 0, ...(i > 0 && { borderLeft: `1px solid ${colors.line}` }) }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0, height: 22 }}>
            <Typography noWrap sx={{ fontSize: 12, lineHeight: '16px', color: colors.ink600 }}>
              {c.label}
            </Typography>
            {/* On the grey strip the tag takes the white on-grey look of the fee tags. */}
            {c.tag && <StatusChip tone="neutral" label={c.tag} sx={ON_GREY_TAG} />}
          </Box>
          <Typography noWrap sx={{ mt: 0.25, fontSize: 18, fontWeight: 700, lineHeight: '24px', color: c.tone, fontVariantNumeric: 'tabular-nums' }}>
            {c.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

export function BillReviewDrawer({
  bill,
  displayId,
  onClose,
  franchiseName,
  companyName,
  getInvoice,
  onOpenInvoice,
  onApprove,
  onDelete,
  onPrev,
  onNext,
  position,
  layoutE = false,
  franchise,
}: Props) {
  // The source invoice starts hidden; each newly opened bill starts that way again.
  const [docOpen, setDocOpen] = useState(false);
  /** Layout E: A = the earlier panel (status, totals, grouped lines), B = QuickBooks fields only. Kept while stepping bills. */
  const [viewE, setViewE] = useState<'a' | 'b'>('a');
  const isOpen = !!bill;
  // Layout D: a bill already paid to the franchise needs no approval, so it shows the payout instead.
  const polished = usePolish();
  const paidOutNoApproval = polished && !!bill && !bill.approvedOn && !!bill.paidOn;
  useEffect(() => {
    if (!isOpen) setDocOpen(false);
  }, [isOpen]);
  const docScrollRef = useRef<HTMLDivElement>(null);
  // The document pane only fits from lg up; below that the source invoice opens in its own panel.
  const docFits = useMediaQuery(useTheme().breakpoints.up('lg'));

  const invoices = bill ? billInvoiceIds(bill).map(getInvoice).filter((i): i is Invoice => !!i) : [];
  const calc = bill ? billBreakdown(bill) : null;
  /** Opens the document pane at the first page (or the invoice panel when the pane doesn't fit). */
  const showSource = () => {
    if (!docFits) {
      if (invoices[0]) onOpenInvoice(invoices[0].id);
      return;
    }
    setDocOpen(true);
    requestAnimationFrame(() => docScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }));
  };
  const payout = bill ? PAYOUT_META[bill.paidOn ? 'paid' : 'unpaid'] : null;
  const typeLabel = !bill
    ? ''
    : bill.installment
      ? `Bill ${bill.installment.index}/${bill.installment.count}`
      : isCombinedBill(bill)
        ? `Combined · ${invoices.length} invoices`
        : 'Single';
  const fileName = invoices[0] ? `Invoice_${invoices[0].number}_${companyName(invoices[0].companyId).replace(/\s+/g, '_')}.pdf` : '';

  return (
    <Drawer
      anchor="right"
      open={!!bill}
      onClose={onClose}
      slotProps={{ backdrop: { sx: { backgroundColor: 'rgba(38, 37, 39, 0.28)' } } }}
      PaperProps={{ sx: { width: { xs: '100%', lg: docOpen ? `min(${DETAILS_W + 720}px, 94vw)` : `${DETAILS_W}px` }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)', ...(polished && { overflowX: 'hidden' }) } }}
    >
      {bill && calc && payout && (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          {/* Header: close + title, Prev/Next centred, Approve + More actions right. */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              alignItems: 'center',
              gap: 2,
              px: 2,
              height: 60,
              borderBottom: `1px solid ${colors.line}`,
              flexShrink: 0,
            }}
          >
            {layoutE ? (
              // Layout E: "Bill # …" on the left; delete then close on the right; Approve moves to the footer.
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, pl: 1 }}>
                <Typography noWrap sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', minWidth: 0 }}>
                  Bill # {displayId}
                </Typography>
                {/* Step through the register: icon-only Prev / Next right after the title. */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
                  <Tooltip title={position ? `Previous bill · ${position}` : 'Previous bill'}>
                    <span>
                      <IconButton onClick={onPrev} disabled={!onPrev} aria-label="Previous bill" size="small" sx={{ ...iconBtnSx, width: 34, height: 34, color: colors.ink, '&.Mui-disabled': { color: colors.ink500 } }}>
                        <ChevronLeftRounded sx={{ fontSize: 26 }} />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title={position ? `Next bill · ${position}` : 'Next bill'}>
                    <span>
                      <IconButton onClick={onNext} disabled={!onNext} aria-label="Next bill" size="small" sx={{ ...iconBtnSx, width: 34, height: 34, color: colors.ink, '&.Mui-disabled': { color: colors.ink500 } }}>
                        <ChevronRightRounded sx={{ fontSize: 26 }} />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Box>
              </Box>
            ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
              <Tooltip title="Close">
                <IconButton onClick={onClose} aria-label="Close" size="small" sx={iconBtnSx}>
                  <CloseRounded fontSize="small" />
                </IconButton>
              </Tooltip>
              <Typography noWrap sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Bill {displayId}
              </Typography>
            </Box>
            )}

            {!layoutE && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Button variant="text" size="small" onClick={onPrev} disabled={!onPrev} startIcon={<ChevronLeftRounded />} sx={{ color: colors.ink, fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: colors.surface }, '&.Mui-disabled': { color: colors.ink500 } }}>
                Prev
              </Button>
              {position && <Typography sx={{ fontSize: 12, color: colors.ink600, px: 1, whiteSpace: 'nowrap' }}>{position}</Typography>}
              <Button variant="text" size="small" onClick={onNext} disabled={!onNext} endIcon={<ChevronRightRounded />} sx={{ color: colors.ink, fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: colors.surface }, '&.Mui-disabled': { color: colors.ink500 } }}>
                Next
              </Button>
            </Box>
            )}

            {layoutE && (
              <Box role="radiogroup" aria-label="Panel view" sx={{ display: 'flex', alignItems: 'center', height: 32, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }}>
                {(
                  [
                    ['a', 'A', 'Status, totals and lines by invoice'],
                    ['b', 'B', 'QuickBooks bill fields only'],
                  ] as const
                ).map(([v, label, hint]) => {
                  const on = viewE === v;
                  return (
                    <Tooltip key={v} title={hint}>
                      <ButtonBase
                        role="radio"
                        aria-checked={on}
                        onClick={() => setViewE(v)}
                        sx={{
                          height: 26,
                          minWidth: 36,
                          px: 1.5,
                          borderRadius: '6px',
                          fontSize: 13,
                          fontWeight: 600,
                          fontFamily: 'inherit',
                          color: on ? colors.paper : colors.ink700,
                          bgcolor: on ? colors.green : 'transparent',
                          transition: 'background-color 120ms ease, color 120ms ease',
                          '&:hover': { color: on ? colors.paper : colors.ink, bgcolor: on ? colors.green : colors.surface },
                        }}
                      >
                        {label}
                      </ButtonBase>
                    </Tooltip>
                  );
                })}
              </Box>
            )}

            {layoutE ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
                <Tooltip title="Delete bill">
                  <IconButton
                    onClick={() => onDelete(bill)}
                    aria-label="Delete bill"
                    size="small"
                    sx={{ ...iconBtnSx, '&:hover': { color: colors.red, bgcolor: colors.redSoft } }}
                  >
                    <BinIcon />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Close">
                  <IconButton onClick={onClose} aria-label="Close" size="small" sx={iconBtnSx}>
                    <CloseRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
              {bill.approvedOn ? (
                layoutE ? (
                  <Tooltip title={`Approved ${formatDate(bill.approvedOn)}`}>
                    <span>
                      <StatusChip tone="success" icon={<CheckRounded sx={{ fontSize: 14 }} />} label="Approved" />
                    </span>
                  </Tooltip>
                ) : (
                  <StatusChip tone="success" icon={<CheckRounded sx={{ fontSize: 14 }} />} label={`Approved ${formatDate(bill.approvedOn)}`} />
                )
              ) : paidOutNoApproval ? (
                layoutE ? (
                  <Tooltip title={`Paid to the franchise ${formatDate(bill.paidOn!)}`}>
                    <span>
                      <StatusChip tone="success" label="Paid" />
                    </span>
                  </Tooltip>
                ) : (
                  <StatusChip tone="neutral" label={`Paid out ${formatDate(bill.paidOn!)}`} />
                )
              ) : (
                <Button variant="contained" onClick={() => onApprove(bill)} sx={{ height: 36, px: 2.25, fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                  Approve bill
                </Button>
              )}
            </Box>
            )}
          </Box>

          <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
            {/* Document pane */}
            {docOpen && (
              <Box sx={{ flex: '1 1 0', minWidth: 0, display: { xs: 'none', lg: 'flex' }, flexDirection: 'column' }}>
                <Box sx={{ px: 2.5, py: 1.5, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <DescriptionOutlined sx={{ fontSize: 18, color: colors.ink600 }} />
                      <Typography noWrap sx={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{fileName}</Typography>
                      <StatusChip tone="info" label="Attached" />
                    </Box>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={() => setDocOpen(false)}
                      startIcon={<VisibilityOffOutlined sx={{ fontSize: '16px !important' }} />}
                      sx={{
                        height: 32,
                        px: 1.25,
                        flexShrink: 0,
                        fontSize: 13,
                        fontWeight: 600,
                        textTransform: 'none',
                        color: colors.ink800,
                        borderColor: colors.line,
                        borderRadius: `${radius.md}px`,
                        '&:hover': { borderColor: colors.ink400, bgcolor: colors.rowHover },
                      }}
                    >
                      Hide invoice
                    </Button>
                  </Box>
                </Box>
                <FittedPages scrollRef={docScrollRef}>
                  {invoices.map((inv) => (
                    <InvoiceDocument key={inv.id} invoice={inv} from={franchiseName(bill.franchiseId)} billTo={companyName(inv.companyId)} />
                  ))}
                </FittedPages>
              </Box>
            )}

            {/* Divider between the document and the details. */}
            {docOpen && <Box sx={{ width: '1px', bgcolor: colors.line, flexShrink: 0, display: { xs: 'none', lg: 'block' } }} />}

            {/* Details pane */}
            {/* Fixed width, so opening the source invoice adds room beside it instead of resizing it. */}
            <Box sx={{ flex: { xs: '1 1 0', lg: `0 0 ${DETAILS_W}px` }, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              {/* Layout D reserves the 8px scrollbar lane so the footer below lines up with the content above. */}
              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflow: 'auto',
                  ...(polished && { scrollbarGutter: 'stable' }),
                }}
              >
                {layoutE ? (
                  viewE === 'a' ? (
                    <BillCardsA
                      key={bill.id}
                      bill={bill}
                      invoices={invoices}
                      franchise={franchise}
                      franchiseName={franchiseName}
                      companyName={companyName}
                      onOpenInvoice={onOpenInvoice}
                    />
                  ) : (
                    <BillCardsB
                      key={bill.id}
                      bill={bill}
                      invoices={invoices}
                      franchise={franchise}
                      franchiseName={franchiseName}
                      companyName={companyName}
                      onOpenInvoice={onOpenInvoice}
                    />
                  )
                ) : (
                <>
                <Box sx={{ mx: 3, pt: 2.5, pb: 2.5, borderBottom: `1px solid ${colors.line}` }}>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    {!paidOutNoApproval && (
                      <StatusChip tone={bill.approvedOn ? 'success' : 'warning'} label={bill.approvedOn ? 'Approved' : 'Awaiting approval'} />
                    )}
                    <StatusChip tone={payout.tone} label={payout.label} />
                    {/* A single bill is the default, so only split and combined bills get a tag. */}
                  {typeLabel !== 'Single' && !layoutE && <StatusChip tone="neutral" label={typeLabel} />}
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, mt: 1.5 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 18, fontWeight: 700, color: colors.ink }}>{billCompanyLabel(bill, companyName)}</Typography>
                      <Typography sx={{ fontSize: 13, color: colors.ink600, mt: 0.25 }}>{franchiseName(bill.franchiseId)}</Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                      <Typography sx={{ fontSize: 12, color: colors.ink600 }}>Payable to franchise</Typography>
                      <Typography sx={{ fontSize: 22, fontWeight: 700, color: colors.ink, fontVariantNumeric: 'tabular-nums' }}>
                        {formatMoney(calc.breakdown.payable)}
                      </Typography>
                    </Box>
                  </Box>
                </Box>

                <Section title="Payment details">
                  <Box sx={grid3}>
                    <Field label="Balance due" value={formatMoney(bill.paidOn ? 0 : bill.amount)} strong />
                    <Field label="Paid amount" value={formatMoney(bill.paidOn ? bill.amount : 0)} />
                    <Field label="Paid on" value={bill.paidOn ? formatDate(bill.paidOn) : 'No payments'} />
                  </Box>
                </Section>

                <Section title="Bill details" last={layoutE}>
                  <Box sx={grid3}>
                    <Field label="Bill amount" value={formatMoney(bill.gross)} strong />
                    <Field
                      label={invoices.length > 1 ? 'Invoice numbers' : 'Invoice number'}
                      value={
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.25 }}>
                        {invoices.map((inv) => (
                          <CellLink key={inv.id} pill color={colors.gray900} label={`Open invoice ${inv.number}`} onClick={() => onOpenInvoice(inv.id)}>
                            {inv.number}
                          </CellLink>
                        ))}
                      </Box>
                    }
                    />
                    <Field label="Type" value={typeLabel} />
                    <Field label="Invoice date" value={formatDate(bill.invoiceDate)} />
                    <Field label="Bill date" value={formatDate(bill.billDate)} />
                    <Field label="Pay date" value={bill.payDate ? formatDate(bill.payDate) : '—'} />
                  </Box>
                </Section>

                {!layoutE && (
                <Section title="Line items" last aside={<Typography sx={{ fontSize: 13, color: colors.ink600 }}>{invoices.reduce((n, inv) => n + inv.lineItems.length, 0)} items</Typography>}>
                  <BillItemsTable bill={bill} invoices={invoices} breakdown={calc.breakdown} royaltyPct={calc.royaltyPct} feePct={calc.feePct} />
                </Section>
                )}
                </>
                )}

              </Box>
              {/* View A: the money summary sits just above the action bar, always in view. */}
              {layoutE && viewE === 'a' && (
                <SummaryStripA bill={bill} invoices={invoices} franchise={franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' }} />
              )}
              {/* Secondary actions sit at the bottom right, away from Approve in the header. */}
              {/* Layout D: right edge matches the content (24px gutter + 8px scrollbar lane); 16px above, 24px below like the sides. */}
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: 1,
                  mx: 3,
                  py: 2,
                  borderTop: `1px solid ${colors.line}`,
                  flexShrink: 0,
                  ...(polished && { mr: 'calc(24px + 8px)', pt: 2, pb: 3 }),
                  // Layout E: the rule above the action runs edge to edge; padding keeps the button inset.
                  ...(layoutE && { justifyContent: 'flex-end', mx: 0, mr: 0, px: 3 }),
                }}
              >
                {layoutE ? (
                  // Layout E: the bill's one action sits here; no Prev / Next.
                  bill.approvedOn ? (
                    <Tooltip title={`Approved ${formatDate(bill.approvedOn)}`}>
                      <span>
                        <StatusChip tone="success" icon={<CheckRounded sx={{ fontSize: 14 }} />} label="Approved" />
                      </span>
                    </Tooltip>
                  ) : paidOutNoApproval ? (
                    <Tooltip title={`Paid to the franchise ${formatDate(bill.paidOn!)}`}>
                      <span>
                        <StatusChip tone="success" label="Paid" />
                      </span>
                    </Tooltip>
                  ) : (
                    <Button variant="contained" onClick={() => onApprove(bill)} sx={{ height: 38, px: 2.25, borderRadius: '8px', fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                      Approve bill
                    </Button>
                  )
                ) : (
                <>
                  <Tooltip title="Delete bill">
                    <IconButton
                      onClick={() => onDelete(bill)}
                      aria-label="Delete bill"
                      sx={{
                        ...iconBtnSx,
                        width: 36,
                        height: 36,
                        border: `1px solid ${colors.line}`,
                        '&:hover': { color: colors.red, borderColor: 'rgba(179, 35, 24, 0.24)', bgcolor: colors.redSoft },
                      }}
                    >
                      <DeleteOutlineRounded fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Button
                    variant="outlined"
                    startIcon={<DescriptionOutlined />}
                    onClick={docOpen && docFits ? () => setDocOpen(false) : showSource}
                    sx={{ height: 36, px: 1.75, fontWeight: 600, textTransform: 'none', color: colors.ink800, borderColor: colors.line, '&:hover': { borderColor: colors.ink400, bgcolor: colors.rowHover } }}
                  >
                    {docOpen && docFits ? 'Hide source invoice' : invoices.length > 1 ? 'View source invoices' : 'View source invoice'}
                  </Button>
                </>
                )}
              </Box>
            </Box>
          </Box>
        </Box>
      )}
    </Drawer>
  );
}
