import { useMemo, useState, type ReactNode } from 'react';
import Tooltip from '@mui/material/Tooltip';
import ButtonBase from '@mui/material/ButtonBase';
import EditOutlined from '@mui/icons-material/EditOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { todayIso } from '../../utils/period';
import Box from '@mui/material/Box';
import type { Bill, Invoice, PayableBreakdown } from '../../types/fas';
import { StatusChip, type StatusTone } from '../ui/StatusChip';
import { computePayable, formatDateShort, invoiceGross, round2 } from '../../utils/payable';
import { PAYOUT_META, PAYOUT_META_E, periodLabel, rateLabel, rateLabelE, weekEnding, type Payout } from './sheetFormat';
import { billInvoiceIds } from '../../utils/bills';
import { colors } from '../../theme/tokens';
import { PlainFilter, SheetSearch } from './SheetFilters';
import { CellLink } from './CellLink';
import { invoiceNumberCompact, invoiceNumberQbo } from '../../utils/ledger';
import { SheetTable, type SheetColumn } from './SheetTable';

type Billing = 'toBill' | 'partial' | 'unpaid' | 'billed';
const BILLING_META: Record<Billing, { label: string; tone: StatusTone }> = {
  toBill: { label: 'To bill', tone: 'warning' },
  partial: { label: 'Partly billed', tone: 'info' },
  unpaid: { label: 'Awaiting payment', tone: 'neutral' },
  billed: { label: 'Billed', tone: 'success' },
};
/** Layout E: one word each; "Waiting" is an invoice the customer has not paid yet, so it cannot be billed. */
const BILLING_META_E: Record<Billing, { label: string; tone: StatusTone }> = {
  toBill: { label: 'Unbilled', tone: 'warning' },
  partial: { label: 'Partial', tone: 'info' },
  unpaid: { label: 'Waiting', tone: 'neutral' },
  billed: { label: 'Billed', tone: 'success' },
};
const BILLING_ORDER: Billing[] = ['toBill', 'partial', 'unpaid', 'billed'];

type Row = {
  inv: Invoice;
  customer: string;
  split: PayableBreakdown;
  bills: number;
  planned: number;
  billing: Billing;
  payout: Payout;
};

type Props = {
  invoices: Invoice[];
  bills: Bill[];
  companyName: (id: string) => string;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (ids: string[]) => void;
  onRowClick: (id: string) => void;
  activeId?: string | null;
  /** Layout E: "Amount" instead of "Gross", and territory / service fee columns always offered in Customize. */
  layoutE?: boolean;
  /** Layout E: the franchise's QuickBooks code (FG-00001), in a "Sales Rep" column as QuickBooks lists it. */
  franchiseCode?: string;
  /** Layout E: the Export menu, placed right of Customize. */
  toolbarEnd?: ReactNode;
  /** Layout E: the row's check-mark action; approves a paid, unbilled invoice by creating its bill. */
  onApprove?: (invoiceId: string) => void;
};

/** Layout E leads with QuickBooks' invoice list: date and number (pinned), customer, amount, franchise, status. */
const PRIORITY_E = ['customer', 'gross', 'tax', 'franchise', 'payment', 'billing', 'payout', 'week', 'share', 'royalty', 'territory', 'service'];

/** When QuickBooks created the invoice (its "Created on" field; the seed carries the invoice date). */
const createdOn = (inv: Invoice) => inv.invoiceDate;

/**
 * One half of the row's action group. The group follows the Signal prototypes' segmented actions
 * (Edit | Close | Follow-up): a #F5F5F6 pill with a 1px #E6E6E7 border and a hairline between items.
 */
function RowIcon({ label, hoverColor, hoverBg, disabled, onClick, children }: { label: string; hoverColor: string; hoverBg: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip title={label}>
      <span style={{ display: 'inline-flex' }}>
        <ButtonBase
          aria-label={label}
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          sx={{
            width: 32,
            height: 28,
            color: colors.ink700,
            transition: 'color 120ms ease, background-color 120ms ease',
            '& svg': { fontSize: 17 },
            '&:hover': { color: hoverColor, bgcolor: hoverBg },
            '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: -2 },
            '&.Mui-disabled': { color: colors.ink500, opacity: 0.6 },
          }}
        >
          {children}
        </ButtonBase>
      </span>
    </Tooltip>
  );
}

