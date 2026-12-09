import { useMemo, useState, type ReactNode } from 'react';
import Tooltip from '@mui/material/Tooltip';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { todayIso } from '../../utils/period';
import Box from '@mui/material/Box';
import type { Bill, Invoice, PayableBreakdown } from '../../types/fas';
import { StatusChip, type StatusTone } from '../ui/StatusChip';
import { computePayable, formatDate, invoiceGross, round2 } from '../../utils/payable';
import { PAYOUT_META, PAYOUT_META_E, periodLabel, rateColE, rateLabel, rateLabelE, weekEnding, type Payout } from './sheetFormat';
import { billInvoiceIds } from '../../utils/bills';
import { colors } from '../../theme/tokens';
import { PlainFilter, SheetSearch } from './SheetFilters';
import { CellLink } from './CellLink';
import { invoiceNumberCompact, invoiceNumberQbo } from '../../utils/ledger';
import { SheetTable, type SelectAllNotice, type SheetColumn, type SheetExport } from './SheetTable';
import { RowActionGroup, RowIcon } from './RowActionGroup';
import { SheetEmpty } from './SheetEmpty';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';

type Billing = 'toBill' | 'partial' | 'unpaid' | 'billed';
const BILLING_META: Record<Billing, { label: string; tone: StatusTone }> = {
  toBill: { label: 'To bill', tone: 'warning' },
  partial: { label: 'Partly billed', tone: 'info' },
  unpaid: { label: 'Awaiting payment', tone: 'neutral' },
  billed: { label: 'Billed', tone: 'success' },
};
/** Layout E: only Billed (on a bill, fully or in part) or Unbilled (no bill yet, paid or not). */
const BILLING_META_E: Record<Billing, { label: string; tone: StatusTone }> = {
  // Unbilled is amber; the Unpaid invoice status beside it is yellow, so the two still read apart.
  toBill: { label: 'Unbilled', tone: 'warning' },
  partial: { label: 'Billed', tone: 'info' },
  unpaid: { label: 'Unbilled', tone: 'warning' },
  billed: { label: 'Billed', tone: 'info' },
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
  /** Select-all bar: every billable invoice on every page, and clearing the selection. */
  onSelectIds?: (ids: string[]) => void;
  onClearSelection?: () => void;
  /** Hands the select-all notice to the page, which shows it above the bulk action bar. */
  onSelectAllNotice?: (notice: SelectAllNotice | null) => void;
  onRowClick: (id: string) => void;
  activeId?: string | null;
  /** Data is on its way: skeleton rows stand in for the invoices. */
  loading?: boolean;
  /** Layout E: "Amount" instead of "Gross", and territory / service fee columns always offered in Customize. */
  layoutE?: boolean;
  /** "Other": no Royalty, Territory or Service columns. */
  feeless?: boolean;
  /** Layout E: the Export menu, placed right of Customize. */
  toolbarEnd?: ReactNode;
  /** Layout E: filled with the table as shown, for the header's Excel and PDF export. */
  exportRef?: { current: (() => SheetExport) | null };
  /** Layout E: the row's check-mark action; approves a paid, unbilled invoice by creating its bill. */
  onApprove?: (invoiceId: string) => void;
};

/** Layout E leads with QuickBooks' invoice list: date and number (pinned), customer, amount, franchise, status. */
// Layout E default order: Customer, Invoice status, Amount, Franchise, Royalty, Territory, Billing status, then Action.
/** Fee columns dropped for "Other" (no franchise rates; each invoice carries its own). */
const FEE_COLUMN_IDS = new Set(['royalty', 'territory', 'service', 'retained']);
const PRIORITY_E = ['customer', 'payment', 'gross', 'tax', 'share', 'royalty', 'territory', 'service', 'billing', 'payout'];

/**
 * One half of the row's action group. The group follows the Signal prototypes' segmented actions
 * (Edit | Close | Follow-up): a #F5F5F6 pill with a 1px #E6E6E7 border and a hairline between items.
 */
