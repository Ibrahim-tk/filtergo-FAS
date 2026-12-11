import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { polish } from '../../theme/polish';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Popover from '@mui/material/Popover';
import ListItemIcon from '@mui/material/ListItemIcon';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import TextField from '@mui/material/TextField';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Skeleton from '@mui/material/Skeleton';
import { LATENCY, useSimulatedLoad } from '../../utils/simulate';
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
import type { Bill, Franchise, Invoice, PayableBreakdown, QboBillLine, QboBillMeta } from '../../types/fas';
import { usePolish } from '../../theme/polish';
import { StatusChip, chipToneSx } from '../ui/StatusChip';
import { billCompanyLabel, billInvoiceIds, isCombinedBill } from '../../utils/bills';
import { computePayable, formatDate, formatMoney, invoiceGross, lineItemTotal, round2 } from '../../utils/payable';
import { billBreakdown } from './BillSources';
import { CellLink } from './CellLink';
import { INLINE_EDIT_SX } from './inlineEdit';
import { AccountSelect } from './AccountSelect';
import { FORM_FIELD_SX } from './formField';
import { FittedPages, InvoiceDocument, PdfLoader } from './InvoiceDocument';
import { APPROVAL_META_E, PAYOUT_META, PAYOUT_META_E, approvalOf, daysBetween, paymentStatusOf } from './sheetFormat';
import { useRole } from '../../state/auth';
import { ConfirmDialog } from './ConfirmDialog';
import { todayIso } from '../../utils/period';
import {
  ACCOUNTS,
  TERMS_OPTIONS,
  accountOptions,
  addDaysIso,
  billDueDate,
  billLines as allBillLines,
  billMemo,
  billPayWithin,
  billVendor,
  invoiceDigits,
  lineLabel,
  payWithinLabel,
  termsDays,
  plainDescription,
  parentAccountName,
} from '../../utils/qboBill';

/** Layout E: whether the line items include the credit (negative) lines; set from the panel's actions menu. */
const CreditLinesContext = createContext(false);

/**
 * The bill panel's line items leave out the credit (negative) lines, e.g. 450200 Royalties & fees and territory
 * notes, unless "Show credit lines" is on; totals always come from the full bill.
 */
function billLines(bill: Parameters<typeof allBillLines>[0], invoices: Invoice[], f: Parameters<typeof allBillLines>[2], showCredits = false) {
  const out = allBillLines(bill, invoices, f);
  if (showCredits) return out;
  return {
    ...out,
    groups: out.groups.map((g) => ({ ...g, lines: g.lines.filter((l) => l.amount >= 0) })).filter((g) => g.lines.length),
  };
}

/**
 * What's left in Sales clearing once the bill posts: the invoices' gross sits there once paid, and the bill's
 * clearing lines (payment and royalty & fees collected) draw it back down, so a bill that accounts for everything ends at zero.
 */
function endingBalanceOf({ groups, totals }: ReturnType<typeof allBillLines>) {
  const drawn = groups.reduce((t, g) => t + g.lines.filter((l) => l.account.code === ACCOUNTS.clearing.code).reduce((s, l) => s + l.amount, 0), 0);
  // `|| 0` turns a rounded -0 into 0, so a cleared balance never reads "-$0.00".
  return round2(totals.gross - drawn) || 0;
}

/** billLines with the panel's "Show credit lines" setting applied. */
function useBillLines(bill: Parameters<typeof allBillLines>[0], invoices: Invoice[], f: Parameters<typeof allBillLines>[2]) {
  return billLines(bill, invoices, f, useContext(CreditLinesContext));
}
import { colors, motion, radius } from '../../theme/tokens';
import { isOtherFranchise } from '../../utils/other';

/** Width of the bill details pane, the same whether or not the source invoice is open. */
const DETAILS_W = 760;
/** Layout E bill panel: the A / B / C view switch is temporarily hidden; set to true to bring it back. */
const SHOW_VIEW_SWITCH = false;
/** Line items table layouts in the bill panel: A (numbered invoices with their lines) or B (Invoices / Category columns). */
type LinesLayout = 'a' | 'b';
/** The A / B line items switch is hidden; the panel shows layout B. Set to true to bring the switch back. */
const SHOW_LINES_LAYOUT_SWITCH = false;
/** The bill details A / B switch in the panel header. */
const SHOW_DETAILS_LAYOUT_SWITCH = false;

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
  /** Left out for view-only (franchise owners): a pending bill shows a Pending tag instead. */
  onApprove?: (bill: Bill) => void;
  /** Left out for the accountant role, which only reads and pays bills. */
  onDelete?: (bill: Bill) => void;
  /** Accountant role: an approved, unpaid bill offers "Mark as paid" in the footer. */
  onMarkPaid?: (bill: Bill) => void;
  /** Layout E: opens Edit bill (offered only while the bill is pending approval). */
  onEdit?: (bill: Bill) => void;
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
  fontSize: 12,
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
                  {multi && <Box sx={{ fontSize: 13, color: colors.ink600, mt: 0.25 }}>{r.inv.number}</Box>}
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
        <TotalLine label="Payout" value={formatMoney(breakdown.payable)} total />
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
/** The edit header's Bill date and Payment due. */
const INLINE_FIELD_SX = { width: 150, ...INLINE_EDIT_SX } as const;

const PILL_GAP = 6;
/** Room kept for the "+N" pill, and for a pill widening to show its arrow on hover. */
const MORE_PILL_W = 44;
const HOVER_SLACK = 18;

/**
 * The bill's invoices as the table's pills, on one line: as many as fit, then a "+N" pill (its tooltip lists the
 * rest). A hidden copy of every pill measures them, so the count follows the space.
 */
