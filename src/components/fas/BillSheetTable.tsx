import { useCallback, useMemo, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ButtonBase from '@mui/material/ButtonBase';
import Button from '@mui/material/Button';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { outlineButtonE } from './buttonStyles';
import Tooltip from '@mui/material/Tooltip';
import type { Bill } from '../../types/fas';
import { StatusChip, chipToneSx } from '../ui/StatusChip';
import { formatDate, round2 } from '../../utils/payable';
import { billInvoiceIds } from '../../utils/bills';
import { billNumber } from '../../utils/ledger';
import { colors, radius } from '../../theme/tokens';
import { usePolish } from '../../theme/polish';
import { PlainFilter, SheetSearch } from './SheetFilters';
import { SheetEmpty } from './SheetEmpty';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import FilterListOffRounded from '@mui/icons-material/FilterListOffRounded';
import RequestQuoteOutlined from '@mui/icons-material/RequestQuoteOutlined';
import { SheetTable, type SheetColumn, type SheetExport } from './SheetTable';
import { CellLink } from './CellLink';
import { RowMenu, type RowMenuItem } from './RowActionGroup';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { APPROVAL_META_E, PAYOUT_META, PAYOUT_META_E, approvalOf, daysBetween, paymentStatusOf, type Approval, periodLabel, rateColE, rateLabel } from './sheetFormat';
import { todayIso } from '../../utils/period';

/** Fee columns dropped for "Other" (no franchise rates; each invoice carries its own). */
const FEE_COLUMN_IDS = new Set(['royalty', 'territory', 'service', 'retained']);

/** One line per bill per invoice: a combined bill of 10 invoices gives 10 lines under one bill number. */
type Line = {
  key: string;
  bill: Bill;
  billNo: string;
  invoiceId: string;
  invoiceNo: string;
  customer: string;
  /** Each customer on the line (one for a single invoice; several for a combined bill shown by bill). */
  customers: string[];
  kind: string;
  type: BillType;
  /** Bills raised against this line's invoice. */
  billCount: number;
  /** This invoice's slice of the bill (1 for a single-invoice bill). */
  share: number;
  gross: number;
  payment: number;
  royalty: number;
  territory: number;
  service: number;
  /** Follows a line of the same group (bill, or invoice in the invoice view): its key cells are dimmed. */
  cont?: boolean;
  /** Same invoice / same bill as the line above (layout D blanks the repeated key cell). */
  sameInvoice?: boolean;
  sameBill?: boolean;
  /** Layout E, by bill: how many invoices this bill covers (one row per bill). */
  invoiceCount?: number;
  /** Lines in this line's group, so groups of one get no rule. */
  groupSize?: number;
};

type BillType = 'installment' | 'combined' | 'single';
type View = 'bill' | 'invoice';

type Props = {
  bills: Bill[];
  /** Bills used for the per-invoice "Bills" count; defaults to `bills`. Pass the full set when `bills` is a filtered slice. */
  countBills?: Bill[];
  invoiceNumber: (invoiceId: string) => string;
  invoiceCompany: (invoiceId: string) => string;
  invoiceGross: (invoiceId: string) => number;
  invoiceRates: (invoiceId: string) => { royaltyPct: number; feePct: number; serviceFeePct: number };
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (ids: string[]) => void;
  onRowClick: (billId: string) => void;
  /** Opens the invoice side panel from an invoice link. */
  onOpenInvoice: (invoiceId: string) => void;
  /** Asks to approve a bill (the page confirms first). */
  /** Left out when the role can't approve bills: no approve controls. */
  onApprove?: (billId: string) => void;
  /** Layout E: opens the bill in the Edit bill form (the pencil in the Action column). */
  onEdit?: (billId: string) => void;
  activeId?: string | null;
  /** Data is on its way: skeleton rows stand in for the bills. */
  loading?: boolean;
  /** Bills an action just changed (e.g. approved): their rows glow once. */
  flashBillIds?: ReadonlySet<string>;
  /**
   * Layout E: by bill, one row per bill with bill date (bold) and bill # (underlined) frozen on the left,
   * invoices as pills with a "+N" pill for combined bills; "Amount" instead of "Gross"; fee columns always offered.
   */
  layoutE?: boolean;
  /** "Other": no Royalty, Territory or Service columns. */
  feeless?: boolean;
  /** Layout E: the QuickBooks bill number (FG-00012-008) instead of the invoice-based one. */
  billNumberOf?: (bill: Bill) => string;
  /** Layout E: bill date plus the franchise's terms. */
  dueDateOf?: (bill: Bill) => string;
  /**
   * Payments view (the accountant role): payment columns instead of invoice ones. "consolidated" lists every
   * franchise's bills and adds a Franchise column.
   */
  paymentView?: 'franchise' | 'consolidated';
  franchiseName?: (franchiseId: string) => string;
  /** Payments view: marks an approved, unpaid bill as paid to the franchise. */
  onMarkPaid?: (billId: string) => void;
  /** Layout E: the Export menu, placed right of Customize. */
  toolbarEnd?: ReactNode;
  /** Layout E: filled with the table as shown, for the header's Excel and PDF export. */
  exportRef?: { current: (() => SheetExport) | null };
};

/** 'overdue' (payments view only): approved, unpaid bills past their due date. */
type PayoutFilter = '' | 'paid' | 'unpaid' | 'overdue';

/** QuickBooks Online's Pay Bills screen, where the accountant pays these bills. */
const QBO_PAY_BILLS_URL = 'https://qbo.intuit.com/app/paybills';

/** Layout E: the By bill / By invoice switch is temporarily hidden; bills show by bill. */
const SHOW_GROUP_BY = false;

/** Segmented switch; the selected segment takes the accent green, like the header period filter. */
function Segments<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <Box
      role="radiogroup"
      aria-label={label}
      sx={{ display: 'flex', height: 36, p: '3px', gap: '2px', borderRadius: `${radius.md}px`, border: `1px solid ${colors.line}`, bgcolor: colors.paper }}
    >
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <ButtonBase
            key={v}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            sx={{
              px: 1.5,
              borderRadius: `${radius.sm}px`,
              fontSize: 13,
              fontWeight: 600,
              fontFamily: 'inherit',
              whiteSpace: 'nowrap',
              color: on ? colors.paper : colors.ink600,
              bgcolor: on ? colors.green : 'transparent',
              transition: 'background-color 120ms ease, color 120ms ease',
              '&:hover': { color: on ? colors.paper : colors.ink, bgcolor: on ? colors.green : colors.surface },
            }}
          >
            {text}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

/**
 * Layout C bills, in the order of the QuickBooks bill register: each invoice a bill
 * covers is its own line, split into the franchise payment and royalty & fees.
 */
export function BillSheetTable({
  bills,
  countBills,
  invoiceNumber,
  invoiceCompany,
  invoiceGross,
  invoiceRates,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onRowClick,
  onOpenInvoice,
  onApprove,
  onEdit,
  activeId,
  loading = false,
  flashBillIds,
  layoutE = false,
  feeless = false,
  toolbarEnd,
  exportRef,
  billNumberOf,
  dueDateOf,
  paymentView,
  franchiseName,
}: Props) {
  const polished = usePolish();
  const payoutMeta = layoutE ? PAYOUT_META_E : PAYOUT_META;
  const numberOf = useCallback(
    (b: Bill) => (billNumberOf ? billNumberOf(b) : billNumber(b, invoiceNumber, 'compact')),
    [billNumberOf, invoiceNumber],
  );
  const [search, setSearch] = useState('');
  const [payout, setPayout] = useState<PayoutFilter>('');
  const [typeFilter, setTypeFilter] = useState<'' | BillType>('');
  /** Layout E: Approved or Pending bills, or '' for all. */
  // Layout E opens on bills waiting for approval (the accountant's queue); the payments views open on every bill.
  const [approvalFilter, setApprovalFilter] = useState<'' | Approval>(layoutE && !paymentView ? 'pending' : '');
  // By bill: a combined bill's invoices sit together. By invoice: an invoice's installments sit together.
  const [view, setView] = useState<View>('bill');
  /** Bill date order: newest first unless flipped in the header. */
  const [dateDir, setDateDir] = useState<'asc' | 'desc'>('desc');
  const flipDate = () => setDateDir((d) => (d === 'desc' ? 'asc' : 'desc'));

  const lines = useMemo<Line[]>(() => {
    const out: Line[] = [];
    const billsPerInvoice = new Map<string, number>();
    for (const bill of countBills ?? bills) for (const id of billInvoiceIds(bill)) billsPerInvoice.set(id, (billsPerInvoice.get(id) ?? 0) + 1);
    const oneRowPerBill = layoutE && view === 'bill';
    for (const bill of bills) {
      const ids = billInvoiceIds(bill);
      if (oneRowPerBill) {
        const customers = [...new Set(ids.map(invoiceCompany))];
        out.push({
          key: bill.id,
          bill,
          billNo: numberOf(bill),
          invoiceId: ids[0],
          invoiceNo: invoiceNumber(ids[0]),
          // Every customer on the bill, comma-separated; the cell truncates and the tooltip shows the rest.
          customer: customers.join(', '),
          customers,
          kind: '',
          type: bill.installment ? 'installment' : ids.length > 1 ? 'combined' : 'single',
          billCount: billsPerInvoice.get(ids[0]) ?? 0,
          invoiceCount: ids.length,
          share: 1,
          gross: round2(bill.gross),
          payment: round2(bill.amount),
          royalty: round2(bill.royalty),
          territory: round2(bill.fees),
          service: round2(bill.service ?? 0),
        });
        continue;
      }
      const grossSum = ids.reduce((s, id) => s + invoiceGross(id), 0);
      const type: BillType = bill.installment ? 'installment' : ids.length > 1 ? 'combined' : 'single';
      const kind = bill.installment
        ? `Bill ${bill.installment.index}/${bill.installment.count}`
        : ids.length > 1
          ? `Combined · ${ids.length} invoices`
          : 'Single';
      ids.forEach((invoiceId) => {
        const share = ids.length > 1 && grossSum > 0 ? invoiceGross(invoiceId) / grossSum : 1;
        out.push({
          key: `${bill.id}:${invoiceId}`,
          bill,
          billNo: numberOf(bill),
          invoiceId,
          invoiceNo: invoiceNumber(invoiceId),
          customer: invoiceCompany(invoiceId),
          customers: [invoiceCompany(invoiceId)],
          kind,
          type,
          billCount: billsPerInvoice.get(invoiceId) ?? 0,
          share,
          gross: round2(bill.gross * share),
          payment: round2(bill.amount * share),
          royalty: round2(bill.royalty * share),
          territory: round2(bill.fees * share),
          service: round2((bill.service ?? 0) * share),
        });
      });
    }
    return out;
  }, [bills, countBills, invoiceNumber, invoiceCompany, invoiceGross, layoutE, view, numberOf]);

  /** Payments view: approved, unpaid and past its due date, as of today. */
  const isOverdue = useCallback(
    (b: Bill) => paymentStatusOf(b, dueDateOf ? dueDateOf(b) : b.billDate, todayIso()) === 'overdue',
    [dueDateOf],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Layout D, by invoice: a combined bill's invoices form one group (invoices listed, bill shown once),
    // the same way an invoice's split bills form a group.
    const groupOf = (l: Line) =>
      view === 'bill' ? l.bill.id : polished && l.type === 'combined' ? `bill:${l.bill.id}` : l.invoiceId;
    const kept = lines
      .filter((l) => !payout || (payout === 'overdue' ? isOverdue(l.bill) : (payout === 'paid') === !!l.bill.paidOn))
      .filter((l) => !typeFilter || l.type === typeFilter)
      .filter((l) => !approvalFilter || approvalOf(l.bill) === approvalFilter)
      .filter((l) => !q || `${l.billNo} ${l.invoiceNo} ${l.customer} ${franchiseName?.(l.bill.franchiseId) ?? ''}`.toLowerCase().includes(q));
    // Groups are ordered by their latest bill date; lines inside a group follow bill date, then number.
    const latest = new Map<string, string>();
    for (const l of kept) {
      const k = groupOf(l);
      if ((latest.get(k) ?? '') < l.bill.billDate) latest.set(k, l.bill.billDate);
    }
    const sizes = new Map<string, number>();
    for (const l of kept) sizes.set(groupOf(l), (sizes.get(groupOf(l)) ?? 0) + 1);
    return kept
      .sort((a, b) => {
        const ga = groupOf(a);
        const gb = groupOf(b);
        if (ga !== gb) return (dateDir === 'desc' ? 1 : -1) * (latest.get(gb)!.localeCompare(latest.get(ga)!) || gb.localeCompare(ga));
        return view === 'bill' || ga.startsWith('bill:')
          ? a.invoiceNo.localeCompare(b.invoiceNo)
          : a.bill.billDate.localeCompare(b.bill.billDate) || a.billNo.localeCompare(b.billNo);
      })
      .map((l, i, all) => {
        const prev = i > 0 && groupOf(all[i - 1]) === groupOf(l) ? all[i - 1] : undefined;
        return {
          ...l,
          cont: !!prev,
          sameInvoice: !!prev && prev.invoiceId === l.invoiceId,
          sameBill: !!prev && prev.bill.id === l.bill.id,
          groupSize: sizes.get(groupOf(l)),
        };
      });
  }, [lines, payout, isOverdue, search, typeFilter, approvalFilter, view, polished, franchiseName, dateDir]);

  const columns = useMemo<SheetColumn<Line>[]>(() => {
    const rates = lines.map((l) => invoiceRates(l.invoiceId));
    const pcts = (k: 'royaltyPct' | 'feePct' | 'serviceFeePct') => rates.map((r) => r[k]);
    const has = (k: 'royaltyPct' | 'feePct' | 'serviceFeePct') => pcts(k).some((p) => p > 0);
    const cols: (SheetColumn<Line> | false)[] = [
      view === 'bill' && !layoutE && {
        id: 'invoice',
        label: 'Invoice #',
        weight: 500,
        color: colors.gray900,
        value: (l) => l.invoiceNo,
        render: (l) => (
          <CellLink color={colors.ink} label={`Open invoice ${l.invoiceNo}`} onClick={() => onOpenInvoice(l.invoiceId)}>
            {l.invoiceNo}
          </CellLink>
        ),
      },
      // Layout E, by bill: the invoice as a pill; a combined bill adds a "+N" pill listing the rest.
      view === 'bill' && layoutE && {
        id: 'invoices',
        label: 'Invoices',
        width: 190,
        value: (l) => l.invoiceNo,
        render: (l) => {
          const extra = (l.invoiceCount ?? 1) - 1;
          const others = extra > 0 ? billInvoiceIds(l.bill).slice(1).map(invoiceNumber) : [];
          return (
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
              <CellLink pill weight={400} color={colors.gray900} label={`Open invoice ${l.invoiceNo}`} onClick={() => onOpenInvoice(l.invoiceId)}>
                {l.invoiceNo}
              </CellLink>
              {extra > 0 && (
                <Tooltip title={others.join(', ')}>
                  <Box
                    component="span"
                    className="row-pill"
                    aria-label={`${extra} more invoices: ${others.join(', ')}`}
                    sx={chipToneSx('neutral')}
                  >
                    +{extra}
                  </Box>
                </Tooltip>
              )}
            </Box>
          );
        },
      },
      // By invoice, the bill date leads the scrolling columns instead of being frozen.
      view === 'invoice' && { id: 'billDate', label: 'Bill date', sortDir: dateDir, onSort: flipDate, weight: 400, color: colors.gray500, value: (l) => formatDate(l.bill.billDate) },
      layoutE
        ? {
            id: 'customer',
            label: 'Customer',
            width: 240,
            value: (l) => l.customer,
            render: (l) => (
              <Tooltip title={l.customer.includes(',') ? l.customer : ''}>
                <Box component="span" sx={{ display: 'block', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {l.customer}
                </Box>
              </Tooltip>
            ),
          }
        : { id: 'customer', label: 'Customer', value: (l) => l.customer },
      !layoutE && { id: 'bills', label: 'Bills', value: (l) => l.billCount },
      !layoutE && { id: 'period', label: 'Period', value: (l) => periodLabel(l.bill.billDate) },
      layoutE && !!dueDateOf && { id: 'dueDate', label: 'Due date', defaultVisible: false, value: (l) => formatDate(dueDateOf(l.bill)) },
      { id: 'gross', label: layoutE ? 'Amount' : 'Gross', info: 'Amount of the invoice', money: true, value: (l) => l.gross },
      has('royaltyPct') && { id: 'royalty', ...(layoutE ? rateColE('Royalty', pcts('royaltyPct')) : { label: rateLabel('Royalty', pcts('royaltyPct')) }), money: true, value: (l) => l.royalty },
      // Layout E keeps the fee columns available (hidden in Customize when the fee is 0% everywhere).
      (layoutE || has('feePct')) && { id: 'territory', ...(layoutE ? rateColE('Territory', pcts('feePct')) : { label: rateLabel('Territory', pcts('feePct')) }), money: true, defaultVisible: !layoutE || has('feePct'), value: (l) => l.territory },
      has('serviceFeePct') && { id: 'service', ...(layoutE ? rateColE('Service', pcts('serviceFeePct')) : { label: rateLabel('Service fee', pcts('serviceFeePct')) }), money: true, value: (l) => l.service },
      {
        id: 'payout',
        label: layoutE ? 'Bill status' : 'Payout status',
        value: (l) => payoutMeta[l.bill.paidOn ? 'paid' : 'unpaid'].label,
        render: (l) => {
          const m = payoutMeta[l.bill.paidOn ? 'paid' : 'unpaid'];
          return <StatusChip tone={m.tone} label={m.label} />;
        },
      },
      { id: 'paidOn', label: 'Paid on', defaultVisible: !layoutE, value: (l) => (l.bill.paidOn ? formatDate(l.bill.paidOn) : undefined) },
      { id: 'invoiceDate', label: 'Invoice date', defaultVisible: false, value: (l) => formatDate(l.bill.invoiceDate) },
      // Payable sits just left of Approve, so the amount being approved reads next to the action.
      { id: 'payment', label: 'Franchise payout', info: 'Amount to be paid to franchise', money: true, strong: true, value: (l) => l.payment },
      // Layout E: approval is its own one-word status; the Action column then only offers Approve.
      layoutE && {
        id: 'approval',
        label: 'Approval',
        value: (l) => APPROVAL_META_E[approvalOf(l.bill)].label,
        render: (l) => {
          if (view === 'bill' && l.cont) return null;
          const m = APPROVAL_META_E[approvalOf(l.bill)];
          const tip = l.bill.approvedOn
            ? `Approved ${formatDate(l.bill.approvedOn)}`
            : l.bill.paidOn
              ? `Paid ${formatDate(l.bill.paidOn)}`
              : '';
          return (
            <Tooltip title={tip}>
              <span>
                <StatusChip tone={m.tone} label={m.label} />
              </span>
            </Tooltip>
          );
        },
      },
      {
        id: 'approve',
        label: 'Actions',
        ...(layoutE && { hideLabel: true, pinRight: true }),
        width: 110,
        value: (l) => (l.bill.approvedOn ? 'Approved' : 'Not approved'),
        // One tick per bill: a combined bill's later lines (by bill) stay blank.
        render: (l) => {
          if (view === 'bill' && l.cont) return null;
          const done = !!l.bill.approvedOn;
          // Layout E: [✓ approve | ✎ edit] while pending; once approved the tick becomes 👁 view.
          if (layoutE) {
            const pending = approvalOf(l.bill) === 'pending';
            const items: RowMenuItem[] = [];
            // Failed to sync: QuickBooks retries on its own, so the bill can only be viewed.
            const failed = l.bill.status === 'failed';
            if (!failed && pending && onApprove) items.push({ label: 'Approve', icon: <CheckRounded />, onClick: () => onApprove(l.bill.id) });
            items.push({ label: 'View bill', icon: <VisibilityOutlined />, onClick: () => onRowClick(l.bill.id) });
            if (!failed && onEdit && pending) items.push({ label: 'Edit bill', icon: <EditOutlined />, onClick: () => onEdit(l.bill.id) });
            return <RowMenu label={`Actions for bill ${l.billNo}`} items={items} />;
          }
          // Layout D: a bill already paid to the franchise is past approval, so it gets no Approve button.
          if (polished && !done && l.bill.paidOn)
            return (
              <Tooltip title={`Paid ${formatDate(l.bill.paidOn)}`}>
                <Box component="span" aria-label={`Bill ${l.billNo} already paid out`} sx={{ fontSize: 13, color: colors.ink600 }}>
                  Paid
                </Box>
              </Tooltip>
            );
          if (done)
            return (
              <Tooltip title={`Approved ${formatDate(l.bill.approvedOn!)}`}>
                <span aria-label={`Bill ${l.billNo} approved`}>
                  <StatusChip tone="success" label="Approved" />
                </span>
              </Tooltip>
            );
          if (!onApprove)
            return (
              <span aria-label={`Bill ${l.billNo} awaiting approval`}>
                <StatusChip tone="warning" label="Pending" />
              </span>
            );
          return (
            <Button
              variant="outlined"
              size="small"
              aria-label={`Approve bill ${l.billNo}`}
              onClick={(e) => {
                e.stopPropagation();
                onApprove(l.bill.id);
              }}
              sx={{ height: 30, minWidth: 0, px: 1.5, fontSize: 13, fontWeight: 600, textTransform: 'none', whiteSpace: 'nowrap' }}
            >
              Approve
            </Button>
          );
        },
      },
    ];
    const kept = cols.filter((c): c is SheetColumn<Line> => !!c && !(feeless && FEE_COLUMN_IDS.has(c.id)));
    if (paymentView) {
      // Payments view: who gets paid, how much, when it's due and where the payment stands; no invoice columns.
      const today = todayIso();
      const due = (l: Line) => (dueDateOf ? dueDateOf(l.bill) : l.bill.billDate);
      const status = (l: Line) => paymentStatusOf(l.bill, due(l), today);
      const pick = (id: string) => kept.find((c) => c.id === id);
      // Paid, Unpaid or Overdue: approved-and-due and awaiting-approval bills are both just unpaid here.
      const payState = (l: Line): 'paid' | 'unpaid' | 'overdue' => {
        const st = status(l);
        return st === 'paid' || st === 'overdue' ? st : 'unpaid';
      };
      const PAY_STATE = {
        paid: { label: 'Paid', tone: 'success' },
        unpaid: { label: 'Unpaid', tone: 'warning' },
        overdue: { label: 'Overdue', tone: 'error' },
      } as const;
      const approval = pick('approval');
      const invoicesCol = pick('invoices');
      // Bill date and Bill no. are the frozen columns; then Reference no. … Action.
      const pay: (SheetColumn<Line> | false | undefined)[] = [
        // Reference no.: the customer invoice(s) the bill pays out, as an invoice pill plus a "+N" pill for the rest.
        invoicesCol && { ...invoicesCol, id: 'refNo', label: 'Invoices' },
        approval && { ...approval, label: 'Bill approval' },
        { id: 'dueDate', label: 'Due date', value: (l) => formatDate(due(l)) },
        {
          id: 'payStatus',
          label: 'Payment status',
          value: (l) => PAY_STATE[payState(l)].label,
          // Overdue bills carry a small "N days ago" line under the tag.
          render: (l) => {
            const s = payState(l);
            const m = PAY_STATE[s];
            const days = s === 'overdue' ? daysBetween(due(l), today) : 0;
            return (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.25 }}>
                <StatusChip tone={m.tone} label={m.label} />
                {s === 'overdue' && (
                  <Typography component="span" sx={{ fontSize: 11, lineHeight: '16px', color: colors.ink500, whiteSpace: 'nowrap' }}>
                    {days} {days === 1 ? 'day' : 'days'} ago
                  </Typography>
                )}
              </Box>
            );
          },
        },
        { id: 'amount', label: 'Amount', info: 'Amount of the invoice', money: true, value: (l) => l.gross },
        { id: 'royalty', ...rateColE('Royalty', pcts('royaltyPct')), money: true, value: (l) => l.royalty },
        // Territory only when the franchise charges a territory fee.
        has('feePct') && { id: 'territory', ...rateColE('Territory', pcts('feePct')), money: true, value: (l) => l.territory },
        { id: 'payable', label: 'Franchise payout', info: 'Amount to be paid to franchise', money: true, strong: true, value: (l) => l.payment },
        {
          id: 'approve',
          label: 'Actions',
          hideLabel: true,
          pinRight: true,
          value: () => '',
          render: (l) => <RowMenu label={`Actions for bill ${l.billNo}`} items={[{ label: 'View bill', icon: <VisibilityOutlined />, onClick: () => onRowClick(l.bill.id) }]} />,
        },
      ];
      return pay.filter((c): c is SheetColumn<Line> => !!c);
    }
    if (!layoutE) return kept;
    // Layout E default order: … Royalty, Payable, Payout status, Approval, Action.
    const payable = kept.find((c) => c.id === 'payment');
    const rest = kept.filter((c) => c.id !== 'payment');
    const at = rest.findIndex((c) => c.id === 'payout');
    if (payable && at >= 0) rest.splice(at, 0, payable);
    return rest;
  }, [lines, invoiceRates, view, onApprove, onEdit, polished, layoutE, feeless, payoutMeta, dueDateOf, paymentView, onRowClick]);

  /** Bills (not lines) a filter leaves, and the two filters on their own, for the cross-filtered counts. */
  const billCount = (keep: (l: Line) => boolean) => new Set(lines.filter(keep).map((l) => l.bill.id)).size;
  const inPayout = (l: Line) => !payout || (payout === 'overdue' ? isOverdue(l.bill) : (payout === 'paid') === !!l.bill.paidOn);
  const inApproval = (l: Line) => !approvalFilter || approvalOf(l.bill) === approvalFilter;

  const groupBy = (
    <Segments
      label="Group by"
      value={view}
      onChange={setView}
      options={[
        ['bill', 'By bill'],
        ['invoice', 'By invoice'],
      ]}
    />
  );

  const billDateCol: SheetColumn<Line> = {
    id: 'date',
    label: 'Bill date',
    sortDir: dateDir,
    onSort: flipDate,
    // Layout E: regular weight in the secondary grey, like the invoices table's date and the other columns.
    weight: 400,
    color: layoutE ? colors.ink700 : colors.gray500,
    value: (l) => formatDate(l.bill.billDate),
  };
  // Layout D, by invoice: a combined bill's invoices sit together and the bill number shows once.
  const markCombined = polished && view === 'invoice';
  const billCol: SheetColumn<Line> = {
    id: 'bill',
    label: 'Bill #',
    strong: true,
    value: (l) => l.billNo,
    // By bill, a bill's later lines leave the number blank: it shows once, on the group's first line.
    render: (l) =>
      (view === 'bill' && l.cont) || (markCombined && l.sameBill) ? null : (
        // Layout E, by bill: an underlined link rather than a pill.
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <CellLink pill={!(layoutE && view === 'bill')} {...(layoutE && view === 'bill' && { color: colors.ink })} label={`View bill ${l.billNo}`} onClick={() => onRowClick(l.bill.id)}>
            {l.billNo}
          </CellLink>
          {/* Failed to sync with QuickBooks: a small red error sign after the number. */}
          {l.bill.status === 'failed' && (
            <Tooltip title="Something went wrong while syncing with QuickBooks">
              <ErrorOutlineRounded aria-label="Failed to sync with QuickBooks" sx={{ fontSize: 16, color: colors.red }} />
            </Tooltip>
          )}
        </Box>
      ),
  };
  const invoiceCol: SheetColumn<Line> = {
    id: 'invoiceKey',
    label: 'Invoice #',
    weight: 500,
    color: colors.gray900,
    value: (l) => l.invoiceNo,
    // By invoice, an invoice's later bills leave the number blank (layout D: only when the invoice repeats,
    // so a combined bill's invoices each keep their number).
    render: (l) =>
      (polished ? l.sameInvoice : l.cont) ? null : (
        <CellLink color={colors.ink} label={`Open invoice ${l.invoiceNo}`} onClick={() => onOpenInvoice(l.invoiceId)}>
          {l.invoiceNo}
        </CellLink>
      ),
  };
  // The grouping key leads the frozen columns.
  const pinned: SheetColumn<Line>[] = view === 'bill' ? [billCol, billDateCol] : [invoiceCol, billCol];

  const paidCount = lines.filter((l) => l.bill.paidOn).length;

  return (
    <SheetTable
      // Each view has its own column set, so switching starts the table fresh.
      key={view}
      rows={filtered}
      rowKey={(l) => l.key}
      loading={loading}
      flashKeys={flashBillIds?.size ? new Set(filtered.filter((l) => flashBillIds.has(l.bill.id)).map((l) => l.key)) : undefined}
      pinned={pinned}
      columns={columns}
      noun={layoutE && view === 'bill' ? ['bill', 'bills'] : ['line', 'lines']}
      exportName="bills-register.csv"
      hideExport={layoutE}
      toolbarEnd={toolbarEnd}
      exportRef={exportRef}
      // Layout E: By bill / By invoice sits just left of Customize.
      // Temporarily hidden: layout E shows bills one row per bill only (view stays 'bill').
      toolbarBeforeCustomize={
        paymentView ? (
          // Payments view: opens QuickBooks Online's Pay Bills in a new tab.
          <Button
            variant="outlined"
            component="a"
            href={QBO_PAY_BILLS_URL}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<OpenInNewRounded />}
            // The arrow edges up and out on hover, toward where it goes.
            sx={{ ...outlineButtonE, '&:hover .MuiButton-startIcon': { transform: 'translate(1px, -1px)' } }}
          >
            View in QBO
          </Button>
        ) : layoutE && SHOW_GROUP_BY ? (
          groupBy
        ) : undefined
      }
      customizeAs={layoutE ? 'drawer' : 'dialog'}
      emptyText={
        !layoutE ? (
          'No bills match this view.'
        ) : search.trim() ? (
          <SheetEmpty
            icon={<SearchOffRounded />}
            title={`No results for "${search.trim()}"`}
            description={paymentView ? 'Check the bill number or franchise and try again.' : 'Check the bill number, invoice number or customer name and try again.'}
            action={{ label: 'Clear search', onClick: () => setSearch('') }}
          />
        ) : payout || typeFilter || approvalFilter ? (
          <SheetEmpty
            icon={<FilterListOffRounded />}
            title="No bills match these filters"
            description="Try a different filter, or clear them to see every bill."
            action={{
              label: 'Clear filters',
              onClick: () => {
                setPayout('');
                setTypeFilter('');
                setApprovalFilter('');
              },
            }}
          />
        ) : (
          <SheetEmpty
            icon={<RequestQuoteOutlined />}
            title="No bills yet"
            description="Bills you create for this franchise show here."
          />
        )
      }
      onRowClick={(l) => onRowClick(l.bill.id)}
      isActive={(l) => l.bill.id === activeId}
      continues={(l) => !!l.cont}
      dateOf={view === 'bill' ? (l) => l.bill.billDate : undefined}
      groupBy="week"
      groupStart={(l, i, page) => !l.cont && ((l.groupSize ?? 1) > 1 || (page[i - 1]?.groupSize ?? 1) > 1)}
      // The payments view (accountant) is view only: no row selection.
      selection={paymentView ? undefined : {
        hint: 'Select all unpaid',
        isSelected: (l) => selectedIds.has(l.bill.id),
        canSelect: (l) => !l.bill.paidOn,
        onToggle: (l) => onToggleSelect(l.bill.id),
        onToggleAll: (list) => onToggleSelectAll([...new Set(list.map((l) => l.bill.id))]),
      }}
      filters={
        <>
          {!layoutE && groupBy}
          <SheetSearch value={search} onChange={setSearch} placeholder={paymentView === 'consolidated' ? 'Search bill or franchise' : paymentView ? 'Search bill' : 'Search bill, invoice or customer'} />
          <PlainFilter
            ariaLabel="Payout"
            value={payout}
            onChange={setPayout}
            options={
              layoutE
                ? [
                    // Each filter counts the bills the other one leaves, so the numbers match the table.
                    { value: '' as const, label: 'All bills', count: billCount(inApproval) },
                    { value: 'paid' as const, label: 'Paid bills', count: billCount((l) => inApproval(l) && !!l.bill.paidOn) },
                    { value: 'unpaid' as const, label: 'Unpaid bills', count: billCount((l) => inApproval(l) && !l.bill.paidOn) },
                    ...(paymentView ? [{ value: 'overdue' as const, label: 'Overdue bills', count: billCount((l) => inApproval(l) && isOverdue(l.bill)) }] : []),
                  ]
                : [
                    { value: '' as const, label: 'All payouts', count: lines.length },
                    { value: 'unpaid' as const, label: payoutMeta.unpaid.label, count: lines.length - paidCount },
                    { value: 'paid' as const, label: payoutMeta.paid.label, count: paidCount },
                  ]
            }
          />
          {layoutE && (
            <PlainFilter
              ariaLabel="Approval"
              value={approvalFilter}
              onChange={setApprovalFilter}
              options={[
                { value: '' as const, label: 'All approvals', count: billCount(inPayout) },
                { value: 'approved' as const, label: 'Approved bills', count: billCount((l) => inPayout(l) && approvalOf(l.bill) === 'approved') },
                { value: 'pending' as const, label: 'Pending bills', count: billCount((l) => inPayout(l) && approvalOf(l.bill) === 'pending') },
              ]}
            />
          )}
        </>
      }
    />
  );
}
