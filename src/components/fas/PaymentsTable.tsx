import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import FilterListOffRounded from '@mui/icons-material/FilterListOffRounded';
import RequestQuoteOutlined from '@mui/icons-material/RequestQuoteOutlined';
import type { Bill } from '../../types/fas';
import type { StatusTone } from '../ui/StatusChip';
import { StatusChip, chipToneSx } from '../ui/StatusChip';
import { formatDate, round2 } from '../../utils/payable';
import { todayIso } from '../../utils/period';
import { billInvoiceIds } from '../../utils/bills';
import { colors } from '../../theme/tokens';
import { approvalOf, daysBetween } from './sheetFormat';
import { PlainFilter, SheetSearch } from './SheetFilters';
import { SheetEmpty } from './SheetEmpty';
import { SheetTable, type SheetColumn, type SheetExport } from './SheetTable';
import { CellLink } from './CellLink';
import { RowMenu, type RowMenuItem } from './RowActionGroup';

/** Where a payout stands: overdue, coming due, waiting for approval (Bills tab only), or paid. */
export type PaymentState = 'overdue' | 'due' | 'pending' | 'paid';

export type PaymentLine = {
  bill: Bill;
  billNo: string;
  payee: string;
  due: string;
  state: PaymentState;
  /** The tag's text and colour, and the small line under it ("56 days ago", "in 5 days", the paid date). */
  label: string;
  tone: StatusTone;
  sub: string;
  /** Paid so far: the whole payout once paid, a partial payment before that. */
  paid: number;
  /** Still owed; 0 once paid. */
  open: number;
  payout: number;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Approved bills as payouts (bills still awaiting approval aren't payable yet, so they're left out), most urgent
 * first: overdue (oldest first), then coming due (soonest first), then paid (latest first).
 */
export function paymentLines(bills: Bill[], numberOf: (b: Bill) => string, payeeOf: (b: Bill) => string, dueOf: (b: Bill) => string, includePending = false): PaymentLine[] {
  const today = todayIso();
  const order: Record<PaymentState, number> = { overdue: 0, due: 1, pending: 1, paid: 2 };
  return bills
    .filter((b) => includePending || approvalOf(b) === 'approved')
    .map((b): PaymentLine => {
      const due = dueOf(b);
      const payout = round2(b.amount);
      // A partial payment leaves the rest open; the bill stays due (or overdue) until it's paid in full.
      const part = b.paidOn ? payout : round2(Math.min(b.paidAmount ?? 0, payout));
      const base = { bill: b, billNo: numberOf(b), payee: payeeOf(b), due, payout, paid: part, open: round2(payout - part) };
      if (b.paidOn) return { ...base, state: 'paid', label: 'Paid', tone: 'success', sub: formatDate(b.paidOn) };
      if (approvalOf(b) !== 'approved') return { ...base, state: 'pending', label: 'Pending approval', tone: 'neutral', sub: 'Needs approval' };
      const days = daysBetween(today, due);
      const partly = part > 0;
      if (days < 0) return { ...base, state: 'overdue', label: partly ? 'Partially paid' : 'Overdue', tone: partly ? 'info' : 'error', sub: `${partly ? 'Overdue ' : ''}${plural(-days, 'day')} ago` };
      return { ...base, state: 'due', label: partly ? 'Partially paid' : 'Due', tone: partly ? 'info' : 'warning', sub: days === 0 ? 'Due today' : `${partly ? 'Due ' : ''}in ${plural(days, 'day')}` };
    })
    .sort((a, b) =>
      order[a.state] - order[b.state] ||
      (a.state === 'paid' ? (b.bill.paidOn ?? '').localeCompare(a.bill.paidOn ?? '') : a.due.localeCompare(b.due)) ||
      a.billNo.localeCompare(b.billNo),
    );
}

/** Two filters: whether the bill is paid out (overdue is unpaid and past its due date), and whether it's approved. */
type PayoutFilter = '' | 'paid' | 'unpaid' | 'overdue';
type ApprovalFilter = '' | 'approved' | 'pending';

const PAYOUT_FILTERS: Record<Exclude<PayoutFilter, ''>, (l: PaymentLine) => boolean> = {
  paid: (l) => l.state === 'paid',
  unpaid: (l) => l.state !== 'paid',
  overdue: (l) => l.state === 'overdue',
};
const byApproval = (a: Exclude<ApprovalFilter, ''>) => (l: PaymentLine) => approvalOf(l.bill) === a;

/** The tag; only an overdue bill adds a small line underneath ("56 days ago"). */
function PaymentStatus({ line }: { line: PaymentLine }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.25 }}>
      <StatusChip tone={line.tone} label={line.label} />
      {/* The one exception to the 13px table text: the overdue age is 2px smaller. */}
      {line.state === 'overdue' && <Typography sx={{ fontSize: 11, lineHeight: '16px', color: colors.ink600, whiteSpace: 'nowrap' }}>{line.sub}</Typography>}
    </Box>
  );
}

