import { useCallback, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import MapOutlined from '@mui/icons-material/MapOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import PercentRounded from '@mui/icons-material/PercentRounded';
import { useAuth } from '../state/auth';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import { IconFileTypePdf, IconFileTypeXls } from '@tabler/icons-react';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import { EmptyState } from '../components/ui/blocks';
import { StatusChip } from '../components/ui/StatusChip';
import { territoryFlagUrl } from '../utils/usStates';
import { AccountAvatar } from '../components/ui/AccountAvatar';
import { SignalShell } from '../components/signal/SignalShell';
import { SignalSidePanel } from '../components/signal/SignalSidePanel';
import { SignalStat } from '../components/signal/SignalStat';
import { SignalSplitChart } from '../components/signal/SignalSplitChart';
import { SignalTable, type SignalColumn } from '../components/signal/SignalTable';
import { PAYOUT_META_E } from '../components/fas/sheetFormat';
import Tooltip from '@mui/material/Tooltip';
import { sg, sgSize } from '../components/signal/signalTokens';
import { colors } from '../theme/tokens';
import { InvoiceDocDrawer } from '../components/fas/InvoiceDocDrawer';
import { BillReviewDrawer } from '../components/fas/BillReviewDrawer';
import { PlainFilter, SheetSearch } from '../components/fas/SheetFilters';
import { SheetEmpty } from '../components/fas/SheetEmpty';
import { useFas } from '../state/fasStore';
import { customRange, type DateRange } from '../utils/period';
import { PeriodNavigator } from '../components/fas/PeriodNavigator';
import { computePayable, formatDate, formatMoney, invoiceGross, lineItemTotal, round2 } from '../utils/payable';
import { qboDate, reportPeriodFor } from '../utils/transactionReportCsv';
import { invoiceNumberQbo } from '../utils/ledger';
import { billInvoiceIds } from '../utils/bills';
import { LATENCY, useSimulatedLoad } from '../utils/simulate';
import { billLines, franchiseVendor, invoiceDigits, qboBillNumber, vendorLabel } from '../utils/qboBill';
import { exportPdf, exportTransactionReport, exportXlsx, REPORT_COMPANY, type ExportCell, type ExportTable, type TransactionRow } from '../utils/reportExport';
import { useToast } from '../components/ui/Toast';
import type { Bill, Invoice, PayableBreakdown } from '../types/fas';

/** One line of the report: an invoice line item, as QuickBooks' Transaction Report lists them. */
type Line = {
  key: string;
  inv: Invoice;
  /** First line of its invoice (draws the firmer rule above it). */
  first: boolean;
  customer: string;
  description: string;
  /** The line's original amount split into royalty, fees and the franchise's share. */
  split: PayableBreakdown;
  balance: number;
  /** Bills covering the invoice (several when it's paid out in installments); empty while unbilled. */
  bills: Bill[];
};

/** A row of the Transaction Report: an invoice line or a bill line, with the running balance and what it opens. */
type TxLine = TransactionRow & {
  key: string;
  balance: number;
  franchiseId: string;
  invoiceId?: string;
  billId?: string;
  /** Bill lines: whether Home Office has paid the bill. */
  apPaid?: 'Paid' | 'Unpaid';
  /** Outline: an invoice's summary row (its lines added up), with whether its lines are shown. */
  group?: { count: number; open: boolean };
  /** Bill lines: what Home Office charged or paid (Payout, Royalty/Service fee); blank on payments. */
  chargeType?: string;
  /** The statement's "Starting balance" row at the top of the line items table. */
  opening?: boolean;
  /** Outline: a line item under its invoice's summary row (last: the group's final line). */
  child?: boolean;
  last?: boolean;
};

type BillFilter = '' | 'paid' | 'unpaid' | 'unbilled';

/** A report column with how it reads in an Excel or PDF export. */
type ReportColumn<R = TxLine> = SignalColumn<R> & { exportValue: (r: R) => ExportCell; money?: boolean; exportTotal?: number };

/** The table's layout: A, one row per invoice with its bill; B, QuickBooks' Transaction Report (invoice and bill lines). */
type ReportView = 'a' | 'b';
const VIEW_KEY = 'fas.ownerReportView';

const noop = () => undefined;

/**
 * The franchise owner's FAS view: their own franchise only, in one table. Each row is an invoice line
 * (QuickBooks' Transaction Report) with its royalty split and the bill that pays it out. Everything is view only.
 */
/** Customer payment (A/R paid): plain coloured text, no pill. */
function PaidText({ paid }: { paid: boolean }) {
  return (
    <Box component="span" sx={{ fontWeight: 500, color: paid ? colors.greenText : colors.amber }}>
      {paid ? 'Paid' : 'Unpaid'}
    </Box>
  );
}

/** How many franchise chips show before the rest fold into "+N more". */
const CHIPS_SHOWN = 6;

/**
 * The owner's franchises as chips. Past six, the rest fold into a "+N more" chip that opens them all
 * (and "Show less" folds them back). A chip opens that franchise's report.
 */
function FranchiseChips({ items, onPick }: { items: { id: string; name: string }[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, CHIPS_SHOWN);
  const rest = items.length - CHIPS_SHOWN;
  const chip = {
    height: 26,
    px: '10px',
    borderRadius: '6px',
    border: `1px solid ${sg.line}`,
    bgcolor: sg.paper,
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 500,
    color: sg.ink,
    whiteSpace: 'nowrap',
    '&:hover': { borderColor: sg.accent, color: sg.accent },
    '&:focus-visible': { outline: `2px solid ${sg.accent}`, outlineOffset: 1 },
  } as const;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', mt: '2px' }}>
      {shown.map((f) => (
        <ButtonBase key={f.id} onClick={() => onPick(f.id)} aria-label={`Open ${f.name}`} sx={chip}>
          {f.name}
        </ButtonBase>
      ))}
      {rest > 0 && (
        <ButtonBase onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={{ ...chip, border: 'none', bgcolor: sg.tile, color: sg.muted, '&:hover': { color: sg.ink } }}>
          {open ? 'Show less' : `+${rest} more`}
        </ButtonBase>
      )}
    </Box>
  );
}

export default function FranchiseReportPage({ franchiseIds }: { franchiseIds: string[] }) {
  const { franchises, invoices, bills, companies, companyName, franchiseName, getInvoice, approveInvoices } = useFas();
  const notify = useToast();
  const [view, setViewState] = useState<ReportView>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === 'a' ? 'a' : 'b';
    } catch {
      return 'b';
    }
  });
  const setView = (v: ReportView) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* the choice just isn't remembered */
    }
  };
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  // Line items view: invoices opened to show their lines (Excel-style outline); all folded to start.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggleGroup = (invoiceId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(invoiceId)) next.delete(invoiceId);
      else next.add(invoiceId);
      return next;
    });
  const owned = useMemo(() => franchises.filter((f) => franchiseIds.includes(f.id)), [franchises, franchiseIds]);
  /** An owner of several franchises sees them all together ("") or picks one. */
  const [selectedId, setSelectedId] = useState(() => franchiseIds[0] ?? '');
  const franchise = owned.find((f) => f.id === selectedId) ?? (owned.length === 1 ? owned[0] : undefined);
  const consolidated = !franchise && owned.length > 1;
  const scopeIds = useMemo(() => (franchise ? [franchise.id] : owned.map((f) => f.id)), [franchise, owned]);
  const scopeKey = scopeIds.join(',');
  /** The header's dates: all dates until a range or Today / This month is picked. */
  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState('');
  const [paid, setPaid] = useState<'' | 'paid' | 'unpaid'>('');
  const [billFilter, setBillFilter] = useState<BillFilter>('');
  /** Transaction Report rows: one per line item, or an invoice's lines added up into one row. */
  const [groupBy, setGroupBy] = useState<'line' | 'invoiceBill'>('line');
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [openBillId, setOpenBillId] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState('');

  const inRange = useMemo(() => (range ? customRange(range) : { contains: () => true }), [range]);
  /** The report loads (simulated) on first show and whenever the dates or customer change; the panel on first show. */
  const loading = useSimulatedLoad(`${scopeKey}|${range?.from ?? ''}|${range?.to ?? ''}|${companyId}`, LATENCY.load);
  const panelLoading = useSimulatedLoad(scopeKey, LATENCY.load);
  const myInvoices = useMemo(() => invoices.filter((i) => scopeIds.includes(i.franchiseId)), [invoices, scopeIds]);
  const myBills = useMemo(() => bills.filter((b) => scopeIds.includes(b.franchiseId)), [bills, scopeIds]);
  const myCompanies = useMemo(
    () => companies.filter((c) => scopeIds.includes(c.franchiseId)).sort((a, b) => a.name.localeCompare(b.name)),
    [companies, scopeIds],
  );
  const periodInvoices = useMemo(
    () => myInvoices.filter((i) => inRange.contains(i.invoiceDate) && (!companyId || i.companyId === companyId)),
    [myInvoices, inRange, companyId],
  );
  /** Bills per invoice, oldest first. */
  const billsByInvoice = useMemo(() => {
    const map = new Map<string, Bill[]>();
    for (const b of [...myBills].sort((x, y) => x.billDate.localeCompare(y.billDate) || x.id.localeCompare(y.id)))
      for (const id of billInvoiceIds(b)) map.set(id, [...(map.get(id) ?? []), b]);
    return map;
  }, [myBills]);
  const billStateOf = useCallback(
    (inv: Invoice): Exclude<BillFilter, ''> => {
      const list = billsByInvoice.get(inv.id) ?? [];
      return !list.length ? 'unbilled' : list.every((b) => b.paidOn) ? 'paid' : 'unpaid';
    },
    [billsByInvoice],
  );

  /** Header stats for the month: invoices and bills paid and unpaid, then the money. */
  const stats = useMemo(() => {
    let amount = 0;
    let royalty = 0;
    let payable = 0;
    let paidInvoices = 0;
    const monthBills = new Map<string, Bill>();
    for (const inv of periodInvoices) {
      const gross = invoiceGross(inv);
      const split = computePayable(gross, inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
      amount += gross;
      royalty += split.royalty;
      payable += split.payable;
      if (inv.paidStatus === 'paid') paidInvoices += 1;
      for (const b of billsByInvoice.get(inv.id) ?? []) monthBills.set(b.id, b);
    }
    const billList = [...monthBills.values()];
    return {
      paidInvoices,
      unpaidInvoices: periodInvoices.length - paidInvoices,
      paidBills: billList.filter((b) => b.paidOn).length,
      unpaidBills: billList.filter((b) => !b.paidOn).length,
      paidBillAmount: round2(billList.filter((b) => b.paidOn).reduce((t, b) => t + b.amount, 0)),
      unpaidBillAmount: round2(billList.filter((b) => !b.paidOn).reduce((t, b) => t + b.amount, 0)),
      amount: round2(amount),
      payable: round2(payable),
    };
  }, [periodInvoices, billsByInvoice]);

  // Oldest first, like the QuickBooks report; the balance runs down the rows that are showing.
  const lines = useMemo<Line[]>(() => {
    const q = search.trim().toLowerCase();
    const list = periodInvoices
      .filter((inv) => (!paid || inv.paidStatus === paid) && (!billFilter || billStateOf(inv) === billFilter))
      .sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate) || a.number.localeCompare(b.number));
    const out: Line[] = [];
    let balance = 0;
    for (const inv of list) {
      const customer = companyName(inv.companyId);
      const covering = billsByInvoice.get(inv.id) ?? [];
      const billNos = covering.map(qboBillNumber).join(' ');
      let first = true;
      for (const li of inv.lineItems) {
        const amount = round2(lineItemTotal(li));
        // Search by invoice or bill number.
        const hit = !q || `${inv.number} ${invoiceNumberQbo(inv.number)} ${billNos}`.toLowerCase().includes(q);
        if (!hit) continue;
        balance = round2(balance + amount);
        const split = computePayable(amount, inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
        out.push({ key: `${inv.id}:${li.id}`, inv, first, customer, description: li.description, split, balance, bills: covering });
        first = false;
      }
    }
    return out;
  }, [periodInvoices, paid, billFilter, billStateOf, billsByInvoice, search, companyName]);

  /** View A: one row per invoice with a match, its lines added up; the balance runs down the invoices showing. */
  const invoiceRows = useMemo<Line[]>(() => {
    let balance = 0;
    return [...new Set(lines.map((l) => l.inv))].map((inv) => {
      const gross = round2(invoiceGross(inv));
      balance = round2(balance + gross);
      return {
        key: inv.id,
        inv,
        first: true,
        customer: companyName(inv.companyId),
        description: '',
        split: computePayable(gross, inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0),
        balance,
        bills: billsByInvoice.get(inv.id) ?? [],
      };
    });
  }, [lines, companyName, billsByInvoice]);

  /** Where the invoice's payout stands: the bill's status, or Unbilled. */
  const billStatusOf = useCallback(
    (r: Line) => (r.bills.length ? PAYOUT_META_E[billStateOf(r.inv) === 'paid' ? 'paid' : 'unpaid'].label : 'Unbilled'),
    [billStateOf],
  );
  const royaltyRates = [...new Set(myInvoices.map((i) => i.royaltyPct ?? 0))];
  const sumInv = (f: (r: Line) => number) => round2(invoiceRows.reduce((t, r) => t + f(r), 0));
  // Invoice, customer and whether they paid, the bill and its status, then the money with a total row.
  const invoiceColumns: ReportColumn<Line>[] = [
    {
      id: 'invoice',
      label: 'Invoice #',
      strong: true,
      minWidth: 110,
      exportValue: (r) => invoiceNumberQbo(r.inv.number),
      // View only: the report doesn't open invoices or bills.
      render: (r) => invoiceNumberQbo(r.inv.number),
    },
    ...(consolidated ? [{ id: 'franchise', label: 'Franchise', render: (r: Line) => franchiseName(r.inv.franchiseId), exportValue: (r: Line) => franchiseName(r.inv.franchiseId) }] : []),
    { id: 'customer', label: 'Customer', render: (r) => r.customer, exportValue: (r) => r.customer },
    { id: 'invoiceDate', label: 'Invoice date', render: (r) => formatDate(r.inv.invoiceDate), exportValue: (r) => formatDate(r.inv.invoiceDate) },
    {
      id: 'invoiceStatus',
      label: 'Payment',
      info: 'Customer payment status',
      exportValue: (r) => (r.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid'),
      render: (r) => <PaidText paid={r.inv.paidStatus === 'paid'} />,
    },
    {
      id: 'bill',
      label: 'Bill #',
      info: 'Associated bill',
      exportValue: (r) => (r.bills.length ? r.bills.map(qboBillNumber).join(', ') : 'Unbilled'),
      render: (r) => (r.bills.length ? r.bills.map(qboBillNumber).join(', ') : 'Unbilled'),
    },
    {
      id: 'billDate',
      label: 'Bill date',
      render: (r) => (r.bills.length ? [...new Set(r.bills.map((b) => formatDate(b.billDate)))].join(', ') : '—'),
      exportValue: (r) => [...new Set(r.bills.map((b) => formatDate(b.billDate)))].join(', '),
    },
    {
      id: 'billStatus',
      label: 'Billing',
      info: 'Home Office payment status',
      exportValue: (r) => (r.bills.length ? billStatusOf(r) : ''),
      render: (r) => {
        if (!r.bills.length) return '—';
        const m = PAYOUT_META_E[billStateOf(r.inv) === 'paid' ? 'paid' : 'unpaid'];
        return <StatusChip tone={m.tone} label={m.label} />;
      },
    },
    { id: 'amount', label: 'Amount', strong: true, info: 'Invoice total', render: (r) => formatMoney(r.split.gross), total: formatMoney(sumInv((r) => r.split.gross)), exportValue: (r) => r.split.gross, money: true, exportTotal: sumInv((r) => r.split.gross) },
    { id: 'balance', label: 'Balance', info: 'Cumulative running balance', render: (r) => formatMoney(r.balance), exportValue: (r) => r.balance, money: true },
    {
      id: 'royalty',
      label: royaltyRates.length === 1 ? `Royalty (${royaltyRates[0]}%)` : 'Royalty (%)',
      info: 'Royalty due to Home Office',
      render: (r) => formatMoney(r.split.royalty),
      total: formatMoney(sumInv((r) => r.split.royalty)),
      exportValue: (r) => r.split.royalty,
      money: true,
      exportTotal: sumInv((r) => r.split.royalty),
    },
    {
      id: 'net',
      label: 'Payout',
      strong: true,
      info: 'Net amount after deductions',
      render: (r) => formatMoney(r.split.payable),
      total: formatMoney(sumInv((r) => r.split.payable)),
      exportValue: (r) => r.split.payable,
      money: true,
      exportTotal: sumInv((r) => r.split.payable),
    },
  ];

  /**
   * The table and its Excel file, QuickBooks' Transaction Report row for row: per franchise, its invoice lines
   * (A/R paid) and the bills that pay them out (each invoice's payment and royalty/service fee, as minus amounts),
   * in date order with a running balance.
   */
  const txGroups = useMemo(() => {
    const filtered = !!(paid || billFilter || search.trim() || companyId);
    const shownIds = new Set(lines.map((l) => l.inv.id));
    const scoped = franchise ? [franchise] : owned;
    return scoped.map((f) => {
      const vendor = franchiseVendor(f);
      const rows: (TxLine & { order: number })[] = [];
      // A/P paid on an invoice row: whether Home Office has paid its bill (none yet when unbilled).
      const apOf = (inv: Invoice): TxLine['apPaid'] => {
        const st = billStateOf(inv);
        return st === 'unbilled' ? undefined : st === 'paid' ? 'Paid' : 'Unpaid';
      };
      const own = lines.filter((x) => x.inv.franchiseId === f.id);
      for (const l of own)
        rows.push({ key: l.key, order: 0, franchiseId: f.id, invoiceId: l.inv.id, num: invoiceNumberQbo(l.inv.number), date: l.inv.invoiceDate, type: 'Invoice', name: l.customer, description: l.description, amount: round2(l.split.gross), balance: 0, arPaid: l.inv.paidStatus === 'paid' ? 'Paid' : 'Unpaid', apPaid: apOf(l.inv) });
      for (const b of myBills.filter((x) => x.franchiseId === f.id && inRange.contains(x.billDate))) {
        const ids = billInvoiceIds(b);
        if (filtered && !ids.some((id) => shownIds.has(id))) continue;
        const covered = ids.map((id) => getInvoice(id)).filter((i): i is Invoice => !!i);
        for (const g of billLines(b, covered, f).groups) {
          const digits = invoiceDigits(invoiceNumberQbo(g.invoice.number));
          for (const line of g.lines.filter((x) => x.kind === 'payment' || x.kind === 'retained'))
            rows.push({ key: `${b.id}:${g.invoice.id}:${line.kind}`, order: 1, franchiseId: f.id, billId: b.id, chargeType: line.kind === 'payment' ? 'Payout' : 'Royalty/Service fee', num: qboBillNumber(b), date: b.billDate, type: 'Bill', name: vendorLabel(vendor), description: `${digits} ${line.kind === 'payment' ? 'Payment' : 'Royalty/Service Fee'}`, amount: -line.amount, balance: 0, apPaid: b.paidOn ? 'Paid' : 'Unpaid' });
        }
      }
      rows.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
      // Like an account statement: the balance carried in from before the period (invoices less billed amounts).
      const start = range
        ? round2(
            myInvoices.filter((i) => i.franchiseId === f.id && i.invoiceDate < range.from).reduce((t, i) => t + invoiceGross(i), 0) -
              myBills.filter((b) => b.franchiseId === f.id && b.billDate < range.from).reduce((t, b) => t + b.gross, 0),
          )
        : 0;
      let balance = start;
      for (const r of rows) r.balance = balance = round2(balance + r.amount);
      return { code: vendor.code, rows, start, end: balance };
    });
  }, [paid, billFilter, search, companyId, lines, franchise, owned, myBills, myInvoices, range, inRange, getInvoice, billStateOf]);
  const startingBalance = round2(txGroups.reduce((t, g) => t + g.start, 0));
  const endingBalance = round2(txGroups.reduce((t, g) => t + g.end, 0));
  const txRows = useMemo(() => txGroups.flatMap((g) => g.rows), [txGroups]);
  /**
   * The table as shown, like an Excel outline: an invoice with several line items gets a summary row (its lines
   * added up, the balance after them) with a +/− to fold or unfold the lines beneath it. Totals and exports keep
   * every line (txRows).
   */
  // Line items: Transaction date sort. Oldest first is the statement's own order; newest first turns the rows
  // around, an invoice and its lines staying together.
  const [txSort, setTxSort] = useState<'asc' | 'desc'>('asc');
  const [ibSort, setIbSort] = useState<{ key: '' | 'invoiceDate' | 'billDate'; dir: 'asc' | 'desc' }>({ key: '', dir: 'asc' });
  const outlineRows = useMemo(() => {
    const blocks: TxLine[][] = [];
    for (const g of txGroups) {
      const linesOf = new Map<string, TxLine[]>();
      for (const r of g.rows) if (r.type === 'Invoice' && r.invoiceId) linesOf.set(r.invoiceId, [...(linesOf.get(r.invoiceId) ?? []), r]);
      const done = new Set<string>();
      for (const r of g.rows) {
        const group = r.type === 'Invoice' && r.invoiceId ? linesOf.get(r.invoiceId)! : null;
        if (!group || group.length === 1) {
          blocks.push([r]);
          continue;
        }
        if (done.has(r.invoiceId!)) continue;
        done.add(r.invoiceId!);
        const open = expanded.has(r.invoiceId!);
        const block: TxLine[] = [];
        blocks.push(block);
        block.push({
          ...r,
          key: `${r.invoiceId}:group`,
          description: `${group.length} line items`,
          amount: round2(group.reduce((t, x) => t + x.amount, 0)),
          balance: group[group.length - 1].balance,
          group: { count: group.length, open },
        });
        if (open) block.push(...group.map((x, i) => ({ ...x, child: true, last: i === group.length - 1 })));
      }
    }
    if (txSort === 'desc') blocks.reverse();
    const out = blocks.flat();
    // The statement opens on the balance carried in.
    if (out.length) out.unshift({ key: 'opening', opening: true, franchiseId: '', num: '', date: '', type: 'Invoice', name: '', description: '', amount: 0, balance: startingBalance });
    return out;
  }, [txGroups, expanded, startingBalance, txSort]);
  /**
   * The outline column (no label), first in the line items table: an invoice's +/− button, and while it's open a
   * line running down beside its line items that turns in under the last one, like Excel's grouping bracket.
   */
  const outlineLine = { position: 'absolute', left: '50%', width: '1px', bgcolor: sg.slash } as const;
  const outlineColumn: SignalColumn<TxLine> = {
    id: 'outline',
    label: '',
    flushWidth: 40,
    render: (r) =>
      r.group ? (
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          {r.group.open && <Box aria-hidden sx={{ ...outlineLine, top: '50%', bottom: 0 }} />}
          <ButtonBase
            aria-label={`${r.group.open ? 'Collapse' : 'Expand'} ${r.num}, ${r.group.count} line items`}
            aria-expanded={r.group.open}
            onClick={(e) => {
              e.stopPropagation();
              toggleGroup(r.invoiceId!);
            }}
            sx={{ position: 'relative', width: 20, height: 20, border: `1px solid ${sg.line}`, borderRadius: '4px', bgcolor: sg.paper, color: sg.icon, '&:hover': { color: sg.ink, borderColor: sg.slash } }}
          >
            {r.group.open ? <RemoveRounded sx={{ fontSize: 14 }} /> : <AddRounded sx={{ fontSize: 14 }} />}
          </ButtonBase>
        </Box>
      ) : r.child ? (
        <>
          <Box aria-hidden sx={{ ...outlineLine, top: 0, bottom: r.last ? '50%' : 0 }} />
          {r.last && <Box aria-hidden sx={{ position: 'absolute', left: '50%', top: '50%', width: 8, height: '1px', bgcolor: sg.slash }} />}
        </>
      ) : null,
  };
  const period = reportPeriodFor(range, txRows.map((r) => r.date));

  const sumNum = (f: (r: TxLine) => number) => round2(txRows.reduce((t, r) => t + f(r), 0));
  /** Statement money: money out in brackets, "($125.00)". */
  const ledger = (n: number) => (n < 0 ? `(${formatMoney(-n)})` : formatMoney(n));
  // Line items: the franchise account statement's columns and order, then A/R and A/P paid.
  const tableColumns: ReportColumn[] = [
    { id: 'num', label: 'Invoice', strong: true, info: 'Invoice or bill number', exportValue: (r) => r.num, render: (r) => r.num },
    ...(consolidated ? [{ id: 'franchise', label: 'Franchise', info: 'Franchise identifier', render: (r: TxLine) => (r.opening ? '' : franchiseName(r.franchiseId)), exportValue: (r: TxLine) => franchiseName(r.franchiseId) }] : []),
    {
      id: 'date',
      label: 'Transaction date',
      info: 'Date of transaction',
      sortDir: txSort,
      onSort: () => setTxSort((d) => (d === 'asc' ? 'desc' : 'asc')),
      render: (r) => (r.opening ? <Box component="span" sx={{ fontWeight: 500, color: colors.ink }}>Starting balance</Box> : qboDate(r.date)),
      exportValue: (r) => qboDate(r.date),
    },
    { id: 'type', label: 'Transaction type', info: 'Transaction category', render: (r) => (r.opening ? '' : r.type), exportValue: (r) => r.type },
    { id: 'description', label: 'Description', maxWidth: 170, info: 'Line item description', render: (r) => r.description, exportValue: (r) => r.description },
    { id: 'name', label: 'Customer', maxWidth: 160, info: 'Customer or vendor of record', render: (r) => r.name, exportValue: (r) => r.name },
    {
      id: 'amount',
      label: 'Transaction amount',
      numeric: true,
      shaded: true,
      strong: true,
      info: 'Payments in, Home Office billing out',
      render: (r) => (r.opening ? '' : <Box component="span" sx={{ color: r.amount < 0 ? colors.red : colors.greenText }}>{ledger(r.amount)}</Box>),
      exportValue: (r) => r.amount,
      money: true,
      exportTotal: sumNum((r) => r.amount),
    },
    {
      id: 'balance',
      label: 'Running balance',
      numeric: true,
      info: 'Balance after each transaction',
      render: (r) => <Box component="span" sx={{ color: r.balance < 0 ? colors.red : undefined, fontWeight: r.opening ? 500 : undefined }}>{ledger(r.balance)}</Box>,
      total: <Box component="span" sx={{ color: endingBalance < 0 ? colors.red : undefined }}>{ledger(endingBalance)}</Box>,
      exportValue: (r) => r.balance,
      money: true,
    },
    { id: 'arPaid', label: 'Invoice status', info: 'Customer payment status', render: (r) => (r.opening ? '' : r.arPaid ? <PaidText paid={r.arPaid === 'Paid'} /> : '—'), exportValue: (r) => r.arPaid ?? '' },
    { id: 'apPaid', label: 'Bill status', info: 'Home Office bill payment status', render: (r) => (r.opening ? '' : r.apPaid ? <PaidText paid={r.apPaid === 'Paid'} /> : '—'), exportValue: (r) => r.apPaid ?? '' },
  ];
  const shownColumns = tableColumns;
  const shownInvoiceColumns = invoiceColumns;
  // Layout B, Group by "Invoice and bill": layout A's one row per invoice with its bill, in the Transaction Report's
  // terms (A/R paid, A/P paid, Net amount); no running balance or bill date.
  const pick = (id: string) => invoiceColumns.find((c) => c.id === id)!;
  const flipIbSort = (key: 'invoiceDate' | 'billDate') =>
    setIbSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  const invoiceBillColumns: ReportColumn<Line>[] = [
    pick('invoice'),
    ...(consolidated ? [pick('franchise')] : []),
    pick('customer'),
    { ...pick('invoiceDate'), sortDir: ibSort.key === 'invoiceDate' ? ibSort.dir : 'asc', onSort: () => flipIbSort('invoiceDate') },
    { ...pick('invoiceStatus'), id: 'arPaid', label: 'Invoice status' },
    pick('bill'),
    {
      id: 'billDate',
      label: 'Bill date',
      sortDir: ibSort.key === 'billDate' ? ibSort.dir : 'asc',
      onSort: () => flipIbSort('billDate'),
      exportValue: (r) => (r.bills.length ? formatDate(r.bills[0].billDate) : ''),
      render: (r) => (r.bills.length ? formatDate(r.bills[0].billDate) : '—'),
    },
    {
      id: 'apPaid',
      label: 'Bill status',
      info: 'Home Office bill payment status',
      exportValue: (r) => (r.bills.length ? (billStateOf(r.inv) === 'paid' ? 'Paid' : 'Unpaid') : ''),
      render: (r) => (r.bills.length ? <PaidText paid={billStateOf(r.inv) === 'paid'} /> : '—'),
    },
    pick('amount'),
    pick('royalty'),
    { ...pick('net'), label: 'Net amount', info: 'Amount after royalty' },
  ];
  const invoiceBillView = view === 'b' && groupBy === 'invoiceBill';
  /** Invoice and bill, sorted by Invoice date or Bill date (unbilled invoices, with no bill date, last). */
  const invoiceBillRows = useMemo(() => {
    if (!ibSort.key) return invoiceRows;
    const dateOf = (r: Line) => (ibSort.key === 'invoiceDate' ? r.inv.invoiceDate : r.bills[0]?.billDate ?? '');
    const sign = ibSort.dir === 'asc' ? 1 : -1;
    return [...invoiceRows].sort((a, b) => {
      const x = dateOf(a);
      const y = dateOf(b);
      if (!x || !y) return x ? -1 : y ? 1 : 0;
      return sign * x.localeCompare(y);
    });
  }, [invoiceRows, ibSort]);

  /** The table as shown (its columns, rows and totals) for the PDF. */
  const tableOf = <R,>(cols: ReportColumn<R>[], rows: R[]): ExportTable => ({
    title: 'Transaction Report',
    subtitle: [franchise ? `${franchise.name} · ${franchiseVendor(franchise).name ?? franchise.territory}` : consolidated ? `All franchises · ${owned.map((f) => f.name).join(', ')}` : '', period].filter(Boolean).join(' · '),
    headers: cols.map((c) => c.label),
    money: cols.map((c) => !!c.money),
    rows: rows.map((r) => cols.map((c) => c.exportValue(r))),
    totals: cols.map((c, i) => (i === 0 ? 'Total' : (c.exportTotal ?? null))),
  });
  const reportTable = () =>
    view === 'a' ? tableOf(shownInvoiceColumns, invoiceRows) : invoiceBillView ? tableOf(invoiceBillColumns, invoiceBillRows) : tableOf(shownColumns, txRows);
  const reportFile = franchise ? `${franchiseVendor(franchise).code} Transaction Report` : 'Transaction Report';
  const transactionReport = () => ({ company: REPORT_COMPANY, period, groups: txGroups });

  const getInvoiceShown = useCallback((id: string) => {
    const inv = getInvoice(id);
    return inv ? { ...inv, number: invoiceNumberQbo(inv.number) } : undefined;
  }, [getInvoice]);

  const count = (p: 'paid' | 'unpaid') => periodInvoices.filter((i) => i.paidStatus === p).length;
  // The bills filter counts bills (one bill can cover several invoices), in the period.
  const periodBillList = myBills.filter((b) => inRange.contains(b.billDate));
  const openInvoice = openInvoiceId ? myInvoices.find((i) => i.id === openInvoiceId) : undefined;
  const invoiceBill = openInvoice ? myBills.find((b) => billInvoiceIds(b).includes(openInvoice.id)) : undefined;
  const openBill = openBillId ? myBills.find((b) => b.id === openBillId) : undefined;
  // Prev / Next in the bill panel: the franchise's bills, newest first (the register's order).
  const billOrder = useMemo(
    () => [...myBills].sort((a, b) => b.billDate.localeCompare(a.billDate) || a.id.localeCompare(b.id)).map((b) => b.id),
    [myBills],
  );
  const billIndex = openBillId ? billOrder.indexOf(openBillId) : -1;

  const clearFilters = () => {
    setCompanyId('');
    setSearch('');
    setPaid('');
    setBillFilter('');
  };

  /** The owner (the signed-in account), as a small initials avatar and name. */
  const ownerName = useAuth().session?.name ?? '';
  const ownerBadge = (
    <>
      <AccountAvatar name={ownerName} size={24} person />
      {ownerName}
    </>
  );

  /** Left panel: one dropdown of the owner's franchises ("All franchises" first when there are several); picking one scopes the page. */
  const pickFranchise = (id: string) => {
    setSelectedId(id);
    setCompanyId('');
  };
  const franchiseItems = [...(owned.length > 1 ? [{ id: '', name: 'All franchises' }] : []), ...owned.map((o) => ({ id: o.id, name: o.name }))];
  const franchiseList = (
    <Box sx={{ px: { xs: '16px', md: `${sgSize.gutter}px` }, py: '16px', borderBottom: `1px solid ${sg.line}` }}>
      <TextField
        select
        fullWidth
        size="small"
        value={franchise?.id ?? ''}
        onChange={(e) => pickFranchise(e.target.value)}
        slotProps={{
          select: {
            displayEmpty: true,
            SelectDisplayProps: { 'aria-label': 'Franchise' },
            renderValue: (v) => {
              const it = franchiseItems.find((x) => x.id === v) ?? franchiseItems[0];
              return (
                <Box sx={{ minWidth: 0 }}>
                  <Typography noWrap sx={{ fontFamily: 'inherit', fontSize: 14, fontWeight: 600, lineHeight: '20px', color: sg.ink }}>{it?.name}</Typography>
                </Box>
              );
            },
          },
        }}
        sx={{ '& .MuiOutlinedInput-root': { bgcolor: sg.paper, borderRadius: '8px' }, '& .MuiSelect-select': { py: '8px' } }}
      >
        {franchiseItems.map((it) => (
          <MenuItem key={it.id || 'all'} value={it.id} sx={{ display: 'block', py: '8px' }}>
            <Typography sx={{ fontFamily: 'inherit', fontSize: 14, fontWeight: 600, lineHeight: '20px', color: sg.ink }}>{it.name}</Typography>
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );

  // Stat tooltips: a few plain words each.
  const invoicesTip = 'Invoice payment status';
  const billsTip = 'Home Office bill payment status';
  const paymentsTip = 'Total amount of bills paid by Home Office';
  const endingTip = 'Running balance at the end of the selected dates';

  const statItems = [
    { icon: <AccountBalanceWalletOutlined />, info: paymentsTip, label: 'Bill payments', value: formatMoney(stats.paidBillAmount), color: colors.greenText },
    { icon: <AccountBalanceWalletOutlined />, info: endingTip, label: 'Ending balance', value: ledger(endingBalance), color: colors.red },
  ];

  const gutter = { xs: '16px', md: `${sgSize.gutter}px` };
  const emptyState =
                search.trim() ? (
                  <SheetEmpty
                    icon={<SearchOffRounded />}
                    title={`No results for "${search.trim()}"`}
                    description="Check the invoice or bill number and try again."
                    action={{ label: 'Clear search', onClick: () => setSearch('') }}
                  />
                ) : paid || billFilter ? (
                  <SheetEmpty
                    icon={<ReceiptLongOutlined />}
                    title="Nothing matches these filters"
                    description="Try a different filter, or clear them to see every transaction."
                    action={{
                      label: 'Clear filters',
                      onClick: () => {
                        setPaid('');
                        setBillFilter('');
                      },
                    }}
                  />
                ) : (
                  <SheetEmpty icon={<ReceiptLongOutlined />} title="No transactions" description="Invoices show here for the selected dates." />
                );

  return (
    <SignalShell
      // The demo layout switch (A / B) lives in the account menu, under Marcus.
      menuExtra={
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Typography sx={{ fontSize: 13, color: sg.ink }}>Layout</Typography>
          <Box role="radiogroup" aria-label="Table layout" sx={{ display: 'inline-flex', alignItems: 'center', height: 32, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${sg.line}`, bgcolor: sg.paper }}>
            {(
              [
                ['a', 'A', 'Layout A: one row per invoice'],
                ['b', 'B', 'Layout B: Transaction Report'],
              ] as const
            ).map(([v, label, hint]) => {
              const on = view === v;
              return (
                <Tooltip key={v} title={hint}>
                  <ButtonBase
                    role="radio"
                    aria-checked={on}
                    onClick={() => setView(v)}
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
        </Box>
      }
      side={
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: { md: '100%' } }}>
        {franchiseList}
        {consolidated ? (
          <SignalSidePanel
            loading={panelLoading}
            title="All franchises"
            rows={[
              { icon: <StorefrontOutlined />, label: 'Franchises', value: <FranchiseChips items={owned.map((o) => ({ id: o.id, name: o.name }))} onPick={pickFranchise} /> },
              ...(ownerName ? [{ icon: <PersonOutlineRounded />, label: 'Franchise owner', value: ownerBadge }] : []),
              { icon: <GroupOutlined />, label: 'Customers', value: String(myCompanies.length) },
            ]}
          />
        ) : franchise && (
          <SignalSidePanel
            loading={panelLoading}
            title={franchise.name}
            rows={[
              { icon: <StorefrontOutlined />, label: 'Franchise', value: franchise.name },
              ...(ownerName ? [{ icon: <PersonOutlineRounded />, label: 'Franchise owner', value: ownerBadge }] : []),
              { icon: <BusinessOutlined />, label: 'Franchise name', value: franchiseVendor(franchise).name ?? '—' },
              {
                icon: <MapOutlined />,
                label: 'Location',
                value: (
                  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                    <Box
                      component="img"
                      src={territoryFlagUrl(franchise.territory)}
                      alt=""
                      sx={{ width: 24, height: 16, objectFit: 'cover', borderRadius: '3px', boxShadow: '0 0 0 1px rgba(0,0,0,0.08)', flexShrink: 0 }}
                    />
                    {franchise.territory}
                  </Box>
                ),
              },
              { icon: <GroupOutlined />, label: 'Customers', value: String(myCompanies.length) },
              { icon: <PercentRounded />, label: 'Royalty rate', value: <StatusChip tone="info" label={`${franchise.royaltyPct ?? 0}%`} /> },
              ...((franchise.feePct ?? 0) > 0 ? [{ icon: <PercentRounded />, label: 'Territory fee', value: <StatusChip tone="purple" label={`${franchise.feePct}%`} /> }] : []),
              ...((franchise.serviceFeePct ?? 0) > 0 ? [{ icon: <PercentRounded />, label: 'Service fee', value: `${franchise.serviceFeePct}%` }] : []),
            ]}
          />
        )}
        </Box>
      }
    >
      {!owned.length ? (
        <EmptyState title="Franchise not found" description="This account isn't linked to a franchise. Contact the Home Office." />
      ) : (
        <>
          {/* Header: the heading on the left, the dates and Export on the right. */}
          <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', px: gutter, py: '16px', borderBottom: `1px solid ${sg.line}` }}>
            <Typography component="h1" sx={{ fontFamily: 'inherit', fontSize: 18, fontWeight: 600, lineHeight: '28px', color: sg.heading }}>
              Transactions
            </Typography>
            {/* The dates, then Export. */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <PeriodNavigator soft onChange={setRange} />
                <Button
                  variant="outlined"
                  color="secondary"
                  startIcon={<FileDownloadOutlined />}
                  endIcon={<KeyboardArrowDownRounded />}
                  aria-haspopup="menu"
                  aria-expanded={!!exportAnchor}
                  onClick={(e) => setExportAnchor(e.currentTarget)}
                  sx={{ height: 36, fontSize: 13 }}
                >
                  Export
                </Button>
                <Menu
                  anchorEl={exportAnchor}
                  open={!!exportAnchor}
                  onClose={() => setExportAnchor(null)}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                >
                  <MenuItem
                    onClick={() => {
                      setExportAnchor(null);
                      (invoiceBillView ? exportXlsx(`${reportFile}.xlsx`, reportTable()) : exportTransactionReport(`${reportFile}.xlsx`, transactionReport())).catch(() =>
                        notify('Couldn’t create the Excel file'),
                      );
                    }}
                  >
                    <ListItemIcon><IconFileTypeXls size={20} stroke={1.5} color={colors.ink700} /></ListItemIcon>
                    <ListItemText>Excel (.xlsx)</ListItemText>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      setExportAnchor(null);
                      exportPdf(reportTable());
                    }}
                  >
                    <ListItemIcon><IconFileTypePdf size={20} stroke={1.5} color={colors.ink700} /></ListItemIcon>
                    <ListItemText>PDF</ListItemText>
                  </MenuItem>
                </Menu>
            </Box>
          </Box>

          {/* Stats: one row of three, a full-height rule between them. */}
          <Box
            sx={{
              flexShrink: 0,
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
              px: gutter,
              borderBottom: `1px solid ${sg.line}`,
              '& > *': { position: 'relative', minHeight: sgSize.statsHeight, pt: '20px', pb: '22px', pl: { xs: 0, sm: '32px' }, pr: '12px' },
              '& > :first-of-type': { pl: 0 },
              '& > :nth-of-type(n+2)::before': { content: '""', position: 'absolute', left: 0, top: 0, bottom: 0, width: '1px', bgcolor: sg.line, display: { xs: 'none', sm: 'block' } },
              '& > :nth-of-type(n+2)': { borderTop: { xs: `1px solid ${sg.line}`, sm: 'none' } },
            }}
          >
            {/* Paid vs unpaid for invoices and for bills, each as a ring on the right of its cell. */}
            <Box>
              <SignalSplitChart form="ring" title="Invoices" info={invoicesTip} paid={stats.paidInvoices} unpaid={stats.unpaidInvoices} loading={loading} />
            </Box>
            <Box>
              <SignalSplitChart form="ring" title="Bills" info={billsTip} paid={stats.paidBills} unpaid={stats.unpaidBills} loading={loading} />
            </Box>
            {statItems.map((s) => (
              <Box key={s.label.split(' · ')[0]}>
                <SignalStat icon={s.icon} label={s.label} value={s.value} info={s.info} loading={loading} valueColor={'color' in s ? s.color : undefined} />
              </Box>
            ))}
          </Box>

          {/* The report: search and filters, then the table. */}
          <Box sx={{ px: gutter, pt: '24px', pb: '32px', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', mb: '13px' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <SheetSearch value={search} onChange={setSearch} placeholder="Search invoice or bill number" width={280} />
                <PlainFilter
                  ariaLabel="Customer payment"
                  value={paid}
                  onChange={setPaid}
                  options={[
                    { value: '' as const, label: 'All invoices', count: periodInvoices.length },
                    { value: 'paid' as const, label: 'Paid invoices', count: count('paid') },
                    { value: 'unpaid' as const, label: 'Unpaid invoices', count: count('unpaid') },
                  ]}
                />
                <PlainFilter
                  ariaLabel="Bill payment"
                  value={billFilter}
                  onChange={setBillFilter}
                  options={[
                    { value: '' as const, label: 'All bills', count: periodBillList.length },
                    { value: 'paid' as const, label: 'Paid bills', count: periodBillList.filter((b) => !!b.paidOn).length },
                    { value: 'unpaid' as const, label: 'Unpaid bills', count: periodBillList.filter((b) => !b.paidOn).length },
                  ]}
                />
                {(paid || billFilter || search.trim() || companyId) && (
                <ButtonBase
                  onClick={clearFilters}
                  sx={{
                    ml: 1,
                    fontFamily: 'Inter, sans-serif',
                    fontSize: 13,
                    fontWeight: 500,
                    lineHeight: '18px',
                    color: sg.accent,
                    borderRadius: '4px',
                    '&:hover': { color: sg.accentHover },
                    '&:focus-visible': { outline: `2px solid ${sg.accent}`, outlineOffset: 2 },
                  }}
                >
                  Clear filters
                </ButtonBase>
                )}
              </Box>
              {/* The view, at the table's top right (Transaction Report only): line items (an Excel-style outline) or invoice and bill. */}
              {view === 'b' && (
                <Box role="radiogroup" aria-label="View" sx={{ display: 'flex', alignItems: 'center', height: 36, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${sg.line}`, bgcolor: sg.paper }}>
                  {([['line', 'Invoices'], ['invoiceBill', 'Invoice and bill']] as const).map(([v, label]) => {
                    const on = groupBy === v;
                    return (
                      <ButtonBase
                        key={v}
                        role="radio"
                        aria-checked={on}
                        onClick={() => setGroupBy(v)}
                        sx={{ height: 30, px: 1.5, borderRadius: '6px', fontFamily: 'Inter, sans-serif', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', color: on ? sg.accent : sg.body, bgcolor: on ? sg.accentSoft : 'transparent', '&:hover': { bgcolor: on ? sg.accentSoft : sg.tile } }}
                      >
                        {label}
                      </ButtonBase>
                    );
                  })}
                </Box>
              )}
            </Box>
            {view === 'a' ? (
              <SignalTable
                columns={shownInvoiceColumns}
                rows={invoiceRows}
                rowKey={(r) => r.key}
                loading={loading}
                empty={emptyState}
              />
            ) : invoiceBillView ? (
              <SignalTable
                columns={invoiceBillColumns}
                rows={invoiceBillRows}
                rowKey={(r) => r.key}
                loading={loading}
                empty={emptyState}
              />
            ) : (
            <SignalTable
              columns={[outlineColumn, ...shownColumns]}
              rows={outlineRows}
              resetKey={txGroups}
              totalLabel="Ending balance"
              isTinted={(r) => !!r.child || !!r.group?.open}
              rowKey={(r) => r.key}
              loading={loading}
              empty={emptyState}
            />
            )}
          </Box>
        </>
      )}

      {/* View only: no Process bill / Mark as paid; a billed invoice can still open its bill. */}
      <InvoiceDocDrawer
        readOnly
        invoice={openInvoice ? { ...openInvoice, number: invoiceNumberQbo(openInvoice.number) } : undefined}
        franchiseName={openInvoice ? franchiseName(openInvoice.franchiseId) : ''}
        companyName={openInvoice ? companyName(openInvoice.companyId) : ''}
        onClose={() => setOpenInvoiceId(null)}
        canProcess={false}
        onProcess={noop}
        onOpenBill={
          invoiceBill
            ? () => {
                setOpenInvoiceId(null);
                setOpenBillId(invoiceBill.id);
              }
            : undefined
        }
        layoutE
        onApprove={
          openInvoice
            ? () => {
                approveInvoices([openInvoice.id]);
                notify(`Invoice ${invoiceNumberQbo(openInvoice.number)} approved`);
              }
            : undefined
        }
      />

      {/* View only: no Approve, Edit or Delete. */}
      <BillReviewDrawer
        bill={openBill}
        displayId={openBill ? qboBillNumber(openBill) : ''}
        franchise={openBill ? owned.find((f) => f.id === openBill.franchiseId) : franchise}
        onClose={() => setOpenBillId(null)}
        franchiseName={franchiseName}
        companyName={companyName}
        getInvoice={getInvoiceShown}
        onOpenInvoice={(id) => {
          setOpenBillId(null);
          setOpenInvoiceId(id);
        }}
        onPrev={billIndex > 0 ? () => setOpenBillId(billOrder[billIndex - 1]) : undefined}
        onNext={billIndex >= 0 && billIndex < billOrder.length - 1 ? () => setOpenBillId(billOrder[billIndex + 1]) : undefined}
        position={billIndex >= 0 ? `${billIndex + 1} of ${billOrder.length}` : undefined}
        layoutE
      />
    </SignalShell>
  );
}