const daysSince = (iso: string, today: string) =>
  Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${iso}T00:00:00`).getTime()) / 86_400_000);

/** Layout E payment status: Paid, Unpaid, or Overdue (with the days late in a tooltip). */
function paymentOf(inv: Invoice, today = todayIso()): { label: string; tone: StatusTone; tip?: string } {
  if (inv.paidStatus === 'paid') return { label: 'Paid', tone: 'success' };
  const late = inv.dueDate ? daysSince(inv.dueDate, today) : 0;
  return late > 0
    ? { label: 'Overdue', tone: 'error', tip: `Overdue ${late} ${late === 1 ? 'day' : 'days'} (due ${formatDateShort(inv.dueDate)})` }
    : { label: 'Unpaid', tone: 'warning' };
}

const chip = (meta: { label: string; tone: StatusTone }) => <StatusChip tone={meta.tone} label={meta.label} />;

/**
 * Layout C invoices, laid out in the order of the accountants' reconciliation sheet:
 * payout and bill counts first, then dates, customer, amounts and the fee split.
 */
export function InvoiceSheetTable({
  invoices,
  bills,
  companyName,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onRowClick,
  activeId,
  layoutE = false,
  toolbarEnd,
  onApprove,
  franchiseCode,
}: Props) {
  // Layout E shows QuickBooks' invoice numbers (US_232332); layout C the compact I232332.
  const shownNumber = layoutE ? invoiceNumberQbo : invoiceNumberCompact;
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<'' | Billing>('');
  const [payoutFilter, setPayoutFilter] = useState<'' | Payout>('');
  const payoutMeta = layoutE ? PAYOUT_META_E : PAYOUT_META;
  const billingMeta = layoutE ? BILLING_META_E : BILLING_META;

  const rows = useMemo<Row[]>(() => {
    const byInvoice = new Map<string, Bill[]>();
    for (const b of bills) for (const id of billInvoiceIds(b)) byInvoice.set(id, [...(byInvoice.get(id) ?? []), b]);
    return invoices.map((inv) => {
      const covering = byInvoice.get(inv.id) ?? [];
      const plan = covering.find((b) => b.installment)?.installment;
      const left = plan ? round2(plan.planTotal.amount - covering.reduce((s, b) => s + b.amount, 0)) : 0;
      const billing: Billing =
        inv.paidStatus !== 'paid' ? 'unpaid' : !covering.length ? 'toBill' : left > 0.005 ? 'partial' : 'billed';
      const paidCount = covering.filter((b) => b.paidOn).length;
      const payout: Payout = !covering.length
        ? 'none'
        : paidCount === covering.length && billing === 'billed'
          ? 'paid'
          : paidCount > 0
            ? 'partial'
            : 'unpaid';
      return {
        inv,
        customer: companyName(inv.companyId),
        split: computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0),
        bills: covering.length,
        planned: Math.max(plan?.count ?? (covering.length ? 1 : 0), covering.length),
        billing,
        payout,
      };
    });
  }, [invoices, bills, companyName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => (!show || r.billing === show) && (!payoutFilter || r.payout === payoutFilter))
      .filter((r) => !q || `${r.inv.number} ${shownNumber(r.inv.number)} ${r.customer}`.toLowerCase().includes(q))
      .sort((a, b) => b.inv.invoiceDate.localeCompare(a.inv.invoiceDate) || a.inv.number.localeCompare(b.inv.number));
  }, [rows, show, payoutFilter, search, shownNumber]);

  // A fee column only exists when that fee applies somewhere in this franchise.
  const columns = useMemo<SheetColumn<Row>[]>(() => {
    const pcts = (k: 'royaltyPct' | 'feePct' | 'serviceFeePct') => rows.map((r) => r.inv[k] ?? 0);
    const has = (k: 'royaltyPct' | 'feePct' | 'serviceFeePct') => pcts(k).some((p) => p > 0);
    const keptPct = rows.map((r) => r.inv.royaltyPct + r.inv.feePct + (r.inv.serviceFeePct ?? 0));
    // Layout E: rates in brackets and no "fee" in column names.
    const rl = layoutE ? rateLabelE : rateLabel;
    const cols: (SheetColumn<Row> | false)[] = [
      // Layout E has no payout status on invoices (the Bills tab carries it).
      !layoutE && {
        id: 'payout',
        label: 'Payout status',
        value: (r) => payoutMeta[r.payout].label,
        render: (r) => chip(payoutMeta[r.payout]),
      },
      !layoutE && {
        id: 'bills',
        label: 'Bills',
        value: (r) => r.bills,
        render: (r) =>
          r.planned > r.bills ? (
            <Box component="span">
              {r.bills}
              <Box component="span" sx={{ color: colors.ink500 }}>{`/${r.planned}`}</Box>
            </Box>
          ) : (
            r.bills || <Box component="span" sx={{ color: colors.ink500 }}>0</Box>
          ),
      },
      { id: 'docs', label: 'Documents', defaultVisible: false, value: (r) => 1 + r.bills },
      !layoutE && { id: 'period', label: 'Period', value: (r) => periodLabel(r.inv.invoiceDate) },
      // Layout E: the date QuickBooks created the invoice (its "Created on" field) instead of the week ending.
      layoutE
        ? { id: 'week', label: 'Created', value: (r) => formatDateShort(createdOn(r.inv)) }
        : { id: 'week', label: 'Week ending', value: (r) => weekEnding(r.inv.invoiceDate) },
      { id: 'customer', label: 'Customer', value: (r) => r.customer },
      { id: 'gross', label: layoutE ? 'Amount' : 'Gross', money: true, strong: true, value: (r) => r.split.gross },
      // Layout E: the sales tax QuickBooks calculated, already included in Amount.
      layoutE && { id: 'tax', label: 'Tax', money: true, value: (r) => round2(r.inv.lineItems.reduce((t, li) => t + li.tax, 0)) },
      layoutE
        ? {
            // Layout E: one word, with Overdue (and how long) once an unpaid invoice passes its due date.
            id: 'payment',
            label: 'Invoice status',
            // Hidden by default; turn it on in Customize.
            defaultVisible: false,
            value: (r) => paymentOf(r.inv).label,
            render: (r) => {
              const p = paymentOf(r.inv);
              return p.tip ? (
                <Tooltip title={p.tip}>
                  <span>{chip(p)}</span>
                </Tooltip>
              ) : (
                chip(p)
              );
            },
          }
        : { id: 'payment', label: 'Payment status', value: (r) => (r.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'), render: (r) => chip(r.inv.paidStatus === 'paid' ? { label: 'Paid', tone: 'success' } : { label: 'Unpaid', tone: 'warning' }) },
      layoutE && !!franchiseCode && { id: 'franchise', label: 'Sales Rep', value: () => franchiseCode },
      { id: 'share', label: layoutE ? 'Payable' : 'Franchise share', money: true, strong: true, value: (r) => r.split.payable },
      has('royaltyPct') && { id: 'royalty', label: rl('Royalty', pcts('royaltyPct')), money: true, value: (r) => r.split.royalty },
      // Layout E keeps the fee columns available (hidden in Customize when the fee is 0% everywhere).
      // Layout E always shows the territory fee, even at 0%.
      layoutE
        ? { id: 'territory', label: rateLabelE('Territory', pcts('feePct')), money: true, value: (r) => r.split.fees }
        : has('feePct') && { id: 'territory', label: rateLabel('Territory', pcts('feePct')), money: true, value: (r) => r.split.fees },
      (layoutE || has('serviceFeePct')) && { id: 'service', label: layoutE ? rateLabelE('Service', pcts('serviceFeePct')) : rateLabel('Service fee', pcts('serviceFeePct')), money: true, defaultVisible: !layoutE || has('serviceFeePct'), value: (r) => r.split.service },
      !layoutE && {
        id: 'retained',
        label: rateLabel('Royalty & fees', keptPct),
        money: true,
        value: (r) => round2(r.split.royalty + r.split.fees + r.split.service),
      },
      { id: 'billing', label: 'Billing status', value: (r) => billingMeta[r.billing].label, render: (r) => chip(billingMeta[r.billing]) },
      { id: 'due', label: 'Due date', defaultVisible: false, value: (r) => formatDateShort(r.inv.dueDate) },
      { id: 'territoryName', label: 'Territory name', defaultVisible: false, value: (r) => r.inv.territory },
      // Layout E: edit (opens the invoice) and approve (bills a paid, unbilled invoice), like QuickBooks' View/Edit · Approve.
      layoutE && {
        id: 'actions',
        label: 'Action',
        width: 96,
        value: () => '',
        render: (r) => {
          const no = shownNumber(r.inv.number);
          const canApprove = r.billing === 'toBill' && !!onApprove;
          const approveTip = canApprove
            ? `Approve ${no} and create its bill`
            : r.billing === 'unpaid'
              ? 'Waiting for the customer to pay'
              : 'Already billed';
          return (
            <Box
              role="group"
              aria-label={`Actions for ${no}`}
              sx={{
                display: 'inline-flex',
                alignItems: 'stretch',
                overflow: 'hidden',
                borderRadius: '6px',
                border: `1px solid ${colors.line}`,
                bgcolor: colors.surface,
                '& > * + *': { borderLeft: `1px solid ${colors.line}` },
              }}
            >
              <RowIcon label={`Edit ${no}`} hoverColor={colors.ink} hoverBg={colors.paper} onClick={() => onRowClick(r.inv.id)}>
                <EditOutlined />
              </RowIcon>
              <RowIcon label={approveTip} hoverColor={colors.greenText} hoverBg={colors.greenTextSoft} disabled={!canApprove} onClick={() => onApprove?.(r.inv.id)}>
                <CheckRounded />
              </RowIcon>
            </Box>
          );
        },
      },
    ];
    const kept = cols.filter((c): c is SheetColumn<Row> => !!c);
    if (!layoutE) return kept;
    const rank = (id: string) => (id === 'actions' ? PRIORITY_E.length + 1 : PRIORITY_E.includes(id) ? PRIORITY_E.indexOf(id) : PRIORITY_E.length);
    return kept.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c.id) - rank(b.c.id) || a.i - b.i).map(({ c }) => c);
  }, [rows, layoutE, payoutMeta, billingMeta, franchiseCode, shownNumber, onApprove, onRowClick]);

  const pinned: SheetColumn<Row>[] = [
    // Layout E: QuickBooks' own column names (Date, No.).
    { id: 'date', label: layoutE ? 'Date' : 'Invoice date', width: 120, value: (r) => formatDateShort(r.inv.invoiceDate) },
    {
      id: 'num',
      label: layoutE ? 'No.' : 'Invoice #',
      width: 150,
      strong: true,
      value: (r) => shownNumber(r.inv.number),
      render: (r) => (
        <CellLink label={`Open invoice ${shownNumber(r.inv.number)}`} onClick={() => onRowClick(r.inv.id)}>
          {shownNumber(r.inv.number)}
        </CellLink>
      ),
    },
  ];

  const count = (pred: (r: Row) => boolean) => rows.filter(pred).length;

  return (
    <SheetTable
      rows={filtered}
      rowKey={(r) => r.inv.id}
      pinned={pinned}
      columns={columns}
      noun={['invoice', 'invoices']}
      exportName="invoices-reconciliation.csv"
      hideExport={layoutE}
      toolbarEnd={toolbarEnd}
      customizeAs={layoutE ? 'drawer' : 'dialog'}
      emptyText="No invoices match this view."
      onRowClick={(r) => onRowClick(r.inv.id)}
      isActive={(r) => r.inv.id === activeId}
      selection={{
        hint: 'Select all to bill',
        isSelected: (r) => selectedIds.has(r.inv.id),
        canSelect: (r) => r.billing === 'toBill',
        onToggle: (r) => onToggleSelect(r.inv.id),
        onToggleAll: (list) => onToggleSelectAll(list.map((r) => r.inv.id)),
      }}
      filters={
        <>
          <SheetSearch value={search} onChange={setSearch} placeholder="Search invoice or customer" />
          <PlainFilter
            ariaLabel="Billing"
            value={show}
            onChange={setShow}
            options={[
              { value: '' as const, label: 'All billing', count: rows.length },
              ...BILLING_ORDER.map((k) => ({ value: k, label: billingMeta[k].label, count: count((r) => r.billing === k) })),
            ]}
          />
          {!layoutE && (
            <PlainFilter
              ariaLabel="Payout"
              value={payoutFilter}
              onChange={setPayoutFilter}
              options={[
                { value: '' as const, label: 'All payouts', count: rows.length },
                ...(Object.keys(PAYOUT_META) as Payout[]).map((k) => ({ value: k, label: payoutMeta[k].label, count: count((r) => r.payout === k) })),
              ]}
            />
          )}
        </>
      }
    />
  );
}