function InvoicePills({ invoices, onOpen }: { invoices: Invoice[]; onOpen?: (invoiceId: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(invoices.length);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const measure = measureRef.current;
    if (!box || !measure) return;
    const calc = () => {
      const widths = Array.from(measure.children, (c) => (c as HTMLElement).offsetWidth);
      const room = box.clientWidth - HOVER_SLACK;
      let used = 0;
      let n = 0;
      for (let i = 0; i < widths.length; i += 1) {
        const next = used + (i ? PILL_GAP : 0) + widths[i];
        const left = widths.length - (i + 1);
        if (next + (left ? PILL_GAP + MORE_PILL_W : 0) > room) break;
        used = next;
        n = i + 1;
      }
      setFit(Math.max(1, n));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(box);
    return () => ro.disconnect();
  }, [invoices]);
  const rest = invoices.slice(fit);
  const pill = chipToneSx('neutral');
  return (
    <Box ref={boxRef} sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: `${PILL_GAP}px`, minWidth: 0, fontSize: 13 }}>
      {/* Zero-size and clipped, so the measuring copy never widens the panel (no sideways scroll). */}
      <Box ref={measureRef} aria-hidden sx={{ position: 'absolute', top: 0, left: 0, width: 0, height: 0, overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none', display: 'flex', gap: `${PILL_GAP}px` }}>
        {invoices.map((inv) => (
          <Box key={inv.id} component="span" sx={{ ...pill, flexShrink: 0 }}>
            {inv.number}
          </Box>
        ))}
      </Box>
      {invoices.slice(0, fit).map((inv) =>
        onOpen ? (
          <CellLink key={inv.id} pill weight={400} color={colors.gray900} label={`Open invoice ${inv.number}`} onClick={() => onOpen(inv.id)}>
            {inv.number}
          </CellLink>
        ) : (
          <Box key={inv.id} component="span" sx={pill}>
            {inv.number}
          </Box>
        ),
      )}
      {rest.length > 0 && (
        <Tooltip title={rest.map((i) => i.number).join(', ')}>
          <Box
            component="span"
            aria-label={`${rest.length} more invoices: ${rest.map((i) => i.number).join(', ')}`}
            sx={pill}
          >
            +{rest.length}
          </Box>
        </Tooltip>
      )}
    </Box>
  );
}

/** Layout B's two bill statuses, the same for every role: payment (Paid / Unpaid) and approval (Pending / Approved). */
function billStatuses(bill: Bill) {
  const paid = !!bill.paidOn;
  const approved = approvalOf(bill) === 'approved';
  return {
    payment: { ...PAYOUT_META_E[paid ? 'paid' : 'unpaid'], hint: paid ? `Paid ${formatDate(bill.paidOn!)}` : 'Payment to franchise pending' },
    approval: { ...APPROVAL_META_E[approved ? 'approved' : 'pending'], hint: !approved ? 'Awaiting approval' : bill.approvedOn ? `Approved ${formatDate(bill.approvedOn)}` : 'Approved' },
  };
}

/** View B's grey statement card: vendor, memo and payable on the left; the bill's references on the right. Shared by views B and C. */
function BillHeaderB({
  bill,
  invoices,
  franchise,
  franchiseName,
  split = false,
  edit,
  loading = false,
  zLayout = false,
  onOpenInvoice,
}: {
  bill: Bill;
  invoices: Invoice[];
  franchise?: Franchise;
  franchiseName: (id: string) => string;
  /** Details layout B: a Z pattern — vendor → total and statuses on top, invoices → dates below. */
  zLayout?: boolean;
  /** Layout B: the invoice pills open their invoice. */
  onOpenInvoice?: (invoiceId: string) => void;
  /** View C: edge to edge, the left column on grey, a divider, the references on white. */
  split?: boolean;
  /** The bill is loading: its values show as shimmering bars under their labels. */
  loading?: boolean;
  /** Edit bill: Bill date and Payment due edit in place; the total comes from the edited lines (red when off). */
  edit?: {
    billDate: string;
    onBillDate: (iso: string) => void;
    terms: number;
    onTerms: (days: number) => void;
    /** Header B: the due date, set directly (the payment terms stay as they are). */
    dueDate?: string;
    onDueDate?: (iso: string) => void;
    total: number;
    /** Set when the lines no longer add up to the invoices' payout: the tooltip text. */
    mismatch?: string;
  };
}) {
  const f = franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' };
  const { totals } = billLines(bill, invoices, f);
  const approval = APPROVAL_META_E[approvalOf(bill)];
  const payout = PAYOUT_META_E[bill.paidOn ? 'paid' : 'unpaid'];
  // The accountant's Bills table says "Bill approval" and "Payment status" (Paid, Unpaid or Overdue with how long ago);
  // his bill panel says the same, so a bill reads alike in the row and when opened.
  const payments = useRole() === 'accountant';
  const due = billDueDate(bill, franchise);
  const overdue = payments && !edit && paymentStatusOf(bill, due, todayIso()) === 'overdue';
  const overdueDays = overdue ? daysBetween(due, todayIso()) : 0;
  const caps = { fontSize: 12, fontWeight: 500, color: colors.ink600, lineHeight: '16px' } as const;
  /** While loading, a value is a shimmering bar of about its size. */
  const shimmer = (width: number | string, height = 14) => <Skeleton animation="wave" variant="rounded" width={width} height={height} sx={{ borderRadius: '4px' }} />;
  const ref = (label: string, value: ReactNode, strong?: boolean) => (
    <Box sx={{ display: 'contents' }}>
      <Typography sx={{ fontSize: 12, color: colors.ink600, lineHeight: '32px' }}>{label}</Typography>
      <Typography component="div" sx={{ fontSize: 13, fontWeight: strong ? 600 : 500, color: colors.ink, lineHeight: '20px', minHeight: 32, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, fontVariantNumeric: 'tabular-nums' }}>
        {loading ? shimmer(72) : value}
      </Typography>
    </Box>
  );
  if (zLayout) {
    /** Label above its value, right-aligned (the dates on the bottom right). */
    const field = (label: string, value: ReactNode) => (
      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
        <Typography sx={caps}>{label}</Typography>
        <Box sx={{ mt: 0.75, minHeight: edit ? 32 : 24, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontSize: 14, fontWeight: 600, color: colors.ink, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {loading ? shimmer(64) : value}
        </Box>
      </Box>
    );
    const billInvoices = (bill.invoiceIds?.length ? bill.invoiceIds : [bill.invoiceId]).map((id) => invoices.find((i) => i.id === id)).filter((i): i is Invoice => !!i);
    // Z pattern: who is paid → what they get; then the invoices → the bill's dates. The status sits by the title.
    return (
      <Box sx={{ borderBottom: `1px solid ${colors.line}`, px: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 3, py: 2.5 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={caps}>Vendor (Franchise)</Typography>
            {loading ? (
              <Box sx={{ mt: 0.75, height: 24, display: 'flex', alignItems: 'center' }}>{shimmer(260, 16)}</Box>
            ) : (
              <Typography sx={{ mt: 0.75, fontSize: 17, fontWeight: 700, lineHeight: '24px', letterSpacing: '-0.01em', color: colors.ink, overflowWrap: 'anywhere' }}>
                {billVendor(bill, f)}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0 }}>
            <Typography sx={caps}>Payout</Typography>
            {loading ? (
              <Box sx={{ mt: 0.5, height: 32, display: 'flex', alignItems: 'center' }}>{shimmer(130, 24)}</Box>
            ) : (
              <Box sx={{ mt: 0.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {edit?.mismatch && (
                  <Tooltip title={edit.mismatch}>
                    <InfoOutlined aria-label={edit.mismatch} sx={{ fontSize: 18, color: colors.red }} />
                  </Tooltip>
                )}
                <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.01em', color: edit?.mismatch ? colors.red : colors.greenText, fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(edit ? edit.total : totals.payable)}
                </Typography>
              </Box>
            )}
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 4, pb: 2.5 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={caps}>{billInvoices.length === 1 ? 'Invoice' : 'Invoices'}</Typography>
            <Box sx={{ mt: 0.75, minHeight: 24 }}>
              {loading ? <Box sx={{ display: 'flex', gap: 0.75 }}>{shimmer(96, 24)}{shimmer(36, 24)}</Box> : <InvoicePills invoices={billInvoices} onOpen={onOpenInvoice} />}
            </Box>
          </Box>
          {/* Bill date and Due date only; in Edit bill both are set directly. */}
          {field(
            'Bill date',
            edit ? (
              <TextField
                type="date"
                size="small"
                value={edit.billDate}
                onChange={(e) => e.target.value && edit.onBillDate(e.target.value)}
                slotProps={{ htmlInput: { 'aria-label': 'Bill date' } }}
                sx={{ ...INLINE_FIELD_SX, mr: -1 }}
              />
            ) : (
              formatDate(bill.billDate)
            ),
          )}
          {field(
            'Due date',
            edit?.onDueDate ? (
              <TextField
                type="date"
                size="small"
                value={edit.dueDate ?? addDaysIso(edit.billDate, edit.terms)}
                onChange={(e) => e.target.value && edit.onDueDate?.(e.target.value)}
                slotProps={{ htmlInput: { 'aria-label': 'Due date', min: edit.billDate } }}
                sx={{ ...INLINE_FIELD_SX, mr: -1 }}
              />
            ) : (
              formatDate(billDueDate(bill, franchise))
            ),
          )}
        </Box>
      </Box>
    );
  }

  return (
    <>
      {/* Statement header on a grey card: who is paid on the left, the bill's references on the right. */}
      <Box
        sx={
          split
            ? { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', borderBottom: `1px solid ${colors.line}` }
            : { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 250px', columnGap: 4, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, py: 2.25 }
        }
      >
        <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', ...(split && { bgcolor: colors.surface, px: 3, py: 2.5 }) }}>
          <Typography sx={caps}>Vendor (Franchise)</Typography>
          {loading ? (
            <Box sx={{ mt: 0.75, height: 24, display: 'flex', alignItems: 'center' }}>{shimmer('70%', 16)}</Box>
          ) : (
          <Typography sx={{ mt: 0.75, fontSize: 17, fontWeight: 700, lineHeight: '24px', letterSpacing: '-0.01em', color: colors.ink, overflowWrap: 'anywhere' }}>
            {billVendor(bill, f)}
          </Typography>
          )}
          {isOtherFranchise(bill.franchiseId) ? (
            <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>{invoices[0]?.territory ?? f.territory ?? EMPTY}</Typography>
          ) : (
            // The franchise billed, apart from the vendor: one owner's vendor can be paid for several franchises.
            <>
              <Typography sx={{ ...caps, mt: 2.5 }}>Franchise</Typography>
              {loading ? (
                <Box sx={{ mt: 0.75, height: 20, display: 'flex', alignItems: 'center' }}>{shimmer(64)}</Box>
              ) : (
                <Typography sx={{ mt: 0.75, fontSize: 14, fontWeight: 600, color: colors.ink, overflowWrap: 'anywhere' }}>{f.name}</Typography>
              )}
            </>
          )}
          <Typography sx={{ ...caps, mt: 2.5 }}>Memo</Typography>
          <Box sx={{ mt: 0.75, fontSize: 14, color: colors.ink, overflowWrap: 'anywhere' }}>
            {loading ? <Box sx={{ display: 'flex', gap: 0.75 }}>{shimmer(110, 24)}{shimmer(36, 24)}</Box> : <MemoTags bill={bill} invoices={invoices} />}
          </Box>
          {/* What the franchise receives, pinned to the card's bottom-left beside the references. */}
          <Box sx={{ mt: 'auto', pt: 2.5 }}>
            <Typography sx={caps}>Bill total</Typography>
            <Box sx={{ mt: 0.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
              {loading ? (
                <Box sx={{ height: 32, display: 'flex', alignItems: 'center' }}>{shimmer(130, 24)}</Box>
              ) : (
              <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.01em', color: edit?.mismatch ? colors.red : colors.greenText, fontVariantNumeric: 'tabular-nums' }}>
                {formatMoney(edit ? edit.total : totals.payable)}
              </Typography>
              )}
              {edit?.mismatch && (
                <Tooltip title={edit.mismatch}>
                  <InfoOutlined aria-label={edit.mismatch} sx={{ fontSize: 18, color: colors.red }} />
                </Tooltip>
              )}
            </Box>
          </Box>
        </Box>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'auto auto',
            columnGap: 2,
            alignContent: 'start',
            ...(split && { bgcolor: colors.paper, borderLeft: `1px solid ${colors.line}`, px: 3, py: 2.5 }),
          }}
        >
          {ref(
            'Bill date',
            edit ? (
              <TextField
                type="date"
                size="small"
                value={edit.billDate}
                onChange={(e) => e.target.value && edit.onBillDate(e.target.value)}
                slotProps={{ htmlInput: { 'aria-label': 'Bill date' } }}
                sx={INLINE_FIELD_SX}
              />
            ) : (
              formatDate(bill.billDate)
            ),
          )}
          {ref('Due date', formatDate(edit ? addDaysIso(edit.billDate, edit.terms) : billDueDate(bill, franchise)), true)}
          {ref(
            'Payment due',
            edit ? (
              <TextField
                select
                size="small"
                value={String(edit.terms)}
                onChange={(e) => edit.onTerms(Number(e.target.value))}
                slotProps={{ htmlInput: { 'aria-label': 'Payment due' } }}
                sx={INLINE_FIELD_SX}
              >
                {TERMS_OPTIONS.map((d) => (
                  <MenuItem key={d} value={String(d)} sx={{ fontSize: 13 }}>
                    {payWithinLabel(d)}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              billPayWithin(bill, franchise)
            ),
          )}
          {ref(payments ? 'Bill approval' : 'Approval', <StatusChip tone={approval.tone} label={approval.label} />)}
          {ref(
            payments ? 'Payment status' : 'Bill status',
            overdue ? (
              <>
                <StatusChip tone="error" label="Overdue" />
                <Box component="span" sx={{ fontSize: 12, fontWeight: 400, color: colors.ink500 }}>
                  {overdueDays} {overdueDays === 1 ? 'day' : 'days'} ago
                </Box>
              </>
            ) : (
              <>
                <StatusChip tone={payout.tone} label={payout.label} />
                {bill.paidOn && formatDate(bill.paidOn)}
              </>
            ),
          )}
        </Box>
      </Box>

    </>
  );
}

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
  const { groups, totals } = useBillLines(bill, invoices, f);
  const keptPct = totals.gross ? Math.round((totals.retained / totals.gross) * 1000) / 10 : 0;
  const lineCount = groups.reduce((t, g) => t + g.lines.length, 0);
  const endingBalance = endingBalanceOf(allBillLines(bill, invoices, f));
  const [listOpen, setListOpen] = useState(true);

  // Type scale: 12px grey for section and field labels, 13–14px ink for values, 16px+ for the vendor and totals.
  const num = { fontVariantNumeric: 'tabular-nums', textAlign: 'right', whiteSpace: 'nowrap' } as const;
  const th = { py: 1, px: polish.cellPx, fontSize: 12, fontWeight: 600, color: colors.ink600, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 1, px: polish.cellPx, fontSize: 13, lineHeight: '20px', color: colors.ink, verticalAlign: 'top' } as const;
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
      <BillHeaderB bill={bill} invoices={invoices} franchise={franchise} franchiseName={franchiseName} />

      {/* Line items heading: line count, and one toggle that shows or hides the ledger (open by default). */}
      <Box sx={{ mt: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            Bill items
          </Typography>
          <Tooltip title={`${lineCount} lines, ${groups.length} invoices`}>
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
                          <CellLink pill weight={400} color={colors.gray900} label={`Open invoice ${g.invoice.number}`} onClick={() => onOpenInvoice(g.invoice.id)}>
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
          {sumRow('Fees', formatMoney(totals.retained), { tag: `${keptPct}%` })}
          <Box sx={{ borderTop: `1px solid ${colors.line}` }} />
          {sumRow('Bill total', formatMoney(totals.payable), { strong: true, big: true })}
          <Box sx={{ borderTop: `1px solid ${colors.line}` }} />
          {sumRow('Ending balance', formatMoney(endingBalance), { strong: true })}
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
  const nums = ids.map((id) => invoiceDigits(numberOf(id)));
  // A memo that lists exactly the bill's invoices (in any order) still reads as tags; only a typed memo shows as text.
  const listed = memo.replace(/^Invoices?\s+/, '').split(/,\s*/).sort().join(',');
  if (memo !== auto && listed !== [...nums].sort().join(',')) return <>{memo || EMPTY}</>;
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
              <Tooltip title={`Bill status: ${payout.label}`}>
                <span>
                  <StatusChip tone={payout.tone} label={payout.label} />
                </span>
              </Tooltip>
            </Box>
          </Box>
        }
      >
        <Box sx={pairGrid}>
          <Pair label="Vendor (Franchise)">{billVendor(bill, f)}</Pair>
          {!isOtherFranchise(bill.franchiseId) && <Pair label="Franchise">{f.name}</Pair>}
          {/* "Other" bills have no franchise, so no territory and no franchise fee rates. */}
          {!isOtherFranchise(bill.franchiseId) && <Pair label="Territory">{invoices[0]?.territory ?? f.territory ?? EMPTY}</Pair>}
          <Pair label="Bill date">{formatDate(bill.billDate)}</Pair>
          <Pair label={`Due date (${billPayWithin(bill, franchise).toLowerCase()})`}>{formatDate(billDueDate(bill, franchise))}</Pair>
          <Pair label="Balance">
            <Box component="span" sx={{ fontWeight: 700 }}>{formatMoney(bill.paidOn ? 0 : bill.amount)}</Box>
          </Pair>
          {/* Memo as tags: the first invoice, then +N for the rest (listed on hover). */}
          <Pair label="Memo">
            <MemoTags bill={bill} invoices={invoices} />
          </Pair>
          {bill.paidOn && <Pair label="Paid on">{formatDate(bill.paidOn)}</Pair>}
          {/* Fee rates in one line instead of a table: zero rates read grey. */}
          {!isOtherFranchise(bill.franchiseId) && (
            <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
              <Pair label="Fees">
                <FeeRatesLine invoices={invoices} onGrey />
              </Pair>
            </Box>
          )}
        </Box>
      </SectionE>

      <LineItemsA bill={bill} invoices={invoices} f={f} companyName={companyName} onOpenInvoice={onOpenInvoice} />
    </Box>
  );
}

/** View A's "Line items" section: count tag, one show/hide toggle, and the invoice-numbered table. Shared by views A and C. */
function LineItemsA({
  bill,
  invoices,
  f,
  companyName,
  onOpenInvoice,
  hideCustomer,
  tableLayout = 'a',
}: {
  bill: Bill;
  invoices: Invoice[];
  f: Pick<Franchise, 'id' | 'name'>;
  companyName: (id: string) => string;
  onOpenInvoice: (invoiceId: string) => void;
  hideCustomer?: boolean;
  /** A: description and account under each invoice; B: Invoices / Category / Description columns. */
  tableLayout?: LinesLayout;
}) {
  const lineCount = useBillLines(bill, invoices, f).groups.reduce((t, g) => t + g.lines.length, 0);
  /** The heading's dropdown: line items start open; it hides or shows them all at once. */
  const [listOpen, setListOpen] = useState(true);
  return (
    <SectionE
      title={
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
            Bill items
            <Tooltip title={`${lineCount} lines, ${invoices.length} invoices`}>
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
        {tableLayout === 'b' ? (
          <BillLinesTableB bill={bill} invoices={invoices} franchise={f} companyName={companyName} onOpenInvoice={onOpenInvoice} />
        ) : (
          <BillLinesTableA bill={bill} invoices={invoices} franchise={f} companyName={companyName} onOpenInvoice={onOpenInvoice} hideCustomer={hideCustomer} />
        )}
      </Collapse>
    </SectionE>
  );
}

/** View C: view B's statement card on top, then view A's line items (no customer names); view A's summary strip sits in the footer. */
function BillCardsC({
  bill,
  invoices,
  franchise,
  franchiseName,
  companyName,
  onOpenInvoice,
  tableLayout,
  loading = false,
  detailsLayout = 'a',
}: {
  bill: Bill;
  invoices: Invoice[];
  franchise?: Franchise;
  franchiseName: (id: string) => string;
  companyName: (id: string) => string;
  onOpenInvoice: (invoiceId: string) => void;
  tableLayout?: LinesLayout;
  /** The bill's lines are on their way: skeleton lines stand in for Bill items. */
  loading?: boolean;
  /** Details layout: A = two columns, B = Z pattern. */
  detailsLayout?: 'a' | 'b';
}) {
  const f = franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' };
  return (
    <Box>
      <BillHeaderB bill={bill} invoices={invoices} franchise={franchise} franchiseName={franchiseName} split loading={loading} zLayout={detailsLayout === 'b'} onOpenInvoice={onOpenInvoice} />
      {loading ? (
        <BillItemsSkeleton />
      ) : (
        <Box sx={{ animation: `fadeIn ${motion.base}ms ${motion.ease}` }}>
          <LineItemsA bill={bill} invoices={invoices} f={f} companyName={companyName} onOpenInvoice={onOpenInvoice} hideCustomer tableLayout={tableLayout} />
        </Box>
      )}
    </Box>
  );
}

/** Bill items while the lines load: the section's title and a few line rows, as shimmering bars. */
function BillItemsSkeleton() {
  return (
    <Box aria-hidden sx={{ px: 3, pt: 3, pb: 2 }}>
      <Skeleton animation="wave" variant="text" width={120} sx={{ fontSize: 18 }} />
      <Box sx={{ mt: 2.5, display: 'grid', rowGap: 1.75 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr) minmax(0, 0.8fr) 64px', columnGap: 3, alignItems: 'center' }}>
            <Skeleton animation="wave" variant="rounded" height={20} sx={{ borderRadius: '999px' }} />
            <Skeleton animation="wave" variant="text" width={['80%', '64%', '72%'][i % 3]} />
            <Skeleton animation="wave" variant="text" width={['70%', '56%', '62%'][i % 3]} />
            <Skeleton animation="wave" variant="text" />
          </Box>
        ))}
      </Box>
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
  hideCustomer = false,
}: {
  bill: Bill;
  invoices: Invoice[];
  franchise: Pick<Franchise, 'id' | 'name'>;
  companyName: (id: string) => string;
  onOpenInvoice: (invoiceId: string) => void;
  /** View C: the invoice row shows only the invoice number (customer in its tooltip). */
  hideCustomer?: boolean;
}) {
  const { groups } = useBillLines(bill, invoices, franchise);

  const th = { py: 1.25, px: polish.cellPx, fontSize: 12, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 1.25, px: polish.cellPx, fontSize: 13, lineHeight: '20px', color: colors.ink600, verticalAlign: 'middle' } as const;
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
                      {hideCustomer ? (
                        <Tooltip title={companyName(g.invoice.companyId)} placement="top-start">
                          <span>
                            <CellLink pill weight={400} color={colors.gray900} label={`Open invoice ${g.invoice.number}`} onClick={() => onOpenInvoice(g.invoice.id)}>
                              {g.invoice.number}
                            </CellLink>
                          </span>
                        </Tooltip>
                      ) : (
                        <CellLink pill weight={400} color={colors.gray900} label={`Open invoice ${g.invoice.number}`} onClick={() => onOpenInvoice(g.invoice.id)}>
                          {g.invoice.number}
                        </CellLink>
                      )}
                      {!hideCustomer && (
                      <Typography noWrap sx={{ fontSize: 13, color: colors.ink800, minWidth: 0 }}>
                        <Box component="span" aria-hidden sx={{ color: colors.ink500, mr: 1 }}>
                          ·
                        </Box>
                        {companyName(g.invoice.companyId)}
                      </Typography>
                      )}
                    </Box>
                  </Box>
                  <Box component="td" sx={{ ...num, fontWeight: 500, color: colors.ink, borderBottom: 'none', pt: 1.5 }}>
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
 * Line items layout B: # | Invoices | Category | Description | Amount. Each invoice gets a row with its
 * number, invoice pill and total; its account lines follow underneath, and a divider closes the group before the next one.
 */
function BillLinesTableB({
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
  const { groups } = useBillLines(bill, invoices, franchise);

  const th = { py: 1.25, px: polish.cellPx, fontSize: 12, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 0.75, px: polish.cellPx, fontSize: 13, lineHeight: '20px', color: colors.ink600, verticalAlign: 'middle' } as const;
  const num = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;
  /** The column line after Invoices, and the room it leaves before Category. */
  const rule = { borderRight: `1px solid ${colors.line}` } as const;
  const afterRule = { pl: 2 } as const;

  return (
    <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
      <thead>
        <tr>
          <Box component="th" sx={{ ...th, width: 36 }}>#</Box>
          <Box component="th" sx={{ ...th, ...rule, width: 120 }}>Invoices</Box>
          <Box component="th" sx={{ ...th, ...afterRule, width: '38%' }}>Category</Box>
          <Box component="th" sx={th}>Description</Box>
          <Box component="th" sx={{ ...th, ...num, width: 96 }}>Amount</Box>
        </tr>
      </thead>
      <tbody>
        {groups.map((g, gi) => (
          <Fragment key={g.invoice.id}>
            {/* The invoice's lines start beside its number and pill; its total closes the group. */}
            {g.lines.map((l, i) => {
              const pad = { pt: i === 0 ? 1.5 : 0.75, pb: 0.75 };
              return (
                <tr key={`${l.kind}-${i}`}>
                  <Box component="td" sx={{ ...td, ...pad, color: colors.ink600 }}>{i === 0 ? gi + 1 : null}</Box>
                  <Box component="td" sx={{ ...td, ...pad, ...rule }}>
                    {i === 0 && (
                      <Tooltip title={companyName(g.invoice.companyId)} placement="top-start">
                        <span>
                          <CellLink pill weight={400} color={colors.gray900} label={`Open invoice ${g.invoice.number}`} onClick={() => onOpenInvoice(g.invoice.id)}>
                            {g.invoice.number}
                          </CellLink>
                        </span>
                      </Tooltip>
                    )}
                  </Box>
                  <Box component="td" sx={{ ...td, ...pad, ...afterRule }}>
                    {/* The parent account only ("28000 Franchisees Sales Clearing"), not the franchise's sub-account. */}
                    <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: colors.ink600, fontVariantNumeric: 'tabular-nums' }}>
                      {l.account.code} {parentAccountName(l.account.code, l.account.name)}
                    </Typography>
                  </Box>
                  <Box component="td" sx={{ ...td, ...pad, color: colors.ink600 }}>
                    <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'inherit' }}>{plainDescription(l.qboDescription) || l.label}</Typography>
                  </Box>
                  <Box component="td" sx={{ ...td, ...pad, ...num }}>{signedMoney(l.amount)}</Box>
                </tr>
              );
            })}
            {/* The invoice total: only its amount has a line above it. */}
            <tr>
              <Box component="td" sx={{ ...td, py: 0.75, borderBottom: `1px solid ${colors.line}` }} />
              <Box component="td" sx={{ ...td, py: 0.75, ...rule, borderBottom: `1px solid ${colors.line}` }} />
              <Box component="td" sx={{ ...td, py: 0.75, ...afterRule, borderBottom: `1px solid ${colors.line}` }} />
              <Box component="td" sx={{ ...td, py: 0.75, borderBottom: `1px solid ${colors.line}` }} />
              <Box component="td" sx={{ ...td, ...num, py: 0.75, fontWeight: 500, color: colors.ink, borderTop: `1px solid ${colors.line}`, borderBottom: `1px solid ${colors.line}` }}>
                {formatMoney(g.gross)}
              </Box>
            </tr>
          </Fragment>
        ))}
      </tbody>
    </Box>
  );
}

/**
 * View A summary: a strip pinned just above the action bar (it stays put while the details scroll), three equal
 * cells split by hairlines: Invoice total, Royalty & fees, and Bill total in green.
 */
function SummaryStripA({ bill, invoices, franchise, loading = false, totalLabel = 'Bill total' }: { bill: Bill; invoices: Invoice[]; franchise: Pick<Franchise, 'id' | 'name'>; loading?: boolean; /** Layout B: "Payout". */ totalLabel?: string }) {
  const { totals } = allBillLines(bill, invoices, franchise);
  const pct = totals.gross ? `${Math.round((totals.retained / totals.gross) * 1000) / 10}%` : '';
  const cells = [
    { label: 'Invoice total', value: formatMoney(totals.gross), tone: colors.ink },
    { label: 'Royalty & fees', tag: pct, value: signedMoney(-totals.retained), tone: colors.ink },
    { label: totalLabel, value: formatMoney(totals.payable), tone: colors.greenText },
  ];
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        bgcolor: colors.paper,
        borderTop: `1px solid ${colors.line}`,
        flexShrink: 0,
      }}
    >
      {cells.map((c, i) => (
        // Only the Bill total cell keeps the grey fill, so the figure that gets paid stands out.
        <Box key={c.label} sx={{ px: 3, py: 1.5, minWidth: 0, ...(i > 0 && { borderLeft: `1px solid ${colors.line}` }), ...(i === cells.length - 1 && { bgcolor: colors.surfaceAlt }) }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0, height: 22 }}>
            <Typography noWrap sx={{ fontSize: 12, lineHeight: '16px', color: colors.ink600 }}>
              {c.label}
            </Typography>
            {c.tag && <StatusChip tone="neutral" label={c.tag} />}
          </Box>
          {/* All three figures match the card's "Payout" figure (24/32, bold). */}
          {loading ? (
            <Box sx={{ mt: 0.25, height: 32, display: 'flex', alignItems: 'center' }}>
              <Skeleton animation="wave" variant="rounded" width={120} height={24} sx={{ borderRadius: '4px' }} />
            </Box>
          ) : (
            <Typography key={c.value} noWrap sx={{ mt: 0.25, fontSize: 24, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.01em', color: c.tone, fontVariantNumeric: 'tabular-nums', animation: `fadeIn ${motion.base}ms ${motion.ease}` }}>
              {c.value}
            </Typography>
          )}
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
  onApprove: onApproveProp,
  onDelete,
  onMarkPaid,
  onEdit,
  onPrev,
  onNext,
  position,
  layoutE = false,
  franchise,
}: Props) {
  // A bill that failed to sync with QuickBooks retries on its own: it can only be viewed, never approved here.
  const onApprove = bill?.status === 'failed' ? undefined : onApproveProp;
  // The source invoice starts hidden; each newly opened bill starts that way again.
  const [docOpen, setDocOpen] = useState(false);
  /** Layout E: A = the earlier panel (status, totals, grouped lines), B = QuickBooks fields only. Kept while stepping bills. */
  const [viewE, setViewE] = useState<'a' | 'b' | 'c'>('c');
  /** Layout A / B of the line items table; kept while stepping bills. */
  const [linesLayout, setLinesLayout] = useState<LinesLayout>('b');
  /** Bill details: A = two columns, B = Z pattern; kept while stepping bills. */
  const [detailsLayout, setDetailsLayout] = useState<'a' | 'b'>('b');
  /** Layout E: the header's actions menu, and whether line items include credit lines (kept while stepping bills). */
  const [actionsAnchor, setActionsAnchor] = useState<HTMLElement | null>(null);
  const [showCredits] = useState(false);
  const isOpen = !!bill;
  /** ‹ / › step: the next bill's content slides in from the side it came from. */
  const [stepDir, setStepDir] = useState<1 | -1>(1);
  const goPrev = onPrev && (() => {
    setStepDir(-1);
    onPrev();
  });
  const goNext = onNext && (() => {
    setStepDir(1);
    onNext();
  });
  /** Opening or stepping to a bill: its lines load briefly (simulated) behind skeleton lines. */
  const itemsLoading = useSimulatedLoad(bill?.id, LATENCY.bill);
  /** Opening the source invoice: the PDF loads behind a page-shaped skeleton. */
  const docLoading = useSimulatedLoad(docOpen && bill ? bill.id : null, LATENCY.pdf);
  // Layout D: a bill already paid to the franchise needs no approval, so it shows the payout instead.
  const polished = usePolish();
  /** Layout B: the status by the title, Prev / Next at the bottom left. */
  const layoutB = layoutE && detailsLayout === 'b' && !!bill;
  const statusB = bill ? billStatuses(bill) : null;
  /** Approved or paid bills are in QuickBooks' payment run, so only pending, unpaid bills can be deleted. */
  const deletable = !!bill && approvalOf(bill) === 'pending' && !bill.paidOn;
  const paidOutNoApproval =polished && !!bill && !bill.approvedOn && !!bill.paidOn;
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
              gridTemplateColumns: layoutB ? 'auto 1fr auto' : '1fr auto 1fr',
              alignItems: 'center',
              gap: 2,
              px: 2,
              height: 60,
              borderBottom: `1px solid ${colors.line}`,
              flexShrink: 0,
              // Layout B: Prev / Next show only while the header is hovered (or one of them has focus).
              ...(layoutB && {
                '& .bill-step': { opacity: 0, transition: 'opacity 150ms ease' },
                '&:hover .bill-step, & .bill-step:focus-within': { opacity: 1 },
                '& > [aria-label="Bill details layout"]': { justifySelf: 'center' },
              }),
            }}
          >
            {layoutE ? (
              // Layout E: "Bill # …" on the left; delete then close on the right; Approve moves to the footer.
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, pl: 1 }}>
                {/* Failed to sync with QuickBooks: a red error sign before the title. */}
                {bill.status === 'failed' && (
                  <Tooltip title="Something went wrong while syncing with QuickBooks">
                    <ErrorOutlineRounded aria-label="Failed to sync with QuickBooks" sx={{ fontSize: 22, color: colors.red, flexShrink: 0 }} />
                  </Tooltip>
                )}
                <Typography noWrap sx={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', minWidth: 0 }}>
                  Bill # {displayId}
                </Typography>
                {/* Both statuses, as in the table: payment (Paid / Unpaid) then approval (Pending / Approved). */}
                {layoutB && statusB && (
                  <>
                    <Tooltip title={statusB.payment.hint}>
                      <span><StatusChip tone={statusB.payment.tone} label={statusB.payment.label} /></span>
                    </Tooltip>
                    <Tooltip title={statusB.approval.hint}>
                      <span><StatusChip tone={statusB.approval.tone} label={statusB.approval.label} /></span>
                    </Tooltip>
                  </>
                )}
                {/* Step through the register: icon-only Prev / Next right after the title (layout B: after a divider, on hover). */}
                {layoutB && <Box className="bill-step" aria-hidden sx={{ width: '1px', height: 20, bgcolor: colors.line, mx: 0.5, flexShrink: 0 }} />}
                <Box className={layoutB ? 'bill-step' : undefined} sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
                  <Tooltip title={position ? `Previous bill · ${position}` : 'Previous bill'}>
                    <span>
                      <IconButton onClick={goPrev} disabled={!onPrev} aria-label="Previous bill" size="small" sx={{ ...iconBtnSx, width: 34, height: 34, color: colors.ink, '&.Mui-disabled': { color: colors.ink500 } }}>
                        <ChevronLeftRounded sx={{ fontSize: 26 }} />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title={position ? `Next bill · ${position}` : 'Next bill'}>
                    <span>
                      <IconButton onClick={goNext} disabled={!onNext} aria-label="Next bill" size="small" sx={{ ...iconBtnSx, width: 34, height: 34, color: colors.ink, '&.Mui-disabled': { color: colors.ink500 } }}>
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
              <Button variant="text" size="small" onClick={goPrev} disabled={!onPrev} startIcon={<ChevronLeftRounded />} sx={{ color: colors.ink, fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: colors.surface }, '&.Mui-disabled': { color: colors.ink500 } }}>
                Prev
              </Button>
              {position && <Typography sx={{ fontSize: 12, color: colors.ink600, px: 1, whiteSpace: 'nowrap' }}>{position}</Typography>}
              <Button variant="text" size="small" onClick={goNext} disabled={!onNext} endIcon={<ChevronRightRounded />} sx={{ color: colors.ink, fontWeight: 600, textTransform: 'none', '&:hover': { bgcolor: colors.surface }, '&.Mui-disabled': { color: colors.ink500 } }}>
                Next
              </Button>
            </Box>
            )}

            {/* Bill details layout: A (two columns) or B (Z pattern). */}
            {layoutE && !SHOW_VIEW_SWITCH && SHOW_DETAILS_LAYOUT_SWITCH && (
              <Box role="radiogroup" aria-label="Bill details layout" sx={{ display: 'flex', alignItems: 'center', height: 32, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }}>
                {(
                  [
                    ['a', 'A', 'Layout A: two columns'],
                    ['b', 'B', 'Layout B: Z pattern'],
                  ] as const
                ).map(([v, label, hint]) => {
                  const on = detailsLayout === v;
                  return (
                    <Tooltip key={v} title={hint}>
                      <ButtonBase
                        role="radio"
                        aria-checked={on}
                        onClick={() => setDetailsLayout(v)}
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
            {/* Line items layout: A (current) or B (Invoices / Category columns). */}
            {layoutE && !SHOW_VIEW_SWITCH && SHOW_LINES_LAYOUT_SWITCH && (
              <Box role="radiogroup" aria-label="Bill items layout" sx={{ display: 'flex', alignItems: 'center', height: 32, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }}>
                {(
                  [
                    ['a', 'A', 'Layout A: lines under each numbered invoice'],
                    ['b', 'B', 'Layout B: Invoices, Category and Description columns'],
                  ] as const
                ).map(([v, label, hint]) => {
                  const on = linesLayout === v;
                  return (
                    <Tooltip key={v} title={hint}>
                      <ButtonBase
                        role="radio"
                        aria-checked={on}
                        onClick={() => setLinesLayout(v)}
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
            {/* The A / B / C switch is hidden for now; the panel always shows view C. */}
            {layoutE && SHOW_VIEW_SWITCH && (
              <Box role="radiogroup" aria-label="Panel view" sx={{ display: 'flex', alignItems: 'center', height: 32, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }}>
                {(
                  [
                    ['a', 'A', 'Status, totals and lines by invoice'],
                    ['b', 'B', 'QuickBooks bill fields only'],
                    ['c', 'C', 'B’s bill details with A’s line items and totals'],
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
              // Always the third column, so ⋯ and ✕ stay at the right edge even when the view switch is hidden.
              <Box sx={{ gridColumn: 3, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
                {/* Bill actions: Edit (pending bills only), show or hide the offset (minus) lines, Delete. */}
                {bill.status !== 'failed' && ((onEdit && approvalOf(bill) === 'pending') || (onDelete && deletable)) && (
                <Tooltip title="Bill actions">
                  <IconButton
                    onClick={(e) => setActionsAnchor(e.currentTarget)}
                    aria-label="Bill actions"
                    aria-haspopup="menu"
                    aria-expanded={!!actionsAnchor}
                    size="small"
                    sx={{ ...iconBtnSx, ...(actionsAnchor && { bgcolor: colors.surface }) }}
                  >
                    <MoreHorizRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
                )}
                <Menu
                  anchorEl={actionsAnchor}
                  open={!!actionsAnchor}
                  onClose={() => setActionsAnchor(null)}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                  slotProps={{ paper: { sx: { mt: 0.5, minWidth: 200, borderRadius: '8px', border: `1px solid ${colors.line}`, boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)' } } }}
                  sx={{ '& .MuiMenuItem-root': { fontSize: 14, minHeight: 36, gap: 0.5 }, '& .MuiListItemIcon-root': { minWidth: 28, color: colors.ink700 } }}
                >
                  {onEdit && approvalOf(bill) === 'pending' && (
                    <MenuItem
                      onClick={() => {
                        setActionsAnchor(null);
                        onEdit(bill);
                      }}
                    >
                      <ListItemIcon>
                        <EditOutlined fontSize="small" />
                      </ListItemIcon>
                      Edit bill
                    </MenuItem>
                  )}
                  {onDelete && deletable && (
                  <MenuItem
                    onClick={() => {
                      setActionsAnchor(null);
                      onDelete(bill);
                    }}
                    sx={{ color: colors.red, '& .MuiListItemIcon-root': { color: colors.red } }}
                  >
                    <ListItemIcon>
                      <BinIcon />
                    </ListItemIcon>
                    Delete bill
                  </MenuItem>
                  )}
                </Menu>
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
                  <Tooltip title={`Paid ${formatDate(bill.paidOn!)}`}>
                    <span>
                      <StatusChip tone="success" label="Paid" />
                    </span>
                  </Tooltip>
                ) : (
                  <StatusChip tone="neutral" label={`Paid ${formatDate(bill.paidOn!)}`} />
                )
              ) : (
                onApprove ? (
                  <Button variant="contained" onClick={() => onApprove(bill)} sx={{ height: 36, px: 2.25, fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                    Approve bill
                  </Button>
                ) : (
                  <StatusChip tone="warning" label="Pending" />
                )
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
                {/* The source PDF loads as one file: a spinner until it's ready, then the pages fade in. */}
                {docLoading ? (
                  <PdfLoader />
                ) : (
                  <FittedPages scrollRef={docScrollRef}>
                    {invoices.map((inv) => (
                      <Box key={inv.id} sx={{ animation: `fadeIn ${motion.panel}ms ${motion.ease}` }}>
                        <InvoiceDocument invoice={inv} from={franchiseName(bill.franchiseId)} billTo={companyName(inv.companyId)} />
                      </Box>
                    ))}
                  </FittedPages>
                )}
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
                  <CreditLinesContext.Provider value={showCredits}>
                  {/* Each bill's content fades in, shifted 8px toward the side it came from (‹ left, › right). */}
                  <Box key={bill.id} sx={{ animation: `${stepDir > 0 ? 'stepFromRight' : 'stepFromLeft'} ${motion.panel}ms ${motion.ease}` }}>
                  {viewE === 'a' ? (
                    <BillCardsA
                      key={bill.id}
                      bill={bill}
                      invoices={invoices}
                      franchise={franchise}
                      franchiseName={franchiseName}
                      companyName={companyName}
                      onOpenInvoice={onOpenInvoice}
                    />
                  ) : viewE === 'c' ? (
                    // View C (experiment): view B's card, view A's table without customer names, view A's summary strip below.
                    <BillCardsC
                      key={bill.id}
                      bill={bill}
                      invoices={invoices}
                      franchise={franchise}
                      franchiseName={franchiseName}
                      companyName={companyName}
                      onOpenInvoice={onOpenInvoice}
                      tableLayout={linesLayout}
                      loading={itemsLoading}
                      detailsLayout={detailsLayout}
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
                  )}
                  </Box>
                  </CreditLinesContext.Provider>
                ) : (
                <>
                <Box sx={{ mx: 3, pt: 2.5, pb: 2.5, borderBottom: `1px solid ${colors.line}` }}>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    {!paidOutNoApproval && (
                      <StatusChip tone={bill.approvedOn ? 'success' : 'warning'} label={bill.approvedOn ? 'Approved' : 'Pending'} />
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
                      <Typography sx={{ fontSize: 12, color: colors.ink600 }}>Payout</Typography>
                      <Typography sx={{ fontSize: 22, fontWeight: 700, color: colors.ink, fontVariantNumeric: 'tabular-nums' }}>
                        {formatMoney(calc.breakdown.payable)}
                      </Typography>
                    </Box>
                  </Box>
                </Box>

                <Section title="Payment details">
                  <Box sx={grid3}>
                    <Field label="Balance" value={formatMoney(bill.paidOn ? 0 : bill.amount)} strong />
                    <Field label="Paid amount" value={formatMoney(bill.paidOn ? bill.amount : 0)} />
                    <Field label="Paid on" value={bill.paidOn ? formatDate(bill.paidOn) : 'No payments'} />
                  </Box>
                </Section>

                <Section title="Bill details" last={layoutE}>
                  <Box sx={grid3}>
                    <Field label="Gross" value={formatMoney(bill.gross)} strong />
                    <Field
                      label={invoices.length > 1 ? 'Invoice numbers' : 'Invoice number'}
                      value={
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.25 }}>
                        {invoices.map((inv) => (
                          <CellLink key={inv.id} pill weight={400} color={colors.gray900} label={`Open invoice ${inv.number}`} onClick={() => onOpenInvoice(inv.id)}>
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
                <Section title="Bill items" last aside={<Typography sx={{ fontSize: 13, color: colors.ink600 }}>{invoices.reduce((n, inv) => n + inv.lineItems.length, 0)} items</Typography>}>
                  <BillItemsTable bill={bill} invoices={invoices} breakdown={calc.breakdown} royaltyPct={calc.royaltyPct} feePct={calc.feePct} />
                </Section>
                )}
                </>
                )}

              </Box>
              {/* View A: the money summary sits just above the action bar, always in view. */}
              {layoutE && viewE !== 'b' && (
                <SummaryStripA bill={bill} invoices={invoices} franchise={franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' }} loading={itemsLoading} totalLabel={layoutB ? 'Payout' : undefined} />
              )}
              {/* Secondary actions sit at the bottom right, away from Approve in the header. */}
              {/* Layout D: right edge matches the content (24px gutter + 8px scrollbar lane); 16px above, 24px below like the sides. */}
              {/* Layout E: the bar only holds "Approve bill", so an approved bill has no bar at all, and neither does a
                  pending one for someone who can't approve (the header already shows its approval). */}
              <Box
                sx={{
                  display: (layoutE && (bill.status === 'failed' || approvalOf(bill) === 'approved' || !onApprove)) || (layoutB && bill.status === 'failed') ? 'none' : 'flex',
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
                  // Layout B: a slimmer bar.
                  ...(layoutB && { py: 1.25 }),
                }}
              >
                {layoutB ? (
                  <>
                    {/* Only the bill's next action; its status is by the title. A failed sync: no action (QuickBooks sync retries on its own). */}
                    {onMarkPaid && bill.approvedOn && !bill.paidOn ? (
                      <Button variant="contained" onClick={() => onMarkPaid(bill)} sx={{ height: 36, px: 2, borderRadius: '8px', fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                        Mark as paid
                      </Button>
                    ) : approvalOf(bill) !== 'approved' && onApprove ? (
                      <Button variant="contained" onClick={() => onApprove(bill)} sx={{ height: 36, px: 2, borderRadius: '8px', fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                        Approve bill
                      </Button>
                    ) : null}
                  </>
                ) : layoutE ? (
                  // Layout E: the bill's one action sits here; no Prev / Next.
                  // Accountant: a paid bill shows when it was paid; an approved, unpaid one can be marked paid.
                  onMarkPaid && bill.paidOn ? (
                    <Tooltip title={`Paid ${formatDate(bill.paidOn)}`}>
                      <span>
                        <StatusChip tone="success" icon={<CheckRounded sx={{ fontSize: 14 }} />} label={`Paid ${formatDate(bill.paidOn)}`} />
                      </span>
                    </Tooltip>
                  ) : onMarkPaid && bill.approvedOn ? (
                    <Button variant="contained" onClick={() => onMarkPaid(bill)} sx={{ height: 38, px: 2.25, borderRadius: '8px', fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                      Mark as paid
                    </Button>
                  ) : bill.approvedOn ? (
                    <Tooltip title={`Approved ${formatDate(bill.approvedOn)}`}>
                      <span>
                        <StatusChip tone="success" icon={<CheckRounded sx={{ fontSize: 14 }} />} label="Approved" />
                      </span>
                    </Tooltip>
                  ) : paidOutNoApproval ? (
                    <Tooltip title={`Paid ${formatDate(bill.paidOn!)}`}>
                      <span>
                        <StatusChip tone="success" label="Paid" />
                      </span>
                    </Tooltip>
                  ) : (
                    onApprove ? (
                      <Button variant="contained" onClick={() => onApprove(bill)} sx={{ height: 38, px: 2.25, borderRadius: '8px', fontWeight: 600, textTransform: 'none', boxShadow: 'none' }}>
                        Approve bill
                      </Button>
                    ) : (
                      <StatusChip tone="warning" label="Pending" />
                    )
                  )
                ) : (
                <>
                  {onDelete && (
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
                  )}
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

/* ---------- Edit bill (layout E): view C's layout with the line items editable ---------- */

/** Most bill items an invoice can have, as in the line items preset (Settings). */
const MAX_LINES_PER_INVOICE = 4;

let editLineSeq = 0;
const newLineId = () => `edit-line-${Date.now().toString(36)}-${(editLineSeq += 1)}`;

type EditBillPanelProps = {
  open: boolean;
  bill?: Bill;
  /** Bill number as the table shows it. */
  displayId: string;
  franchise?: Franchise;
  franchiseName: (id: string) => string;
  companyName: (id: string) => string;
  getInvoice: (id: string) => Invoice | undefined;
  onClose: () => void;
  onSave: (input: { billId: string; invoiceIds: string[]; billDate: string; qbo: QboBillMeta; number: string }) => void;
};

/**
 * Edit bill: the bill panel's view C (details split edge to edge, then the invoice-numbered line items),
 * with Bill date and Payment due editable in place and lines added or removed. The invoices on the bill don't
 * change here. When the lines stop adding up to the invoices' payout, the bill total turns red with a reason.
 */
export function EditBillPanel(props: EditBillPanelProps) {
  // Closing with unsaved changes (✕, Cancel, Esc or the backdrop) asks first.
  const [dirty, setDirty] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const requestClose = () => (dirty ? setAskDiscard(true) : props.onClose());
  return (
    <>
    <Drawer
      anchor="right"
      open={props.open && !!props.bill}
      onClose={requestClose}
      slotProps={{ backdrop: { sx: { backgroundColor: 'rgba(38, 37, 39, 0.28)' } } }}
      PaperProps={{ sx: { width: { xs: '100%', md: DETAILS_W }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)' } }}
    >
      {/* Mounted only while open, so each opening starts from the saved bill. */}
      {props.open && props.bill && <EditBillForm {...props} bill={props.bill} onClose={requestClose} onDirtyChange={setDirty} />}
    </Drawer>
    <ConfirmDialog
      open={askDiscard}
      title="Discard changes?"
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      destructive
      onClose={() => setAskDiscard(false)}
      onConfirm={() => {
        setDirty(false);
        props.onClose();
      }}
    />
    </>
  );
}

function EditBillForm({ bill, displayId, franchise, franchiseName, companyName, getInvoice, onClose, onSave, onDirtyChange }: EditBillPanelProps & { bill: Bill; onDirtyChange: (dirty: boolean) => void }) {
  const f = franchise ?? { id: bill.franchiseId, name: franchiseName(bill.franchiseId), territory: '' };
  const invoices = useMemo(() => billInvoiceIds(bill).map(getInvoice).filter((i): i is Invoice => !!i), [bill, getInvoice]);
  // Every account line of the bill, offsets (minus lines) included; only the plus lines are listed, like view C.
  const [lines, setLines] = useState<QboBillLine[]>(() =>
    allBillLines(bill, invoices, f).groups.flatMap((g) =>
      g.lines.map((l) => ({ id: newLineId(), invoiceId: g.invoice.id, customerId: g.invoice.companyId, account: l.account.code, description: l.qboDescription, amount: l.amount, ...(l.itemId && { itemId: l.itemId }) })),
    ),
  );
  // Offset (minus) lines stay hidden, as in view C, but still count towards the total.
  const [offsetIds] = useState(() => new Set(lines.filter((l) => l.amount < 0).map((l) => l.id)));
  /** Credit lines stay hidden, as in the bill panel: the original ones and each item's offset. */
  const hidden = (l: QboBillLine) => offsetIds.has(l.id) || (!!l.itemId && l.amount < 0);
  /** The invoice's payment line (what the franchise gets). */
  const isPayment = (l: QboBillLine) => !l.itemId && l.amount >= 0 && /payment|payout/i.test(l.description);
  // Lines added here: their description is typed in too.
  const [addedIds, setAddedIds] = useState<Set<string>>(() => new Set());
  const [billDate, setBillDate] = useState(bill.billDate);
  /** The QuickBooks bill number, editable in the header. */
  const [billNo, setBillNo] = useState(displayId);
  const [terms, setTerms] = useState(bill.qbo?.termsDays ?? termsDays(franchise));
  /** Set directly in the header; changing it leaves the payment terms alone. */
  const [dueDate, setDueDate] = useState(() => billDueDate(bill, franchise));
  // Each invoice's share of this bill (an installment bill covers only part of its invoice), as view C shows it.
  const [shareOf] = useState(() => new Map(allBillLines(bill, invoices, f).groups.map((g) => [g.invoice.id, g.gross])));

  const total = round2(lines.reduce((t, l) => t + (Number.isFinite(l.amount) ? l.amount : 0), 0));
  // What the invoices pay out after royalty and fees: the figure the lines should add up to.
  /** Fees added as bill-wide items: each comes out of the franchise's payment on its invoice. */
  const itemFees = round2(lines.filter((l) => l.itemId && l.amount > 0).reduce((t, l) => t + l.amount, 0));
  const expected = round2(bill.gross - bill.royalty - bill.fees - (bill.service ?? 0) - itemFees);
  const mismatch =
    Math.abs(total - expected) > 0.005
      ? `Lines total ${formatMoney(total)}. Expected ${formatMoney(expected)}.`
      : undefined;
  const dirty =
    billNo.trim() !== displayId ||
    dueDate !== billDueDate(bill, franchise) ||
    billDate !== bill.billDate ||
    terms !== (bill.qbo?.termsDays ?? termsDays(franchise)) ||
    JSON.stringify(lines.map(({ id: _id, ...l }) => l)) !== JSON.stringify(initialLinesKey(bill, invoices, f));
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  // Undo history: a snapshot before every change. Typing in one field counts as a single step (coalesced by key).
  type Snapshot = { lines: QboBillLine[]; addedIds: Set<string>; billDate: string; terms: number; billNo: string; dueDate: string };
  const [history, setHistory] = useState<Snapshot[]>([]);
  const lastKey = useRef<string | null>(null);
  const [initial] = useState<Snapshot>(() => ({ lines, addedIds: new Set(), billDate: bill.billDate, terms, billNo: displayId, dueDate }));
  const snapshot = (): Snapshot => ({ lines, addedIds, billDate, terms, billNo, dueDate });
  const restore = (snap: Snapshot) => {
    setLines(snap.lines);
    setAddedIds(snap.addedIds);
    setBillDate(snap.billDate);
    setTerms(snap.terms);
    setBillNo(snap.billNo);
    setDueDate(snap.dueDate);
  };
  /** Records the current state for undo; repeated edits to the same field (key) share one step. */
  const remember = (key: string | null = null) => {
    if (key && key === lastKey.current) return;
    lastKey.current = key;
    setHistory((h) => [...h.slice(-49), snapshot()]);
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    lastKey.current = null;
    setHistory((h) => h.slice(0, -1));
    restore(prev);
  };
  const reset = () => {
    remember();
    lastKey.current = null;
    restore(initial);
  };

  /**
   * A line's own change. A bill-wide item's description and account change on every invoice's line for it; its amount
   * changes on that invoice only, coming out of (or going back to) that invoice's payment so the invoice still adds up.
   */
  const update = (id: string, patch: Partial<QboBillLine>) => {
    remember(`${id}:${Object.keys(patch).join(',')}`);
    setLines((ls) => {
      const target = ls.find((l) => l.id === id);
      const itemId = target?.itemId;
      const shared = { ...(patch.description !== undefined && { description: patch.description }), ...(patch.account !== undefined && { account: patch.account }) };
      const delta = itemId && target && patch.amount !== undefined ? round2(patch.amount - target.amount) : 0;
      return ls.map((l) => {
        if (l.id === id) return { ...l, ...patch };
        if (itemId && l.itemId === itemId) {
          const sameInvoice = l.invoiceId === target?.invoiceId;
          return { ...l, ...shared, ...(delta && sameInvoice && l.amount < 0 && { amount: round2(l.amount - delta) }) };
        }
        if (delta && l.invoiceId === target?.invoiceId && isPayment(l)) return { ...l, amount: round2(l.amount - delta) };
        return l;
      });
    });
  };
  /** Removes a bill-wide item from every invoice in one go; each invoice's payment gets its share back. */
  const removeItem = (itemId: string) => {
    remember();
    setLines((ls) => {
      const back = new Map<string, number>();
      for (const l of ls) if (l.itemId === itemId && l.amount > 0 && l.invoiceId) back.set(l.invoiceId, round2((back.get(l.invoiceId) ?? 0) + l.amount));
      return ls
        .filter((l) => l.itemId !== itemId)
        .map((l) => (l.invoiceId && back.has(l.invoiceId) && isPayment(l) ? { ...l, amount: round2(l.amount + back.get(l.invoiceId)!) } : l));
    });
  };

  /** Add item: a fee of a % of each invoice, kept by Home Office, so it comes out of each invoice's payment. */
  type ItemDraft = { description: string; account: string; pct: number };
  const emptyItem: ItemDraft = { description: '', account: '', pct: 0 };
  const [itemAnchor, setItemAnchor] = useState<HTMLElement | null>(null);
  const [itemDraft, setItemDraft] = useState<ItemDraft>(emptyItem);
  const ownCount = (inv: Invoice) => lines.filter((l) => l.invoiceId === inv.id && !hidden(l)).length;
  const roomForItem = invoices.every((inv) => ownCount(inv) < MAX_LINES_PER_INVOICE);
  const itemReady = !!itemDraft.description.trim() && !!itemDraft.account && itemDraft.pct > 0;
  const addItem = () => {
    if (!itemReady) return;
    remember();
    const itemId = newLineId();
    const fees = new Map(invoices.map((inv) => [inv.id, round2(((shareOf.get(inv.id) ?? invoiceGross(inv)) * itemDraft.pct) / 100)]));
    const description = itemDraft.description.trim();
    setLines((ls) => {
      // The fee comes out of the franchise's payment on each invoice.
      let next = ls.map((l) => (l.invoiceId && fees.has(l.invoiceId) && isPayment(l) ? { ...l, amount: round2(l.amount - fees.get(l.invoiceId)!) } : l));
      for (const inv of invoices) {
        const fee = fees.get(inv.id) ?? 0;
        const base = { itemId, invoiceId: inv.id, customerId: inv.companyId, account: itemDraft.account, description };
        // The fee line (shown), and its offset (hidden, like the royalty income line) so the bill total stays the payout.
        const made: QboBillLine[] = [{ id: newLineId(), ...base, amount: fee }, { id: newLineId(), ...base, amount: -fee }];
        const at = next.map((l) => l.invoiceId).lastIndexOf(inv.id);
        next = at < 0 ? [...next, ...made] : [...next.slice(0, at + 1), ...made, ...next.slice(at + 1)];
      }
      return next;
    });
    setItemAnchor(null);
    setItemDraft(emptyItem);
  };
  const changeBillDate = (iso: string) => {
    remember('billDate');
    setBillDate(iso);
  };
  const changeDueDate = (iso: string) => {
    remember('dueDate');
    setDueDate(iso);
  };
  const changeBillNo = (value: string) => {
    remember('billNo');
    setBillNo(value);
  };
  const changeTerms = (days: number) => {
    remember();
    setTerms(days);
  };

  // ⌘Z / Ctrl+Z undoes the last change; inside a text field the field's own undo runs first.
  const undoRef = useRef(undo);
  useEffect(() => {
    undoRef.current = undo;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      if (t instanceof HTMLInputElement && t.type === 'text' && t.value) return;
      e.preventDefault();
      undoRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const shownCount = lines.filter((l) => !hidden(l)).length;

  const th = { py: 1.25, px: polish.cellPx, fontSize: 12, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 1.25, px: polish.cellPx, fontSize: 13, lineHeight: '20px', color: colors.ink600, verticalAlign: 'middle' } as const;
  const num = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;
  /** The column line after Invoices, and the room it leaves before Category (as in the bill panel's table). */
  const colRule = { borderRight: `1px solid ${colors.line}` } as const;
  const afterRule = { pl: 2 } as const;
  const del = (itemId: string, label: string) => (
    <Tooltip title={`Remove ${label} from every invoice`}>
      <IconButton className="row-delete" size="small" aria-label={`Remove ${label} from every invoice`} onClick={() => removeItem(itemId)} sx={{ width: 28, height: 28, color: colors.ink600, '&:hover': { color: colors.red, bgcolor: colors.redSoft } }}>
        <DeleteOutlineRounded sx={{ fontSize: 18 }} />
      </IconButton>
    </Tooltip>
  );
  const inlineField = INLINE_EDIT_SX;

  const save = () => {
    const ids = billInvoiceIds(bill);
    onSave({
      billId: bill.id,
      invoiceIds: ids,
      billDate,
      number: billNo.trim(),
      qbo: {
        termsDays: terms,
        dueDate,
        memo: billMemo(bill, (id) => getInvoice(id)?.number ?? id),
        vendor: bill.qbo?.vendor,
        location: bill.qbo?.location,
        mailingAddress: bill.qbo?.mailingAddress,
        lines: lines.map((l) => ({ ...l, amount: round2(Number.isFinite(l.amount) ? l.amount : 0) })),
      },
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* Header, with a rule that runs edge to edge under it. */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 3, py: 2, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}>
        {/* "Bill #" with the number editable in place. */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Typography component="h2" sx={{ fontSize: 20, fontWeight: 700, lineHeight: '28px', color: colors.ink, whiteSpace: 'nowrap' }}>
            Bill #
          </Typography>
          <TextField
            size="small"
            value={billNo}
            onChange={(e) => changeBillNo(e.target.value)}
            error={!billNo.trim()}
            slotProps={{
              htmlInput: { 'aria-label': 'Bill number', spellCheck: false },
              input: { endAdornment: <EditOutlined className="hover-cue" aria-hidden /> },
            }}
            sx={{ ...inlineField, width: 220, '& .MuiInputBase-input': { fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', color: colors.ink } }}
          />
        </Box>
        <Tooltip title="Close">
          <IconButton onClick={onClose} aria-label="Close" size="small" sx={iconBtnSx}>
            <CloseRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <BillHeaderB
          bill={bill}
          invoices={invoices}
          franchise={franchise}
          franchiseName={franchiseName}
          split
          zLayout
          edit={{ billDate, onBillDate: changeBillDate, terms, onTerms: changeTerms, dueDate, onDueDate: changeDueDate, total, mismatch }}
        />

        <Box component="section" sx={{ px: 3, py: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
              <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
                Bill items
              </Typography>
              <StatusChip tone="neutral" label={shownCount} />
            </Box>
            {/* One item for the whole bill: added to every invoice at once. */}
            <Tooltip title={roomForItem ? '' : `Each invoice already has ${MAX_LINES_PER_INVOICE} items`}>
              <span>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<AddRounded />}
                  disabled={!roomForItem}
                  onClick={(e) => setItemAnchor(e.currentTarget)}
                  sx={{ ...OUTLINE_BTN_SX, height: 34, px: 1.5 }}
                >
                  Add item
                </Button>
              </span>
            </Tooltip>
            <Popover
              open={!!itemAnchor}
              anchorEl={itemAnchor}
              onClose={() => setItemAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{ paper: { sx: { mt: 1, p: 2, width: 340, borderRadius: '12px', border: `1px solid ${colors.line}`, boxShadow: '0 12px 32px rgba(16, 24, 40, 0.12)' } } }}
            >
              <Box component="form" onSubmit={(e) => { e.preventDefault(); addItem(); }} sx={{ display: 'grid', gap: 1.5 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: colors.ink }}>Add item to every invoice</Typography>
                {/* One label style for all three fields: 14/500 grey above the field, 6px gap. */}
                <Box>
                  <Typography component="label" sx={{ display: 'block', fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>Description</Typography>
                  <TextField
                    autoFocus
                    fullWidth
                    size="small"
                    value={itemDraft.description}
                    onChange={(e) => setItemDraft((d) => ({ ...d, description: e.target.value }))}
                    slotProps={{ htmlInput: { 'aria-label': 'Description' } }}
                    sx={FORM_FIELD_SX}
                  />
                </Box>
                <Box>
                  <Typography component="label" sx={{ display: 'block', fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>Account</Typography>
                  <AccountSelect value={itemDraft.account} onChange={(account) => setItemDraft((d) => ({ ...d, account }))} options={accountOptions(f)} ariaLabel="Account" sx={FORM_FIELD_SX} />
                </Box>
                <Box>
                  <Typography component="label" sx={{ display: 'block', fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>% of each invoice</Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    value={itemDraft.pct || ''}
                    placeholder="0"
                    onChange={(e) => setItemDraft((d) => ({ ...d, pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))}
                    slotProps={{ htmlInput: { step: 'any', min: 0, max: 100, 'aria-label': 'Percent of each invoice' }, input: { endAdornment: <Typography sx={{ fontSize: 13, color: colors.ink600 }}>%</Typography> } }}
                    sx={FORM_FIELD_SX}
                  />
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 0.5 }}>
                  <Button variant="outlined" onClick={() => setItemAnchor(null)} sx={{ ...OUTLINE_BTN_SX, height: 34 }}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="contained" disabled={!itemReady} sx={{ height: 34, px: 1.75, borderRadius: '8px', fontSize: 14, fontWeight: 500, textTransform: 'none', boxShadow: 'none' }}>
                    Add item
                  </Button>
                </Box>
              </Box>
            </Popover>
          </Box>

          {/* The bill panel's layout B table (# · Invoices | Category · Description · Amount), with the lines editable. */}
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <thead>
              <tr>
                <Box component="th" sx={{ ...th, width: 36 }}>#</Box>
                <Box component="th" sx={{ ...th, ...colRule, width: 120 }}>Invoices</Box>
                <Box component="th" sx={{ ...th, ...afterRule, width: '34%' }}>Category</Box>
                <Box component="th" sx={th}>Description</Box>
                <Box component="th" sx={{ ...th, width: 116, textAlign: 'right' }}>Amount</Box>
                <Box component="th" sx={{ ...th, width: 40 }} aria-label="Line actions" />
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv, gi) => {
                const own = lines.filter((l) => l.invoiceId === inv.id && !hidden(l));
                const groupRule = `1px solid ${colors.line}`;
                const pill = (
                  <Tooltip title={companyName(inv.companyId)} placement="top-start">
                    <span>
                      <StatusChip tone="neutral" label={inv.number} />
                    </span>
                  </Tooltip>
                );
                return (
                  <Fragment key={inv.id}>
                    {/* An invoice whose lines were all removed still shows its number and pill. */}
                    {!own.length && (
                      <tr>
                        <Box component="td" sx={{ ...td, pt: 1.5, color: colors.ink600 }}>{gi + 1}</Box>
                        <Box component="td" sx={{ ...td, pt: 1.5, ...colRule }}>{pill}</Box>
                        <Box component="td" colSpan={4} sx={{ ...td, pt: 1.5, ...afterRule }} />
                      </tr>
                    )}
                    {own.map((l, i) => {
                      const isAdded = !!l.itemId || addedIds.has(l.id);
                      const label = isAdded ? `"${l.description || 'this item'}"` : `${lineLabel(l, f)} for ${inv.number}`;
                      const pad = { pt: i === 0 ? 1.5 : 0.5, pb: 0.5 };
                      return (
                        // The delete icon shows only on the hovered row (or when tabbed to).
                        <Box
                          component="tr"
                          key={l.id}
                          sx={{
                            '& .row-delete': { opacity: 0, transition: 'opacity 120ms ease' },
                            '&:hover .row-delete, & .row-delete:focus-visible': { opacity: 1 },
                          }}
                        >
                          <Box component="td" sx={{ ...td, ...pad, color: colors.ink600 }}>{i === 0 ? gi + 1 : null}</Box>
                          <Box component="td" sx={{ ...td, ...pad, ...colRule }}>{i === 0 ? pill : null}</Box>
                          <Box component="td" sx={{ ...td, ...pad, ...afterRule }}>
                            <AccountSelect
                              value={l.account}
                              onChange={(account) => update(l.id, { account })}
                              options={accountOptions(f)}
                              ariaLabel={`Category for ${label}`}
                              sx={{ ...inlineField, ml: -1 }}
                            />
                          </Box>
                          <Box component="td" sx={{ ...td, ...pad, color: colors.ink600 }}>
                            {isAdded ? (
                              <TextField
                                fullWidth
                                size="small"
                                placeholder="Description"
                                value={l.description}
                                onChange={(e) => update(l.id, { description: e.target.value })}
                                slotProps={{
                                  htmlInput: { 'aria-label': 'Description' },
                                  input: { endAdornment: <EditOutlined className="hover-cue" aria-hidden /> },
                                }}
                                sx={{ ...inlineField, ml: -1 }}
                              />
                            ) : (
                              // Comes from the invoice, so it can't be edited here.
                              <Typography noWrap sx={{ fontSize: 13, lineHeight: '20px', color: 'inherit' }}>{plainDescription(l.description) || lineLabel(l, f)}</Typography>
                            )}
                          </Box>
                          <Box component="td" sx={{ ...td, ...pad }}>
                            <MoneyInput
                              value={l.amount}
                              onChange={(amount) => update(l.id, { amount })}
                              ariaLabel={`Amount for ${label}`}
                              sx={{ ...inlineField, mr: -1 }}
                            />
                          </Box>
                          {/* Only bill-wide items can be removed (from every invoice at once); the standard lines stay. */}
                          <Box component="td" sx={{ ...td, ...pad, textAlign: 'right' }}>{l.itemId ? del(l.itemId, label) : null}</Box>
                        </Box>
                      );
                    })}
                    {/* The invoice total closes the group, with a line only above its amount. */}
                    <tr>
                      <Box component="td" sx={{ ...td, py: 0.75, borderBottom: groupRule }} />
                      <Box component="td" sx={{ ...td, py: 0.75, ...colRule, borderBottom: groupRule }} />
                      <Box component="td" sx={{ ...td, py: 0.75, ...afterRule, borderBottom: groupRule }} />
                      <Box component="td" sx={{ ...td, py: 0.75, borderBottom: groupRule }} />
                      <Box component="td" sx={{ ...num, py: 0.75, fontWeight: 500, color: colors.ink, borderTop: groupRule, borderBottom: groupRule }}>
                        {formatMoney(shareOf.get(inv.id) ?? invoiceGross(inv))}
                      </Box>
                      <Box component="td" sx={{ ...td, py: 0.5, borderBottom: groupRule }} />
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </Box>
        </Box>
      </Box>

      {/* View A's summary strip, with the bill total from the edited lines. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', borderTop: `1px solid ${colors.line}`, flexShrink: 0 }}>
        {[
          { label: 'Invoice total', value: formatMoney(bill.gross), tone: colors.ink },
          { label: 'Royalty & fees', value: signedMoney(-round2(bill.royalty + bill.fees + (bill.service ?? 0) + itemFees)), tone: colors.ink },
          { label: 'Payout', value: formatMoney(total), tone: mismatch ? colors.red : colors.greenText },
        ].map((c, i) => (
          <Box key={c.label} sx={{ px: 3, py: 1.5, minWidth: 0, ...(i > 0 && { borderLeft: `1px solid ${colors.line}` }), ...(i === 2 && { bgcolor: colors.surfaceAlt }) }}>
            <Typography noWrap sx={{ fontSize: 12, lineHeight: '22px', color: colors.ink600 }}>{c.label}</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.25 }}>
              <Typography noWrap sx={{ fontSize: 24, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.01em', color: c.tone, fontVariantNumeric: 'tabular-nums' }}>
                {c.value}
              </Typography>
              {i === 2 && mismatch && (
                <Tooltip title={mismatch}>
                  <InfoOutlined aria-label={mismatch} sx={{ fontSize: 18, color: colors.red }} />
                </Tooltip>
              )}
            </Box>
          </Box>
        ))}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1.5, px: 3, py: 2, borderTop: `1px solid ${colors.line}`, flexShrink: 0 }}>
        {/* Undo (also ⌘Z / Ctrl+Z) and Reset sit apart from Cancel and Save. */}
        <Box sx={{ display: 'flex', gap: 1, mr: 'auto' }}>
          <Tooltip title={history.length ? 'Undo (⌘Z)' : 'Nothing to undo'}>
            <span>
              <Button
                variant="outlined"
                disabled={!history.length}
                onClick={undo}
                sx={OUTLINE_BTN_SX}
              >
                Undo
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={dirty ? 'Discard all changes' : 'No changes to reset'}>
            <span>
              <Button
                variant="outlined"
                disabled={!dirty}
                onClick={reset}
                sx={OUTLINE_BTN_SX}
              >
                Reset
              </Button>
            </span>
          </Tooltip>
        </Box>
        <Button
          variant="outlined"
          onClick={onClose}
          sx={{ height: 38, px: 1.75, borderRadius: '8px', borderColor: colors.line, color: colors.ink800, bgcolor: colors.paper, fontSize: 14, fontWeight: 500, textTransform: 'none', '&:hover': { borderColor: colors.line, bgcolor: colors.surface } }}
        >
          Cancel
        </Button>
        {/* Save only once something changed and the lines still add up to the invoices' payout. */}
        <Tooltip title={mismatch ? 'Payout must match the expected total' : ''}>
          <span>
            <Button
              variant="contained"
              disabled={!dirty || !!mismatch || !billNo.trim()}
              onClick={save}
              sx={{ height: 38, px: 1.75, borderRadius: '8px', fontSize: 14, fontWeight: 500, textTransform: 'none', boxShadow: 'none' }}
            >
              Save changes
            </Button>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
}

/** Outlined secondary button (Undo, Reset), matching Cancel. */
const OUTLINE_BTN_SX = {
  height: 38,
  px: 1.75,
  borderRadius: '8px',
  borderColor: colors.line,
  color: colors.ink800,
  bgcolor: colors.paper,
  fontSize: 14,
  fontWeight: 500,
  textTransform: 'none',
  '&:hover': { borderColor: colors.line, bgcolor: colors.surface },
} as const;

/** Amount field: shows "$73.75" at rest and the plain number while typing; edits reach the bill total as you type. */
function MoneyInput({ value, onChange, ariaLabel, sx }: { value: number; onChange: (n: number) => void; ariaLabel: string; sx: object }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextField
      size="small"
      value={draft ?? formatMoney(Number.isFinite(value) ? value : 0)}
      onFocus={() => setDraft(Number.isFinite(value) && value !== 0 ? String(value) : '')}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const text = e.target.value.replace(/[^0-9.-]/g, '');
        setDraft(text);
        const n = Number(text);
        onChange(text === '' || text === '-' || !Number.isFinite(n) ? 0 : n);
      }}
      slotProps={{ htmlInput: { 'aria-label': ariaLabel, inputMode: 'decimal', style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } } }}
      sx={sx}
    />
  );
}

/** The bill's lines as saved, without ids, to tell whether anything was edited. */
function initialLinesKey(bill: Bill, invoices: Invoice[], f: Parameters<typeof allBillLines>[2]) {
  return allBillLines(bill, invoices, f).groups.flatMap((g) =>
    g.lines.map((l) => ({ invoiceId: g.invoice.id, customerId: g.invoice.companyId, account: l.account.code, description: l.qboDescription, amount: l.amount })),
  );
}