const daysSince = (iso: string, today: string) =>
  Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${iso}T00:00:00`).getTime()) / 86_400_000);

/** Layout E payment status: Paid, Unpaid, or Overdue (with the days late in a tooltip). */
function paymentOf(inv: Invoice, today = todayIso()): { label: string; tone: StatusTone; tip?: string } {
  if (inv.paidStatus === 'paid') return { label: 'Paid', tone: 'success' };
  const late = inv.dueDate ? daysSince(inv.dueDate, today) : 0;
  // Only two statuses; how late an unpaid invoice is shows in its tooltip.
  return late > 0
    ? { label: 'Unpaid', tone: 'yellow', tip: `Overdue ${late} ${late === 1 ? 'day' : 'days'} (due ${formatDate(inv.dueDate)})` }
    : { label: 'Unpaid', tone: 'yellow' };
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
  onSelectIds,
  onClearSelection,
  onSelectAllNotice,
  onRowClick,
  activeId,
  loading = false,
  layoutE = false,
  feeless = false,
  toolbarEnd,
  exportRef,
  onApprove,
}: Props) {
  // Layout E shows QuickBooks' invoice numbers (US_232332); layout C the compact I232332.
  const shownNumber = layoutE ? invoiceNumberQbo : invoiceNumberCompact;
  const [search, setSearch] = useState('');
  /** Invoice date order: newest first unless flipped in the header. */
  const [dateDir, setDateDir] = useState<'asc' | 'desc'>('desc');
  const [show, setShow] = useState<'' | Billing>('');
  const [payoutFilter, setPayoutFilter] = useState<'' | Payout>('');
  /** Layout E: filter by whether the customer has paid the invoice. */
  // Layout E opens on paid invoices (the ones that can be billed).
  const [paidFilter, setPaidFilter] = useState<'' | 'paid' | 'unpaid'>(layoutE ? 'paid' : '');
  /** Layout E: on a bill or not. Unbilled = no bill yet (paid or not); Billed = on at least one bill (incl. partly billed). */
  const [billedFilter, setBilledFilter] = useState<'' | 'unbilled' | 'billed'>('');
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
      .filter(
        (r) =>
          (!show || r.billing === show) &&
          (!payoutFilter || r.payout === payoutFilter) &&
          (!paidFilter || r.inv.paidStatus === paidFilter) &&
          (!billedFilter || (billedFilter === 'billed') === (r.bills > 0)),
      )
      // Accountants look an invoice up by its number, the customer, or the amount on a payment or statement.
      .filter((r) => {
        if (!q) return true;
        const amount = r.split.gross.toFixed(2);
        const amountQ = q.replace(/[$,\s]/g, '');
        return (
          `${r.inv.number} ${shownNumber(r.inv.number)} ${r.customer}`.toLowerCase().includes(q) ||
          (/^\d+(\.\d*)?$/.test(amountQ) && amount.startsWith(amountQ))
        );
      })
      .sort((a, b) => (dateDir === 'desc' ? 1 : -1) * (b.inv.invoiceDate.localeCompare(a.inv.invoiceDate) || b.inv.number.localeCompare(a.inv.number)));
  }, [rows, show, payoutFilter, paidFilter, billedFilter, search, shownNumber, dateDir]);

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
              <Box component="span" sx={{ color: colors.ink600 }}>{`/${r.planned}`}</Box>
            </Box>
          ) : (
            r.bills || <Box component="span" sx={{ color: colors.ink600 }}>0</Box>
          ),
      },
      !layoutE && { id: 'period', label: 'Period', value: (r) => periodLabel(r.inv.invoiceDate) },
      !layoutE && { id: 'week', label: 'Week ending', value: (r) => weekEnding(r.inv.invoiceDate) },
      { id: 'customer', label: 'Customer', value: (r) => r.customer },
      { id: 'gross', label: layoutE ? 'Amount' : 'Gross', money: true, strong: true, value: (r) => r.split.gross },
      // Layout E: the sales tax QuickBooks calculated, already included in Amount.
      layoutE && { id: 'tax', label: 'Tax', money: true, defaultVisible: false, value: (r) => round2(r.inv.lineItems.reduce((t, li) => t + li.tax, 0)) },
      layoutE
        ? {
            // Layout E: Paid or Unpaid; an unpaid invoice past its due date says how late in the tooltip.
            id: 'payment',
            label: 'Invoice status',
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
      // Layout E: the franchise amount reads at regular weight (the total row stays bold).
      { id: 'share', label: 'Payout', money: true, strong: true, value: (r) => r.split.payable },
      has('royaltyPct') && { id: 'royalty', ...(layoutE ? rateColE('Royalty', pcts('royaltyPct')) : { label: rl('Royalty', pcts('royaltyPct')) }), money: true, value: (r) => r.split.royalty },
      // Layout E keeps the fee columns available in Customize, but shows Territory by default only when the franchise charges it.
      layoutE
        ? { id: 'territory', ...rateColE('Territory', pcts('feePct')), money: true, defaultVisible: has('feePct'), value: (r) => r.split.fees }
        : has('feePct') && { id: 'territory', label: rateLabel('Territory', pcts('feePct')), money: true, value: (r) => r.split.fees },
      has('serviceFeePct') && { id: 'service', ...(layoutE ? rateColE('Service', pcts('serviceFeePct')) : { label: rateLabel('Service fee', pcts('serviceFeePct')) }), money: true, value: (r) => r.split.service },
      !layoutE && {
        id: 'retained',
        label: rateLabel('Fees', keptPct),
        money: true,
        value: (r) => round2(r.split.royalty + r.split.fees + r.split.service),
      },
      { id: 'billing', label: 'Billing status', value: (r) => billingMeta[r.billing].label, render: (r) => chip(billingMeta[r.billing]) },
      { id: 'due', label: 'Due date', defaultVisible: false, value: (r) => formatDate(r.inv.dueDate) },
      // Layout E: view (opens the invoice) and approve (bills a paid, unbilled invoice), like QuickBooks' View/Edit · Approve.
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
              ? "Unpaid by the customer"
              : r.billing === 'toBill'
                ? 'No access to create bills'
                : 'Already billed';
          return (
            <RowActionGroup label={`Actions for ${no}`}>
              {/* Approve first, then View (matches the Bills tab: action, then the secondary icon). */}
              <RowIcon label={approveTip} hoverColor={colors.greenText} hoverBg={colors.greenTextSoft} disabled={!canApprove} onClick={() => onApprove?.(r.inv.id)}>
                <CheckRounded />
              </RowIcon>
              <RowIcon label={`View ${no}`} hoverColor={colors.ink} hoverBg={colors.paper} onClick={() => onRowClick(r.inv.id)}>
                <VisibilityOutlined />
              </RowIcon>
            </RowActionGroup>
          );
        },
      },
    ];
    const kept = cols.filter((c): c is SheetColumn<Row> => !!c && !(feeless && FEE_COLUMN_IDS.has(c.id)));
    if (!layoutE) return kept;
    const rank = (id: string) => (id === 'actions' ? PRIORITY_E.length + 1 : PRIORITY_E.includes(id) ? PRIORITY_E.indexOf(id) : PRIORITY_E.length);
    return kept.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c.id) - rank(b.c.id) || a.i - b.i).map(({ c }) => c);
  }, [rows, layoutE, feeless, payoutMeta, billingMeta, shownNumber, onApprove, onRowClick]);

  const pinned: SheetColumn<Row>[] = [
    // Layout E: QuickBooks' own column names (Date, No.).
    // Layout E: the date leads the row in bold ink, like the Bills tab's Bill date.
    { id: 'date', label: 'Invoice date', width: 120, sortDir: dateDir, onSort: () => setDateDir((d) => (d === 'desc' ? 'asc' : 'desc')), ...(layoutE && { weight: 400, color: colors.ink700 }), value: (r) => formatDate(r.inv.invoiceDate) },
    {
      id: 'num',
      label: 'Invoice #',
      width: 176,
      strong: true,
      value: (r) => shownNumber(r.inv.number),
      render: (r) => (
        // Layout E: the invoice number as a pill, like the invoice references in the Bills table.
        <CellLink pill={layoutE} {...(layoutE && { color: colors.gray900, weight: 400 })} label={`Open invoice ${shownNumber(r.inv.number)}`} onClick={() => onRowClick(r.inv.id)}>
          {shownNumber(r.inv.number)}
        </CellLink>
      ),
    },
  ];

  const count = (pred: (r: Row) => boolean) => rows.filter(pred).length;
  // Layout E: each filter counts the rows the other filter leaves, so the numbers always match the table.
  const byBilling = (r: Row) => !billedFilter || (billedFilter === 'billed') === (r.bills > 0);
  const byPaid = (r: Row) => !paidFilter || r.inv.paidStatus === paidFilter;

  return (
    <SheetTable
      rows={filtered}
      rowKey={(r) => r.inv.id}
      dateOf={(r) => r.inv.invoiceDate}
      loading={loading}
      pinned={pinned}
      columns={columns}
      noun={['invoice', 'invoices']}
      exportName="invoices-reconciliation.csv"
      hideExport={layoutE}
      toolbarEnd={toolbarEnd}
      exportRef={exportRef}
      customizeAs={layoutE ? 'drawer' : 'dialog'}
      emptyText={
        !layoutE ? (
          'No invoices match this view.'
        ) : search.trim() ? (
          <SheetEmpty
            icon={<SearchOffRounded />}
            title={`No results for "${search.trim()}"`}
            description="Check the invoice number, customer name or amount and try again."
            action={{ label: 'Clear search', onClick: () => setSearch('') }}
          />
        ) : billedFilter ? (
          <SheetEmpty
            icon={<ReceiptLongOutlined />}
            title="No invoices match these filters"
            description="Try a different filter, or clear them to see every invoice."
            action={{
              label: 'Clear filters',
              onClick: () => {
                setBilledFilter('');
                setPaidFilter('');
              },
            }}
          />
        ) : paidFilter ? (
          <SheetEmpty
            icon={<ReceiptLongOutlined />}
            title={paidFilter === 'unpaid' ? 'No unpaid invoices' : 'No paid invoices'}
            description={
              paidFilter === 'unpaid'
                ? 'Customers have paid every invoice in this period.'
                : 'Paid invoices show here once customers pay.'
            }
            action={{ label: 'Show all invoices', onClick: () => setPaidFilter('') }}
          />
        ) : (
          <SheetEmpty
            icon={<ReceiptLongOutlined />}
            title="No invoices yet"
            description="Invoices from QuickBooks show here for the selected period."
          />
        )
      }
      onRowClick={(r) => onRowClick(r.inv.id)}
      isActive={(r) => r.inv.id === activeId}
      selection={{
        hint: 'Select all to bill',
        isSelected: (r) => selectedIds.has(r.inv.id),
        canSelect: (r) => r.billing === 'toBill',
        disabledReason: (r) => (r.billing === 'unpaid' ? "Customer hasn't paid" : 'Already billed'),
        onToggle: (r) => onToggleSelect(r.inv.id),
        onToggleAll: (list) => onToggleSelectAll(list.map((r) => r.inv.id)),
        ...(onSelectIds && { onSelectRows: (list: Row[]) => onSelectIds(list.map((r) => r.inv.id)) }),
        onClearAll: onClearSelection,
        scopeWord: 'billable',
        onSelectAllNotice,
      }}
      filters={
        <>
          <SheetSearch value={search} onChange={setSearch} placeholder={layoutE ? 'Search invoice, customer or amount' : 'Search invoice or customer'} />
          {layoutE ? (
            <>
            <PlainFilter
              ariaLabel="Payment"
              value={paidFilter}
              onChange={setPaidFilter}
              options={[
                { value: '' as const, label: 'All invoices', count: count(byBilling) },
                { value: 'paid' as const, label: 'Paid invoices', count: count((r) => byBilling(r) && r.inv.paidStatus === 'paid') },
                { value: 'unpaid' as const, label: 'Unpaid invoices', count: count((r) => byBilling(r) && r.inv.paidStatus !== 'paid') },
              ]}
            />
            <PlainFilter
              ariaLabel="Billing"
              value={billedFilter}
              onChange={setBilledFilter}
              options={[
                { value: '' as const, label: 'All billing', count: count(byPaid) },
                { value: 'unbilled' as const, label: 'Unbilled invoices', count: count((r) => byPaid(r) && r.bills === 0) },
                { value: 'billed' as const, label: 'Billed invoices', count: count((r) => byPaid(r) && r.bills > 0) },
              ]}
            />
            </>
          ) : (
            <PlainFilter
              ariaLabel="Billing"
              value={show}
              onChange={setShow}
              options={[
                { value: '' as const, label: 'All billing', count: rows.length },
                ...BILLING_ORDER.map((k) => ({ value: k, label: billingMeta[k].label, count: count((r) => r.billing === k) })),
              ]}
            />
          )}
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