/**
 * Payments tab (accountant): the selected franchise's approved bills as payouts, view only. Who is paid, the bill,
 * when it's due, where it stands, what's still owed and the payout. Read-only: payments are made in QuickBooks.
 */
export function PaymentsTable({
  bills,
  numberOf,
  payeeOf,
  dueOf,
  loading,
  activeId,
  onOpen,
  exportRef,
  invoiceNumber,
  invoiceCompany,
  onOpenInvoice,
  includePending = false,
  defaultPayout = '',
  noun = ['payment', 'payments'],
  onApprove,
  onEdit,
  flashBillIds,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
}: {
  bills: Bill[];
  numberOf: (b: Bill) => string;
  payeeOf: (b: Bill) => string;
  dueOf: (b: Bill) => string;
  loading?: boolean;
  activeId?: string | null;
  onOpen: (billId: string) => void;
  exportRef?: { current: (() => SheetExport) | null };
  /** For the optional Invoices and Customer columns (Customize). */
  invoiceNumber?: (invoiceId: string) => string;
  invoiceCompany?: (invoiceId: string) => string;
  /** The Invoices column's pills open their invoice. */
  onOpenInvoice?: (invoiceId: string) => void;
  /** Bills tab: every bill, those still awaiting approval included ("Pending"). */
  includePending?: boolean;
  /** The payout filter the table opens on (Home Office's Bills tab opens on overdue). */
  defaultPayout?: PayoutFilter;
  noun?: [string, string];
  /** Pending bills get an Approve action. */
  onApprove?: (billId: string) => void;
  onEdit?: (billId: string) => void;
  /** Bills an action just changed: their rows glow once. */
  flashBillIds?: ReadonlySet<string>;
  /** Row checkboxes for bulk actions (unpaid bills). */
  selectedIds?: Set<string>;
  onToggleSelect?: (billId: string) => void;
  onToggleSelectAll?: (billIds: string[]) => void;
}) {
  // Every payment by default, most urgent first (overdue, then coming due, then paid).
  const [payout, setPayout] = useState<PayoutFilter>(defaultPayout);
  const [approval, setApproval] = useState<ApprovalFilter>('');
  const [search, setSearch] = useState('');
  /** Bill date order: newest first unless flipped in the header. */
  const [dateDir, setDateDir] = useState<'asc' | 'desc'>('desc');
  const all = useMemo(() => paymentLines(bills, numberOf, payeeOf, dueOf, includePending), [bills, numberOf, payeeOf, dueOf, includePending]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all
      .filter((l) => (!payout || PAYOUT_FILTERS[payout](l)) && (!approval || byApproval(approval)(l)) && (!q || `${l.billNo} ${l.payee}`.toLowerCase().includes(q)))
      .sort((a, b) => (dateDir === 'desc' ? 1 : -1) * (b.bill.billDate.localeCompare(a.bill.billDate) || b.billNo.localeCompare(a.billNo)));
  }, [all, payout, approval, search, dateDir]);

  const pinned: SheetColumn<PaymentLine>[] = [
    {
      id: 'bill',
      label: 'Bill #',
      weight: 500,
      value: (l) => l.billNo,
      render: (l) => (
        <CellLink color={colors.ink} label={`View bill ${l.billNo}`} onClick={() => onOpen(l.bill.id)}>
          {l.billNo}
        </CellLink>
      ),
    },
    { id: 'billDate', label: 'Bill date', sortDir: dateDir, onSort: () => setDateDir((d) => (d === 'desc' ? 'asc' : 'desc')), weight: 400, color: colors.ink600, value: (l) => formatDate(l.bill.billDate) },
  ];
  const columns: SheetColumn<PaymentLine>[] = [
    { id: 'payee', label: 'Payee', value: (l) => l.payee },
    { id: 'due', label: 'Due date', value: (l) => formatDate(l.due) },
    { id: 'status', label: 'Payment status', info: 'Current payment status', value: (l) => `${l.label} · ${l.sub}`, render: (l) => <PaymentStatus line={l} /> },
    // A bill is paid out in full or not at all: paid amount plus open balance is the bill's total.
    { id: 'payout', label: 'Bill amount', money: true, weight: 500, color: colors.ink, value: (l) => l.payout },
    { id: 'paid', label: 'Paid amount', money: true, value: (l) => l.paid },
    { id: 'open', label: 'Open balance', info: 'Remaining balance due', money: true, value: (l) => l.open },
    // Off by default; shown from Customize.
    // The invoice as a pill, as on the Bills tab; a combined bill adds a "+N" pill listing the rest.
    ...(invoiceNumber
      ? [
          {
            id: 'invoices',
            label: 'Invoices',
            width: 190,
            defaultVisible: false,
            value: (l: PaymentLine) => billInvoiceIds(l.bill).map(invoiceNumber).join(', '),
            render: (l: PaymentLine) => {
              const ids = billInvoiceIds(l.bill);
              if (!ids.length) return null;
              const others = ids.slice(1).map(invoiceNumber);
              const first = invoiceNumber(ids[0]);
              return (
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                  <CellLink pill weight={400} color={colors.gray900} label={`Open invoice ${first}`} onClick={() => onOpenInvoice?.(ids[0])}>
                    {first}
                  </CellLink>
                  {others.length > 0 && (
                    <Tooltip title={others.join(', ')}>
                      <Box
                        component="span"
                        className="row-pill"
                        aria-label={`${others.length} more invoices: ${others.join(', ')}`}
                        sx={chipToneSx('neutral')}
                      >
                        +{others.length}
                      </Box>
                    </Tooltip>
                  )}
                </Box>
              );
            },
          },
        ]
      : []),
    ...(invoiceCompany ? [{ id: 'customer', label: 'Customer', defaultVisible: false, value: (l: PaymentLine) => [...new Set(billInvoiceIds(l.bill).map(invoiceCompany))].join(', ') }] : []),
    { id: 'amount', label: 'Amount', money: true, defaultVisible: false, value: (l) => round2(l.bill.gross) },
    { id: 'royalty', label: 'Royalty', money: true, defaultVisible: false, value: (l) => round2(l.bill.royalty) },
    { id: 'terms', label: 'Payout terms', defaultVisible: false, value: (l) => { const d = daysBetween(l.bill.billDate, l.due); return d <= 0 ? 'Due on receipt' : `Net ${d}`; } },
    { id: 'approvedOn', label: 'Approved on', defaultVisible: false, value: (l) => (l.bill.approvedOn ? formatDate(l.bill.approvedOn) : undefined) },
    {
      id: 'actions',
      label: 'Actions',
      hideLabel: true,
      pinRight: true,
      value: () => '',
      render: (l) => {
        const pending = approvalOf(l.bill) === 'pending';
        const items: RowMenuItem[] = [];
        if (onApprove && pending) items.push({ label: 'Approve', icon: <CheckRounded />, onClick: () => onApprove(l.bill.id) });
        items.push({ label: 'View bill', icon: <VisibilityOutlined />, onClick: () => onOpen(l.bill.id) });
        if (onEdit && pending) items.push({ label: 'Edit bill', icon: <EditOutlined />, onClick: () => onEdit(l.bill.id) });
        return <RowMenu label={`Actions for bill ${l.billNo}`} items={items} />;
      },
    },
  ];

  // Each filter counts the bills the other one leaves, so the numbers always match the table.
  const inApproval = all.filter((l) => !approval || byApproval(approval)(l));
  const inPayout = all.filter((l) => !payout || PAYOUT_FILTERS[payout](l));
  const payoutCount = (f: Exclude<PayoutFilter, ''>) => inApproval.filter(PAYOUT_FILTERS[f]).length;
  const approvalCount = (a: Exclude<ApprovalFilter, ''>) => inPayout.filter(byApproval(a)).length;
  const filtered = !!(payout || approval);
  return (
    <SheetTable
      rows={rows}
      rowKey={(l) => l.bill.id}
      pinned={pinned}
      columns={columns}
      noun={noun}
      exportName="payments.csv"
      hideExport
      exportRef={exportRef}
      customizeAs="drawer"
      loading={loading}
      onRowClick={(l) => onOpen(l.bill.id)}
      isActive={(l) => l.bill.id === activeId}
      flashKeys={flashBillIds}
      selection={
        selectedIds && onToggleSelect && onToggleSelectAll
          ? {
              hint: 'Select all unpaid',
              isSelected: (l) => selectedIds.has(l.bill.id),
              canSelect: (l) => !l.bill.paidOn,
              onToggle: (l) => onToggleSelect(l.bill.id),
              onToggleAll: (list) => onToggleSelectAll([...new Set(list.map((l) => l.bill.id))]),
            }
          : undefined
      }
      filters={
        <>
          <SheetSearch value={search} onChange={setSearch} placeholder="Search bill or payee" />
          <PlainFilter
            ariaLabel="Payment status"
            value={payout}
            onChange={setPayout}
            options={[
              { value: '' as const, label: `All ${noun[1]}`, count: inApproval.length },
              { value: 'paid' as const, label: 'Paid', count: payoutCount('paid') },
              { value: 'unpaid' as const, label: 'Unpaid', count: payoutCount('unpaid') },
              { value: 'overdue' as const, label: 'Overdue', count: payoutCount('overdue') },
            ]}
          />
          {includePending && (
            <PlainFilter
              ariaLabel="Approval"
              value={approval}
              onChange={setApproval}
              options={[
                { value: '' as const, label: 'All approvals', count: inPayout.length },
                { value: 'approved' as const, label: 'Approved', count: approvalCount('approved') },
                { value: 'pending' as const, label: 'Pending approval', count: approvalCount('pending') },
              ]}
            />
          )}
        </>
      }
      emptyText={
        search.trim() ? (
          <SheetEmpty icon={<SearchOffRounded />} title={`No results for "${search.trim()}"`} description="Check the bill number or payee and try again." action={{ label: 'Clear search', onClick: () => setSearch('') }} />
        ) : filtered ? (
          <SheetEmpty icon={<FilterListOffRounded />} title={`No ${noun[1]} match these filters`} description={`Try a different filter, or show every ${noun[0]}.`} action={{ label: 'Show all', onClick: () => { setPayout(''); setApproval(''); } }} />
        ) : (
          <SheetEmpty icon={<RequestQuoteOutlined />} title={includePending ? 'No bills yet' : 'No payments yet'} description={includePending ? '' : "Bills show here once they're approved."} />
        )
      }
    />
  );
}
